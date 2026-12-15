/**
 * @requirement REQ-013 - Propagate payment method to orders on tab close
 */
import { Types } from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import TabModel from '@/models/tab-model';
import OrderModel from '@/models/order-model';
import { ITab, IOrder, IRewardRule } from '@/interfaces';
import SettingsService from './settings-service';
import { deriveBusinessDate } from '@/lib/business-date';
import { SystemSettingsService } from './system-settings-service';
import { RewardsService } from './rewards-service';
import {
  buildPayableLines,
  lineKey,
  toKobo,
  validatePartialSelection,
  type LineRef,
  type PayableLine,
} from '@/lib/payment-allocation';
import { markLinesPaid, unmarkLinesPaid } from './payment-allocation-service';

/**
 * Tab Service
 * Handles all tab-related business logic for dine-in orders
 */
export class TabService {
  /**
   * Generate a unique tab number
   */
  private static generateTabNumber(tableNumber: string): string {
    const timestamp = Date.now().toString().slice(-6);
    return `TAB-${tableNumber}-${timestamp}`;
  }

  /**
   * Create a new tab
   */
  static async createTab(params: {
    tableNumber: string;
    userId?: string;
    createdBy?: string;
    createdByRole?: import('@/interfaces').UserRole;
    openedByStaffId?: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    guestId?: string;
  }): Promise<ITab> {
    await connectDB();

    const tabNumber = this.generateTabNumber(params.tableNumber);

    const tab = await TabModel.create({
      tabNumber,
      tableNumber: params.tableNumber,
      userId: params.userId ? new Types.ObjectId(params.userId) : undefined,
      createdBy: params.createdBy
        ? new Types.ObjectId(params.createdBy)
        : undefined,
      createdByRole: params.createdByRole || 'customer',
      openedByStaffId: params.openedByStaffId
        ? new Types.ObjectId(params.openedByStaffId)
        : undefined,
      customerName: params.customerName,
      customerEmail: params.customerEmail,
      customerPhone: params.customerPhone,
      guestId: params.guestId,
      status: 'open',
      orders: [],
      subtotal: 0,
      serviceFee: 0,
      tax: 0,
      deliveryFee: 0,
      discountTotal: 0,
      tipAmount: 0,
      total: 0,
      paymentStatus: 'pending',
      openedAt: new Date(),
    });

    return JSON.parse(JSON.stringify(tab.toObject()));
  }

  /**
   * Get open tab for a user
   */
  static async getOpenTabForUser(userId: string): Promise<ITab | null> {
    await connectDB();

    const tab = await TabModel.findOne({
      userId: new Types.ObjectId(userId),
      status: 'open',
    })
      .populate('orders')
      .lean();

    return tab ? JSON.parse(JSON.stringify(tab)) : null;
  }

  /**
   * Get open tab for a guest
   */
  static async getOpenTabForGuest(guestId: string): Promise<ITab | null> {
    await connectDB();

    const tab = await TabModel.findOne({
      guestId,
      status: 'open',
    })
      .populate('orders')
      .lean();

    return tab ? JSON.parse(JSON.stringify(tab)) : null;
  }

  /**
   * Get open tab for a table
   */
  static async getOpenTabForTable(tableNumber: string): Promise<ITab | null> {
    await connectDB();

    const tab = await TabModel.findOne({
      tableNumber,
      status: 'open',
    })
      .populate('orders')
      .lean();

    return tab ? JSON.parse(JSON.stringify(tab)) : null;
  }

  /**
   * Get open tab for a specific customer
   * Used by admins to check if customer has open tab
   */
  static async getOpenTabForCustomer(customerId: string): Promise<ITab | null> {
    await connectDB();

    const tab = await TabModel.findOne({
      userId: new Types.ObjectId(customerId),
      status: 'open',
    })
      .populate('orders')
      .lean();

    return tab ? JSON.parse(JSON.stringify(tab)) : null;
  }

  /**
   * Get tab by ID
   */
  static async getTabById(tabId: string): Promise<ITab | null> {
    await connectDB();

    const tab = await TabModel.findById(tabId).populate('orders').lean();

    return tab ? JSON.parse(JSON.stringify(tab)) : null;
  }

