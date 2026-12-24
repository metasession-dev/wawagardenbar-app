'use server';

import { resolveOrderCustomer } from '@/lib/order-customer';
import {
  LIVE_QUEUE_GATE,
  AWAITING_PAYMENT_QUERY,
} from '@/lib/order-queue-gate';
import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { revalidatePath } from 'next/cache';
import {
  sessionOptions,
  SessionData,
  hasAnyRole,
  getPrimaryRole,
} from '@/lib/session';
import { connectDB } from '@/lib/mongodb';
import OrderModel from '@/models/order-model';
import TabModel from '@/models/tab-model';
import { AuditLogService } from '@/services/audit-log-service';
import { TabService, OrderService } from '@/services';
import InventoryService from '@/services/inventory-service';
// REQ-066 — completion now routes through `OrderService.completeOrder`
// (loaded lazily inside the action) rather than `completeOrderAndDeductStockAction`.
import { deriveBusinessDate } from '@/lib/business-date';
import { SystemSettingsService } from '@/services/system-settings-service';
import { notifyOrderStatus } from '@/services/order-status-notifier';
import { StaffNotificationService } from '@/services/staff-notification-service';
import { resolveServingInfo } from '@/lib/serving-info';
import { canTransition } from '@/lib/order-status-transitions';
import { shouldAutoMarkCash } from '@/lib/order-cash-mark';
import {
  emitBatchUpdateEvent,
  emitOrderUpdatedEvent,
  emitOrderCancelledEvent,
} from '@/lib/socket-emit-helper';
import { auditIdentity } from '@/lib/audit-identity';
import {
  PROCESSING_STATUSES,
  KITCHEN_ONLY_ERROR,
  inKitchenProcessing,
} from '@/lib/kitchen-processing-context';

export interface ActionResult<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  /**
   * REQ-066 AC9 — set when the action succeeded but a side-effect needs
   * to be flagged to the operator (e.g. completion succeeded but the
   * inventory deduction threw and was recorded as an IncidentEvent).
   * UI surfaces this as a warning toast instead of "Success".
   */
  warning?: string;
}

export interface OrderFilters {
  status?: string;
  type?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
  paymentStatus?: string;
  reconciled?: 'all' | 'reconciled' | 'not-reconciled';
  /** REQ-123 — show unpaid customer orders instead of the paid-only live queue. */
  awaitingPayment?: boolean;
}

/**
 * Get orders with filtering and pagination
 */
