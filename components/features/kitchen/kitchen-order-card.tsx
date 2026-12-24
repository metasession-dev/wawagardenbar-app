'use client';

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  markOutForDeliveryAction,
  completeDeliveredOrderAction,
} from '@/app/actions/kitchen/order-status-actions';
import { updateOrderItemsKitchenStatusAction } from '@/app/actions/kitchen/order-item-actions';
import {
  effectiveItemStatuses,
  itemActionError,
  selectableIndices,
  selectAllIndices,
  type ItemAction,
  type ItemKitchenStatus,
} from '@/lib/order-item-status';
import { Clock, Loader2, AlertCircle, CheckCircle } from 'lucide-react';
import { format, formatDistanceToNow, differenceInMinutes } from 'date-fns';
import { useRouter } from 'next/navigation';
import { ServingHeader } from '@/components/features/orders/serving-header';
import { formatDeliveryAddress } from '@/lib/serving-label';

interface KitchenOrderCardProps {
  order: any;
}

/**
 * Kitchen order card component
 * Large, readable display for kitchen staff
 * @requirement REQ-085 - Payment status indicator for kitchen staff awareness
 * @requirement REQ-144 - Select items and process only those
 * @requirement REQ-148 - The only place an order is processed; no order-level buttons
 * @srs REQ-KITCHEN-012, REQ-KITCHEN-013
 */
