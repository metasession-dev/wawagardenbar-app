'use client';

import { useState, useEffect } from 'react';
import { useCartStore } from '@/stores/cart-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { freeDeliveryMessage } from '@/lib/free-delivery-message';
import { Badge } from '@/components/ui/badge';
import { RewardsSection } from './rewards-section';
import { calculateCartTotals } from '@/app/actions/cart/cart-actions';
import { computeCartItemTotal } from '@/lib/cart-store-helpers';
import { summariseSelected } from '@/lib/customization-validation';

interface OrderSummaryProps {
  orderType: 'dine-in' | 'pickup' | 'delivery' | 'pay-now';
  onRewardApplied?: (rewardId: string, discount: number) => void;
  onPointsApplied?: (points: number, discount: number) => void;
  // REQ-036 — display the running tip line. Threaded from the checkout form.
  // REQ-121: customers no longer choose a tip payment method.
  tipAmount?: number;
}

export function OrderSummary({
  orderType,
  onRewardApplied,
  onPointsApplied,
  tipAmount = 0,
}: OrderSummaryProps) {
  const { items, getTotalPrice, getTotalItems } = useCartStore();
  const [appliedReward, setAppliedReward] = useState<
    { id: string; discount: number } | undefined
  >();
  const [appliedPoints, setAppliedPoints] = useState<
    { points: number; discount: number } | undefined
  >();
  const [fees, setFees] = useState<{
    serviceFee: number;
    deliveryFee: number;
    tax: number;
  }>({
    serviceFee: 0,
    deliveryFee: 0,
    tax: 0,
  });
  const [serviceFeePercentage, setServiceFeePercentage] = useState(0);
  // #1052: the free-delivery threshold comes from settings, not a fixed number.
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState<
    number | null
  >(null);
  // #976 review: the fee charged above the threshold, which may not be 0.
  const [deliveryFeeReduced, setDeliveryFeeReduced] = useState<number | null>(
    null
  );

  const subtotal = getTotalPrice();
  const totalItems = getTotalItems();
  const tipForTotal = Math.max(0, tipAmount || 0);

  // Fetch accurate fees from settings
  useEffect(() => {
    async function fetchFees() {
      // Map 'pay-now' to 'dine-in' for fee calculation
      const feeOrderType = orderType === 'pay-now' ? 'dine-in' : orderType;
      const result = await calculateCartTotals(subtotal, feeOrderType);
      if (result.success && result.data) {
        setFees({
          serviceFee: result.data.serviceFee,
          deliveryFee: result.data.deliveryFee,
          tax: result.data.tax,
        });
        setFreeDeliveryThreshold(result.data.freeDeliveryThreshold);
        setDeliveryFeeReduced(result.data.deliveryFeeReduced);
        // Calculate percentage for display
        if (subtotal > 0 && result.data.serviceFee > 0) {
          setServiceFeePercentage((result.data.serviceFee / subtotal) * 100);
        }
      }
    }
    if (subtotal > 0) {
      fetchFees();
    }
  }, [subtotal, orderType]);

  const { serviceFee, deliveryFee, tax } = fees;
  const deliveryMessage = freeDeliveryMessage({
    orderType,
    subtotal,
    threshold: freeDeliveryThreshold,
    reducedFee: deliveryFeeReduced,
  });

  // Apply discounts
  const rewardDiscount = appliedReward?.discount || 0;
  const pointsDiscount = appliedPoints?.discount || 0;
  const totalDiscount = rewardDiscount + pointsDiscount;

  // REQ-036 — total includes the tip in the running summary so the
  // customer sees the all-in number before submitting.
  const total = Math.max(
    0,
    subtotal + deliveryFee + serviceFee + tax - totalDiscount + tipForTotal
  );

  function handleRewardApplied(rewardId: string, discount: number) {
    setAppliedReward({ id: rewardId, discount });
    if (onRewardApplied) {
      onRewardApplied(rewardId, discount);
    }
  }

  function handleRewardRemoved() {
    setAppliedReward(undefined);
  }

  function handlePointsApplied(points: number, discount: number) {
    setAppliedPoints({ points, discount });
    if (onPointsApplied) {
      onPointsApplied(points, discount);
    }
  }

  function handlePointsRemoved() {
    setAppliedPoints(undefined);
  }

  function formatPrice(price: number): string {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
    }).format(price);
  }

  return (
    <Card className="sticky top-4">
      <CardHeader>
        <CardTitle>Order Summary</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Items List */}
        <ScrollArea className="max-h-64">
          <div className="space-y-3">
            {items.map((item) => {
              // REQ-031: per-line total includes customization surcharges scaled
              // by portionMultiplier. Per-portion display includes surcharge too
              // so "1x ₦2,500" matches the line total.
              const lineTotal = computeCartItemTotal(item);
              const surcharge = (item.customizations ?? []).reduce(
                (s, c) => s + (typeof c.price === 'number' ? c.price : 0),
                0
              );
              const multiplier = item.portionMultiplier ?? 1;
              const perPortion = item.price + surcharge * multiplier;
              return (
                <div
                  key={item.cartItemId}
                  className="flex justify-between gap-2 text-sm"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{item.name}</p>
                      {item.portionSize === 'half' && (
                        <Badge variant="secondary" className="text-xs">
                          Half
                        </Badge>
                      )}
                      {item.portionSize === 'quarter' && (
                        <Badge variant="secondary" className="text-xs">
                          Quarter
                        </Badge>
                      )}
                      {item.priceOverridden && (
                        <Badge
                          variant="outline"
                          className="text-xs border-orange-600 text-orange-600"
                        >
                          Price Override
                        </Badge>
                      )}
                    </div>
                    {item.customizations && item.customizations.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {summariseSelected(item.customizations)}
                      </p>
                    )}
                    <p className="text-muted-foreground">
                      {item.quantity}x {formatPrice(perPortion)}
                      {item.priceOverridden && item.originalPrice && (
                        <span className="ml-2 line-through text-xs">
                          {formatPrice(item.originalPrice)}
                        </span>
                      )}
                    </p>
                    {item.specialInstructions && (
                      <p className="text-xs text-muted-foreground italic mt-1">
                        Note: {item.specialInstructions}
                      </p>
                    )}
                  </div>
                  <span className="font-medium">{formatPrice(lineTotal)}</span>
                </div>
              );
            })}
          </div>
        </ScrollArea>

        <Separator />

        {/* Pricing Breakdown */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Items ({totalItems})</span>
            <span>{formatPrice(subtotal)}</span>
          </div>

          {orderType === 'delivery' && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Delivery Fee</span>
              <span>{formatPrice(deliveryFee)}</span>
            </div>
          )}

          {serviceFee > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">
                Service Fee{' '}
                {serviceFeePercentage > 0 &&
                  `(${serviceFeePercentage.toFixed(1)}%)`}
              </span>
              <span>{formatPrice(serviceFee)}</span>
            </div>
          )}

          {/* Discounts */}
          {rewardDiscount > 0 && (
            <div className="flex justify-between text-sm text-green-600">
              <span>Reward Discount</span>
              <span>-{formatPrice(rewardDiscount)}</span>
            </div>
          )}

          {pointsDiscount > 0 && (
            <div className="flex justify-between text-sm text-purple-600">
              <span>Points Discount</span>
              <span>-{formatPrice(pointsDiscount)}</span>
            </div>
          )}

          {/* REQ-036 / REQ-121 — tip line in the running summary. Hidden when no tip. */}
          {tipForTotal > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Tip</span>
              <span>{formatPrice(tipForTotal)}</span>
            </div>
          )}
        </div>

        <Separator />

        {/* Rewards & Points Section */}
        <RewardsSection
          subtotal={subtotal}
          onRewardApplied={handleRewardApplied}
          onRewardRemoved={handleRewardRemoved}
          onPointsApplied={handlePointsApplied}
          onPointsRemoved={handlePointsRemoved}
          appliedReward={appliedReward}
          appliedPoints={appliedPoints}
        />

        <Separator />

        {/* Total */}
        <div className="flex justify-between text-lg font-bold">
          <span>Total</span>
          <span>{formatPrice(total)}</span>
        </div>

        {/* Free-delivery message (#1052): it matches the fee actually charged */}
        {deliveryMessage?.kind === 'free' && (
          <Badge variant="secondary" className="w-full justify-center">
            🎉 Free Delivery!
          </Badge>
        )}
        {deliveryMessage?.kind === 'reduced' && (
          <Badge variant="secondary" className="w-full justify-center">
            Reduced delivery fee applied
          </Badge>
        )}
        {(deliveryMessage?.kind === 'add-for-free' ||
          deliveryMessage?.kind === 'add-for-reduced') && (
          <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm dark:border-yellow-900 dark:bg-yellow-950">
            <p className="font-medium text-yellow-900 dark:text-yellow-100">
              Add {formatPrice(deliveryMessage.amount)} more for{' '}
              {deliveryMessage.kind === 'add-for-free'
                ? 'free delivery'
                : 'a reduced delivery fee'}
            </p>
          </div>
        )}

        {orderType === 'pickup' && subtotal < 1000 && (
          <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm dark:border-yellow-900 dark:bg-yellow-950">
            <p className="font-medium text-yellow-900 dark:text-yellow-100">
              Minimum order: {formatPrice(1000)}
            </p>
            <p className="text-yellow-800 dark:text-yellow-200">
              Add {formatPrice(1000 - subtotal)} more
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