export async function getOrdersAction(
  filters: OrderFilters = {},
  page: number = 1,
  limit: number = 50
): Promise<ActionResult> {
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

    await connectDB();

    // Build query
    // REQ-096 — exclude soft-deleted orders by default (ADR-002).
    const query: any = { isDeleted: { $ne: true } };

    // REQ-123 (AC5) — paid-only gate: staff orders always, customer orders
    // only once paid. The "Awaiting payment" filter swaps the gate for the
    // unpaid customer orders.
    if (filters.awaitingPayment) {
      Object.assign(query, AWAITING_PAYMENT_QUERY);
    } else {
      query.$and = [LIVE_QUEUE_GATE];
    }

    if (filters.status && !filters.awaitingPayment) {
      // Handle comma-separated statuses
      const statuses = filters.status.split(',').map((s) => s.trim());
      query.status = statuses.length > 1 ? { $in: statuses } : filters.status;
    }

    if (filters.type) {
      // Handle comma-separated types
      const types = filters.type.split(',').map((t) => t.trim());
      query.orderType = types.length > 1 ? { $in: types } : filters.type;
    }

    if (filters.paymentStatus && !filters.awaitingPayment) {
      // Handle comma-separated payment statuses
      const paymentStatuses = filters.paymentStatus
        .split(',')
        .map((p) => p.trim());
      query.paymentStatus =
        paymentStatuses.length > 1
          ? { $in: paymentStatuses }
          : filters.paymentStatus;
    }

    if (filters.startDate || filters.endDate) {
      query.createdAt = {};
      if (filters.startDate) {
        query.createdAt.$gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        query.createdAt.$lte = new Date(filters.endDate);
      }
    }

    if (filters.search) {
      query.$or = [
        { orderNumber: { $regex: filters.search, $options: 'i' } },
        { 'customer.name': { $regex: filters.search, $options: 'i' } },
        { 'customer.email': { $regex: filters.search, $options: 'i' } },
        { 'customer.phone': { $regex: filters.search, $options: 'i' } },
      ];
    }

    if (filters.reconciled === 'reconciled') {
      query.reconciled = true;
    } else if (filters.reconciled === 'not-reconciled') {
      query.reconciled = { $ne: true };
    }

    // Get total count
    const total = await OrderModel.countDocuments(query);

    // Get orders
    const orders = await OrderModel.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    // REQ-124 (AC4) — account / tab names and tables for the serving check
    const servingInfo = await resolveServingInfo(orders as any[]);

    // Serialize for client
    const serialized = orders.map((order: any) => ({
      _id: order._id.toString(),
      servingName: servingInfo.get(order._id.toString())?.servingName ?? null,
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      status: order.status,
      tabId: order.tabId?.toString(),
      customer: resolveOrderCustomer(order as any),
      items: order.items.map((item: any) => ({
        menuItemId: item.menuItemId?.toString(),
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        portionSize: item.portionSize,
        subtotal: item.subtotal,
        customizations: item.customizations || [],
        // REQ-144 — per-item kitchen state; undefined until the first item action.
        kitchenStatus: item.kitchenStatus,
      })),
      total: order.total,
      paymentStatus: order.paymentStatus,
      tableNumber:
        order.dineInDetails?.tableNumber ??
        servingInfo.get(order._id.toString())?.tableNumber,
      pickupTime: order.pickupDetails?.preferredPickupTime?.toISOString(),
      deliveryAddress: order.deliveryDetails?.address,
      deliveryInstructions: order.deliveryDetails?.deliveryInstructions,
      specialInstructions: order.specialInstructions,
      createdAt: order.createdAt?.toISOString() ?? '',
      updatedAt:
        order.updatedAt?.toISOString() ?? order.createdAt?.toISOString() ?? '',
      statusHistory: order.statusHistory?.map((h: any) => ({
        status: h.status,
        timestamp: h.timestamp?.toISOString() ?? '',
        note: h.note,
      })),
      estimatedCompletionTime: order.estimatedCompletionTime?.toISOString(),
      preparationStartedAt: order.preparationStartedAt?.toISOString(),
      reconciled: order.reconciled || false,
      reconciledAt: order.reconciledAt?.toISOString(),
    }));

    return {
      success: true,
      data: {
        orders: serialized,
        total,
        page,
        pages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    console.error('Error getting orders:', error);
    return {
      success: false,
      error: 'Failed to get orders',
    };
  }
}

/**
 * Get single order details
 */
export async function getOrderDetailsAction(
  orderId: string
): Promise<ActionResult> {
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

    const order = await OrderService.getOrderById(orderId);

    if (!order) {
      return { success: false, error: 'Order not found' };
    }

    // Serialize for client
    const populatedUser = order.userId as any;
    const serialized = {
      _id: order._id.toString(),
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      status: order.status,
      userId: populatedUser?._id?.toString(),
      customer: resolveOrderCustomer(order as any),
      items: order.items.map((item: any) => ({
        menuItemId: item.menuItemId?.toString(),
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        portionSize: item.portionSize,
        subtotal: item.subtotal,
        customizations: item.customizations || [],
      })),
      subtotal: order.subtotal,
      tax: order.tax,
      deliveryFee: order.deliveryFee,
      total: order.total,
      paymentStatus: order.paymentStatus,
      paymentReference: order.paymentReference,
      tableNumber: order.dineInDetails?.tableNumber,
      deliveryAddress: order.deliveryDetails?.address,
      deliveryDetails: order.deliveryDetails,
      pickupTime: order.pickupDetails?.preferredPickupTime?.toISOString(),
      specialInstructions: order.specialInstructions,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      statusHistory: order.statusHistory?.map((h: any) => ({
        status: h.status,
        timestamp: h.timestamp.toISOString(),
        note: h.note,
      })),
      estimatedCompletionTime: order.estimatedCompletionTime?.toISOString(),
      preparationStartedAt: order.preparationStartedAt?.toISOString(),
      inventoryDeducted: order.inventoryDeducted,
      inventoryDeductedAt: order.inventoryDeductedAt?.toISOString(),
    };

    return {
      success: true,
      data: serialized,
    };
  } catch (error) {
    console.error('Error getting order details:', error);
    return {
      success: false,
      error: 'Failed to get order details',
    };
  }
}

