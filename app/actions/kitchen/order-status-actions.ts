'use server';

/**
 * @requirement REQ-148 — Kitchen Display order-level steps that are not item steps
 * @srs REQ-ORDMGT-020, REQ-KITCHEN-013
 *
 * Two small order-level steps that only the Kitchen Display takes:
 *  - Out for delivery (delivery orders whose items are all Ready or Completed);
 *    sends no customer message and changes no item.
 *  - Complete, for an order a previous release left in `delivered`.
 * Both go through `updateOrderStatusAction` inside the kitchen marker (ADR-022).
 */
import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { sessionOptions, SessionData, hasAnyRole } from '@/lib/session';
import { connectDB } from '@/lib/mongodb';
import OrderModel from '@/models/order-model';
import { updateOrderStatusAction } from '@/app/actions/admin/order-management-actions';
import { effectiveItemStatuses } from '@/lib/order-item-status';
import { runAsKitchenProcessing } from '@/lib/kitchen-processing-context';

export interface KitchenStepResult {
  success: boolean;
  message?: string;
  error?: string;
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

async function load(orderId: string) {
  const cookieStore = await cookies();
  const session = await getIronSession<SessionData>(
    cookieStore,
    sessionOptions
  );
  if (
    !session.userId ||
    !hasAnyRole(session, ['csr', 'manager', 'admin', 'super-admin', 'kitchen'])
  ) {
    return { error: 'Unauthorized' as const };
  }
  if (typeof orderId !== 'string' || !OBJECT_ID.test(orderId)) {
    return { error: 'Invalid request' as const };
  }
  await connectDB();
  const order = await OrderModel.findById(orderId);
  if (!order) return { error: 'Order not found' as const };
  return { order };
}

export async function markOutForDeliveryAction(
  orderId: string
): Promise<KitchenStepResult> {
  try {
    const loaded = await load(orderId);
    if ('error' in loaded) return { success: false, error: loaded.error };
    const { order } = loaded;
    if (order.orderType !== 'delivery') {
      return {
        success: false,
        error: 'Only delivery orders go out for delivery',
      };
    }
    if (order.status !== 'ready') {
      return { success: false, error: 'The order is not ready' };
    }
    const effective = effectiveItemStatuses(
      order.status,
      order.items as unknown as Array<{ kitchenStatus?: never }>
    );
    if (!effective.every((s) => s === 'ready' || s === 'completed')) {
      return { success: false, error: 'Every item must be ready first' };
    }
    return await runAsKitchenProcessing(() =>
      updateOrderStatusAction(orderId, 'out-for-delivery', 'Out for delivery')
    );
  } catch (error) {
    console.error('Error marking order out for delivery:', error);
    return { success: false, error: 'Failed to update order status' };
  }
}

export async function completeDeliveredOrderAction(
  orderId: string
): Promise<KitchenStepResult> {
  try {
    const loaded = await load(orderId);
    if ('error' in loaded) return { success: false, error: loaded.error };
    if (loaded.order.status !== 'delivered') {
      return {
        success: false,
        error: 'Only a delivered order can be completed here',
      };
    }
    return await runAsKitchenProcessing(() =>
      updateOrderStatusAction(orderId, 'completed', 'Completed from delivered')
    );
  } catch (error) {
    console.error('Error completing delivered order:', error);
    return { success: false, error: 'Failed to update order status' };
  }
}
