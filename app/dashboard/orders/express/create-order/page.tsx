/**
 * @requirement REQ-009 - Express Create Order flow
 * @requirement REQ-081 - Main-category to sub-category cascade for express item selection
 * @requirement REQ-082 - Progressive category display with grouped items
 * @requirement REQ-084 - Extended with order type selector (dine-in, pickup, delivery, pay-now)
 * @requirement REQ-089 - Portion size selection, manual price override, special instructions, stock validation
 * @requirement REQ-146 - "Sit-in & Pay Now": paid dine-in order with a required free-text table
 */
'use client';

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import {
  expressSearchMenuAction,
  expressGetCategoriesAction,
  expressCreateOrderAction,
  expressListOpenTabsAction,
} from '@/app/actions/admin/express-actions';
import { CustomizationPickerDialog } from '@/components/features/menu/customization-picker-dialog';
import { PriceOverrideDialog } from '@/components/features/admin/price-override-dialog';
import { PortionPickerDialog } from '@/components/features/admin/portion-picker-dialog';
import { TipInputRow } from '@/components/features/orders/tip-input-row';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  CategoryCascadeFilter,
  type CategoryCascadeMainCategory,
} from '@/components/features/admin/category-cascade-filter';
import {
  summariseSelected,
  type SelectedCustomization,
} from '@/lib/customization-validation';
import type { ICustomization } from '@/interfaces/menu-item.interface';
import {
  ArrowLeft,
  Plus,
  Minus,
  ShoppingCart,
  Loader2,
  X,
  CreditCard,
  Banknote,
  Building2,
  Receipt,
  Utensils,
  Armchair,
  Bike,
  Clock,
  DollarSign,
  MessageSquare,
} from 'lucide-react';

interface MenuItem {
  _id: string;
  name: string;
  price: number;
  // REQ-102: server-resolved price staff should see/charge — falls back
  // to `price` for older payloads, but expressSearchMenuAction always
  // sends it now.
  displayPrice: number;
  category: string;
  mainCategory: string;
  description: string;
  isAvailable: boolean;
  /** Computed stock status from currentStock + minimumStock (see #98). */
  stockStatus: 'in-stock' | 'low-stock' | 'out-of-stock';
  /** Live current stock from the paired Inventory row. */
  currentStock?: number;
  portionOptions?: {
    halfPortionEnabled?: boolean;
    halfPortionSurcharge?: number;
    quarterPortionEnabled?: boolean;
    quarterPortionSurcharge?: number;
  };
  allowManualPriceOverride?: boolean;
  customizations?: ICustomization[];
}

interface CartItem {
  cartLineId: string; // local id so two same-menu-item lines with different customizations don't collide
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  portionSize: 'full' | 'half' | 'quarter';
  portionMultiplier: number;
  customizations?: SelectedCustomization[];
  specialInstructions?: string;
  priceOverridden?: boolean;
  originalPrice?: number;
  priceOverrideReason?: string;
  allowManualPriceOverride?: boolean;
}

interface OpenTab {
  _id: string;
  tabNumber: string;
  tableNumber: string;
  customerName?: string;
  total: number;
}

function ExpressCreateOrderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const preselectedTabId = searchParams.get('tabId');
  const preselectedTable = searchParams.get('tableNumber');

  const [step, setStep] = useState<'menu' | 'checkout'>('menu');
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [mainCategories, setMainCategories] = useState<
    CategoryCascadeMainCategory[]
  >([]);
  const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMainCategory, setSelectedMainCategory] = useState<
    string | null
  >(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  // REQ-031: when a clicked menu item has customization groups, open the
  // picker dialog before adding to cart.
  const [pickerItem, setPickerItem] = useState<MenuItem | null>(null);

  // Checkout state
  // REQ-084: order type selector replaces the old tab/pay-now toggle.
  const [orderType, setOrderType] = useState<
    'dine-in' | 'pickup' | 'delivery' | 'pay-now' | 'sit-in-pay-now'
  >(preselectedTabId ? 'dine-in' : 'pay-now');
  // REQ-146: required free-text table for "Sit-in & Pay Now" (UI-only mode;
  // the order is saved as a paid dine-in order).
  const [sitInTable, setSitInTable] = useState(preselectedTable || '');
  const [selectedTabId, setSelectedTabId] = useState(preselectedTabId || '');
  // REQ-084: customer info for pickup/delivery orders.
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  // REQ-084: pickup time for pickup orders.
  const [pickupTime, setPickupTime] = useState('');
  // REQ-084: delivery address for delivery orders.
  const [deliveryStreet, setDeliveryStreet] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryState, setDeliveryState] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<
    'cash' | 'transfer' | 'card'
  >('cash');
  const [paymentReference, setPaymentReference] = useState('');
  // REQ-035 — tip capture for the pay-now branch. tipPaymentMethod is
  // independent of paymentMethod so a customer can pay card and tip cash.
  const [tipAmount, setTipAmount] = useState(0);
  const [tipPaymentMethod, setTipPaymentMethod] = useState<
    'cash' | 'transfer' | 'card'
  >('cash');
  // Default tipPaymentMethod tracks paymentMethod until staff overrides
  // (overrideability is a UI-only convenience; the persisted value is
  // whatever ends in tipPaymentMethod state at submit time).
  const [tipMethodOverridden, setTipMethodOverridden] = useState(false);
  const effectiveTipMethod = tipMethodOverridden
    ? tipPaymentMethod
    : paymentMethod;
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadInitialData();
  }, []);

  async function loadInitialData() {
    setLoading(true);
    const [catResult, tabsResult] = await Promise.all([
      expressGetCategoriesAction(),
      expressListOpenTabsAction(),
    ]);

    if (catResult.success && catResult.data) {
      setMainCategories(catResult.data.mainCategories);
    }
    if (tabsResult.success && tabsResult.data) {
      setOpenTabs(tabsResult.data.tabs as unknown as OpenTab[]);
    }
    setLoading(false);
  }

  const searchMenu = useCallback(
    async (
      query: string,
      mainCategory: string | null,
      category: string | null
    ) => {
      if (!query && !mainCategory && !category) {
        const allResult = await expressSearchMenuAction({});
        if (allResult.success && allResult.data) {
          setMenuItems(allResult.data.items as unknown as MenuItem[]);
        }
        return;
      }

      const result = await expressSearchMenuAction({
        query: query || undefined,
        mainCategory: mainCategory || undefined,
        category: category || undefined,
      });
      if (result.success && result.data) {
        setMenuItems(result.data.items as unknown as MenuItem[]);
      }
    },
    []
  );

  useEffect(() => {
    const timeout = setTimeout(() => {
      searchMenu(searchQuery, selectedMainCategory, selectedCategory);
    }, 300);
    return () => clearTimeout(timeout);
  }, [searchQuery, selectedMainCategory, selectedCategory, searchMenu]);

  function customizationsKey(c?: SelectedCustomization[]): string {
    if (!c || c.length === 0) return '';
    return [...c]
      .sort((a, b) =>
        `${a.name}|${a.option}`.localeCompare(`${b.name}|${b.option}`)
      )
      .map((s) => `${s.name}:${s.option}:${s.price}`)
      .join(',');
  }

  // REQ-089: portion selector state for the item currently being added
  const [portionPickerItem, setPortionPickerItem] = useState<MenuItem | null>(
    null
  );
  // REQ-089: price override dialog state
  const [overrideCartLineId, setOverrideCartLineId] = useState<string | null>(
    null
  );

  function computePortionMultiplier(
    portionSize: 'full' | 'half' | 'quarter'
  ): number {
    if (portionSize === 'half') return 0.5;
    if (portionSize === 'quarter') return 0.25;
    return 1.0;
  }

  function computeAdjustedPrice(
    item: MenuItem,
    portionSize: 'full' | 'half' | 'quarter'
  ): number {
    // REQ-097: apply the percentage discount before adding the flat
    // surcharge — matching the menu editor's own preview calculation.
    if (portionSize === 'half' && item.portionOptions?.halfPortionEnabled) {
      return (
        Math.round(item.displayPrice * 0.5) +
        (item.portionOptions.halfPortionSurcharge ?? 0)
      );
    }
    if (
      portionSize === 'quarter' &&
      item.portionOptions?.quarterPortionEnabled
    ) {
      return (
        Math.round(item.displayPrice * 0.25) +
        (item.portionOptions.quarterPortionSurcharge ?? 0)
      );
    }
    return item.displayPrice;
  }

  function hasPortionOptions(item: MenuItem): boolean {
    return !!(
      item.portionOptions?.halfPortionEnabled ||
      item.portionOptions?.quarterPortionEnabled
    );
  }

  function addCartLine(
    item: MenuItem,
    customizations?: SelectedCustomization[],
    portionSize: 'full' | 'half' | 'quarter' = 'full'
  ) {
    const key = customizationsKey(customizations);
    const multiplier = computePortionMultiplier(portionSize);
    const adjustedPrice = computeAdjustedPrice(item, portionSize);
    setCart((prev) => {
      const existing = prev.find(
        (c) =>
          c.menuItemId === item._id &&
          c.portionSize === portionSize &&
          customizationsKey(c.customizations) === key
      );
      if (existing) {
        return prev.map((c) =>
          c.cartLineId === existing.cartLineId
            ? { ...c, quantity: c.quantity + 1 }
            : c
        );
      }
      return [
        ...prev,
        {
          cartLineId: `${item._id}-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 6)}`,
          menuItemId: item._id,
          name: item.name,
          price: adjustedPrice,
          quantity: 1,
          portionSize,
          portionMultiplier: multiplier,
          customizations,
          allowManualPriceOverride: item.allowManualPriceOverride,
        },
      ];
    });
  }

  function addToCart(item: MenuItem) {
    if (hasPortionOptions(item)) {
      setPortionPickerItem(item);
      return;
    }
    if (item.customizations && item.customizations.length > 0) {
      // REQ-031: open picker dialog before adding so the staff selects (group, option) pairs
      setPickerItem(item);
      return;
    }
    addCartLine(item);
  }

  function updateQuantity(cartLineId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) =>
          c.cartLineId === cartLineId
            ? { ...c, quantity: Math.max(0, c.quantity + delta) }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  }

  function removeFromCart(cartLineId: string) {
    setCart((prev) => prev.filter((c) => c.cartLineId !== cartLineId));
  }

  // REQ-089: per-line special instructions update
  function updateLineInstructions(cartLineId: string, instructions: string) {
    setCart((prev) =>
      prev.map((c) =>
        c.cartLineId === cartLineId
          ? { ...c, specialInstructions: instructions || undefined }
          : c
      )
    );
  }

  // REQ-089: price override for a cart line
  function handlePriceOverride(
    cartLineId: string,
    newPrice: number,
    reason?: string
  ) {
    setCart((prev) =>
      prev.map((c) => {
        if (c.cartLineId !== cartLineId) return c;
        if (!c.originalPrice) {
          return {
            ...c,
            originalPrice: c.price,
            price: newPrice,
            priceOverridden: true,
            priceOverrideReason: reason,
          };
        }
        return {
          ...c,
          price: newPrice,
          priceOverridden: true,
          priceOverrideReason: reason,
        };
      })
    );
  }

  // REQ-089: reset price override for a cart line
  function handleResetPrice(cartLineId: string) {
    setCart((prev) =>
      prev.map((c) => {
        if (c.cartLineId !== cartLineId) return c;
        if (!c.originalPrice) return c;
        return {
          ...c,
          price: c.originalPrice,
          originalPrice: undefined,
          priceOverridden: false,
          priceOverrideReason: undefined,
        };
      })
    );
  }

  // REQ-089: per-line total includes portion multiplier and price override.
  // Surcharges scale with portionMultiplier (same as customer flow).
  const cartTotal = cart.reduce((sum, item) => {
    const surcharge = (item.customizations ?? []).reduce(
      (s, c) => s + (typeof c.price === 'number' ? c.price : 0),
      0
    );
    const basePrice = item.price;
    return (
      sum +
      (basePrice + surcharge * (item.portionMultiplier ?? 1)) * item.quantity
    );
  }, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  function getCartQuantity(menuItemId: string): number {
    // Sum across lines with the same menuItemId (different customizations split into separate lines)
    return cart
      .filter((c) => c.menuItemId === menuItemId)
      .reduce((sum, c) => sum + c.quantity, 0);
  }

  const groupedMenuItems = useMemo(() => {
    const groups: Record<string, Record<string, MenuItem[]>> = {};
    for (const item of menuItems) {
      const main = item.mainCategory;
      const sub = item.category;
      if (!groups[main]) groups[main] = {};
      if (!groups[main][sub]) groups[main][sub] = [];
      groups[main][sub].push(item);
    }
    return groups;
  }, [menuItems]);

  const mainCategoryLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const cat of mainCategories) {
      map[cat.slug] = cat.label;
    }
    return map;
  }, [mainCategories]);

  function formatLabel(slug: string) {
    return slug
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  function hasRequiredFields(): boolean {
    if (orderType === 'delivery') {
      return !!(
        deliveryStreet &&
        deliveryCity &&
        deliveryState &&
        customerName &&
        customerPhone
      );
    }
    if (orderType === 'pickup') {
      return !!(pickupTime && customerName && customerPhone);
    }
    if (orderType === 'sit-in-pay-now') {
      return sitInTable.trim().length > 0;
    }
    return true;
  }

  async function handleSubmit() {
    if (cart.length === 0) return;

    if (!hasRequiredFields()) {
      toast({
        title: 'Missing required fields',
        description:
          'Please fill in all required fields before creating the order.',
        variant: 'destructive',
      });
      return;
    }

    setSubmitting(true);
    const result = await expressCreateOrderAction({
      // REQ-031: forward customizations per cart line. cartLineId is local UI
      // state, not part of the action contract.
      items: cart.map((c) => ({
        menuItemId: c.menuItemId,
        name: c.name,
        price: c.price,
        quantity: c.quantity,
        portionSize: c.portionSize,
        customizations: c.customizations,
        specialInstructions: c.specialInstructions,
        priceOverridden: c.priceOverridden || false,
        originalPrice: c.originalPrice,
        priceOverrideReason: c.priceOverrideReason,
      })),
      // REQ-146: "Sit-in & Pay Now" is saved as a dine-in order with a table
      // and no tab; every other mode sends exactly what it always did.
      orderType: orderType === 'sit-in-pay-now' ? 'dine-in' : orderType,
      sitInPayNow: orderType === 'sit-in-pay-now' ? true : undefined,
      tabId: orderType === 'dine-in' ? selectedTabId : undefined,
      tableNumber:
        orderType === 'sit-in-pay-now'
          ? sitInTable.trim()
          : preselectedTable || undefined,
      paymentMethod:
        orderType !== 'dine-in' || !selectedTabId ? paymentMethod : undefined,
      paymentReference: paymentReference || undefined,
      customerName: customerName || undefined,
      customerPhone: customerPhone || undefined,
      customerEmail: customerEmail || undefined,
      deliveryInfo:
        orderType === 'delivery'
          ? {
              street: deliveryStreet,
              city: deliveryCity,
              state: deliveryState,
              country: 'Nigeria',
              instructions: deliveryInstructions || undefined,
            }
          : undefined,
      pickupTime: orderType === 'pickup' ? pickupTime : undefined,
      // REQ-035 — only forward tip on pay-now; tab orders don't pay yet.
      tipAmount: tipAmount > 0 ? tipAmount : undefined,
      tipPaymentMethod: tipAmount > 0 ? effectiveTipMethod : undefined,
    });

    if (result.success) {
      toast({
        title:
          orderType === 'dine-in' && selectedTabId
            ? 'Order Added to Tab'
            : 'Order Created',
        description: result.message,
      });
      router.push('/dashboard/orders');
    } else {
      toast({
        title: 'Error',
        description: result.error,
        variant: 'destructive',
      });
    }
    setSubmitting(false);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() =>
            step === 'checkout'
              ? setStep('menu')
              : router.push('/dashboard/orders')
          }
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">Express: Create Order</h1>
          <p className="text-muted-foreground">
            {step === 'menu'
              ? 'Select menu items by main category'
              : 'Complete order'}
            {preselectedTabId && ' - Adding to tab'}
          </p>
        </div>
        {step === 'menu' && cartCount > 0 && (
          <Button size="lg" onClick={() => setStep('checkout')}>
            <ShoppingCart className="h-4 w-4 mr-2" />
            Checkout ({cartCount})
            <span className="ml-2 font-bold">
              ₦{cartTotal.toLocaleString()}
            </span>
          </Button>
        )}
      </div>

      {/* Menu Selection Step */}
      {step === 'menu' && (
        <>
          <CategoryCascadeFilter
            mainCategories={mainCategories}
            selectedMainCategory={selectedMainCategory}
            selectedSubCategory={selectedCategory}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            selectedItemsSearchPlaceholder="Search menu items..."
            onMainCategoryChange={(mainCategory) => {
              setSelectedMainCategory(mainCategory);
              setSelectedCategory(null);
            }}
            onSubCategoryChange={(category) => {
              setSelectedCategory(category);
            }}
          />

          {/* Menu Grid */}
          {menuItems.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              {searchQuery
                ? 'No matching menu items were found.'
                : 'No available menu items were found.'}
            </p>
          ) : selectedCategory ? (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {menuItems.map((item) => {
                const qty = getCartQuantity(item._id);
                const stock = item.currentStock;
                const isOutOfStock = item.stockStatus === 'out-of-stock';
                const isLowStock = item.stockStatus === 'low-stock';
                return (
                  <Card
                    key={item._id}
                    aria-disabled={isOutOfStock}
                    className={`transition-all ${
                      isOutOfStock
                        ? 'opacity-60 cursor-not-allowed'
                        : `cursor-pointer ${
                            qty > 0
                              ? 'ring-2 ring-primary'
                              : 'hover:bg-accent/50'
                          }`
                    }`}
                    onClick={() => {
                      if (isOutOfStock) return;
                      addToCart(item);
                    }}
                  >
                    <CardContent className="p-4">
                      <div className="flex justify-between items-start">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{item.name}</p>
                          <p className="text-sm text-muted-foreground">
                            {item.category}
                          </p>
                          <p className="font-bold mt-1">
                            ₦{item.displayPrice.toLocaleString()}
                          </p>
                          {(isOutOfStock || isLowStock) && (
                            <p
                              className={`text-xs mt-1 font-medium ${
                                isOutOfStock
                                  ? 'text-destructive'
                                  : 'text-amber-700'
                              }`}
                            >
                              {isOutOfStock
                                ? 'Out of Stock'
                                : `Low Stock${typeof stock === 'number' ? ` - ${stock} left` : ''}`}
                            </p>
                          )}
                        </div>
                        {qty > 0 && (
                          <div
                            className="ml-2 flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="w-6 text-center text-sm font-bold">
                              {qty}
                            </span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="space-y-6">
              {Object.entries(groupedMenuItems).map(([mainSlug, subGroups]) => (
                <div key={mainSlug} className="space-y-3">
                  <h3 className="text-sm font-semibold text-foreground">
                    {mainCategoryLabels[mainSlug] ?? formatLabel(mainSlug)}
                  </h3>
                  {Object.entries(subGroups).map(([subSlug, items]) => (
                    <div key={subSlug} className="space-y-2">
                      {!selectedMainCategory && (
                        <p className="text-xs font-medium text-muted-foreground">
                          {formatLabel(subSlug)}
                        </p>
                      )}
                      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                        {items.map((item) => {
                          const qty = getCartQuantity(item._id);
                          const stock = item.currentStock;
                          const isOutOfStock =
                            item.stockStatus === 'out-of-stock';
                          const isLowStock = item.stockStatus === 'low-stock';
                          return (
                            <Card
                              key={item._id}
                              aria-disabled={isOutOfStock}
                              className={`transition-all ${
                                isOutOfStock
                                  ? 'opacity-60 cursor-not-allowed'
                                  : `cursor-pointer ${
                                      qty > 0
                                        ? 'ring-2 ring-primary'
                                        : 'hover:bg-accent/50'
                                    }`
                              }`}
                              onClick={() => {
                                if (isOutOfStock) return;
                                addToCart(item);
                              }}
                            >
                              <CardContent className="p-4">
                                <div className="flex justify-between items-start">
                                  <div className="flex-1 min-w-0">
                                    <p className="font-medium truncate">
                                      {item.name}
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                      {item.category}
                                    </p>
                                    <p className="font-bold mt-1">
                                      ₦{item.displayPrice.toLocaleString()}
                                    </p>
                                    {(isOutOfStock || isLowStock) && (
                                      <p
                                        className={`text-xs mt-1 font-medium ${
                                          isOutOfStock
                                            ? 'text-destructive'
                                            : 'text-amber-700'
                                        }`}
                                      >
                                        {isOutOfStock
                                          ? 'Out of Stock'
                                          : `Low Stock${typeof stock === 'number' ? ` - ${stock} left` : ''}`}
                                      </p>
                                    )}
                                  </div>
                                  {qty > 0 && (
                                    <div
                                      className="ml-2 flex items-center gap-1"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <span className="w-6 text-center text-sm font-bold">
                                        {qty}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </CardContent>
                            </Card>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Checkout Step */}
      {step === 'checkout' && (
        <div className="space-y-6">
          {/* Cart Summary */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {cart.map((item) => {
                const surcharge = (item.customizations ?? []).reduce(
                  (s, c) => s + (typeof c.price === 'number' ? c.price : 0),
                  0
                );
                const lineTotal =
                  (item.price + surcharge * (item.portionMultiplier ?? 1)) *
                  item.quantity;
                const portionLabel =
                  item.portionSize === 'half'
                    ? '1/2'
                    : item.portionSize === 'quarter'
                      ? '1/4'
                      : null;
                const canOverride = item.allowManualPriceOverride;
                return (
                  <div
                    key={item.cartLineId}
                    className="space-y-2 rounded-lg border p-3"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => removeFromCart(item.cartLineId)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span>{item.name}</span>
                            {portionLabel && (
                              <Badge variant="secondary" className="text-xs">
                                {portionLabel}
                              </Badge>
                            )}
                            <span className="text-muted-foreground">
                              x{item.quantity}
                            </span>
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-6 w-6"
                              onClick={() =>
                                updateQuantity(item.cartLineId, -1)
                              }
                            >
                              <Minus className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-6 w-6"
                              onClick={() => updateQuantity(item.cartLineId, 1)}
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                          {item.customizations &&
                            item.customizations.length > 0 && (
                              <p className="text-xs text-muted-foreground">
                                {summariseSelected(item.customizations)}
                              </p>
                            )}
                          {item.priceOverridden && (
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className="text-xs border-orange-600 text-orange-600"
                              >
                                <DollarSign className="h-3 w-3 mr-1" />
                                Price Overridden
                              </Badge>
                              {item.originalPrice && (
                                <span className="text-xs text-muted-foreground line-through">
                                  ₦{item.originalPrice.toLocaleString()}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="font-medium">
                        ₦{lineTotal.toLocaleString()}
                      </span>
                    </div>
                    {/* REQ-089: Price override + special instructions */}
                    <div className="flex flex-col gap-2 pl-9">
                      {canOverride && (
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setOverrideCartLineId(item.cartLineId)
                            }
                            className="flex-1"
                          >
                            <DollarSign className="h-4 w-4 mr-1" />
                            {item.priceOverridden
                              ? 'Edit Price'
                              : 'Override Price'}
                          </Button>
                          {item.priceOverridden && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleResetPrice(item.cartLineId)}
                            >
                              Reset
                            </Button>
                          )}
                        </div>
                      )}
                      <details className="group">
                        <summary className="cursor-pointer text-xs text-muted-foreground flex items-center gap-1">
                          <MessageSquare className="h-3 w-3" />
                          {item.specialInstructions ? 'Edit' : 'Add'} Special
                          Instructions
                        </summary>
                        <Textarea
                          placeholder="Dietary requirements or special requests..."
                          value={item.specialInstructions || ''}
                          onChange={(e) =>
                            updateLineInstructions(
                              item.cartLineId,
                              e.target.value
                            )
                          }
                          rows={2}
                          maxLength={200}
                          className="mt-1 text-sm"
                        />
                      </details>
                    </div>
                  </div>
                );
              })}
              <Separator />
              <div className="flex justify-between font-bold text-lg">
                <span>Total</span>
                <span>₦{cartTotal.toLocaleString()}</span>
              </div>
            </CardContent>
          </Card>

          {/* REQ-084: Order Type Selector */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Order Type</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <Button
                  variant={orderType === 'dine-in' ? 'default' : 'outline'}
                  className="h-16 flex-col gap-1"
                  onClick={() => setOrderType('dine-in')}
                >
                  <Utensils className="h-5 w-5" />
                  Dine-in
                </Button>
                <Button
                  variant={orderType === 'pickup' ? 'default' : 'outline'}
                  className="h-16 flex-col gap-1"
                  onClick={() => setOrderType('pickup')}
                >
                  <Clock className="h-5 w-5" />
                  Pickup
                </Button>
                <Button
                  variant={orderType === 'delivery' ? 'default' : 'outline'}
                  className="h-16 flex-col gap-1"
                  onClick={() => setOrderType('delivery')}
                >
                  <Bike className="h-5 w-5" />
                  Delivery
                </Button>
                <Button
                  variant={orderType === 'pay-now' ? 'default' : 'outline'}
                  className="h-16 flex-col gap-1"
                  onClick={() => setOrderType('pay-now')}
                >
                  <CreditCard className="h-5 w-5" />
                  Pay Now
                </Button>
                <Button
                  variant={
                    orderType === 'sit-in-pay-now' ? 'default' : 'outline'
                  }
                  className="h-16 flex-col gap-1"
                  data-testid="order-type-sit-in-pay-now"
                  onClick={() => setOrderType('sit-in-pay-now')}
                >
                  <Armchair className="h-5 w-5" />
                  Sit-in &amp; Pay Now
                </Button>
              </div>

              {/* REQ-146: sit-in pay-now needs a table (free text) */}
              {orderType === 'sit-in-pay-now' && (
                <div className="space-y-2">
                  <Label htmlFor="sitInTable">Table / seat *</Label>
                  <Input
                    id="sitInTable"
                    data-testid="sit-in-table-input"
                    maxLength={40}
                    placeholder="e.g. 12, A4, Patio 3, Bar"
                    value={sitInTable}
                    onChange={(e) => setSitInTable(e.target.value)}
                  />
                </div>
              )}

              {/* Dine-in: tab selection */}
              {orderType === 'dine-in' && (
                <div className="space-y-2">
                  <Label>Select Tab</Label>
                  {openTabs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No open tabs available. Order will be created without a
                      tab.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {openTabs.map((tab) => (
                        <div
                          key={tab._id}
                          className={`p-3 rounded-lg border cursor-pointer transition-all ${
                            selectedTabId === tab._id
                              ? 'ring-2 ring-primary bg-primary/5'
                              : 'hover:bg-accent/50'
                          }`}
                          onClick={() => setSelectedTabId(tab._id)}
                        >
                          <div className="flex justify-between">
                            <span className="font-medium">
                              Table {tab.tableNumber}
                            </span>
                            <span className="text-sm">
                              ₦{tab.total.toLocaleString()}
                            </span>
                          </div>
                          {tab.customerName && (
                            <p className="text-sm text-muted-foreground">
                              {tab.customerName}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Pickup: pickup time */}
              {orderType === 'pickup' && (
                <div className="space-y-2">
                  <Label htmlFor="pickupTime">Pickup Time</Label>
                  <Input
                    id="pickupTime"
                    type="datetime-local"
                    value={pickupTime}
                    onChange={(e) => setPickupTime(e.target.value)}
                  />
                </div>
              )}

              {/* Delivery: address fields */}
              {orderType === 'delivery' && (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor="deliveryStreet">Street Address</Label>
                    <Input
                      id="deliveryStreet"
                      placeholder="Street address"
                      value={deliveryStreet}
                      onChange={(e) => setDeliveryStreet(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label htmlFor="deliveryCity">City</Label>
                      <Input
                        id="deliveryCity"
                        placeholder="City"
                        value={deliveryCity}
                        onChange={(e) => setDeliveryCity(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="deliveryState">State</Label>
                      <Input
                        id="deliveryState"
                        placeholder="State"
                        value={deliveryState}
                        onChange={(e) => setDeliveryState(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="deliveryInstructions">
                      Delivery Instructions (optional)
                    </Label>
                    <Input
                      id="deliveryInstructions"
                      placeholder="Landmark, gate instructions, etc."
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {/* Customer info for pickup/delivery */}
              {(orderType === 'pickup' || orderType === 'delivery') && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label htmlFor="customerName">Customer Name</Label>
                      <Input
                        id="customerName"
                        placeholder="Full name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="customerPhone">Phone</Label>
                      <Input
                        id="customerPhone"
                        placeholder="Phone number"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="customerEmail">Email (optional)</Label>
                    <Input
                      id="customerEmail"
                      type="email"
                      placeholder="Email address"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {/* Payment for non-tab orders */}
              {!(orderType === 'dine-in' && selectedTabId) && (
                <div className="space-y-4">
                  <Label>Payment Method</Label>
                  <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-3">
                    <Button
                      variant={paymentMethod === 'cash' ? 'default' : 'outline'}
                      className="h-14 flex-col gap-1"
                      onClick={() => setPaymentMethod('cash')}
                    >
                      <Banknote className="h-4 w-4" />
                      Cash
                    </Button>
                    <Button
                      variant={paymentMethod === 'card' ? 'default' : 'outline'}
                      className="h-14 flex-col gap-1"
                      onClick={() => setPaymentMethod('card')}
                    >
                      <CreditCard className="h-4 w-4" />
                      POS
                    </Button>
                    <Button
                      variant={
                        paymentMethod === 'transfer' ? 'default' : 'outline'
                      }
                      className="h-14 flex-col gap-1"
                      onClick={() => setPaymentMethod('transfer')}
                    >
                      <Building2 className="h-4 w-4" />
                      Transfer
                    </Button>
                  </div>
                  {paymentMethod !== 'cash' && (
                    <div className="space-y-2">
                      <Label htmlFor="paymentRef">Reference (optional)</Label>
                      <Input
                        id="paymentRef"
                        placeholder="Transaction reference"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                      />
                    </div>
                  )}
                  {/* REQ-035 — tip capture */}
                  <TipInputRow
                    tipAmount={tipAmount}
                    onTipAmountChange={setTipAmount}
                    tipPaymentMethod={effectiveTipMethod}
                    onTipPaymentMethodChange={(m) => {
                      setTipPaymentMethod(m);
                      setTipMethodOverridden(true);
                    }}
                    disabled={submitting}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Submit */}
          <Button
            className="w-full"
            size="lg"
            onClick={handleSubmit}
            disabled={
              submitting ||
              cart.length === 0 ||
              (orderType === 'dine-in' &&
                !selectedTabId &&
                openTabs.length > 0) ||
              (orderType === 'delivery' &&
                (!deliveryStreet || !deliveryCity || !deliveryState)) ||
              (orderType === 'pickup' && !pickupTime) ||
              (orderType === 'sit-in-pay-now' && !sitInTable.trim()) ||
              ((orderType === 'pickup' || orderType === 'delivery') &&
                (!customerName || !customerPhone))
            }
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : orderType === 'dine-in' && selectedTabId ? (
              <Receipt className="h-4 w-4 mr-2" />
            ) : (
              <CreditCard className="h-4 w-4 mr-2" />
            )}
            {orderType === 'dine-in' && selectedTabId
              ? 'Add Order to Tab'
              : `Create Order · ₦${cartTotal.toLocaleString()}`}
          </Button>
        </div>
      )}

      {/* REQ-031: customization picker dialog opens when adding a menu item with groups */}
      {pickerItem && (
        <CustomizationPickerDialog
          open={!!pickerItem}
          onOpenChange={(open) => !open && setPickerItem(null)}
          itemName={pickerItem.name}
          groups={pickerItem.customizations ?? []}
          onConfirm={(selected) => {
            addCartLine(pickerItem, selected);
            setPickerItem(null);
          }}
          confirmLabel="Add to Order"
        />
      )}

      {/* REQ-089: portion size picker dialog */}
      {portionPickerItem && (
        <PortionPickerDialog
          open={!!portionPickerItem}
          onOpenChange={(open) => !open && setPortionPickerItem(null)}
          itemName={portionPickerItem.name}
          basePrice={portionPickerItem.displayPrice}
          portionOptions={portionPickerItem.portionOptions}
          onConfirm={(portionSize) => {
            addCartLine(portionPickerItem, undefined, portionSize);
            setPortionPickerItem(null);
          }}
        />
      )}

      {/* REQ-089: price override dialog */}
      {overrideCartLineId && (
        <PriceOverrideDialog
          open={!!overrideCartLineId}
          onOpenChange={(open) => !open && setOverrideCartLineId(null)}
          itemName={
            cart.find((c) => c.cartLineId === overrideCartLineId)?.name || ''
          }
          originalPrice={
            cart.find((c) => c.cartLineId === overrideCartLineId)
              ?.originalPrice ||
            cart.find((c) => c.cartLineId === overrideCartLineId)?.price ||
            0
          }
          currentPrice={
            cart.find((c) => c.cartLineId === overrideCartLineId)?.price || 0
          }
          onConfirm={(newPrice, reason) => {
            handlePriceOverride(overrideCartLineId, newPrice, reason);
            setOverrideCartLineId(null);
          }}
        />
      )}
    </div>
  );
}

export default function ExpressCreateOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      }
    >
      <ExpressCreateOrderContent />
    </Suspense>
  );
}