/**
 * Update order status
 */
export async function updateOrderStatusAction(
  orderId: string,
  newStatus: string,
  note?: string
): Promise<ActionResult> {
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

    // REQ-148 (ADR-022): processing steps are set only by Kitchen Display
    // actions. A direct call from anywhere else is refused.
    if (
      (PROCESSING_STATUSES as readonly string[]).includes(newStatus) &&
      !inKitchenProcessing()
    ) {
      return { success: false, error: KITCHEN_ONLY_ERROR };
    }

    await connectDB();

    let order = await OrderModel.findById(orderId);

    if (!order) {
      return { success: false, error: 'Order not found' };
    }

    // Validate status transition (REQ-124 AC7: delivery orders also move
    // ready -> out-for-delivery -> delivered -> completed)
    if (!canTransition(order.status, order.orderType, newStatus)) {
      return {
        success: false,
        error: `Cannot transition from ${order.status} to ${newStatus}`,
      };
    }

    const previousStatus = order.status;
    order.status = newStatus as any;

    // Update timestamps
    if (newStatus === 'preparing' && !order.preparationStartedAt) {
      order.preparationStartedAt = new Date();
    }

    // Add to status history
    order.statusHistory.push({
      status: newStatus as any,
      timestamp: new Date(),
      note: note || `Updated by ${getPrimaryRole(session)}`,
    });

    // REQ-066 — On completion, route through the canonical chokepoint
    // `OrderService.completeOrder`, which owns the inventory deduction
    // and writes an `IncidentEvent` row if the deduction throws (without
    // blocking the status flip). We've already set `order.status` to
    // 'completed' above; `completeOrder` is idempotent against that
    // (sees status='completed' + inventoryDeducted=false → runs only
    // the deduction branch).
    // REQ-066 AC9 — captures the deduction-failure message from the
    // chokepoint so the UI can show a warning toast instead of the silent
    // "Success" the operator saw on UAT.
    let deductionWarning: string | undefined;
    if (newStatus === 'completed' && !order.inventoryDeducted) {
      // Save the in-memory status/history changes first so completeOrder
      // sees a consistent persisted state.
      await order.save();
      const { OrderService } = await import('@/services/order-service');
      const completeResult = await OrderService.completeOrder({
        orderId,
        actorUserId: session.userId,
        actorRole: getPrimaryRole(session) ?? 'unknown',
        note,
      });
      if (completeResult.deductionFailed && completeResult.deductionError) {
        deductionWarning = completeResult.deductionError;
      }
      // Re-load the order so the auto-cash-payment block below sees the
      // updated `inventoryDeducted` flag and avoids a stale version-key
      // DocumentNotFoundError when we save again.
      const refreshed = await OrderModel.findById(orderId);
      if (refreshed) {
        order = refreshed;
      }
    }

    // Auto-mark non-tab orders as cash paid on completion.
    // Tab orders are paid when the tab is closed — leave them alone.
    //
    // REQ-108 — `!order.tabId` alone previously failed open for tab orders
    // whose `tabId` wasn't set at attach time (fixed at the source in
    // `TabService.addOrderToTab`, REQ-108). This independent membership
    // check is defense-in-depth: the exclusion no longer rests on a single
    // field staying in sync across two documents.
    //
    // REQ-132 (#1118) — only an order with NO payment yet is marked cash: a
    // partially refunded, refunded, written-off or mismatched order keeps its
    // payment status, method, reference, paid time and business date.
    if (
      newStatus === 'completed' &&
      shouldAutoMarkCash(order.paymentStatus, false)
    ) {
      const isTabOrder =
        !!order.tabId || (await TabModel.exists({ orders: order._id }));
      if (!isTabOrder) {
        try {
          const cutoff = await SystemSettingsService.getBusinessDayCutoff();
          order.paymentStatus = 'paid';
          order.paymentMethod = 'cash';
          order.paymentReference = `CASH-${Date.now()}`;
          order.paidAt = new Date();
          order.businessDate = deriveBusinessDate(new Date(), cutoff);
        } catch (error) {
          console.error('Error auto-marking cash payment:', error);
          // Non-fatal — order still completes, staff can use Process Payment
        }
      }
    }

    await order.save();

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: auditIdentity(session),
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'order.update',
      resource: 'order',
      resourceId: orderId,
      details: {
        previousStatus,
        newStatus,
        note,
      },
    });

    // Emit Socket.io event
    await emitOrderUpdatedEvent(
      order._id.toString(),
      { status: newStatus },
      'status_update',
      session.email || getPrimaryRole(session)
    );

    // REQ-124 (AC1, AC2) — the single place a customer is told about a status
    // change. Batch updates call this action per order, so they are covered.
    // Never throws and never fails the status change.
    await notifyOrderStatus(order._id.toString(), newStatus);

    // REQ-143 (REQ-DASH-010) — the order has been processed, so its staff alert is
    // no longer needed. After the save only; never throws, never fails the change.
    if (newStatus !== 'pending' && newStatus !== 'confirmed') {
      await StaffNotificationService.acknowledgeForOrder(
        order._id.toString(),
        session.userId
      );
    }

    revalidatePath('/dashboard/orders');
    revalidatePath('/dashboard/kitchen-display');
    revalidatePath(`/orders/${orderId}`);

    return {
      success: true,
      message: `Order status updated to ${newStatus}`,
      ...(deductionWarning ? { warning: deductionWarning } : {}),
      data: {
        orderId: order._id.toString(),
        status: order.status,
      },
    };
  } catch (error) {
    console.error('Error updating order status:', error);
    return {
      success: false,
      error: 'Failed to update order status',
    };
  }
}