export function KitchenOrderCard({ order }: KitchenOrderCardProps) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [orderAge, setOrderAge] = useState(0);
  const [pickupInfo, setPickupInfo] = useState<{
    pickupLabel: string;
    countdownLabel: string;
    isOverdue: boolean;
  } | null>(null);
  const { toast } = useToast();
  const router = useRouter();
  // REQ-144 — indices of the items ticked for the next item action.
  const [selected, setSelected] = useState<number[]>([]);

  const itemStatuses = useMemo(
    () => effectiveItemStatuses(order.status, order.items ?? []),
    [order.status, order.items]
  );
  const itemsActionable = [
    'pending',
    'confirmed',
    'preparing',
    'ready',
    'out-for-delivery',
  ].includes(order.status);
  // REQ-148: only items in the same status can be ticked together.
  const selectable = useMemo(
    () => selectableIndices(itemStatuses, selected),
    [itemStatuses, selected]
  );
  const canComplete =
    selected.length > 0 &&
    itemActionError(order.status, itemStatuses, selected, 'completed') === null;
  const allItemsReady =
    itemStatuses.length > 0 &&
    itemStatuses.every((st) => st === 'ready' || st === 'completed');
  // A changed order (another device, a refresh) invalidates the ticks.
  const itemsKey = `${order.status}|${itemStatuses.join(',')}`;
  useEffect(() => {
    setSelected([]);
  }, [itemsKey]);
  const canStart =
    selected.length > 0 &&
    itemActionError(order.status, itemStatuses, selected, 'preparing') === null;
  const canReady =
    selected.length > 0 &&
    itemActionError(order.status, itemStatuses, selected, 'ready') === null;

  // Update order age every minute
  useEffect(() => {
    function updateAge() {
      const age = differenceInMinutes(new Date(), new Date(order.createdAt));
      setOrderAge(age);
    }

    updateAge();
    const interval = setInterval(updateAge, 60000); // Update every minute

    return () => clearInterval(interval);
  }, [order.createdAt]);

  useEffect(() => {
    if (order.orderType !== 'pickup' || !order.pickupTime) {
      setPickupInfo(null);
      return;
    }
    function updatePickupTiming() {
      const pickupDate = new Date(order.pickupTime);
      const diffMinutes = differenceInMinutes(pickupDate, new Date());
      const isOverdue = diffMinutes < 0;
      const absoluteMinutes = Math.abs(diffMinutes);
      const countdownLabel =
        absoluteMinutes < 1
          ? 'due now'
          : isOverdue
            ? `${absoluteMinutes} min overdue`
            : `${absoluteMinutes} min left`;
      setPickupInfo({
        pickupLabel: format(pickupDate, 'h:mm a'),
        countdownLabel,
        isOverdue,
      });
    }
    updatePickupTiming();
    const interval = setInterval(updatePickupTiming, 60000);
    return () => clearInterval(interval);
  }, [order.orderType, order.pickupTime]);

  // Get color based on order age
  function getAgeColor() {
    if (orderAge < 15) return 'bg-green-900 border-green-700';
    if (orderAge < 30) return 'bg-yellow-900 border-yellow-700';
    return 'bg-red-900 border-red-700';
  }

  // Get priority badge
  function getPriorityBadge() {
    if (order.kitchenPriority === 'urgent' || orderAge >= 30) {
      return (
        <Badge variant="destructive" className="text-lg px-3 py-1">
          <AlertCircle className="h-5 w-5 mr-2" />
          URGENT
        </Badge>
      );
    }
    return null;
  }

  // REQ-148: the only order-level steps left on the card.
  async function handleOrderStep(step: 'out-for-delivery' | 'complete') {
    setIsUpdating(true);
    try {
      const result =
        step === 'out-for-delivery'
          ? await markOutForDeliveryAction(order._id)
          : await completeDeliveredOrderAction(order._id);
      if (result.success) {
        toast({ title: 'Success', description: result.message });
        router.refresh();
      } else {
        toast({
          title: 'Error',
          description: result.error,
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to update order status',
        variant: 'destructive',
      });
    } finally {
      setIsUpdating(false);
    }
  }

  const STATUS_LABEL: Record<ItemKitchenStatus, string> = {
    pending: 'Not started',
    preparing: 'Preparing',
    ready: 'Ready',
    completed: 'Completed',
  };

  function toggleItem(index: number) {
    setSelected((cur) =>
      cur.includes(index) ? cur.filter((i) => i !== index) : [...cur, index]
    );
  }

  // "Select all" ticks every item with the status of the first item that is
  // not Completed (REQ-148).
  function selectAll() {
    setSelected(selectAllIndices(itemStatuses));
  }

  async function handleItemAction(target: ItemAction) {
    setIsUpdating(true);
    try {
      const result = await updateOrderItemsKitchenStatusAction(
        order._id,
        selected.map((index) => ({
          index,
          menuItemId: String(order.items[index].menuItemId),
        })),
        target,
        order.items.length
      );
      if (result.success) {
        toast({ title: 'Success', description: result.message });
        setSelected([]);
        router.refresh();
      } else {
        toast({
          title: 'Error',
          description: result.error,
          variant: 'destructive',
        });
      }
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update the items',
        variant: 'destructive',
      });
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <Card className={`${getAgeColor()} border-2 transition-all duration-300`}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 basis-40">
            <ServingHeader order={order} variant="kitchen" />
            <h2 className="mb-1 break-words text-3xl font-bold text-white">
              {order.orderNumber}
            </h2>
            <div className="flex items-center gap-3 text-gray-300">
              <span className="text-xl">
                {order.orderType === 'dine-in' && '🍽️ Dine-in'}
                {order.orderType === 'pickup' && '🛍️ Pickup'}
                {order.orderType === 'delivery' && '🚚 Delivery'}
              </span>
              {pickupInfo && (
                <div className="flex items-center gap-2 text-lg">
                  <span>{pickupInfo.pickupLabel}</span>
                  <span
                    className={`font-semibold ${pickupInfo.isOverdue ? 'text-red-300' : 'text-emerald-300'}`}
                  >
                    {pickupInfo.countdownLabel}
                  </span>
                </div>
              )}
            </div>
          </div>
          <div className="ml-auto shrink-0 text-right">
            {getPriorityBadge()}
            {order.paymentStatus === 'paid' && (
              <div
                className="flex items-center justify-end gap-1 mt-1"
                data-testid="kitchen-payment-indicator"
              >
                <CheckCircle className="h-4 w-4 text-green-400" />
                <span className="text-sm text-green-400 font-medium">Paid</span>
              </div>
            )}
            <div className="flex items-center gap-2 text-gray-300 mt-2">
              <Clock className="h-5 w-5" />
              <span className="text-xl font-semibold">{orderAge} min</span>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* REQ-124 (AC4): the serving header above carries the first name; the
            kitchen shows no full name, phone or email. */}

        {/* REQ-124 (AC5): delivery address and instructions */}
        {order.orderType === 'delivery' && (
          <div
            className="rounded-lg bg-gray-800 p-3 text-gray-200"
            data-testid="kitchen-delivery-details"
          >
            <p className="text-lg font-semibold">
              {formatDeliveryAddress(order.deliveryAddress) ||
                'No address on file'}
            </p>
            {order.deliveryInstructions && (
              <p className="mt-1 text-base text-gray-300">
                {order.deliveryInstructions}
              </p>
            )}
          </div>
        )}

        {/* Order Items */}
        <div className="space-y-2">
          {order.items.map((item: any, index: number) => {
            let quantityDisplay = `${item.quantity}x`;
            if (item.portionSize === 'half') {
              quantityDisplay = `${item.quantity} × 1/2x`;
            } else if (item.portionSize === 'quarter') {
              quantityDisplay = `${item.quantity} × 1/4x`;
            }

            return (
              <div
                key={index}
                className="flex items-start justify-between gap-3 bg-gray-800 p-3 rounded-lg"
                data-testid={`kitchen-item-row-${index}`}
              >
                {itemsActionable && (
                  <input
                    type="checkbox"
                    className="mt-2 h-6 w-6 shrink-0"
                    aria-label={`Select ${item.name}`}
                    data-testid={`kitchen-item-select-${index}`}
                    checked={selected.includes(index)}
                    disabled={
                      isUpdating ||
                      itemStatuses[index] === 'completed' ||
                      (!selected.includes(index) && !selectable.includes(index))
                    }
                    title={
                      itemStatuses[index] !== 'completed' &&
                      !selected.includes(index) &&
                      !selectable.includes(index)
                        ? 'Only items in the same status can be selected together'
                        : undefined
                    }
                    onChange={() => toggleItem(index)}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-2xl font-bold text-white">
                      {quantityDisplay}
                    </span>
                    <span className="min-w-0 break-words text-xl text-white">
                      {item.name}
                    </span>
                    <Badge
                      variant="outline"
                      className="text-sm text-gray-200"
                      data-testid={`kitchen-item-status-${index}`}
                    >
                      {STATUS_LABEL[itemStatuses[index] ?? 'pending']}
                    </Badge>
                  </div>
                  {item.customizations && item.customizations.length > 0 && (
                    <div className="mt-1 ml-12 text-gray-400">
                      {item.customizations.map((custom: any, idx: number) => (
                        <div key={idx} className="text-sm">
                          • {custom.name}: {custom.option}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Special Instructions */}
        {order.specialInstructions && (
          <div className="bg-yellow-900 border border-yellow-700 p-3 rounded-lg">
            <p className="text-lg font-semibold text-yellow-200 mb-1">
              Special Instructions:
            </p>
            <p className="break-words text-lg text-yellow-100">
              {order.specialInstructions}
            </p>
          </div>
        )}

        {/* REQ-148 — item steps: the only way an order is processed */}
        {itemsActionable && (order.items?.length ?? 0) > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              variant="outline"
              onClick={selectAll}
              disabled={isUpdating}
              className="text-lg"
              data-testid="kitchen-items-select-all"
            >
              Select all
            </Button>
            <Button
              size="lg"
              onClick={() => handleItemAction('preparing')}
              disabled={isUpdating || !canStart}
              className="text-lg bg-blue-600 hover:bg-blue-700"
              data-testid="kitchen-items-start"
            >
              Start selected ({selected.length})
            </Button>
            <Button
              size="lg"
              onClick={() => handleItemAction('ready')}
              disabled={isUpdating || !canReady}
              className="text-lg bg-green-600 hover:bg-green-700"
              data-testid="kitchen-items-ready"
            >
              Ready selected ({selected.length})
            </Button>
            <Button
              size="lg"
              onClick={() => handleItemAction('completed')}
              disabled={isUpdating || !canComplete}
              className="text-lg bg-gray-600 hover:bg-gray-700"
              data-testid="kitchen-items-complete"
            >
              Complete selected ({selected.length})
            </Button>
          </div>
        )}

        {/* Optional hand-off step for delivery orders (REQ-148, no message) */}
        {order.orderType === 'delivery' &&
          order.status === 'ready' &&
          allItemsReady && (
            <Button
              size="lg"
              onClick={() => handleOrderStep('out-for-delivery')}
              disabled={isUpdating}
              className="w-full text-xl py-6 bg-indigo-600 hover:bg-indigo-700"
              data-testid="order-out-for-delivery"
            >
              {isUpdating ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                'Out for delivery'
              )}
            </Button>
          )}

        {/* Orders a previous release left in "delivered" need one Complete */}
        {order.status === 'delivered' && (
          <Button
            size="lg"
            onClick={() => handleOrderStep('complete')}
            disabled={isUpdating}
            className="w-full text-xl py-6 bg-gray-600 hover:bg-gray-700"
            data-testid="order-complete-delivered"
          >
            {isUpdating ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              'Complete'
            )}
          </Button>
        )}

        {/* Order Time */}
        <div className="text-center text-gray-400 text-sm pt-2">
          Ordered{' '}
          {formatDistanceToNow(new Date(order.createdAt), { addSuffix: true })}
        </div>
      </CardContent>
    </Card>
  );
}
