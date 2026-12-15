import { Types } from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import Order from '@/models/order-model';
import OrderNumberCounterModel from '@/models/order-number-counter-model';
import { IOrder, OrderType, OrderStatus } from '@/interfaces';
import { PriceHistoryService } from './price-history-service';
import { deriveBusinessDate } from '@/lib/business-date';
import { SystemSettingsService } from './system-settings-service';
import MenuItemModel from '@/models/menu-item-model';
import { LIVE_QUEUE_GATE } from '@/lib/order-queue-gate';
import { scaledPortionCost } from '@/lib/portion-cost';
import {
  buildPayableLines,
  lineKey,
  toKobo,
  validatePartialSelection,
  type LineRef,
  type PayableLine,
} from '@/lib/payment-allocation';
import {
  markLinesPaid,
  unmarkLinesPaid,
} from '@/services/payment-allocation-service';
import { StaffNotificationService } from '@/services/staff-notification-service';

/**
 * Service for order CRUD operations
 */
export class OrderService {
  /**
   * Generate unique order number.
   *
   * The previous implementation derived the sequence from
   * `Order.countDocuments()` for the day: two concurrent calls can both
   * read the same count before either has inserted, producing the same
   * orderNumber and a unique-index collision on the second insert. Worse,
   * once that collision happens the count is unaffected (the failed
   * insert never landed), so every subsequent call for the rest of the
   * day recomputes the exact same already-taken number — order creation
   * stays broken until the calendar date rolls over.
   *
   * `findOneAndUpdate`'s `$inc` is atomic at the database level, so
   * concurrent callers always get distinct sequence values. The
   * existence-check retry loop below is a second, independent layer that
   * self-heals past any number the counter doesn't know about yet (e.g.
   * a date that already had orders created under the old count-based
   * scheme before this counter document existed for it).
   */
  static async generateOrderNumber(): Promise<string> {
    const date = new Date();
    const year = date.getFullYear().toString().slice(-2);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateKey = `${year}${month}${day}`;

    for (let attempt = 0; attempt < 5; attempt++) {
      const counter = await OrderNumberCounterModel.findOneAndUpdate(
        { _id: dateKey },
        { $inc: { seq: 1 } },
        { upsert: true, new: true }
      );
      const orderNumber = `WG${dateKey}${String(counter.seq).padStart(4, '0')}`;
      if (!(await Order.exists({ orderNumber }))) {
        return orderNumber;
      }
    }

    throw new Error(
      `Failed to generate a unique order number for ${dateKey} after 5 attempts`
    );
  }

  /**
   * Calculate estimated wait time based on order type and current queue
   */
  private static async calculateEstimatedWaitTime(
    orderType: OrderType,
    itemCount: number
  ): Promise<number> {
    // Base preparation time per item (in minutes)
    const baseTimePerItem = 5;

    // Get active orders count
    const activeOrders = await Order.countDocuments({
      status: { $in: ['confirmed', 'preparing'] },
    });

    // Calculate base time
    let estimatedTime = itemCount * baseTimePerItem;

    // Add queue time (2 minutes per active order)
    estimatedTime += activeOrders * 2;

    // Add delivery time if applicable
    if (orderType === 'delivery') {
      estimatedTime += 30; // 30 minutes for delivery
    } else if (orderType === 'pickup') {
      estimatedTime += 5; // 5 minutes buffer for pickup
    }

    // Minimum wait time
    return Math.max(estimatedTime, 15);
  }

  /**
   * Enrich order items with cost snapshots and profitability calculations
   */
  private static async enrichOrderItemsWithCosts(
    items: IOrder['items']
  ): Promise<IOrder['items']> {
    const enrichedItems = await Promise.all(
      items.map(async (item) => {
        // Get current pricing for this menu item
        const pricing = await PriceHistoryService.getCurrentPricing(
          item.menuItemId.toString()
        );

        // REQ-139 AC13: pricing.costPerUnit is the FULL-portion cost; scale it
        // to the sold portion (half 0.5, quarter 0.25).
        const costPerUnit = scaledPortionCost(
          pricing?.costPerUnit || 0,
          item.portionSize
        );
        const totalCost = costPerUnit * item.quantity;
        const grossProfit = item.subtotal - totalCost;
        const profitMargin =
          item.subtotal > 0 ? (grossProfit / item.subtotal) * 100 : 0;

        const menuItem = await MenuItemModel.findById(item.menuItemId)
          .select('mainCategory category')
          .lean();

        return {
          ...item,
          costPerUnit,
          costBasis: 'portion' as const,
          totalCost,
          grossProfit,
          profitMargin,
          ...(menuItem
            ? {
                mainCategoryAtSale: menuItem.mainCategory,
                categoryAtSale: menuItem.category,
                categoryAtSaleSource: 'sale_time' as const,
              }
            : {}),
        };
      })
    );

    return enrichedItems;
  }

  /**
   * Calculate operational costs based on order type
   */
  private static calculateOperationalCosts(
    orderType: OrderType,
    deliveryFee: number,
    total: number
  ): { delivery: number; packaging: number; processing: number } {
    const operationalCosts = {
      delivery: 0,
      packaging: 0,
      processing: 0,
    };

    // Delivery cost (driver payment - typically 60% of delivery fee)
    if (orderType === 'delivery' && deliveryFee > 0) {
      operationalCosts.delivery = deliveryFee * 0.6;
    }

    // Packaging cost (estimated based on order type)
    if (orderType === 'delivery') {
      operationalCosts.packaging = 100; // ₦100 for delivery packaging
    } else if (orderType === 'pickup') {
      operationalCosts.packaging = 50; // ₦50 for pickup packaging
    }

    // Payment processing fee (3% for card/gateway payments)
    // This will be updated when actual payment method is known
    operationalCosts.processing = total * 0.03;

    return operationalCosts;
  }