/**
 * Batch update order statuses
 */
export async function batchUpdateOrdersAction(
  orderIds: string[],
  action: 'updateStatus' | 'cancel',
  data?: { status?: string; cancelReason?: string }
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (
      !session.userId ||
      !hasAnyRole(session, ['csr', 'manager', 'admin', 'super-admin'])
    ) {
      return { success: false, error: 'Unauthorized' };
    }

    // REQ-148: no batch processing. Only cancelling is a batch action.
    if (action === 'updateStatus') {
      return { success: false, error: KITCHEN_ONLY_ERROR };
    }

    await connectDB();

    const results = {
      success: 0,
      failed: 0,
      errors: [] as string[],
    };

    for (const orderId of orderIds) {
      try {
        if (action === 'cancel') {
          const order = await OrderModel.findById(orderId);
          if (
            order &&
            order.status !== 'completed' &&
            order.status !== 'cancelled'
          ) {
            order.status = 'cancelled';
            order.statusHistory.push({
              status: 'cancelled',
              timestamp: new Date(),
              note: data?.cancelReason || 'Batch cancellation',
            });
            await order.save();
            // REQ-143 (REQ-DASH-010) — a cancelled order needs no staff alert.
            await StaffNotificationService.acknowledgeForOrder(
              orderId,
              session.userId
            );
            results.success++;
          } else {
            results.failed++;
            results.errors.push(`${orderId}: Cannot cancel`);
          }
        }
      } catch (error) {
        results.failed++;
        results.errors.push(`${orderId}: ${error}`);
      }
    }

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: auditIdentity(session),
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'order.update',
      resource: 'order',
      resourceId: 'batch',
      details: {
        batchAction: action,
        orderIds,
        data,
        results,
      },
    });

    // Emit Socket.io event
    await emitBatchUpdateEvent(orderIds, action);

    revalidatePath('/dashboard/orders');
    revalidatePath('/dashboard/kitchen-display');

    return {
      success: true,
      message: `Batch operation completed: ${results.success} succeeded, ${results.failed} failed`,
      data: results,
    };
  } catch (error) {
    console.error('Error in batch update:', error);
    return {
      success: false,
      error: 'Failed to perform batch update',
    };
  }
}

