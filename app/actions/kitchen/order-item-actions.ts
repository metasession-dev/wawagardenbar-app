'use server';

/**
 * @requirement REQ-144 - Process individual items on the Kitchen Display
 * @srs REQ-KITCHEN-012
 *
 * Start or finish selected items of one order. Item status lives on the order
 * (`items.<i>.kitchenStatus`); the ORDER status still changes only through
 * `updateOrderStatusAction`, so completion, inventory, history, customer
 * messages and staff-alert clearing keep working exactly as they do for
 * order-level buttons. Items are addressed by array index (`orderItemSchema`
 * has no `_id`), guarded by the status, the item count and each `menuItemId`.
 */
import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { revalidatePath } from 'next/cache';
import { sessionOptions, SessionData, hasAnyRole } from '@/lib/session';
import { getPrimaryRole } from '@/lib/session';
import { connectDB } from '@/lib/mongodb';
import OrderModel from '@/models/order-model';
import { AuditLogService } from '@/services/audit-log-service';
import { emitOrderUpdatedEvent } from '@/lib/socket-emit-helper';
import { updateOrderStatusAction } from '@/app/actions/admin/order-management-actions';
import {
  derivedOrderSteps,
  effectiveItemStatuses,
  itemActionError,
  statusesAfterAction,
  type ItemAction,
  type ItemKitchenStatus,
} from '@/lib/order-item-status';
import { runAsKitchenProcessing } from '@/lib/kitchen-processing-context';
import { auditIdentity } from '@/lib/audit-identity';

export interface ItemActionResult {
  success: boolean;
  message?: string;
  error?: string;
  data?: { status: string; itemStatuses: ItemKitchenStatus[] };
}

const CHANGED = 'This order changed, refresh and try again';
const OBJECT_ID = /^[a-f0-9]{24}$/i;

export async function updateOrderItemsKitchenStatusAction(
  orderId: string,
  items: Array<{ index: number; menuItemId: string }>,
  target: ItemAction,
  expectedItemCount: number
): Promise<ItemActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );
    if (
      !session.userId ||
      !hasAnyRole(session, [
        'csr',
        'manager',
        'admin',
        'super-admin',
        'kitchen',
      ])
    ) {
      return { success: false, error: 'Unauthorized' };
    }

    // Validate the input before touching the database.
    if (
      typeof orderId !== 'string' ||
      !OBJECT_ID.test(orderId) ||
      (target !== 'preparing' &&
        target !== 'ready' &&
        target !== 'completed') ||
      !Number.isInteger(expectedItemCount) ||
      expectedItemCount < 1 ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return { success: false, error: 'Invalid request' };
    }
    const seen = new Set<number>();
    for (const it of items) {
      if (
        !it ||
        !Number.isInteger(it.index) ||
        it.index < 0 ||
        it.index >= expectedItemCount ||
        typeof it.menuItemId !== 'string' ||
        !OBJECT_ID.test(it.menuItemId) ||
        seen.has(it.index)
      ) {
        return { success: false, error: 'Invalid request' };
      }
      seen.add(it.index);
    }
    const indices = items.map((i) => i.index);

    await connectDB();
    const order = await OrderModel.findById(orderId);
    if (!order) return { success: false, error: 'Order not found' };

    const orderItems = order.items as unknown as Array<{
      menuItemId?: { toString(): string };
      kitchenStatus?: ItemKitchenStatus;
    }>;
    if (orderItems.length !== expectedItemCount) {
      return { success: false, error: CHANGED };
    }
    for (const it of items) {
      if (orderItems[it.index]?.menuItemId?.toString() !== it.menuItemId) {
        return { success: false, error: CHANGED };
      }
    }

    const loadedStatus: string = order.status;
    const effective = effectiveItemStatuses(loadedStatus, orderItems);
    const invalid = itemActionError(loadedStatus, effective, indices, target);
    if (invalid) return { success: false, error: invalid };

    // Rule 2: the first item action materialises every item, in the same write.
    const next = statusesAfterAction(effective, indices, target);
    const set: Record<string, string> = {};
    const materialise = !orderItems.some((i) => i.kitchenStatus);
    next.forEach((status, i) => {
      if (materialise || seen.has(i)) set[`items.${i}.kitchenStatus`] = status;
    });

    // Conditional write: the status, item count and each item's menu item must
    // still be what was checked, or nothing is written.
    const filter: Record<string, unknown> = {
      _id: order._id,
      status: loadedStatus,
      items: { $size: expectedItemCount },
    };
    for (const it of items) {
      filter[`items.${it.index}.menuItemId`] = orderItems[it.index].menuItemId;
    }
    const written = await OrderModel.updateOne(filter, { $set: set });
    if (written.matchedCount === 0) return { success: false, error: CHANGED };

    // The event always carries the order status (the grid reads it).
    const actor = auditIdentity(session);
    await emitOrderUpdatedEvent(
      orderId,
      { status: loadedStatus, itemStatuses: next },
      'item_status_update',
      actor
    );

    // Rule 4: the order status follows its items, through the one action that
    // owns every order-level side effect.
    let status = loadedStatus;
    for (const step of derivedOrderSteps(loadedStatus, next)) {
      const res = await runAsKitchenProcessing(() =>
        updateOrderStatusAction(orderId, step, 'Item processing')
      );
      if (!res.success) {
        revalidatePath('/dashboard/kitchen-display');
        return {
          success: false,
          error: `Items updated, but the order could not move to ${step}: ${res.error ?? 'unknown error'}`,
        };
      }
      status = step;
    }

    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: auditIdentity(session),
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'order.items.kitchen_status',
      resource: 'order',
      resourceId: orderId,
      details: { indices, target, orderStatus: status },
    });

    revalidatePath('/dashboard/kitchen-display');

    return {
      success: true,
      message:
        target === 'preparing'
          ? `${indices.length} item(s) started`
          : target === 'ready'
            ? `${indices.length} item(s) ready`
            : `${indices.length} item(s) completed`,
      data: {
        status,
        itemStatuses: effectiveItemStatuses(
          status,
          next.map((kitchenStatus) => ({ kitchenStatus }))
        ),
      },
    };
  } catch (error) {
    console.error('Error updating order item kitchen status:', error);
    return { success: false, error: 'Failed to update the items' };
  }
}

export type { ItemAction };
