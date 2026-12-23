'use client';

import { canTransition } from '@/lib/order-status-transitions';
import { ServingHeader } from '@/components/features/orders/serving-header';
import { useEffect, useState } from 'react';
import { format, formatDistanceToNow, differenceInMinutes } from 'date-fns';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import {
  updateOrderStatusAction,
  toggleOrderReconciliationAction,
} from '@/app/actions/admin/order-management-actions';
import { summariseSelected } from '@/lib/customization-validation';
import {
  Clock,
  User,
  Phone,
  Mail,
  MoreVertical,
  CheckCircle,
  Loader2,
  Receipt,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { formatTableLabel } from '@/lib/serving-label';

interface OrderCardProps {
  order: any;
  isSelected?: boolean;
  onSelect?: (orderId: string) => void;
  showCheckbox?: boolean;
  showReconciliation?: boolean;
  onReconciliationChange?: (orderId: string, reconciled: boolean) => void;
}

/**
 * Order card component
 * Displays individual order with status and actions
 * @requirement REQ-085 - Payment status badge shown alongside kitchen status badge
 */
export function OrderCard({
  order,
  isSelected,
  onSelect,
  showCheckbox,
  showReconciliation,
  onReconciliationChange,
}: OrderCardProps) {
  const [isUpdating, setIsUpdating] = useState(false);
  const [pickupInfo, setPickupInfo] = useState<{
    pickupLabel: string;
    countdownLabel: string;
    isOverdue: boolean;
  } | null>(null);
  const { toast } = useToast();
  const router = useRouter();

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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-500';
      case 'confirmed':
        return 'bg-cyan-500';
      case 'preparing':
        return 'bg-blue-500';
      case 'ready':
        return 'bg-green-500';
      case 'completed':
        return 'bg-gray-500';
      case 'cancelled':
        return 'bg-red-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'pending':
        return 'secondary';
      case 'confirmed':
        return 'default';
      case 'preparing':
        return 'default';
      case 'ready':
        return 'default';
      case 'completed':
        return 'outline';
      case 'cancelled':
        return 'destructive';
      default:
        return 'outline';
    }
  };

  async function handleStatusUpdate(newStatus: string) {
    setIsUpdating(true);
    try {
      const result = await updateOrderStatusAction(order._id, newStatus);

      if (result.success) {
        if (result.warning) {
          // REQ-066 AC9 — completion succeeded but the chokepoint logged
          // an inventory_deduction_failed IncidentEvent. Operator must
          // resolve the sale-point stock before the next sale of this item.
          toast({
            title: 'Completed — inventory not deducted',
            description: `${result.warning} See /dashboard/incidents.`,
            variant: 'destructive',
            duration: 12000,
          });
        } else {
          toast({
            title: 'Success',
            description: result.message,
          });
        }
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

  const canTransitionTo = (currentStatus: string, newStatus: string) =>
    canTransition(currentStatus, order.orderType, newStatus);

  return (
    <Card
      className={`relative ${isSelected ? 'ring-2 ring-primary' : ''}`}
      data-testid="order-card"
      data-order-number={order.orderNumber}
    >
      {showCheckbox && (
        <div className="absolute top-4 left-4 z-10">
          <Checkbox
            checked={isSelected}
            onCheckedChange={() => onSelect?.(order._id)}
          />
        </div>
      )}

      <CardHeader className={showCheckbox ? 'pl-12' : ''}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className={`w-3 h-3 rounded-full ${getStatusColor(order.status)}`}
            />
            <div>
              <Link
                href={`/dashboard/orders/${order._id}`}
                className="font-semibold text-lg hover:text-primary hover:underline transition-colors"
              >
                {order.orderNumber}
              </Link>
              <ServingHeader order={order} />
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="capitalize">{order.orderType}</span>
                {pickupInfo && (
                  <>
                    <span>•</span>
                    <span>{pickupInfo.pickupLabel}</span>
                    <span
                      className={`text-xs font-semibold ${pickupInfo.isOverdue ? 'text-red-600' : 'text-emerald-600'}`}
                    >
                      {pickupInfo.countdownLabel}
                    </span>
                  </>
                )}
                {order.tableNumber && (
                  <>
                    <span>•</span>
                    <span>{formatTableLabel(order.tableNumber)}</span>
                  </>
                )}
                {order.tabId && (
                  <>
                    <span>•</span>
                    <Link
                      href={`/dashboard/orders/tabs/${order.tabId}`}
                      className="flex items-center gap-1 text-primary hover:underline font-medium"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Receipt className="h-3 w-3" />
                      <span>On Tab</span>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showReconciliation && (
              <div
                className="flex items-center gap-1.5"
                title={
                  order.reconciled
                    ? `Reconciled${order.reconciledAt ? ` on ${new Date(order.reconciledAt).toLocaleDateString()}` : ''}`
                    : 'Not reconciled'
                }
              >
                <Checkbox
                  checked={order.reconciled || false}
                  onCheckedChange={async () => {
                    onReconciliationChange?.(order._id, !order.reconciled);
                    const result = await toggleOrderReconciliationAction(
                      order._id
                    );
                    if (!result.success) {
                      onReconciliationChange?.(order._id, order.reconciled);
                      toast({
                        title: 'Error',
                        description: result.error,
                        variant: 'destructive',
                      });
                    }
                  }}
                  aria-label={`Mark order ${order.orderNumber} as reconciled`}
                />
                <span className="text-xs text-muted-foreground">
                  Reconciled
                </span>
              </div>
            )}
            <Badge
              variant={getStatusBadgeVariant(order.status)}
              className="capitalize"
              data-testid="order-status-badge"
            >
              {order.status}
            </Badge>
            {order.paymentStatus && (
              <Badge
                variant={
                  order.paymentStatus === 'paid' ? 'default' : 'secondary'
                }
                className="text-xs"
                data-testid="order-payment-badge"
              >
                Payment: {order.paymentStatus}
              </Badge>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => router.push(`/dashboard/orders/${order._id}`)}
                >
                  View Details
                </DropdownMenuItem>
                {canTransitionTo(order.status, 'preparing') && (
                  <DropdownMenuItem
                    onClick={() => handleStatusUpdate('preparing')}
                  >
                    Mark as Preparing
                  </DropdownMenuItem>
                )}
                {canTransitionTo(order.status, 'ready') && (
                  <DropdownMenuItem onClick={() => handleStatusUpdate('ready')}>
                    Mark as Ready
                  </DropdownMenuItem>
                )}
                {canTransitionTo(order.status, 'out-for-delivery') && (
                  <DropdownMenuItem
                    onClick={() => handleStatusUpdate('out-for-delivery')}
                  >
                    Out for Delivery
                  </DropdownMenuItem>
                )}
                {canTransitionTo(order.status, 'delivered') && (
                  <DropdownMenuItem
                    onClick={() => handleStatusUpdate('delivered')}
                  >
                    Mark Delivered
                  </DropdownMenuItem>
                )}
                {canTransitionTo(order.status, 'completed') && (
                  <DropdownMenuItem
                    onClick={() => handleStatusUpdate('completed')}
                  >
                    Mark as Completed
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardHeader>

      <CardContent className={showCheckbox ? 'pl-12' : ''}>
        {/* Customer Info */}
        <div className="space-y-2 mb-4">
          <div className="flex items-center gap-2 text-sm">
            <User className="h-4 w-4 text-muted-foreground" />
            <span>{order.customer.name}</span>
          </div>
          {order.customer.phone && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Phone className="h-4 w-4" />
              <span>{order.customer.phone}</span>
            </div>
          )}
          {order.customer.email && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Mail className="h-4 w-4" />
              <span>{order.customer.email}</span>
            </div>
          )}
        </div>

        {/* Order Items */}
        <div className="space-y-1 mb-4">
          {order.items.slice(0, 3).map((item: any, index: number) => {
            let quantityDisplay = `${item.quantity}x`;
            if (item.portionSize === 'half') {
              quantityDisplay = `${item.quantity} × 1/2x`;
            } else if (item.portionSize === 'quarter') {
              quantityDisplay = `${item.quantity} × 1/4x`;
            }

            return (
              <div key={index} className="text-sm">
                <span className="font-medium">{quantityDisplay}</span>{' '}
                {item.name}
                {item.customizations && item.customizations.length > 0 && (
                  <div
                    className="ml-6 text-xs text-muted-foreground"
                    data-testid="order-card-customizations"
                  >
                    {summariseSelected(item.customizations)}
                  </div>
                )}
              </div>
            );
          })}
          {order.items.length > 3 && (
            <div className="text-sm text-muted-foreground">
              +{order.items.length - 3} more items
            </div>
          )}
        </div>

        {/* Special Instructions */}
        {order.specialInstructions && (
          <div className="mb-4 p-2 bg-muted rounded text-sm">
            <span className="font-medium">Note:</span>{' '}
            {order.specialInstructions}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-4 border-t">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>
              {formatDistanceToNow(new Date(order.createdAt), {
                addSuffix: true,
              })}
            </span>
          </div>
          <div className="text-lg font-bold">
            ₦{order.total.toLocaleString()}
          </div>
        </div>

        {/* Quick Actions */}
        {order.status !== 'completed' && order.status !== 'cancelled' && (
          <div className="flex gap-2 mt-4">
            {(order.status === 'pending' || order.status === 'confirmed') &&
              canTransitionTo(order.status, 'preparing') && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleStatusUpdate('preparing')}
                  disabled={isUpdating}
                  className="flex-1"
                >
                  {isUpdating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Start Preparing'
                  )}
                </Button>
              )}
            {canTransitionTo(order.status, 'ready') && (
              <Button
                size="sm"
                onClick={() => handleStatusUpdate('ready')}
                disabled={isUpdating}
                className="flex-1"
              >
                {isUpdating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Mark Ready
                  </>
                )}
              </Button>
            )}
            {canTransitionTo(order.status, 'out-for-delivery') && (
              <Button
                size="sm"
                onClick={() => handleStatusUpdate('out-for-delivery')}
                disabled={isUpdating}
                className="flex-1"
                data-testid="order-out-for-delivery"
              >
                {isUpdating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Out for Delivery'
                )}
              </Button>
            )}
            {canTransitionTo(order.status, 'delivered') && (
              <Button
                size="sm"
                onClick={() => handleStatusUpdate('delivered')}
                disabled={isUpdating}
                className="flex-1"
                data-testid="order-mark-delivered"
              >
                {isUpdating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Mark Delivered'
                )}
              </Button>
            )}
            {canTransitionTo(order.status, 'completed') && (
              <Button
                size="sm"
                onClick={() => handleStatusUpdate('completed')}
                disabled={isUpdating}
                className="flex-1"
              >
                {isUpdating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Complete
                  </>
                )}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