/**
 * Cancel order
 */
export async function cancelOrderAction(
  orderId: string,
  reason: string
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (
      !session.userId ||
      !hasAnyRole(session, ['csr', 'manager', 'admin', 'super-admin'])
    ) {
      return { success: false, error: 'Unauthorized' };
    }

    await connectDB();

    const order = await OrderModel.findById(orderId);

    if (!order) {
      return { success: false, error: 'Order not found' };
    }

    if (order.status === 'completed') {
      return { success: false, error: 'Cannot cancel completed order' };
    }

    if (order.status === 'cancelled') {
      return { success: false, error: 'Order already cancelled' };
    }

    // Only allow cancellation of unpaid orders
    if (order.paymentStatus === 'paid') {
      return {
        success: false,
        error:
          'Paid orders cannot be cancelled here. Use the Refund action on the order page (customer orders paid through Paystack, manager, admin or super-admin).',
      };
    }

    // Check if order is part of a tab in settling status
    if (order.tabId) {
      const tab = await TabModel.findById(order.tabId);
      if (tab && tab.status === 'settling') {
        return {
          success: false,
          error:
            'Cannot cancel orders from tabs that are currently settling. Please wait until the tab is closed or reopen it.',
        };
      }
    }

    const previousStatus = order.status;
    order.status = 'cancelled';
    order.statusHistory.push({
      status: 'cancelled',
      timestamp: new Date(),
      note: reason,
    });

    await order.save();

    // Restore inventory if it was deducted
    if (order.inventoryDeducted) {
      try {
        await InventoryService.restoreStockForOrder(orderId);
      } catch (error) {
        console.error('Error restoring inventory:', error);
        // Don't fail the cancellation if inventory restoration fails
      }
    }

    // If order is part of a tab, recalculate tab totals
    if (order.tabId) {
      try {
        await TabService.recalculateTabTotals(order.tabId.toString());
      } catch (error) {
        console.error('Error recalculating tab totals:', error);
        // Don't fail the cancellation if tab recalculation fails
      }
    }

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: auditIdentity(session),
      userRole: getPrimaryRole(session) ?? 'unknown',
      action: 'order.cancel',
      resource: 'order',
      resourceId: orderId,
      details: {
        previousStatus,
        reason,
      },
    });

    // Emit Socket.io event
    await emitOrderCancelledEvent(order._id.toString(), reason);

    // REQ-143 (REQ-DASH-010) — a cancelled order needs no staff alert.
    await StaffNotificationService.acknowledgeForOrder(
      order._id.toString(),
      session.userId
    );

    revalidatePath('/dashboard/orders');
    revalidatePath('/dashboard/kitchen-display');

    return {
      success: true,
      message: 'Order cancelled successfully',
      data: { orderId: order._id.toString() },
    };
  } catch (error) {
    console.error('Error cancelling order:', error);
    return {
      success: false,
      error: 'Failed to cancel order',
    };
  }
}

/**
 * Delete (soft-delete) an order — REQ-096.
 *
 * Default path: any admin/super-admin can delete an order that is
 * already cancelled and not paid. Overriding the guard (deleting a live
 * order, and/or choosing to revert inventory/payment) requires
 * `super-admin`, re-enforced here regardless of what the client sends.
 */