  /**
   * Add order to tab and recalculate totals
   */
  static async addOrderToTab(tabId: string, orderId: string): Promise<ITab> {
    await connectDB();

    const tab = await TabModel.findById(tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    if (tab.status !== 'open') {
      throw new Error('Cannot add orders to a closed tab');
    }

    // Add order to tab
    if (!tab.orders.includes(new Types.ObjectId(orderId))) {
      tab.orders.push(new Types.ObjectId(orderId));
      await tab.save();
    }

    // REQ-108 — this is the single chokepoint every "attach order to tab"
    // call site goes through. Previously only `tab.orders[]` was updated
    // here, leaving `Order.tabId` unset unless the caller separately set it
    // on creation (only `payment-actions.ts` did). `updateOrderStatusAction`'s
    // auto-cash-mark guard relies on `Order.tabId` to exclude tab orders —
    // an unset `tabId` made that guard fail open, so tab orders created via
    // the public ordering API or `expressCreateOrderAction` were falsely
    // marked paid-in-cash on kitchen completion. Setting it here, always,
    // makes every current and future attach path correct without relying on
    // each caller to remember.
    await OrderModel.updateOne(
      { _id: new Types.ObjectId(orderId) },
      { $set: { tabId: tab._id } }
    );

    // Recalculate tab totals
    await this.recalculateTabTotals(tabId);

    // Get and return the updated tab
    const updatedTab = await TabModel.findById(tabId).lean();
    return JSON.parse(JSON.stringify(updatedTab));
  }

  /**
   * Recalculate tab totals based on all orders
   */
  static async recalculateTabTotals(tabId: string): Promise<ITab> {
    await connectDB();

    const tab = await TabModel.findById(tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    // Get all orders for this tab (both from orders array and by tabId)
    // Exclude cancelled orders from calculation
    const orders = await OrderModel.find({
      $or: [{ _id: { $in: tab.orders } }, { tabId: new Types.ObjectId(tabId) }],
      status: { $ne: 'cancelled' }, // Exclude cancelled orders
    }).lean();

    // Calculate subtotal from all non-cancelled orders
    const subtotal = orders.reduce((sum, order) => sum + order.subtotal, 0);

    // Calculate fees using SettingsService (dine-in type)
    const totals = await SettingsService.calculateOrderTotals(
      subtotal,
      'dine-in'
    );

    // Update tab with calculated values
    tab.subtotal = subtotal;
    tab.serviceFee = totals.serviceFee;
    tab.tax = totals.tax;
    tab.deliveryFee = 0; // Always 0 for dine-in

    // Calculate total (subtotal + fees - discounts + tip)
    tab.total =
      tab.subtotal +
      tab.serviceFee +
      tab.tax -
      tab.discountTotal +
      tab.tipAmount;

    await tab.save();

    return JSON.parse(JSON.stringify(tab.toObject()));
  }

  /**
   * Prepare tab for checkout (calculate totals with rewards)
   */
  static async prepareTabForCheckout(
    tabId: string,
    tipAmount: number = 0
  ): Promise<{
    tab: ITab;
    eligibleRewards: IRewardRule[];
  }> {
    await connectDB();

    const tab = await TabModel.findById(tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    if (tab.status === 'closed') {
      throw new Error('Tab is already closed');
    }

    // Update tip amount
    tab.tipAmount = tipAmount;

    // Recalculate totals
    await this.recalculateTabTotals(tabId);

    // Get updated tab
    const updatedTab = await TabModel.findById(tabId).lean();

    // Eligible reward rules for this tab's subtotal (REQ-048 / #117 P0 #4).
    const eligibleRewards = await RewardsService.getEligibleRules(
      updatedTab!.subtotal
    );

    return JSON.parse(
      JSON.stringify({
        tab: updatedTab!,
        eligibleRewards,
      })
    );
  }

  /**
   * Apply discount to tab (from rewards)
   */
  static async applyDiscountToTab(
    tabId: string,
    discountAmount: number
  ): Promise<ITab> {
    await connectDB();

    const tab = await TabModel.findById(tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    tab.discountTotal += discountAmount;

    // Recalculate total
    tab.total =
      tab.subtotal +
      tab.serviceFee +
      tab.tax -
      tab.discountTotal +
      tab.tipAmount;

    await tab.save();

    return JSON.parse(JSON.stringify(tab.toObject()));
  }

  /**
   * Mark tab as paid
   */
  /**
   * @requirement REQ-025 - Accept optional businessDate override; auto-derive if not supplied
   */
  static async markTabPaid(
    tabId: string,
    paymentReference: string,
    transactionReference: string,
    businessDate?: Date
  ): Promise<ITab> {
    await connectDB();

    const tab = await TabModel.findById(tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    const resolvedBusinessDate =
      businessDate ??
      deriveBusinessDate(
        new Date(),
        await SystemSettingsService.getBusinessDayCutoff()
      );
    tab.status = 'closed';
    tab.paymentStatus = 'paid';
    tab.paymentReference = paymentReference;
    tab.transactionReference = transactionReference;
    tab.paidAt = new Date();
    tab.closedAt = new Date();
    tab.businessDate = resolvedBusinessDate;

    await tab.save();

    /**
     * @requirement REQ-013 - Set paymentMethod on orders for accurate daily report
     * For gateway payments, map to the closest manual equivalent.
     * Gateway methods (card/transfer/ussd/phone) are preserved as-is since
     * the Order model enum supports them.
     * @requirement REQ-085 - Do NOT reset order `status` — kitchen workflow owns it.
     * Only payment-related fields are updated here.
     */
    await OrderModel.updateMany(
      { _id: { $in: tab.orders } },
      {
        $set: {
          paymentStatus: 'paid',
          paidAt: new Date(),
          paymentMethod: 'card',
          businessDate: resolvedBusinessDate,
        },
      }
    );

    // REQ-066 — tab orders flow through the kitchen-display individually
    // and inventory deduction is OWNED by `OrderService.completeOrder`
    // at the kitchen-completion step. No tab-side deduction.

    return JSON.parse(JSON.stringify(tab.toObject()));
  }

  /**
   * List all open tabs (for dashboard)
   */
  static async listOpenTabs(filters?: {
    tableNumber?: string;
    userId?: string;
    openedByStaffId?: string;
    customerEmail?: string;
    guestId?: string;
  }): Promise<ITab[]> {
    await connectDB();

    const query: any = { status: 'open' };

    if (filters?.tableNumber) {
      query.tableNumber = filters.tableNumber;
    }
    if (filters?.userId) {
      query.userId = new Types.ObjectId(filters.userId);
    }
    if (filters?.customerEmail) {
      query.customerEmail = filters.customerEmail;
    }
    if (filters?.guestId) {
      query.guestId = filters.guestId;
    }
    if (filters?.openedByStaffId) {
      query.openedByStaffId = new Types.ObjectId(filters.openedByStaffId);
    }

    const tabs = await TabModel.find(query).sort({ openedAt: -1 }).lean();

    // Ensure complete serialization to prevent client component errors
    return JSON.parse(JSON.stringify(tabs));
  }

  /**
   * List all tabs for a user (regardless of status)
   */
  static async listAllTabsForUser(userId: string): Promise<ITab[]> {
    await connectDB();

    const tabs = await TabModel.find({
      userId: new Types.ObjectId(userId),
    })
      .sort({ openedAt: -1 })
      .lean();

    // Ensure complete serialization to prevent client component errors
    return JSON.parse(JSON.stringify(tabs));
  }

  /**
   * List tabs for a user with filtering options
   */
  static async listTabsWithFilters(
    userId: string,
    filters: {
      statuses?: string[];
      startDate?: Date;
      endDate?: Date;
    }
  ): Promise<ITab[]> {
    await connectDB();

    const query: any = {
      userId: new Types.ObjectId(userId),
    };

    // Filter by status
    if (filters.statuses && filters.statuses.length > 0) {
      query.status = { $in: filters.statuses };
    }

    // Filter by date range
    if (filters.startDate || filters.endDate) {
      query.openedAt = {};
      if (filters.startDate) {
        query.openedAt.$gte = filters.startDate;
      }
      if (filters.endDate) {
        // Set to end of day
        const endOfDay = new Date(filters.endDate);
        endOfDay.setHours(23, 59, 59, 999);
        query.openedAt.$lte = endOfDay;
      }
    }

    const tabs = await TabModel.find(query).sort({ openedAt: -1 }).lean();

    // Ensure complete serialization to prevent client component errors
    return JSON.parse(JSON.stringify(tabs));
  }

  /**
   * List all tabs (admin/staff) with filtering + offset pagination.
   *
   * `skip` + `limit` follow the same pattern as `AuditLogService.getLogs`
   * and `OrderService.getOrdersByUserId`. Default page size is 25; pass
   * `limit: 0` (or no pagination args) to get the legacy "all rows"
   * behaviour for callers that still need it.
   *
   * Returns `{ tabs, total }` so the UI can render Page X of Y without
   * a second count round-trip.
   */
  static async listAllTabsWithFilters(filters: {
    statuses?: string[];
    startDate?: Date;
    endDate?: Date;
    reconciled?: 'all' | 'reconciled' | 'not-reconciled';
    /** REQ-099 AC2 — isolate written-off tabs, independent of `statuses`. */
    writtenOffOnly?: boolean;
    skip?: number;
    limit?: number;
  }): Promise<{ tabs: ITab[]; total: number }> {
    await connectDB();

    const query: any = {};

    // Filter by status. `writtenOffOnly` is additive (OR), not exclusive —
    // it surfaces written-off tabs regardless of which status checkboxes
    // are checked (REQ-099 AC2), rather than requiring "Closed" to also
    // be selected.
    if (filters.writtenOffOnly) {
      if (filters.statuses && filters.statuses.length > 0) {
        query.$or = [
          { status: { $in: filters.statuses } },
          { paymentStatus: 'written-off' },
        ];
      } else {
        query.paymentStatus = 'written-off';
      }
    } else if (filters.statuses && filters.statuses.length > 0) {
      query.status = { $in: filters.statuses };
    }

    // Filter by date range
    if (filters.startDate || filters.endDate) {
      query.openedAt = {};
      if (filters.startDate) {
        query.openedAt.$gte = filters.startDate;
      }
      if (filters.endDate) {
        // Set to end of day
        const endOfDay = new Date(filters.endDate);
        endOfDay.setHours(23, 59, 59, 999);
        query.openedAt.$lte = endOfDay;
      }
    }

    // Filter by reconciliation status
    if (filters.reconciled === 'reconciled') {
      query.reconciled = true;
    } else if (filters.reconciled === 'not-reconciled') {
      query.reconciled = { $ne: true };
    }

    const skip = filters.skip ?? 0;
    const limit = filters.limit ?? 0;

    const [tabs, total] = await Promise.all([
      (limit > 0
        ? TabModel.find(query).sort({ openedAt: -1 }).skip(skip).limit(limit)
        : TabModel.find(query).sort({ openedAt: -1 })
      ).lean(),
      TabModel.countDocuments(query),
    ]);

    // Ensure complete serialization to prevent client component errors
    return {
      tabs: JSON.parse(JSON.stringify(tabs)) as ITab[],
      total,
    };
  }

  /**
   * Top-of-page stats for the Tabs Management dashboard.
   *
   * Three counts in parallel, independent of any operator filter +
   * pagination state. The Total Orders figure is the sum of each tab's
   * `orders.length` — done as a single aggregate so we don't ship 1500+
   * documents just to count the array sizes.
   */
  static async getTabStats(): Promise<{
    totalTabs: number;
    totalOpenTabs: number;
    totalOrders: number;
  }> {
    await connectDB();
    const [totalTabs, totalOpenTabs, totalOrdersAgg] = await Promise.all([
      TabModel.countDocuments({}),
      TabModel.countDocuments({ status: 'open' }),
      TabModel.aggregate<{ _id: null; sum: number }>([
        { $project: { count: { $size: { $ifNull: ['$orders', []] } } } },
        { $group: { _id: null, sum: { $sum: '$count' } } },
      ]),
    ]);
    return {
      totalTabs,
      totalOpenTabs,
      totalOrders: totalOrdersAgg[0]?.sum ?? 0,
    };
  }

  /**
   * Get tab details with populated orders
   */
  static async getTabDetails(tabId: string): Promise<{
    tab: ITab;
    orders: IOrder[];
  }> {
    await connectDB();

    // Validate ObjectId format
    if (!Types.ObjectId.isValid(tabId)) {
      throw new Error('Invalid tab ID format');
    }

    let tab = await TabModel.findById(tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    // Get orders either from the orders array OR by tabId
    // This handles both old orders (with tabId but not in array) and new orders (in array)
    const orders = await OrderModel.find({
      $or: [{ _id: { $in: tab.orders } }, { tabId: new Types.ObjectId(tabId) }],
    })
      .sort({ createdAt: 1 })
      .lean();

    // Sync orders array if needed (for legacy data)
    const orderIds = orders.map((o) => o._id.toString());
    const tabOrderIds = tab.orders.map((o) => o.toString());
    const needsSync = orderIds.some((id) => !tabOrderIds.includes(id));

    if (needsSync) {
      tab.orders = orders.map((o) => new Types.ObjectId(o._id.toString()));
      await tab.save();
      // Recalculate totals with the synced orders
      await this.recalculateTabTotals(tabId);
      // Fetch updated tab
      tab = await TabModel.findById(tabId);
    }

    // Ensure complete serialization to prevent client component errors
    const result = {
      tab: tab!.toObject(),
      orders,
    };

    return JSON.parse(JSON.stringify(result));
  }

  /**
   * @requirement REQ-139 — the tab's payable item lines. The bill (excluding
   * tip) is subtotal + serviceFee + tax − discountTotal, spread over every
   * non-cancelled order line so item amounts sum exactly to it.
   */
  private static async loadPayableLines(tab: {
    _id: unknown;
    orders: unknown[];
    subtotal: number;
    serviceFee: number;
    tax: number;
    discountTotal: number;
  }): Promise<{
    lines: PayableLine[];
    orders: Array<Record<string, unknown>>;
  }> {
    const orders = await OrderModel.find({
      $or: [
        { _id: { $in: tab.orders } },
        { tabId: new Types.ObjectId(String(tab._id)) },
      ],
      status: { $ne: 'cancelled' },
    } as any)
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    const bill =
      (tab.subtotal ?? 0) +
      (tab.serviceFee ?? 0) +
      (tab.tax ?? 0) -
      (tab.discountTotal ?? 0);
    const lines = buildPayableLines(
      orders.map((o) => ({
        id: String(o._id),
        orderNumber: o.orderNumber,
        items: o.items,
      })),
      toKobo(bill)
    );
    return {
      lines,
      orders: orders as unknown as Array<Record<string, unknown>>,
    };
  }

  /**
   * @requirement REQ-139 — payable item lines for the partial-payment dialog.
   */
  static async getPaymentLines(
    tabId: string
  ): Promise<Array<Omit<PayableLine, 'amountKobo'> & { amount: number }>> {
    await connectDB();
    const tab = await TabModel.findById(tabId).lean();
    if (!tab) throw new Error('Tab not found');
    const { lines } = await TabService.loadPayableLines(tab);
    return lines.map(({ amountKobo, ...rest }) => ({
      ...rest,
      amount: amountKobo / 100,
    }));
  }

  /**
   * @requirement REQ-012 - Record a partial payment on an open tab
   * @requirement REQ-035 - optional tipAmount captured on the row.
   * @requirement REQ-036 - independent tipPaymentMethod captured on the
   *   row (falls back to row's paymentType for legacy callers).
   */
  static async recordPartialPayment(params: {
    tabId: string;
    amount: number;
    note: string;
    paymentType: 'cash' | 'transfer' | 'card';
    paymentReference?: string;
    processedBy: string;
    tipAmount?: number;
    tipPaymentMethod?: 'cash' | 'transfer' | 'card';
    /**
     * REQ-139 — the order lines this payment covers. When given, the amount
     * is validated against them and they are marked paid. When omitted
     * (legacy callers) the payment is stored with no allocation and is
     * reported as "unallocated".
     */
    selectedLines?: LineRef[];
  }): Promise<ITab> {
    await connectDB();

    const tab = await TabModel.findById(params.tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    if (tab.status === 'closed') {
      throw new Error('Cannot make a partial payment on a closed tab');
    }

    // REQ-139 — item allocation: validate the selection and amount server-side.
    let allocation:
      | Array<{
          orderId: Types.ObjectId;
          lineIndex: number;
          name: string;
          quantity: number;
          amount: number;
        }>
      | undefined;
    if (params.selectedLines) {
      if (tab.paymentStatus === 'paid') {
        throw new Error('Tab is already fully paid');
      }
      const { lines } = await TabService.loadPayableLines(tab);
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
      if (!verdict.ok) {
        throw new Error(verdict.message);
      }
      if (verdict.settlesAll) {
        throw new Error(
          'These items are everything still unpaid, so this settles the tab. Use Pay in full to close it.'
        );
      }
      allocation = params.selectedLines.map((ref) => {
        const l = byKey.get(lineKey(ref)) as PayableLine;
        return {
          orderId: new Types.ObjectId(ref.orderId),
          lineIndex: ref.lineIndex,
          name: l.name,
          quantity: l.quantity,
          amount: l.amountKobo / 100,
        };
      });
    }

    if (tab.paymentStatus === 'paid') {
      throw new Error('Tab is already fully paid');
    }

    // Calculate outstanding balance
    const totalPartialPayments = (tab.partialPayments || []).reduce(
      (sum: number, pp: any) => sum + pp.amount,
      0
    );
    const outstandingBalance = tab.total - totalPartialPayments;

    if (params.amount <= 0) {
      throw new Error('Partial payment amount must be greater than zero');
    }

    if (!allocation && params.amount >= outstandingBalance) {
      throw new Error(
        `Partial payment amount (₦${params.amount.toLocaleString()}) must be less than the outstanding balance (₦${outstandingBalance.toLocaleString()}). Use full payment to close the tab.`
      );
    }

    if (!params.note || !params.note.trim()) {
      throw new Error('A note is required for partial payments');
    }

    // REQ-035 — guard tipAmount before mutating.
    const tipAmount = params.tipAmount ?? 0;
    if (!Number.isFinite(tipAmount) || tipAmount < 0) {
      throw new Error('tipAmount must be a non-negative number');
    }

    // REQ-052 — first partial payment locks the tab's businessDate so the
    // DFR's aggregatePartialPayments query can find this tab (every branch
    // of that query keys on tab.businessDate or tab.paidAt). Subsequent
    // partials don't overwrite — the tab's "business day" is anchored to
    // the first cash event.
    const paymentCutoff = await SystemSettingsService.getBusinessDayCutoff();
    if (!tab.businessDate) {
      tab.businessDate = deriveBusinessDate(new Date(), paymentCutoff);
    }

    // Record the partial payment
    const paymentId = new Types.ObjectId();
    const paidAtNow = new Date();
    if (allocation) {
      await markLinesPaid(
        allocation.map((a) => ({
          orderId: a.orderId.toString(),
          lineIndex: a.lineIndex,
        })),
        paymentId,
        paidAtNow
      );
    }
    tab.partialPayments.push({
      _id: paymentId,
      ...(allocation ? { allocation } : {}),
      amount: params.amount,
      note: params.note.trim(),
      paymentType: params.paymentType,
      paymentReference: params.paymentReference,
      processedBy: new Types.ObjectId(params.processedBy),
      paidAt: paidAtNow,
      // REQ-139 — the day this money counts on, fixed with today's cutoff.
      businessDate: deriveBusinessDate(paidAtNow, paymentCutoff),
      tipAmount,
      // REQ-036 — only persist tipPaymentMethod when explicitly supplied;
      // omitting it is the signal to the daily-report aggregator to fall
      // back to this row's `paymentType` (legacy behaviour preserved).
      ...(params.tipPaymentMethod !== undefined
        ? { tipPaymentMethod: params.tipPaymentMethod }
        : {}),
    });

    try {
      await tab.save();
    } catch (err) {
      if (allocation) {
        await unmarkLinesPaid(
          allocation.map((a) => ({
            orderId: a.orderId.toString(),
            lineIndex: a.lineIndex,
          })),
          paymentId
        );
      }
      throw err;
    }

    // Create audit log
    const AuditLogService = (await import('./audit-log-service'))
      .AuditLogService;
    await AuditLogService.createLog({
      userId: params.processedBy,
      userEmail: tab.customerEmail || 'guest@wawagardenbar.com',
      userRole: 'admin',
      action: 'tab.partial_payment',
      resource: 'tab',
      resourceId: params.tabId,
      details: {
        amount: params.amount,
        note: params.note.trim(),
        paymentType: params.paymentType,
        paymentReference: params.paymentReference,
        outstandingBalanceAfter: outstandingBalance - params.amount,
        totalPartialPayments: totalPartialPayments + params.amount,
        tabTotal: tab.total,
        // REQ-139 — which items this payment covered.
        ...(allocation
          ? {
              items: allocation.map((a) => ({
                orderId: a.orderId.toString(),
                lineIndex: a.lineIndex,
                name: a.name,
                quantity: a.quantity,
                amount: a.amount,
              })),
            }
          : {}),
      },
    });

    return JSON.parse(JSON.stringify(tab.toObject()));
  }

  /**
   * Complete tab payment manually (admin)
   * For cash, transfer, or POS payments.
   *
   * @requirement REQ-035 — accepts optional `tipAmount`. The closing
   * payment is persisted as a partial-payment row carrying its own
   * tipAmount, so multi-method tabs capture the tip alongside the bill
   * payment that received it. The TabModel pre('save') hook recomputes
   * tab-level tipAmount as the sum.
   * @requirement REQ-036 — accepts optional `tipPaymentMethod`,
   * independent of `paymentType`. Lets staff record a card-paid bill +
   * cash-paid tip on the same closing payment row.
   */
  static async completeTabPaymentManually(params: {
    tabId: string;
    paymentType: 'cash' | 'transfer' | 'card';
    paymentReference: string;
    comments?: string;
    processedBy: string;
    tipAmount?: number;
    tipPaymentMethod?: 'cash' | 'transfer' | 'card';
  }): Promise<ITab> {
    await connectDB();

    // REQ-035 — guard tipAmount before any mutation.
    const tipAmount = params.tipAmount ?? 0;
    if (!Number.isFinite(tipAmount) || tipAmount < 0) {
      throw new Error('tipAmount must be a non-negative number');
    }

    const tab = await TabModel.findById(params.tabId).populate(
      'userId',
      'email'
    );
    if (!tab) {
      throw new Error('Tab not found');
    }

    if (tab.status === 'closed') {
      throw new Error('Tab is already closed');
    }

    if (tab.paymentStatus === 'paid') {
      throw new Error('Tab is already paid');
    }

    // Get customer email from tab or populated user
    let customerEmail = tab.customerEmail || '';
    if (!customerEmail && tab.userId) {
      const populatedUser = tab.userId as any;
      customerEmail = populatedUser.email || '';
    }

    // REQ-035 — push the closing payment as a partial-payment row so
    // its tip is captured per-method. Outstanding balance = tab.total
    // minus existing partials.
    const priorPartialTotal = (tab.partialPayments || []).reduce(
      (sum: number, pp: any) => sum + (pp.amount || 0),
      0
    );
    const closingAmount = Math.max(0, (tab.total || 0) - priorPartialTotal);
    const resolvedBusinessDate =
      (params as any).businessDate ??
      deriveBusinessDate(
        new Date(),
        await SystemSettingsService.getBusinessDayCutoff()
      );
    if (closingAmount > 0) {
      tab.partialPayments.push({
        amount: closingAmount,
        note: 'Final payment (closing tab)',
        paymentType: params.paymentType,
        paymentReference: params.paymentReference,
        processedBy: new Types.ObjectId(params.processedBy),
        paidAt: new Date(),
        // REQ-139 — the closing payment counts on the day the tab is closed
        // under (which staff may have set by hand), not on earlier days.
        businessDate: resolvedBusinessDate,
        tipAmount,
        // REQ-036 — persist explicit tipPaymentMethod when provided;
        // omitting it lets the aggregator fall back to `paymentType`.
        ...(params.tipPaymentMethod !== undefined
          ? { tipPaymentMethod: params.tipPaymentMethod }
          : {}),
      });
    }

    // Update tab status and payment info
    tab.status = 'closed';
    tab.paymentStatus = 'paid';
    tab.paymentReference = params.paymentReference;
    tab.paidAt = new Date();
    tab.closedAt = new Date();
    tab.businessDate = resolvedBusinessDate;

    await tab.save();

    /**
     * @requirement REQ-013 - Set paymentMethod on orders for accurate daily report
     * @requirement REQ-085 - Do NOT reset order `status` — kitchen workflow owns it.
     * Only payment-related fields are updated here.
     */
    await OrderModel.updateMany(
      { _id: { $in: tab.orders } },
      {
        $set: {
          paymentStatus: 'paid',
          paidAt: new Date(),
          paymentMethod: params.paymentType,
          businessDate: resolvedBusinessDate,
        },
      }
    );

    // REQ-066 — tab orders flow through the kitchen-display individually
    // and inventory deduction is OWNED by `OrderService.completeOrder`
    // at the kitchen-completion step. No tab-side deduction.

    // Create audit log for manual payment
    const AuditLogService = (await import('./audit-log-service'))
      .AuditLogService;
    await AuditLogService.createLog({
      userId: params.processedBy,
      userEmail: customerEmail || 'guest@wawagardenbar.com',
      userRole: 'admin',
      action: 'tab.manual_payment',
      resource: 'tab',
      resourceId: params.tabId,
      details: {
        paymentType: params.paymentType,
        paymentReference: params.paymentReference,
        comments: params.comments,
        total: tab.total,
        processedByAdmin: params.processedBy,
      },
    });

    return JSON.parse(JSON.stringify(tab.toObject()));
  }

  /**
   * Close tab without payment (cancel)
   */
  static async closeTab(tabId: string): Promise<ITab> {
    await connectDB();

    const tab = await TabModel.findById(tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    const cutoff = await SystemSettingsService.getBusinessDayCutoff();
    tab.status = 'closed';
    tab.closedAt = new Date();
    tab.businessDate = deriveBusinessDate(new Date(), cutoff);

    await tab.save();

    return JSON.parse(JSON.stringify(tab.toObject()));
  }

  /**
   * Update tab custom name
   */
  static async updateTabName(tabId: string, customName: string): Promise<ITab> {
    await connectDB();

    const trimmedName = customName.trim();

    const tab = await TabModel.findByIdAndUpdate(
      tabId,
      {
        customName: trimmedName || undefined,
        tableNumber: trimmedName || undefined,
      },
      { new: true }
    );

    if (!tab) {
      throw new Error('Tab not found');
    }

    return JSON.parse(JSON.stringify(tab));
  }

  /**
   * Delete a tab.
   *
   * Default path (admin): tab must not be closed+paid, and all linked
   * orders must already be cancelled. Hard-deletes the tab and writes a
   * `tab.delete` audit log.
   *
   * Super-admin path (`opts.superAdminOverride === true`): bypasses both
   * guards. If `opts.revertItems === true`, each non-cancelled linked
   * order is set to `cancelled` and — if inventory was deducted — its
   * stock is restored via `InventoryService.restoreStockForOrder`. Each
   * such order gets its own `order.cancel` audit log.
   *
   * `opts.revertPayment === true` (REQ-096) additionally flips
   * `paymentStatus` to `'refunded'` on every linked order currently
   * `paymentStatus: 'paid'` (independent of `revertItems` — payment and
   * fulfillment are orthogonal), so `financial-report-service.ts`
   * correctly excludes those orders. Refused (throws) when the tab has
   * one or more `partialPayments` entries — that itemized split-payment
   * ledger has no reversal concept and must be reconciled manually
   * (ADR-002 / R-016); the tab can still be deleted via `revertItems` or
   * leave-as-is in that case. The role gate for the override lives in
   * the calling action (`deleteTabAction`).
   */
  static async deleteTab(
    tabId: string,
    deletedBy: string,
    opts?: {
      superAdminOverride?: boolean;
      revertItems?: boolean;
      revertPayment?: boolean;
    }
  ): Promise<void> {
    await connectDB();

    const superAdminOverride = opts?.superAdminOverride === true;
    const revertItems = opts?.revertItems === true;
    const revertPayment = opts?.revertPayment === true;

    const tab = await TabModel.findById(tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    if (
      !superAdminOverride &&
      tab.status === 'closed' &&
      tab.paymentStatus === 'paid'
    ) {
      throw new Error(
        'Cannot delete a closed/paid tab. Only open or unpaid tabs can be deleted.'
      );
    }

    if (revertPayment && (tab.partialPayments?.length ?? 0) > 0) {
      throw new Error(
        'Cannot reverse payment on a tab with partial/split payments. Reconcile the partial payments manually, or delete without the payment-revert choice.'
      );
    }

    const orders = await OrderModel.find({
      _id: { $in: tab.orders },
    });

    const nonCancelledOrders = orders.filter(
      (order) => order.status !== 'cancelled'
    );
    if (!superAdminOverride && nonCancelledOrders.length > 0) {
      throw new Error(
        `Cannot delete tab. Please cancel all ${nonCancelledOrders.length} order(s) on this tab first.`
      );
    }

    const AuditLogService = (await import('./audit-log-service'))
      .AuditLogService;

    const revertedOrderIds: string[] = [];
    let inventoryRestoredCount = 0;
    if (superAdminOverride && revertItems && nonCancelledOrders.length > 0) {
      const InventoryService = (await import('./inventory-service')).default;
      for (const order of nonCancelledOrders) {
        const orderId = order._id.toString();
        const previousStatus = order.status;
        const wasDeducted = order.inventoryDeducted === true;

        if (wasDeducted) {
          await InventoryService.restoreStockForOrder(orderId);
          inventoryRestoredCount += 1;
        }

        await OrderModel.updateOne(
          { _id: order._id },
          {
            $set: { status: 'cancelled' },
            $push: {
              statusHistory: {
                status: 'cancelled',
                timestamp: new Date(),
                note: 'Tab deleted by super-admin (revert items)',
              },
            },
          }
        );
        revertedOrderIds.push(orderId);

        await AuditLogService.createLog({
          userId: deletedBy,
          userEmail: tab.customerEmail || 'unknown',
          userRole: 'super-admin',
          action: 'order.cancel',
          resource: 'order',
          resourceId: orderId,
          details: {
            previousStatus,
            reason: 'Tab deleted by super-admin',
            viaTabDelete: true,
            inventoryRestored: wasDeducted,
          },
        });
      }
    }

    const paidOrderIds: string[] = [];
    if (superAdminOverride && revertPayment) {
      const { OrderService } = await import('./order-service');
      const paidOrders = orders.filter(
        (order) => order.paymentStatus === 'paid'
      );
      for (const order of paidOrders) {
        const orderId = order._id.toString();
        await OrderService.updatePaymentStatus(orderId, {
          paymentStatus: 'refunded',
        });
        paidOrderIds.push(orderId);
      }
    }

    await AuditLogService.createLog({
      userId: deletedBy,
      userEmail: tab.customerEmail || 'unknown',
      userRole: superAdminOverride ? 'super-admin' : 'admin',
      action: 'tab.delete',
      resource: 'tab',
      resourceId: tabId,
      details: {
        tabNumber: tab.tabNumber,
        tableNumber: tab.tableNumber,
        orderCount: orders.length,
        deletedBy,
        ...(superAdminOverride
          ? {
              superAdminOverride: true,
              revertItems,
              revertPayment,
              ordersAffected: revertedOrderIds,
              inventoryRestored: inventoryRestoredCount,
              paymentRevertedOrders: paidOrderIds,
            }
          : {}),
      },
    });

    await TabModel.findByIdAndDelete(tabId);
  }

  /**
   * Write off a dormant/uncollectible tab as bad debt (REQ-098).
   *
   * Additive alongside `deleteTab`/`completeTabPaymentManually`/`closeTab`
   * — none of those paths are modified by this method, and it never calls
   * them. Unlike `deleteTab`, this does NOT refuse tabs with
   * `partialPayments` — that split-payment shape is exactly the case
   * write-off exists to handle. It only refuses a tab that is already
   * `'written-off'`, so the original audit trail (who/why/when) is never
   * overwritten by a second call (R-022).
   *
   * Sets `Tab.paymentStatus` and every linked `Order.paymentStatus` to
   * `'written-off'`, closes the tab, stamps the ADR-003 `writeOff`
   * subdocument (`{amount, reason, writtenOffBy, writtenOffAt}`) on both,
   * and writes a `tab.write_off` audit-log entry. The role gate lives in
   * the calling action (`writeOffTabAction`), mirroring `deleteTab`.
   */
  static async writeOffTab(
    tabId: string,
    opts: { reason: string; writtenOffBy: string }
  ): Promise<ITab> {
    await connectDB();

    const reason = opts.reason?.trim();
    if (!reason) {
      throw new Error('A reason is required to write off a tab.');
    }

    const tab = await TabModel.findById(tabId);
    if (!tab) {
      throw new Error('Tab not found');
    }

    if (tab.paymentStatus === 'written-off') {
      throw new Error('This tab has already been written off.');
    }

    const orders = await OrderModel.find({ _id: { $in: tab.orders } });

    const cutoff = await SystemSettingsService.getBusinessDayCutoff();
    const writtenOffAt = new Date();
    const businessDate = deriveBusinessDate(writtenOffAt, cutoff);
    const writeOffRecord = {
      amount: tab.total,
      reason,
      writtenOffBy: new Types.ObjectId(opts.writtenOffBy),
      writtenOffAt,
    };

    tab.paymentStatus = 'written-off';
    tab.status = 'closed';
    tab.closedAt = writtenOffAt;
    tab.businessDate = businessDate;
    tab.writeOff = writeOffRecord;
    await tab.save();

    if (orders.length > 0) {
      await OrderModel.updateMany(
        { _id: { $in: tab.orders } },
        {
          $set: {
            paymentStatus: 'written-off',
            writeOff: writeOffRecord,
            businessDate,
          },
        }
      );
    }

    const AuditLogService = (await import('./audit-log-service'))
      .AuditLogService;
    await AuditLogService.createLog({
      userId: opts.writtenOffBy,
      userEmail: tab.customerEmail || 'unknown',
      userRole: 'admin',
      action: 'tab.write_off',
      resource: 'tab',
      resourceId: tabId,
      details: {
        tabNumber: tab.tabNumber,
        tableNumber: tab.tableNumber,
        orderCount: orders.length,
        amount: writeOffRecord.amount,
        reason,
        writtenOffBy: opts.writtenOffBy,
      },
    });

    return JSON.parse(JSON.stringify(tab.toObject()));
  }

  /**
   * @requirement REQ-098 AC5 — Dormant-open-tab visibility scan
   *
   * Read-only scan (mirrors `OrderService.scanStalePaidOrders`). For every
   * open tab older than the configured threshold, writes an `IncidentEvent`
   * tagged `dormant_open_tab` so `/dashboard/incidents` surfaces it —
   * prompting a manager to decide (write off / contact customer / keep
   * open) rather than the tab aging silently. Never mutates the tab.
   * Dedup is delegated to `IncidentEventService.dedupRecent` (24h window
   * keyed on kind + entityId).
   */
  static async scanDormantOpenTabs(opts: {
    thresholdHours: number;
    limit?: number;
  }): Promise<{ scanned: number; flagged: number; skippedAsDup: number }> {
    await connectDB();
    const { IncidentEventService } = await import('./incident-event-service');

    const olderThan = new Date(
      Date.now() - opts.thresholdHours * 60 * 60 * 1000
    );

    const tabs = await TabModel.find({
      status: 'open',
      openedAt: { $lt: olderThan },
    })
      .sort({ openedAt: 1 })
      .limit(opts.limit ?? 100)
      .lean<
        Array<{
          _id: { toString: () => string };
          tabNumber: string;
          tableNumber: string;
          openedAt: Date;
        }>
      >();

    let flagged = 0;
    let skippedAsDup = 0;

    for (const tab of tabs) {
      const entityId = tab._id.toString();
      const already = await IncidentEventService.dedupRecent({
        kind: 'dormant_open_tab',
        entityId,
        withinHours: 24,
      });
      if (already) {
        skippedAsDup += 1;
        continue;
      }
      const ageHours = (
        (Date.now() - new Date(tab.openedAt).getTime()) /
        (60 * 60 * 1000)
      ).toFixed(1);
      try {
        await IncidentEventService.recordIncident({
          kind: 'dormant_open_tab',
          entityId,
          summary: `Tab ${tab.tabNumber} (table ${tab.tableNumber}) still open after ${ageHours}h`,
          errorDetails: {
            tabNumber: tab.tabNumber,
            tableNumber: tab.tableNumber,
            openedAt: tab.openedAt,
            ageHours: Number(ageHours),
          },
        });
        flagged += 1;
      } catch (error) {
        console.error(
          '[TabService.scanDormantOpenTabs] IncidentEvent write failed:',
          error
        );
      }
    }

    return { scanned: tabs.length, flagged, skippedAsDup };
  }
}
