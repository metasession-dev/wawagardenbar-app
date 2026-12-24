'use client';

/**
 * @requirement REQ-089 — allowManualPriceOverride removed from addItem call.
 * Price override is now staff-only via admin order management surfaces.
 */

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { MenuItemWithStock } from '@/services/category-service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Minus, Plus, AlertCircle, Clock } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useCartStore } from '@/stores/cart-store';
import { validateCartItem } from '@/app/actions/cart/cart-actions';
import { CustomizationPicker } from '@/components/features/menu/customization-picker';
import { derivePickerState } from '@/lib/customization-picker-state';
import type { SelectedCustomization } from '@/lib/customization-validation';
import { computeLineTotal } from '@/lib/cart-line-math';
import { formatCategoryLabel } from '@/lib/menu-navigation';

interface MenuItemDetailModalProps {
  item: MenuItemWithStock;
  /** REQ-147 — shown under the title instead of the raw category slug. */
  categoryLabel?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MenuItemDetailModal({
  item,
  categoryLabel,
  open,
  onOpenChange,
}: MenuItemDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [portionSize, setPortionSize] = useState<'full' | 'half' | 'quarter'>(
    'full'
  );
  const [adjustedPrice, setAdjustedPrice] = useState(item.displayPrice);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [selectedCustomizations, setSelectedCustomizations] = useState<
    SelectedCustomization[]
  >([]);
  const [isAdding, setIsAdding] = useState(false);
  const { toast } = useToast();
  const { addItem, openCart } = useCartStore();

  // REQ-031: picker validity gates Add-to-Cart for required groups
  const customizationGroups = item.customizations ?? [];
  const pickerState = derivePickerState({
    groups: customizationGroups,
    selected: selectedCustomizations,
  });

  // Update price when portion changes
  useEffect(() => {
    if (item.portionOptions?.halfPortionEnabled && portionSize === 'half') {
      const basePrice = Math.round(item.displayPrice * 0.5);
      const surcharge = item.portionOptions?.halfPortionSurcharge || 0;
      setAdjustedPrice(basePrice + surcharge);
    } else if (
      item.portionOptions?.quarterPortionEnabled &&
      portionSize === 'quarter'
    ) {
      const basePrice = Math.round(item.displayPrice * 0.25);
      const surcharge = item.portionOptions?.quarterPortionSurcharge || 0;
      setAdjustedPrice(basePrice + surcharge);
    } else {
      setAdjustedPrice(item.displayPrice);
    }
  }, [portionSize, item.displayPrice, item.portionOptions]);

  const isOutOfStock = item.stockStatus === 'out-of-stock';
  const isLowStock = item.stockStatus === 'low-stock';

  // Calculate max quantity based on portion size
  const getMaxQuantity = () => {
    if (!item.currentStock) return 99;

    let portionMultiplier = 1.0;
    if (portionSize === 'half') {
      portionMultiplier = 0.5;
    } else if (portionSize === 'quarter') {
      portionMultiplier = 0.25;
    }

    // Available portions = stock / portion multiplier
    // Example: 2 stock / 0.25 = 8 quarter portions
    const maxPortions = Math.floor(item.currentStock / portionMultiplier);
    return Math.min(maxPortions, 99);
  };

  const maxQuantity = getMaxQuantity();

  function formatPrice(price: number): string {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
    }).format(price);
  }

  function handleQuantityChange(delta: number) {
    const newQuantity = quantity + delta;
    const max = getMaxQuantity();
    if (newQuantity >= 1 && newQuantity <= max) {
      setQuantity(newQuantity);
    }
  }

  // Reset quantity when portion size changes if it exceeds new max
  useEffect(() => {
    const max = getMaxQuantity();
    if (quantity > max) {
      setQuantity(Math.max(1, max));
    }
  }, [portionSize, item.currentStock]);

  async function handleAddToCart() {
    setIsAdding(true);

    try {
      // Validate item availability with portion size
      const validation = await validateCartItem(
        item._id,
        quantity,
        portionSize
      );

      if (!validation.success) {
        toast({
          title: 'Cannot Add to Cart',
          description: validation.message,
          variant: 'destructive',
        });
        setIsAdding(false);
        return;
      }

      // Add to cart with portion size and selected customizations (REQ-031)
      addItem({
        id: item._id,
        name: item.name,
        price: adjustedPrice,
        quantity,
        portionSize,
        portionMultiplier:
          portionSize === 'half' ? 0.5 : portionSize === 'quarter' ? 0.25 : 1.0,
        image: item.images?.[0],
        category: item.category,
        specialInstructions: specialInstructions || undefined,
        preparationTime: item.preparationTime,
        customizations:
          selectedCustomizations.length > 0
            ? selectedCustomizations
            : undefined,
      });

      const portionText =
        portionSize === 'half'
          ? ' (Half Portion)'
          : portionSize === 'quarter'
            ? ' (Quarter Portion)'
            : '';
      toast({
        title: 'Added to Cart',
        description: `${quantity}x ${item.name}${portionText} added to your cart`,
        duration: 2000,
      });

      // Open cart sidebar
      openCart();

      // Close modal and reset
      onOpenChange(false);
      setQuantity(1);
      setSpecialInstructions('');
      setSelectedCustomizations([]);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to add item to cart. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsAdding(false);
    }
  }

  function handleClose() {
    onOpenChange(false);
    setQuantity(1);
    setPortionSize('full');
    setSpecialInstructions('');
    setSelectedCustomizations([]);
  }

  // REQ-031: line total = (adjustedBase + Σ surcharge × portionMultiplier) × qty.
  // Uses the cart-line-math helper so cart Order Summary and admin/POS surfaces
  // display the same number.
  const portionMultiplier =
    portionSize === 'half' ? 0.5 : portionSize === 'quarter' ? 0.25 : 1.0;
  const surchargeTotal = selectedCustomizations.reduce(
    (s, c) => s + c.price,
    0
  );
  const totalPrice = computeLineTotal({
    basePrice: adjustedPrice + surchargeTotal * portionMultiplier,
    quantity,
    portionMultiplier: 1, // adjustedPrice already includes the portion multiplier baked in
  });

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-2xl">
        {/* REQ-147: the body scrolls; the total and Add to Cart stay in view. */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{item.name}</DialogTitle>
            <DialogDescription>
              {categoryLabel ?? formatCategoryLabel(item.category)}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            {/* Image Gallery */}
            {item.images && item.images.length > 0 && (
              <div className="relative aspect-video overflow-hidden rounded-lg">
                <Image
                  src={item.images[0]}
                  alt={item.name}
                  fill
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover"
                  priority
                />
              </div>
            )}

            {/* Stock Status */}
            {(isOutOfStock || isLowStock) && (
              <div
                className={`flex items-center gap-2 rounded-lg border p-3 ${
                  isOutOfStock
                    ? 'border-destructive/50 bg-destructive/10 text-destructive'
                    : 'border-yellow-500/50 bg-yellow-50 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-100'
                }`}
              >
                <AlertCircle className="h-5 w-5" />
                <span className="text-sm font-medium">
                  {isOutOfStock
                    ? 'Out of Stock'
                    : `Low Stock - Only ${maxQuantity} ${portionSize === 'full' ? 'available' : `${portionSize} portions available`}`}
                </span>
              </div>
            )}

            {/* Description */}
            <div>
              <h3 className="mb-2 font-semibold">Description</h3>
              <p className="text-sm text-muted-foreground">
                {item.description}
              </p>
            </div>

            {/* Nutritional Info */}
            {item.nutritionalInfo && (
              <>
                <Separator />
                <div>
                  <h3 className="mb-3 font-semibold">
                    Nutritional Information
                  </h3>
                  <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                    {item.nutritionalInfo.calories && (
                      <div>
                        <p className="text-muted-foreground">Calories</p>
                        <p className="font-medium">
                          {item.nutritionalInfo.calories} kcal
                        </p>
                      </div>
                    )}
                    {item.nutritionalInfo.protein && (
                      <div>
                        <p className="text-muted-foreground">Protein</p>
                        <p className="font-medium">
                          {item.nutritionalInfo.protein}g
                        </p>
                      </div>
                    )}
                    {item.nutritionalInfo.carbs && (
                      <div>
                        <p className="text-muted-foreground">Carbs</p>
                        <p className="font-medium">
                          {item.nutritionalInfo.carbs}g
                        </p>
                      </div>
                    )}
                    {item.nutritionalInfo.fat && (
                      <div>
                        <p className="text-muted-foreground">Fat</p>
                        <p className="font-medium">
                          {item.nutritionalInfo.fat}g
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Allergens */}
            {item.allergens && item.allergens.length > 0 && (
              <>
                <Separator />
                <div>
                  <h3 className="mb-2 font-semibold">Allergen Information</h3>
                  <div className="flex flex-wrap gap-2">
                    {item.allergens.map((allergen) => (
                      <Badge key={allergen} variant="destructive">
                        {allergen}
                      </Badge>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Preparation Time */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span>Preparation time: {item.preparationTime} minutes</span>
            </div>

            <Separator />

            {/* REQ-075 — `mainCategory === 'food'` gate dropped; the
              item's stored portion flags are authoritative now that
              portion enablement is controlled per-main via the registry
              `portionsEnabled` flag at create/edit time. */}
            {(item.portionOptions?.halfPortionEnabled ||
              item.portionOptions?.quarterPortionEnabled) && (
              <div>
                <Label className="mb-3 block font-semibold">Portion Size</Label>
                <RadioGroup
                  value={portionSize}
                  onValueChange={(value) =>
                    setPortionSize(value as 'full' | 'half' | 'quarter')
                  }
                >
                  <div className="flex items-center space-x-2 rounded-lg border p-3 hover:bg-accent">
                    <RadioGroupItem value="full" id="full" />
                    <Label
                      htmlFor="full"
                      className="flex-1 cursor-pointer font-normal"
                    >
                      <div className="flex items-center justify-between">
                        <span>Full Portion</span>
                        <span className="font-semibold">
                          {formatPrice(item.displayPrice)}
                        </span>
                      </div>
                    </Label>
                  </div>
                  {item.portionOptions?.halfPortionEnabled && (
                    <div className="flex items-center space-x-2 rounded-lg border p-3 hover:bg-accent">
                      <RadioGroupItem value="half" id="half" />
                      <Label
                        htmlFor="half"
                        className="flex-1 cursor-pointer font-normal"
                      >
                        <div className="flex items-center justify-between">
                          <span>Half Portion (50%)</span>
                          <span className="font-semibold">
                            {formatPrice(
                              Math.round(item.displayPrice * 0.5) +
                                (item.portionOptions?.halfPortionSurcharge || 0)
                            )}
                          </span>
                        </div>
                      </Label>
                    </div>
                  )}
                  {item.portionOptions?.quarterPortionEnabled && (
                    <div className="flex items-center space-x-2 rounded-lg border p-3 hover:bg-accent">
                      <RadioGroupItem value="quarter" id="quarter" />
                      <Label
                        htmlFor="quarter"
                        className="flex-1 cursor-pointer font-normal"
                      >
                        <div className="flex items-center justify-between">
                          <span>Quarter Portion (25%)</span>
                          <span className="font-semibold">
                            {formatPrice(
                              Math.round(item.displayPrice * 0.25) +
                                (item.portionOptions?.quarterPortionSurcharge ||
                                  0)
                            )}
                          </span>
                        </div>
                      </Label>
                    </div>
                  )}
                </RadioGroup>
              </div>
            )}

            {/* REQ-031: Customization Picker — between Portion and Quantity */}
            {customizationGroups.length > 0 && (
              <>
                <Separator />
                <CustomizationPicker
                  groups={customizationGroups}
                  value={selectedCustomizations}
                  onChange={setSelectedCustomizations}
                  disabled={isOutOfStock}
                />
              </>
            )}

            {/* Quantity Selector */}
            <div>
              <Label htmlFor="quantity" className="mb-2 block">
                Quantity
              </Label>
              <div className="flex items-center gap-4">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handleQuantityChange(-1)}
                  disabled={quantity <= 1}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-12 text-center text-lg font-semibold">
                  {quantity}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handleQuantityChange(1)}
                  disabled={quantity >= maxQuantity}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Special Instructions */}
            <div>
              <Label htmlFor="instructions" className="mb-2 block">
                Special Instructions (Optional)
              </Label>
              <Textarea
                id="instructions"
                placeholder="Any dietary requirements or special requests..."
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                rows={3}
                maxLength={200}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {specialInstructions.length}/200 characters
              </p>
            </div>
          </div>
        </div>

        <DialogFooter className="flex-row items-center gap-2 border-t bg-background p-4 sm:p-6">
          <div className="flex flex-1 items-center justify-between sm:justify-start">
            <span className="text-sm text-muted-foreground">Total:</span>
            <span className="ml-2 text-xl font-bold sm:text-2xl">
              {formatPrice(totalPrice)}
            </span>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="hidden sm:inline-flex"
              onClick={handleClose}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddToCart}
              disabled={isOutOfStock || isAdding || !pickerState.isValid}
            >
              <Plus className="mr-2 h-4 w-4" />
              {isAdding ? 'Adding...' : 'Add to Cart'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