export async function deleteOrderAction(
  orderId: string,
  opts?: {
    superAdminOverride?: boolean;
    revertInventory?: boolean;
    revertPayment?: boolean;
  }
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (!session.isLoggedIn || !session.userId) {
      return { success: false, error: 'Unauthorized' };
    }

    if (opts?.superAdminOverride && !hasAnyRole(session, ['super-admin'])) {
      return {
        success: false,
        error: 'Only super-admin can override order-delete guards',
      };
    }

    if (!hasAnyRole(session, ['csr', 'manager', 'admin', 'super-admin'])) {
      return {
        success: false,
        error: 'Insufficient permissions',
      };
    }

    await OrderService.deleteOrder(orderId, session.userId, {
      ...opts,
      deletedByEmail: session.email || undefined,
    });

    revalidatePath('/dashboard/orders');
    revalidatePath(`/dashboard/orders/${orderId}`);
    revalidatePath('/dashboard/kitchen-display');

    return {
      success: true,
      message: 'Order deleted successfully',
    };
  } catch (error) {
    console.error('Error deleting order:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to delete order',
    };
  }
}

/**
 * Add note to order
 */
export async function addOrderNoteAction(
  orderId: string,
  note: string
): Promise<ActionResult> {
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

    await connectDB();

    const order = await OrderModel.findById(orderId);

    if (!order) {
      return { success: false, error: 'Order not found' };
    }

    // Find the most recent status history entry and add note to it
    // If there's no status history, create one
    if (order.statusHistory.length === 0) {
      order.statusHistory.push({
        status: order.status,
        timestamp: new Date(),
        note: `Note by ${session.email || getPrimaryRole(session)}: ${note}`,
      });
    } else {
      // Get the last status history entry
      const lastEntry = order.statusHistory[order.statusHistory.length - 1];

      // If the last entry is for the current status, append the note
      if (lastEntry.status === order.status) {
        const existingNote = lastEntry.note || '';
        const separator = existingNote ? '\n' : '';
        lastEntry.note = `${existingNote}${separator}Note by ${session.email || getPrimaryRole(session)}: ${note}`;
        lastEntry.timestamp = new Date(); // Update timestamp
      } else {
        // If status has changed, create a new entry
        order.statusHistory.push({
          status: order.status,
          timestamp: new Date(),
          note: `Note by ${session.email || getPrimaryRole(session)}: ${note}`,
        });
      }
    }

    await order.save();

    // Create audit log
    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: auditIdentity(session),
      userRole: getPrimaryRole(session) || 'admin',
      action: 'order.update' as any,
      resource: 'order',
      resourceId: orderId,
      details: {
        note,
      },
    });

    revalidatePath('/dashboard/orders');
    revalidatePath(`/dashboard/orders/${orderId}`);

    return {
      success: true,
      message: 'Note added successfully',
    };
  } catch (error) {
    console.error('Error adding note to order:', error);
    return {
      success: false,
      error: 'Failed to add note',
    };
  }
}

/**
 * @requirement REQ-014 - Toggle reconciliation status on a standalone order
 */
export async function toggleOrderReconciliationAction(
  orderId: string
): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    const session = await getIronSession<SessionData>(
      cookieStore,
      sessionOptions
    );

    if (
      !session.userId ||
      !hasAnyRole(session, ['csr', 'manager', 'admin', 'super-admin'])
    ) {
      return { success: false, error: 'Unauthorized' };
    }

    await connectDB();
    const order = await OrderModel.findById(orderId);
    if (!order) {
      return { success: false, error: 'Order not found' };
    }

    const newState = !order.reconciled;
    order.reconciled = newState;
    order.reconciledAt = newState ? new Date() : (undefined as any);
    order.reconciledBy = newState
      ? (session.userId as any)
      : (undefined as any);
    await order.save();

    await AuditLogService.createLog({
      userId: session.userId,
      userEmail: auditIdentity(session),
      userRole: getPrimaryRole(session) || 'admin',
      action: 'order.update' as any,
      resource: 'order',
      resourceId: orderId,
      details: {
        field: 'reconciled',
        newValue: newState,
        reconciledAt: newState ? order.reconciledAt : null,
      },
    });

    revalidatePath('/dashboard/orders');

    return {
      success: true,
      message: newState
        ? 'Order marked as reconciled'
        : 'Order marked as not reconciled',
    };
  } catch (error) {
    console.error('Error toggling order reconciliation:', error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : 'Failed to toggle reconciliation',
    };
  }
}