  /**
   * Create a new order
   */
  static async createOrder(orderData: {
    userId?: string;
    createdBy?: string;
    createdByRole?: import('@/interfaces').UserRole;
    guestEmail?: string;
    guestName?: string;
    guestPhone?: string;
    orderType: OrderType;
    items: IOrder['items'];
    subtotal: number;
    tax: number;
    deliveryFee: number;
    discount: number;
    total: number;
    /** REQ-120 — defaults to 'staff'; the customer order service sets 'customer'. */
    origin?: import('@/interfaces').OrderOrigin;
    channel?: import('@/interfaces').OrderChannel;
    idempotencyKey?: string;
    serviceFee?: number;
    tipAmount?: number;
    tipPaymentMethod?: IOrder['tipPaymentMethod'];
    deliveryDetails?: IOrder['deliveryDetails'];
    pickupDetails?: IOrder['pickupDetails'];
    dineInDetails?: IOrder['dineInDetails'];
    specialInstructions?: string;
  }): Promise<IOrder> {
    await connectDB();

    const orderNumber = await this.generateOrderNumber();
    const estimatedWaitTime = await this.calculateEstimatedWaitTime(
      orderData.orderType,
      orderData.items.length
    );

    // Enrich items with cost snapshots and profitability data
    const enrichedItems = await this.enrichOrderItemsWithCosts(orderData.items);

    // Calculate total cost from items
    const totalCost = enrichedItems.reduce(
      (sum, item) => sum + item.totalCost,
      0
    );

    // Calculate operational costs
    const operationalCosts = this.calculateOperationalCosts(
      orderData.orderType,
      orderData.deliveryFee,
      orderData.total
    );

    // Calculate order-level profitability
    const totalOperationalCosts =
      operationalCosts.delivery +
      operationalCosts.packaging +
      operationalCosts.processing;
    const grossProfit = orderData.total - totalCost - totalOperationalCosts;
    const profitMargin =
      orderData.total > 0 ? (grossProfit / orderData.total) * 100 : 0;

    const order = await Order.create({
      ...orderData,
      items: enrichedItems,
      userId: orderData.userId
        ? new Types.ObjectId(orderData.userId)
        : undefined,
      createdBy: orderData.createdBy
        ? new Types.ObjectId(orderData.createdBy)
        : undefined,
      createdByRole: orderData.createdByRole || 'customer',
      origin: orderData.origin || 'staff',
      orderNumber,
      estimatedWaitTime,
      status: 'pending',
      paymentStatus: 'pending',
      totalCost,
      grossProfit,
      profitMargin,
      operationalCosts,
    });

    // REQ-066 — inventory deduction is OWNED by `OrderService.completeOrder`
    // (called from the kitchen-display action). Order-create no longer
    // deducts; the order moves through pending → confirmed → preparing →
    // ready → completed and inventory drops on the final transition.

    return order.toObject();
  }

  /**
   * Get order by ID
   */
  static async getOrderById(orderId: string): Promise<IOrder | null> {
    await connectDB();

    if (!Types.ObjectId.isValid(orderId)) {
      return null;
    }

    const order = await Order.findById(orderId)
      .populate('userId', 'name email phone role roles')
      .lean();
    return order;
  }

  /**
   * Get order by order number
   */
  static async getOrderByNumber(orderNumber: string): Promise<IOrder | null> {
    await connectDB();

    const order = await Order.findOne({ orderNumber }).lean();
    return order;
  }

  /**
   * Get orders by user ID
   */
  static async getOrdersByUserId(
    userId: string,
    options?: {
      limit?: number;
      skip?: number;
      status?: OrderStatus;
    }
  ): Promise<{ orders: IOrder[]; total: number }> {
    await connectDB();

    if (!Types.ObjectId.isValid(userId)) {
      return { orders: [], total: 0 };
    }

    const query: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
    };
    if (options?.status) {
      query.status = options.status;
    }

    const [orders, total] = await Promise.all([
      Order.find(query)
        .sort({ createdAt: -1 })
        .limit(options?.limit || 10)
        .skip(options?.skip || 0)
        .lean(),
      Order.countDocuments(query),
    ]);

    return { orders, total };
  }

  /**
   * Get orders by guest email
   */
  static async getOrdersByGuestEmail(
    email: string,
    options?: {
      limit?: number;
      skip?: number;
    }
  ): Promise<{ orders: IOrder[]; total: number }> {
    await connectDB();

    const query = { guestEmail: email.toLowerCase() };

    const [orders, total] = await Promise.all([
      Order.find(query)
        .sort({ createdAt: -1 })
        .limit(options?.limit || 10)
        .skip(options?.skip || 0)
        .lean(),
      Order.countDocuments(query),
    ]);

    return { orders, total };
  }

  /**
   * Update order status
   */
  static async updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    note?: string
  ): Promise<IOrder | null> {
    await connectDB();

    if (!Types.ObjectId.isValid(orderId)) {
      return null;
    }

    const order = await Order.findByIdAndUpdate(
      orderId,
      {
        $set: { status },
        $push: {
          statusHistory: {
            status,
            timestamp: new Date(),
            note,
          },
        },
      },
      { new: true }
    ).lean();

    return order;
  }

  /**
   * Update payment status
   */
  /**
   * @requirement REQ-025 - Accept optional businessDate override; auto-derive if not supplied
   */
  static async updatePaymentStatus(
    orderId: string,
    paymentData: {
      paymentStatus: IOrder['paymentStatus'];
      paymentReference?: string;
      transactionReference?: string;
      paidAt?: Date;
      businessDate?: Date;
    }
  ): Promise<IOrder | null> {
    await connectDB();

    if (!Types.ObjectId.isValid(orderId)) {
      return null;
    }

    // REQ-123 — paying an order has one path (ADR-012).
    if (paymentData.paymentStatus === 'paid') {
      if (paymentData.paymentReference) {
        await Order.updateOne(
          { _id: orderId },
          { $set: { paymentReference: paymentData.paymentReference } }
        );
      }
      const { order } = await OrderService.markOrderPaid(
        orderId,
        'status_update',
        {
          transactionReference: paymentData.transactionReference,
          paidAt: paymentData.paidAt,
        }
      );
      return order;
    }

    const updateData: Record<string, unknown> = {
      paymentStatus: paymentData.paymentStatus,
    };

    if (paymentData.paymentReference) {
      updateData.paymentReference = paymentData.paymentReference;
    }
    if (paymentData.transactionReference) {
      updateData.transactionReference = paymentData.transactionReference;
    }
    if (paymentData.paidAt) {
      updateData.paidAt = paymentData.paidAt;
    }
    const order = await Order.findByIdAndUpdate(orderId, updateData, {
      new: true,
    }).lean();

    return order;
  }

  /**
   * REQ-123 (AC4, ADR-012) — the one idempotent path that marks a customer
   * order paid. The Paystack webhook, the redirect `verifyPayment` and
   * `updatePaymentStatus('paid')` all call it.
   *
   * The state change is a single conditional update (`paymentStatus != 'paid'`),
   * so when the webhook and the redirect race, exactly one caller wins and only
   * the winner runs the side effects: staff alert, rewards, kitchen event and
   * the customer's confirmation and receipt. A later call returns
   * `{ firstTime: false }` and does nothing. Side effects never throw.
   */
  static async markOrderPaid(
    orderId: string,
    source:
      | 'paystack_webhook'
      | 'payment_redirect'
      | 'status_update'
      | 'expiry_job',
    details: {
      transactionReference?: string;
      paidAt?: Date;
      paymentMethod?: string;
      channel?: string;
    } = {}
  ): Promise<{ order: IOrder | null; firstTime: boolean }> {
    await connectDB();

    if (!Types.ObjectId.isValid(orderId)) {
      return { order: null, firstTime: false };
    }

    const cutoff = await SystemSettingsService.getBusinessDayCutoff();
    const paidAt = details.paidAt ?? new Date();
    const businessDate = deriveBusinessDate(new Date(), cutoff);
    const method = (
      ['cash', 'card', 'transfer', 'ussd', 'phone'] as const
    ).find((m) => m === details.paymentMethod);
    const note = `Payment confirmed via ${source}${
      details.channel ? ` (${details.channel})` : ''
    }`;

    // A pipeline update lets the status move to 'confirmed' only from 'pending'
    // (a staff order already being prepared, or an order the expiry job
    // cancelled, keeps its status).
    const order = (await Order.findOneAndUpdate(
      {
        _id: new Types.ObjectId(orderId),
        paymentStatus: { $ne: 'paid' },
      },
      [
        {
          $set: {
            paymentStatus: 'paid',
            paidAt,
            businessDate,
            ...(details.transactionReference
              ? { transactionReference: details.transactionReference }
              : {}),
            ...(method ? { paymentMethod: method } : {}),
            status: {
              $cond: [{ $eq: ['$status', 'pending'] }, 'confirmed', '$status'],
            },
            statusHistory: {
              $concatArrays: [
                { $ifNull: ['$statusHistory', []] },
                [
                  {
                    status: {
                      $cond: [
                        { $eq: ['$status', 'pending'] },
                        'confirmed',
                        '$status',
                      ],
                    },
                    timestamp: new Date(),
                    note,
                  },
                ],
              ],
            },
          },
        },
      ],
      // Mongoose 9 rejects an array (pipeline) update unless this is set (REQ-140).
      { new: true, updatePipeline: true }
    ).lean()) as IOrder | null;

    if (!order) {
      // Already paid (or unknown id): idempotent no-op.
      const existing = (await Order.findById(orderId).lean()) as IOrder | null;
      return { order: existing, firstTime: false };
    }

    const orderIdStr = String(order._id);

    // An order the expiry job cancelled before this payment arrived: money is
    // in, the order stays cancelled, staff must refund or recover it (WA-11).
    if (order.status === 'cancelled') {
      try {
        const { IncidentEventService } = await import(
          '@/services/incident-event-service'
        );
        await IncidentEventService.recordIncident({
          kind: 'late_payment_on_cancelled_order',
          entityId: orderIdStr,
          summary: `Payment received for cancelled order ${order.orderNumber}`,
          errorDetails: { source, cancelReason: order.cancelReason ?? null },
        });
      } catch {
        // an incident write failure must not break payment confirmation
      }
      return { order, firstTime: true };
    }

    // ── first-time side effects (each isolated; none may throw) ──
    // REQ-122 — a paid customer order raises a staff alert.
    try {
      await StaffNotificationService.raiseForPaidOrder(order);
    } catch (error) {
      console.error('markOrderPaid: staff alert failed', orderIdStr, error);
    }

    let pointsEarned = 0;
    if (order.userId) {
      try {
        const { RewardsService } = await import('@/services/rewards-service');
        const reward = await RewardsService.calculateReward(
          order.userId.toString(),
          orderIdStr,
          order.total
        );
        if (reward && reward.rewardType === 'loyalty-points') {
          pointsEarned = Number(reward.rewardValue) || 0;
        }
      } catch (error) {
        console.error('markOrderPaid: reward failed', orderIdStr, error);
        try {
          const { IncidentEventService } = await import(
            '@/services/incident-event-service'
          );
          await IncidentEventService.recordIncident({
            kind: 'reward_grant_failed',
            entityId: orderIdStr,
            summary: `Reward calculation failed for order ${orderIdStr}`,
            errorDetails: {
              message: error instanceof Error ? error.message : String(error),
              userId: String(order.userId ?? ''),
            },
          });
        } catch {
          // IncidentEvent write failure must not abort payment confirmation
        }
      }
    }

    if (order.origin === 'customer') {
      // Customer orders only reach the kitchen once paid (REQ-KITCHEN-009).
      await OrderService.emitPaidOrderToKitchen(order);

      await OrderService.sendPaymentConfirmationMessages(order, {
        pointsEarned,
        paymentMethod: details.paymentMethod,
      });
    }

    return { order, firstTime: true };
  }

  /**
   * REQ-123 (AC4) — the kitchen event for a customer order, emitted once when
   * it is paid: `kitchen:new-order` (the kitchen display) and `order:created`
   * (the orders dashboard). Never throws.
   */
  private static async emitPaidOrderToKitchen(order: IOrder): Promise<void> {
    try {
      let customer: { name: string; email?: string; phone?: string } = {
        name: '',
      };
      if (order.userId) {
        try {
          const { default: UserModel } = await import('@/models/user-model');
          const user = await UserModel.findById(order.userId)
            .select('name email phone')
            .lean<{ name?: string; email?: string; phone?: string }>();
          customer = {
            name: user?.name ?? '',
            email: user?.email ?? '',
            phone: user?.phone ?? '',
          };
        } catch {
          // the card shows without the customer's name rather than not at all
        }
      }
      const { emitNewOrder } = await import('@/lib/socket-server');
      emitNewOrder({
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        orderType: order.orderType,
        itemCount: (order.items ?? []).length,
        total: order.total,
        items: (order.items ?? []).map((item) => ({
          menuItemId: item.menuItemId?.toString(),
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          portionSize: item.portionSize,
          subtotal: item.subtotal,
          customizations: item.customizations || [],
        })),
        customer,
        status: order.status,
        createdAt: new Date(
          (order.createdAt as unknown as string) ?? Date.now()
        ).toISOString(),
      });
      const { emitOrderCreatedEvent } = await import(
        '@/lib/socket-emit-helper'
      );
      await emitOrderCreatedEvent(order);
    } catch (error) {
      console.error(
        'markOrderPaid: kitchen emit failed',
        String(order._id),
        error
      );
    }
  }

  /**
   * REQ-123 — `order_confirmation` then `receipt`, through the consent-gated
   * NotificationService (writes NotificationLog). Never throws.
   */
  private static async sendPaymentConfirmationMessages(
    order: IOrder,
    ctx: { pointsEarned: number; paymentMethod?: string }
  ): Promise<void> {
    if (!order.userId) return;
    try {
      const { NotificationService } = await import(
        '@/services/notification-service'
      );
      const { orderConfirmationParams, receiptParams } = await import(
        '@/lib/whatsapp-template-params'
      );
      const { buildTrackingButtonSuffix } = await import(
        '@/lib/order-tracking-token'
      );
      const total = `₦${Math.round(order.total).toLocaleString('en-NG')}`;
      const userId = order.userId.toString();

      const confirmation = orderConfirmationParams({
        orderNumber: order.orderNumber,
        total,
        estimatedTime: `${order.estimatedWaitTime} minutes`,
      });
      await NotificationService.send({
        userId,
        templateKey: 'order_confirmation',
        whatsapp: { params: confirmation.bodyParams ?? [] },
      });

      const itemsList = (order.items ?? [])
        .map((i) => `${i.quantity}× ${i.name}`)
        .join(', ')
        .slice(0, 300);
      const receipt = receiptParams({
        orderNumber: order.orderNumber,
        orderId: buildTrackingButtonSuffix(String(order._id)),
        itemsList,
        total,
        paymentMethod: ctx.paymentMethod
          ? ctx.paymentMethod.charAt(0).toUpperCase() +
            ctx.paymentMethod.slice(1)
          : 'Paystack',
        pointsEarned: String(ctx.pointsEarned),
      });
      await NotificationService.send({
        userId,
        templateKey: 'receipt',
        whatsapp: {
          params: receipt.bodyParams ?? [],
          headerParams: receipt.headerParams,
          buttonParams: receipt.buttonParams,
        },
      });
    } catch (error) {
      console.error(
        'markOrderPaid: confirmation messages failed',
        String(order._id),
        error
      );
    }
  }

  /**
   * Cancel order
   */
  static async cancelOrder(
    orderId: string,
    reason?: string
  ): Promise<IOrder | null> {
    await connectDB();

    if (!Types.ObjectId.isValid(orderId)) {
      return null;
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return null;
    }

    // Only allow cancellation of pending or confirmed orders
    if (!['pending', 'confirmed'].includes(order.status)) {
      throw new Error('Order cannot be cancelled at this stage');
    }

    order.status = 'cancelled';
    order.statusHistory.push({
      status: 'cancelled',
      timestamp: new Date(),
      note: reason || 'Order cancelled by customer',
    });

    await order.save();

    // Restore inventory if it was deducted
    if (order.inventoryDeducted) {
      try {
        const InventoryService = (await import('./inventory-service')).default;
        await InventoryService.restoreStockForOrder(orderId);
      } catch (error) {
        console.error('Error restoring inventory:', error);
        try {
          const { IncidentEventService } = await import(
            './incident-event-service'
          );
          await IncidentEventService.recordIncident({
            kind: 'inventory_deduction_failed',
            entityId: orderId,
            summary: `Inventory restoration failed for cancelled order ${orderId}`,
            errorDetails: {
              message: error instanceof Error ? error.message : String(error),
            },
          });
        } catch {
          // IncidentEvent write failure must not abort the cancel
        }
      }
    }

    // Reverse loyalty points spent/earned on the order (REQ-048 / #117 P0 #2).
    // Logged, not swallowed silently: a failure here is lost customer value.
    if (order.userId) {
      try {
        const { PointsService } = await import('./points-service');
        await PointsService.reverseOrderTransactions(order.userId, orderId);
      } catch (error) {
        console.error(
          `[REQ-048] Failed to reverse points for cancelled order ${orderId}:`,
          error
        );
        try {
          const { IncidentEventService } = await import(
            './incident-event-service'
          );
          await IncidentEventService.recordIncident({
            kind: 'points_award_failed',
            entityId: orderId,
            summary: `Points reversal failed for cancelled order ${orderId}`,
            errorDetails: {
              message: error instanceof Error ? error.message : String(error),
              userId: String(order.userId),
            },
          });
        } catch {
          // IncidentEvent write failure must not abort the cancel
        }
      }
    }

    // Restore any rewards redeemed in the order back to active (REQ-048).
    try {
      const { RewardsService } = await import('./rewards-service');
      await RewardsService.restoreRedeemedRewards(orderId);
    } catch (error) {
      console.error(
        `[REQ-048] Failed to restore rewards for cancelled order ${orderId}:`,
        error
      );
      try {
        const { IncidentEventService } = await import(
          './incident-event-service'
        );
        await IncidentEventService.recordIncident({
          kind: 'reward_grant_failed',
          entityId: orderId,
          summary: `Reward restoration failed for cancelled order ${orderId}`,
          errorDetails: {
            message: error instanceof Error ? error.message : String(error),
          },
        });
      } catch {
        // IncidentEvent write failure must not abort the cancel
      }
    }

    return order.toObject();
  }

  /**
   * Soft-delete an order (ADR-002 — the document is never removed from
   * MongoDB; only `isDeleted`/`deletedAt`/`deletedBy` are set).
   *
   * Default path: allowed only when the order is already `cancelled` and
   * `paymentStatus` is not `'paid'` — nothing live to revert. Writes an
   * `order.delete` audit log.
   *
   * Super-admin path (`opts.superAdminOverride === true`): bypasses the
   * guard above. `opts.revertInventory === true` restores stock (if it
   * was deducted) and force-cancels the order if it wasn't already
   * cancelled. `opts.revertPayment === true` flips `paymentStatus` to
   * `'refunded'` (if currently `'paid'`) via `updatePaymentStatus`, so
   * `financial-report-service.ts` correctly excludes it. Either, both,
   * or neither may be chosen — independent of each other. The role gate
   * for the override lives in the calling action (`deleteOrderAction`).
   */
  static async deleteOrder(
    orderId: string,
    deletedBy: string,
    opts?: {
      superAdminOverride?: boolean;
      revertInventory?: boolean;
      revertPayment?: boolean;
      deletedByEmail?: string;
    }
  ): Promise<void> {
    await connectDB();

    const superAdminOverride = opts?.superAdminOverride === true;
    const revertInventory = opts?.revertInventory === true;
    const revertPayment = opts?.revertPayment === true;

    const order = await Order.findById(orderId);
    if (!order) {
      throw new Error('Order not found');
    }

    const isLive =
      order.status !== 'cancelled' || order.paymentStatus === 'paid';
    if (!superAdminOverride && isLive) {
      throw new Error(
        'Cannot delete a live order. Only a cancelled, unpaid order can be deleted without super-admin override.'
      );
    }

    const AuditLogService = (await import('./audit-log-service'))
      .AuditLogService;

    let inventoryReverted = false;
    if (superAdminOverride && revertInventory) {
      const wasDeducted = order.inventoryDeducted === true;
      if (wasDeducted) {
        const InventoryService = (await import('./inventory-service')).default;
        await InventoryService.restoreStockForOrder(orderId);
        inventoryReverted = true;
      }
      if (order.status !== 'cancelled') {
        // Targeted update (not `order.save()`) — mirrors
        // `TabService.deleteTab`'s revert path: avoids re-validating the
        // whole document (which can surprise-fail on legacy data) for a
        // status-only change.
        await Order.updateOne(
          { _id: orderId },
          {
            $set: { status: 'cancelled' },
            $push: {
              statusHistory: {
                status: 'cancelled',
                timestamp: new Date(),
                note: 'Order deleted by super-admin (restock inventory)',
              },
            },
          }
        );
        order.status = 'cancelled';
      }
    }

    let paymentReverted = false;
    if (superAdminOverride && revertPayment && order.paymentStatus === 'paid') {
      await OrderService.updatePaymentStatus(orderId, {
        paymentStatus: 'refunded',
      });
      paymentReverted = true;
    }

    await Order.updateOne(
      { _id: orderId },
      {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy,
        },
      }
    );

    await AuditLogService.createLog({
      userId: deletedBy,
      userEmail: opts?.deletedByEmail || 'unknown',
      userRole: superAdminOverride ? 'super-admin' : 'admin',
      action: 'order.delete',
      resource: 'order',
      resourceId: orderId,
      details: {
        orderNumber: order.orderNumber,
        ...(superAdminOverride
          ? {
              superAdminOverride: true,
              revertInventory,
              revertPayment,
              inventoryReverted,
              paymentReverted,
            }
          : {}),
      },
    });
  }

  /**
   * Add rating and review to completed order
   */
  static async addReview(
    orderId: string,
    rating: number,
    review?: string
  ): Promise<IOrder | null> {
    await connectDB();

    if (!Types.ObjectId.isValid(orderId)) {
      return null;
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return null;
    }

    // Only allow reviews for completed orders
    if (order.status !== 'completed') {
      throw new Error('Can only review completed orders');
    }

    order.rating = rating;
    if (review) {
      order.review = review;
    }

    await order.save();
    return order.toObject();
  }

  /**
   * Get active orders (for kitchen/admin dashboard)
   */
  static async getActiveOrders(orderType?: OrderType): Promise<IOrder[]> {
    await connectDB();

    const query: Record<string, unknown> = {
      status: { $in: ['confirmed', 'preparing', 'ready', 'out-for-delivery'] },
      // REQ-096 — exclude soft-deleted orders (ADR-002).
      isDeleted: { $ne: true },
      // REQ-123 (AC5) — paid-only gate: staff orders, or paid customer orders.
      ...LIVE_QUEUE_GATE,
    };

    if (orderType) {
      query.orderType = orderType;
    }

    const orders = await Order.find(query).sort({ createdAt: 1 }).lean();

    return orders;
  }

  /**
   * Get recent orders
   */
  static async getRecentOrders(limit: number = 10): Promise<IOrder[]> {
    await connectDB();

    // REQ-096 — exclude soft-deleted orders (ADR-002).
    const orders = await Order.find({ isDeleted: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return orders;
  }

  /**
   * Get order statistics
   */
  static async getOrderStats(
    startDate?: Date,
    endDate?: Date
  ): Promise<{
    totalOrders: number;
    totalRevenue: number;
    averageOrderValue: number;
    ordersByStatus: Record<OrderStatus, number>;
    ordersByType: Record<OrderType, number>;
    /**
     * Per-type revenue (sum of `Order.total` grouped by `Order.orderType`).
     * Companion to `ordersByType` — counts answer "how many", this answers
     * "how much". Every enum value is present (0 when absent) so the
     * caller can iterate the canonical display order without null-checks.
     */
    revenueByType: Record<OrderType, number>;
  }> {
    await connectDB();

    const dateQuery: Record<string, unknown> = {};
    if (startDate || endDate) {
      const createdAtQuery: Record<string, Date> = {};
      if (startDate) {
        createdAtQuery.$gte = startDate;
      }
      if (endDate) {
        createdAtQuery.$lte = endDate;
      }
      dateQuery.createdAt = createdAtQuery;
    }

    const [totalStats, statusStats, typeStats] = await Promise.all([
      Order.aggregate([
        { $match: dateQuery },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            totalRevenue: { $sum: '$total' },
          },
        },
      ]),
      Order.aggregate([
        { $match: dateQuery },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      // Single pipeline returns both count + revenue per orderType.
      // One round-trip; no extra query vs the previous count-only shape.
      Order.aggregate([
        { $match: dateQuery },
        {
          $group: {
            _id: '$orderType',
            count: { $sum: 1 },
            revenue: { $sum: '$total' },
          },
        },
      ]),
    ]);

    const stats = totalStats[0] || { totalOrders: 0, totalRevenue: 0 };
    const ordersByStatus = statusStats.reduce(
      (acc, item) => {
        acc[item._id as OrderStatus] = item.count;
        return acc;
      },
      {} as Record<OrderStatus, number>
    );
    const ordersByType: Record<OrderType, number> = {
      'dine-in': 0,
      delivery: 0,
      pickup: 0,
      'pay-now': 0,
    };
    const revenueByType: Record<OrderType, number> = {
      'dine-in': 0,
      delivery: 0,
      pickup: 0,
      'pay-now': 0,
    };
    for (const item of typeStats) {
      const t = item._id as OrderType | null;
      if (t && t in ordersByType) {
        ordersByType[t] = item.count ?? 0;
        revenueByType[t] = item.revenue ?? 0;
      }
    }

    return {
      totalOrders: stats.totalOrders,
      totalRevenue: stats.totalRevenue,
      averageOrderValue:
        stats.totalOrders > 0 ? stats.totalRevenue / stats.totalOrders : 0,
      ordersByStatus,
      ordersByType,
      revenueByType,
    };
  }

  /**
   * @requirement REQ-139 — the bill of a single order excluding tip:
   * subtotal + serviceFee + tax + deliveryFee − discount.
   */
  private static orderBillNaira(order: {
    subtotal: number;
    serviceFee?: number;
    tax?: number;
    deliveryFee?: number;
    discount?: number;
  }): number {
    return (
      (order.subtotal ?? 0) +
      (order.serviceFee ?? 0) +
      (order.tax ?? 0) +
      (order.deliveryFee ?? 0) -
      (order.discount ?? 0)
    );
  }

  private static payableLinesOf(order: {
    _id: unknown;
    orderNumber?: string;
    items: IOrder['items'];
    subtotal: number;
    serviceFee?: number;
    tax?: number;
    deliveryFee?: number;
    discount?: number;
  }): PayableLine[] {
    return buildPayableLines(
      [
        {
          id: String(order._id),
          orderNumber: order.orderNumber,
          items: order.items,
        },
      ],
      toKobo(OrderService.orderBillNaira(order))
    );
  }

  /**
   * @requirement REQ-139 AC2 — payable item lines of a single order, for the
   * partial-payment dialog.
   */
  static async getPaymentLines(
    orderId: string
  ): Promise<Array<Omit<PayableLine, 'amountKobo'> & { amount: number }>> {
    await connectDB();
    const order = await Order.findById(orderId).lean();
    if (!order) throw new Error('Order not found');
    return OrderService.payableLinesOf(order as never).map(
      ({ amountKobo, ...rest }) => ({ ...rest, amount: amountKobo / 100 })
    );
  }

  /**
   * @requirement REQ-139 AC2, AC3–AC6 — partial payment on a single (non-tab)
   * order, covering the selected item lines (ADR-017).
   */
  static async recordPartialOrderPayment(params: {
    orderId: string;
    selectedLines: LineRef[];
    amount: number;
    note: string;
    paymentType: 'cash' | 'transfer' | 'card';
    paymentReference?: string;
    processedBy: string;
    tipAmount?: number;
    tipPaymentMethod?: 'cash' | 'transfer' | 'card';
  }): Promise<IOrder> {
    await connectDB();

    if (!Types.ObjectId.isValid(params.orderId)) {
      throw new Error('Invalid order ID');
    }
    const order = await Order.findById(params.orderId);
    if (!order) throw new Error('Order not found');
    if (order.tabId) {
      throw new Error(
        'This order is on a tab. Take the partial payment from the tab.'
      );
    }
    if (order.status === 'cancelled') {
      throw new Error('Cannot process payment for cancelled orders');
    }
    if (order.paymentStatus === 'paid') {
      throw new Error('This order has already been paid');
    }
    if (!params.note || !params.note.trim()) {
      throw new Error('A note is required for partial payments');
    }
    const tipAmount = params.tipAmount ?? 0;
    if (!Number.isFinite(tipAmount) || tipAmount < 0) {
      throw new Error('tipAmount must be a non-negative number');
    }
    if (tipAmount > 0 && !params.tipPaymentMethod) {
      throw new Error('tipPaymentMethod is required when tipAmount > 0');
    }

    const lines = OrderService.payableLinesOf(order as never);
    const byKey = new Map(lines.map((l) => [l.key, l]));
    const verdict = validatePartialSelection({
      lines: lines.map((l) => ({
        key: l.key,
        amountKobo: l.amountKobo,
        paid: l.paid,
      })),
      selected: params.selectedLines.map(lineKey),
      amountNaira: params.amount,
    });
    if (!verdict.ok) throw new Error(verdict.message);
    if (verdict.settlesAll) {
      throw new Error(
        'These items are everything still unpaid, so this settles the order. Use Complete Payment instead.'
      );
    }

    const allocation = params.selectedLines.map((ref) => {
      const l = byKey.get(lineKey(ref)) as PayableLine;
      return {
        orderId: new Types.ObjectId(ref.orderId),
        lineIndex: ref.lineIndex,
        name: l.name,
        quantity: l.quantity,
        amount: l.amountKobo / 100,
      };
    });
    const refs = allocation.map((a) => ({
      orderId: a.orderId.toString(),
      lineIndex: a.lineIndex,
    }));

    const paymentId = new Types.ObjectId();
    const paidAt = new Date();
    const paymentBusinessDate = deriveBusinessDate(
      paidAt,
      await SystemSettingsService.getBusinessDayCutoff()
    );
    await markLinesPaid(refs, paymentId, paidAt);

    try {
      const res = await Order.updateOne(
        { _id: order._id, paymentStatus: { $ne: 'paid' } },
        {
          $push: {
            partialPayments: {
              _id: paymentId,
              amount: params.amount,
              note: params.note.trim(),
              paymentType: params.paymentType,
              paymentReference: params.paymentReference,
              processedBy: new Types.ObjectId(params.processedBy),
              paidAt,
              businessDate: paymentBusinessDate,
              tipAmount,
              ...(params.tipPaymentMethod
                ? { tipPaymentMethod: params.tipPaymentMethod }
                : {}),
              allocation,
            },
          },
        }
      );
      if (res.modifiedCount !== 1) {
        throw new Error('This order was paid in the meantime. Reload it.');
      }
    } catch (err) {
      await unmarkLinesPaid(refs, paymentId);
      throw err;
    }

    try {
      const { AuditLogService } = await import('./audit-log-service');
      await AuditLogService.createLog({
        userId: params.processedBy,
        userEmail: 'unknown',
        userRole: 'admin',
        action: 'order.partial_payment',
        resource: 'order',
        resourceId: params.orderId,
        details: {
          orderNumber: order.orderNumber,
          amount: params.amount,
          paymentType: params.paymentType,
          items: allocation.map((a) => ({
            lineIndex: a.lineIndex,
            name: a.name,
            quantity: a.quantity,
            amount: a.amount,
          })),
        },
      });
    } catch (error) {
      console.error('Error creating audit log:', error);
    }

    const updated = await Order.findById(params.orderId).lean();
    return JSON.parse(JSON.stringify(updated));
  }

  /**
   * Complete order payment manually (admin)
   * For cash, transfer, or POS card payments.
   *
   * @requirement REQ-035 — accepts optional `tipAmount` + `tipPaymentMethod`.
   * Validates: tipAmount >= 0; if tipAmount > 0 then tipPaymentMethod must be
   * supplied and in PAYMENT_METHODS_EXPRESS. Persists both fields. Order.total
   * already includes the tip (existing behaviour from REQ-013 era).
   */
  static async completeOrderPaymentManually(params: {
    orderId: string;
    paymentType: 'cash' | 'transfer' | 'card';
    paymentReference: string;
    comments?: string;
    processedByAdminId: string;
    tipAmount?: number;
    tipPaymentMethod?: 'cash' | 'transfer' | 'card';
  }): Promise<IOrder> {
    await connectDB();

    if (!Types.ObjectId.isValid(params.orderId)) {
      throw new Error('Invalid order ID');
    }

    // REQ-035 — guard tip params before touching the DB.
    const tipAmount = params.tipAmount ?? 0;
    if (!Number.isFinite(tipAmount) || tipAmount < 0) {
      throw new Error('tipAmount must be a non-negative number');
    }
    if (tipAmount > 0) {
      if (!params.tipPaymentMethod) {
        throw new Error('tipPaymentMethod is required when tipAmount > 0');
      }
      if (!['cash', 'transfer', 'card'].includes(params.tipPaymentMethod)) {
        throw new Error(
          `tipPaymentMethod must be one of cash/transfer/card; got ${params.tipPaymentMethod}`
        );
      }
    }

    const order = await Order.findById(params.orderId);
    if (!order) {
      throw new Error('Order not found');
    }

    if (order.paymentStatus === 'paid') {
      throw new Error('This order has already been paid');
    }

    if (order.status === 'cancelled') {
      throw new Error('Cannot process payment for cancelled orders');
    }

    // Check if order belongs to a settling tab
    if (order.tabId) {
      const TabModel = (await import('@/models/tab-model')).default;
      const tab = await TabModel.findById(order.tabId);
      if (tab && tab.status === 'settling') {
        throw new Error(
          'Cannot process payment for orders in settling tabs. Please process payment through the tab.'
        );
      }
    }

    // Validate payment reference
    if (!params.paymentReference || params.paymentReference.trim().length < 3) {
      throw new Error('Payment reference must be at least 3 characters');
    }

    // Update order payment status
    order.paymentStatus = 'paid';
    order.paymentMethod = params.paymentType;
    order.paymentReference = params.paymentReference;
    order.paidAt = new Date();

    // REQ-035 — persist tip fields. For express-flow orders, `total` is
    // bill-only (subtotal). For customer-checkout orders, `total` is
    // already inflated by tipAmount upstream (see app/actions/payment/
    // payment-actions.ts). Either way, this service just stores what
    // was passed in; the daily-report aggregator pulls tipsBreakdown
    // from `tipAmount` and `tipPaymentMethod` directly.
    if (tipAmount > 0) {
      order.tipAmount = tipAmount;
      order.tipPaymentMethod = params.tipPaymentMethod;
    }
    if ((params as any).businessDate) {
      order.businessDate = (params as any).businessDate;
    } else {
      const cutoff = await SystemSettingsService.getBusinessDayCutoff();
      order.businessDate = deriveBusinessDate(new Date(), cutoff);
    }

    // Update order status to confirmed if still pending
    if (order.status === 'pending') {
      order.status = 'confirmed';
      order.statusHistory.push({
        status: 'confirmed',
        timestamp: new Date(),
        note: `Payment confirmed manually by admin (${params.paymentType})`,
      });
    }

    // REQ-139 — a full payment settles every line still unpaid after any
    // earlier partial payments.
    for (const line of order.items ?? []) {
      if (!line.paidAt) line.paidAt = order.paidAt;
    }

    await order.save();

    // REQ-066 — inventory deduction is OWNED by `OrderService.completeOrder`
    // (kitchen-display completion). Manual payment capture flips status
    // to `confirmed`; the order still moves through the kitchen-display
    // lifecycle to `completed` where the deduction fires.

    // Calculate and issue rewards if user is logged in
    if (order.userId) {
      try {
        const { RewardsService } = await import('./rewards-service');
        await RewardsService.calculateReward(
          order.userId.toString(),
          params.orderId,
          order.total
        );
      } catch (error) {
        console.error('Error calculating rewards:', error);
        try {
          const { IncidentEventService } = await import(
            './incident-event-service'
          );
          await IncidentEventService.recordIncident({
            kind: 'reward_grant_failed',
            entityId: params.orderId,
            summary: `Reward calculation failed for order ${params.orderId}`,
            errorDetails: {
              message: error instanceof Error ? error.message : String(error),
              userId: String(order.userId),
            },
          });
        } catch {
          // IncidentEvent write failure must not abort the payment capture
        }
      }
    }

    // Create audit log
    try {
      const { AuditLogService } = await import('./audit-log-service');
      const UserModel = (await import('@/models/user-model')).default;
      const admin = await UserModel.findById(params.processedByAdminId);

      await AuditLogService.createLog({
        userId: params.processedByAdminId,
        userEmail: admin?.email || 'unknown',
        userRole: admin?.role || 'admin',
        action: 'order.manual_payment',
        resource: 'order',
        resourceId: params.orderId,
        details: {
          orderNumber: order.orderNumber,
          paymentType: params.paymentType,
          paymentReference: params.paymentReference,
          comments: params.comments,
          totalAmount: order.total,
        },
      });
    } catch (error) {
      console.error('Error creating audit log:', error);
    }

    return order.toObject();
  }

  /**
   * @requirement REQ-066 — Canonical completion chokepoint
   *
   * The ONLY place in the codebase that sets `Order.status = 'completed'`
   * and triggers the inventory deduction. The kitchen-display action
   * (and any other admin path that wants to complete an order) routes
   * through here. The 6 historical inline `deductStockForOrder` call
   * sites (OrderService.createOrder + captureManualPayment, both payment
   * webhooks, both TabService sites) have been removed.
   *
   * On a deduction throw the function writes an `IncidentEvent` row
   * tagged `inventory_deduction_failed` and returns success — the kitchen
   * workflow MUST NOT stall on an inventory-side error. The 15-min
   * reconciliation cron retries from there.
   */
  static async completeOrder(opts: {
    orderId: string;
    actorUserId: string;
    actorRole: string;
    note?: string;
  }): Promise<{
    success: boolean;
    error?: string;
    alreadyCompleted?: boolean;
    /**
     * REQ-066 AC9 — set when the kitchen-completion succeeded (status flipped,
     * IncidentEvent written) but the inventory deduction threw. Callers use
     * this to surface a UI warning instead of a "Success" toast.
     */
    deductionFailed?: boolean;
    deductionError?: string;
  }> {
    await connectDB();

    if (!Types.ObjectId.isValid(opts.orderId)) {
      return { success: false, error: 'Invalid order ID' };
    }

    const order = await Order.findById(opts.orderId);
    if (!order) {
      return { success: false, error: 'Order not found' };
    }

    if (order.status === 'cancelled') {
      return { success: false, error: 'Cannot complete a cancelled order' };
    }

    if (order.status === 'completed' && order.inventoryDeducted) {
      return { success: true, alreadyCompleted: true };
    }

    const previousStatus = order.status;
    if (order.status !== 'completed') {
      order.status = 'completed';
      order.statusHistory.push({
        status: 'completed',
        timestamp: new Date(),
        note: opts.note ?? `Completed by ${opts.actorRole}`,
      });
    }

    let incidentWritten = false;
    let deductionError: string | undefined;
    if (!order.inventoryDeducted) {
      try {
        const InventoryService = (await import('./inventory-service')).default;
        const result = await InventoryService.deductStockForOrder(opts.orderId);

        order.inventoryDeductionDetails = result.results.map((r) => ({
          menuItemId: new Types.ObjectId(r.menuItemId),
          itemName: r.itemName,
          status: r.status === 'skipped' ? 'deducted' : r.status,
          error: r.error,
          deductedAt:
            r.status === 'deducted' || r.status === 'skipped'
              ? new Date()
              : undefined,
          quantity: r.quantity,
          linkedDeductions: r.linkedResults.map((lr) => ({
            inventoryId: new Types.ObjectId(lr.inventoryId),
            status: lr.status,
            error: lr.error,
          })),
        }));

        if (result.allSucceeded) {
          order.inventoryDeducted = true;
          order.inventoryDeductedAt = new Date();
          order.inventoryDeductedBy =
            opts.actorUserId as unknown as Types.ObjectId;
        } else {
          deductionError = 'Some items could not be deducted';
          try {
            const { IncidentEventService } = await import(
              './incident-event-service'
            );
            await IncidentEventService.recordIncident({
              kind: 'inventory_deduction_failed',
              entityId: opts.orderId,
              summary: 'Partial inventory deduction failure',
              errorDetails: {
                message: deductionError,
                actorUserId: opts.actorUserId,
                actorRole: opts.actorRole,
                deductedItems: result.results.filter(
                  (r) => r.status === 'deducted'
                ),
                failedItems: result.results.filter(
                  (r) => r.status === 'failed'
                ),
                skippedItems: result.results.filter(
                  (r) => r.status === 'skipped'
                ),
              },
            });
            incidentWritten = true;
          } catch (logErr) {
            console.error(
              '[OrderService.completeOrder] IncidentEvent write also failed:',
              logErr
            );
          }
        }
      } catch (error) {
        deductionError = error instanceof Error ? error.message : String(error);
        try {
          const { IncidentEventService } = await import(
            './incident-event-service'
          );
          await IncidentEventService.recordIncident({
            kind: 'inventory_deduction_failed',
            entityId: opts.orderId,
            summary: 'deductStockForOrder threw during kitchen completion',
            errorDetails: {
              message: deductionError,
              actorUserId: opts.actorUserId,
              actorRole: opts.actorRole,
            },
          });
          incidentWritten = true;
        } catch (logErr) {
          console.error(
            '[OrderService.completeOrder] IncidentEvent write also failed:',
            logErr
          );
        }
      }
    }

    await order.save();

    try {
      const { AuditLogService } = await import('./audit-log-service');
      const UserModel = (await import('@/models/user-model')).default;
      const actor = await UserModel.findById(opts.actorUserId);

      await AuditLogService.createLog({
        userId: opts.actorUserId,
        userEmail: actor?.email || `${opts.actorRole}@system.local`,
        userRole: opts.actorRole,
        action: 'order.update',
        resource: 'order',
        resourceId: opts.orderId,
        details: {
          previousStatus,
          newStatus: 'completed',
          inventoryDeducted: order.inventoryDeducted,
          incidentWritten,
        },
      });
    } catch (error) {
      console.error(
        '[OrderService.completeOrder] audit log write failed:',
        error
      );
    }

    if (deductionError !== undefined) {
      return { success: true, deductionFailed: true, deductionError };
    }
    return { success: true };
  }

  /**
   * @requirement REQ-066 AC5 — Stale-paid-order visibility scan
   *
   * Read-only scan called from the 15-min reconciliation cron. For every
   * order matching (paymentStatus=paid AND status NOT IN [completed,
   * cancelled] AND createdAt older than the threshold), writes an
   * `IncidentEvent` tagged `stale_paid_order` so the `/dashboard/incidents`
   * panel surfaces it. **Never mutates Order.status** — the operator's
   * contract is that ONLY kitchen-display staff may complete an order.
   *
   * Dedup is delegated to `IncidentEventService.dedupRecent` (24h window
   * keyed on kind + entityId) so the same stuck order doesn't generate
   * 96 rows over 24h of cron cycles.
   */
  static async scanStalePaidOrders(opts: {
    thresholdHours: number;
    limit?: number;
  }): Promise<{ scanned: number; flagged: number; skippedAsDup: number }> {
    await connectDB();
    const { IncidentEventService } = await import('./incident-event-service');

    const olderThan = new Date(
      Date.now() - opts.thresholdHours * 60 * 60 * 1000
    );

    const orders = await Order.find({
      paymentStatus: 'paid',
      status: { $nin: ['completed', 'cancelled'] },
      createdAt: { $lt: olderThan },
    })
      .sort({ createdAt: 1 })
      .limit(opts.limit ?? 100)
      .lean<
        Array<{
          _id: { toString: () => string };
          orderNumber: string;
          status: string;
          paymentStatus: string;
          createdAt: Date;
        }>
      >();

    let flagged = 0;
    let skippedAsDup = 0;

    for (const order of orders) {
      const entityId = order._id.toString();
      const already = await IncidentEventService.dedupRecent({
        kind: 'stale_paid_order',
        entityId,
        withinHours: 24,
      });
      if (already) {
        skippedAsDup += 1;
        continue;
      }
      const ageHours = (
        (Date.now() - new Date(order.createdAt).getTime()) /
        (60 * 60 * 1000)
      ).toFixed(1);
      try {
        await IncidentEventService.recordIncident({
          kind: 'stale_paid_order',
          entityId,
          summary: `Paid order ${order.orderNumber} stuck at status='${order.status}' for ${ageHours}h`,
          errorDetails: {
            orderNumber: order.orderNumber,
            status: order.status,
            createdAt: order.createdAt,
            ageHours: Number(ageHours),
          },
        });
        flagged += 1;
      } catch (error) {
        console.error(
          '[OrderService.scanStalePaidOrders] IncidentEvent write failed:',
          error
        );
      }
    }

    return { scanned: orders.length, flagged, skippedAsDup };
  }
}
