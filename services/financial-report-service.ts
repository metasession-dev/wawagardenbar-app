/**
 * @requirement REQ-013 - Include partial payments in daily report aggregation
 * @requirement REQ-017 - Total Revenue reflects money received (paymentBreakdown.total)
 * @requirement REQ-025 - Query by businessDate instead of paidAt for correct day attribution
 * @requirement REQ-095 - Apply business-date labels consistently to report ranges
 */
import { connectDB } from '@/lib/mongodb';
import OrderModel from '@/models/order-model';
import TabModel from '@/models/tab-model';
import { ExpenseModel } from '@/models/expense-model';
import MenuItemModel from '@/models/menu-item-model';
import type { OrderType } from '@/interfaces/order.interface';
import {
  businessDateLabelForInstant,
  businessDateQueryRange,
  watCalendarDateKey,
} from '@/lib/business-date';
import { SystemSettingsService } from '@/services/system-settings-service';
import { reportLineCostPerUnit, scaledPortionCost } from '@/lib/portion-cost';
import { loadItemBuckets } from '@/services/report-item-bucket-service';
import { partialPaymentBusinessLabel } from '@/lib/partial-payment-day';
import {
  groupByCategory,
  groupByDocument,
  type BucketLine,
  type DocumentTotal,
} from '@/lib/report-item-buckets';

/**
 * WAT (West Africa Time) is UTC+1.
 * businessDate values are stored as "midnight WAT converted to UTC"
 * (i.e. previous-day 23:00 UTC). Report date boundaries must use the
 * same WAT-aware conversion so queries match on any server timezone.
 */
const WAT_OFFSET_MS = 60 * 60 * 1000;

/** Start of the WAT calendar day containing `date`, returned as UTC. */
function startOfDayWAT(date: Date): Date {
  const watDate = new Date(date.getTime() + WAT_OFFSET_MS);
  watDate.setUTCHours(0, 0, 0, 0);
  return new Date(watDate.getTime() - WAT_OFFSET_MS);
}

/** End of the WAT calendar day containing `date`, returned as UTC. */
function endOfDayWAT(date: Date): Date {
  const watDate = new Date(date.getTime() + WAT_OFFSET_MS);
  watDate.setUTCHours(23, 59, 59, 999);
  return new Date(watDate.getTime() - WAT_OFFSET_MS);
}

export interface ReportRevenueItem {
  name: string;
  quantity: number;
  price: number;
  total: number;
}

export interface ReportCostItem {
  name: string;
  quantity: number;
  costPerUnit: number;
  total: number;
}

/**
 * A configured main category as it existed when the report was generated.
 * The dynamic registry is authoritative; `unmapped` only represents legacy
 * rows whose stored sale-time slug is no longer configured.
 */
export interface ReportCategoryBreakdown {
  slug: string;
  label: string;
  unmapped?: boolean;
  revenue: { items: ReportRevenueItem[]; totalRevenue: number };
  /**
   * `totalCost` includes `unpaidCost` (REQ-139 AC7): food and drink already
   * consumed but not yet paid is cost of goods sold.
   */
  costs: { items: ReportCostItem[]; totalCost: number; unpaidCost?: number };
  grossProfit: number;
}

/**
 * @requirement REQ-139 AC7–AC12 — items by payment state (ADR-017). Each item
 * appears once: sold-and-paid (in `categories`), sold-unpaid, or
 * paid-for-earlier-sale (`priorDays`).
 */
export interface ReportItemBuckets {
  unpaid: {
    totalRevenue: number;
    totalCost: number;
    categories: Array<{
      slug: string;
      label: string;
      totalRevenue: number;
      totalCost: number;
    }>;
    lines: Array<{
      orderNumber: string;
      orderId: string;
      tabNumber?: string;
      tabId?: string;
      name: string;
      quantity: number;
      amount: number;
      mainCategory: string;
    }>;
  };
  priorDays: {
    /** One entry per tab, or per order not on a tab (no individual items). */
    documents: DocumentTotal[];
    subtotal: number;
    categories: Array<{
      slug: string;
      label: string;
      total: number;
      items: Array<{
        name: string;
        price: number;
        quantity: number;
        total: number;
      }>;
    }>;
  };
  /** Payments recorded before item allocation existed. */
  unallocatedPayments: { total: number; documents: DocumentTotal[] };
  /** Received on earlier days on tabs settled today; deducted (REQ-139). */
  receivedEarlier: { total: number; documents: DocumentTotal[] };
  reconciliation: {
    /** Money received (headline Total Revenue). */
    received: number;
    /** Sold-and-paid items + prior-day receipts + unallocated − received earlier. */
    accounted: number;
    /** received − accounted: fees, tax, discounts or rounding. */
    difference: number;
  };
}

export interface DailySummaryReport {
  date: Date;
  /**
   * @requirement REQ-095 - Populated only by `generateDateRangeReport`
   * (undefined for single-day reports, where `date` is the whole period).
   * `date` continues to carry the range's start for backward
   * compatibility with existing single-date callers; `endDate` is the
   * range's end, so period labels (exports, UI) can show the full span
   * instead of silently dropping it.
   */
  startDate?: Date;
  endDate?: Date;
  revenue: {
    /**
     * Order-type breakdown — revenue and order count per OrderType. Source
     * is `Order.orderType` on each order in the period; bucketed by sum
     * of `order.total` and a 1-per-order count. The bucket sums to the
     * orders' raw total (not paymentBreakdown.total, which subtracts
     * partial payments to track cash-flow). Use this to answer
     * "how much sit-in vs takeaway today" rather than "how much cash
     * came in by channel".
     */
    byOrderType: Record<OrderType, { revenue: number; orderCount: number }>;
    totalRevenue: number;
  };
  costs: {
    totalDirectCosts: number;
  };
  grossProfit: {
    total: number;
  };
  /** REQ-094 — ordered snapshot of the dynamic Main Categories registry. */
  categories: ReportCategoryBreakdown[];
  operatingExpenses: {
    directCosts: Array<{
      category: string;
      description: string;
      amount: number;
    }>;
    operatingCosts: Array<{
      category: string;
      description: string;
      amount: number;
    }>;
    totalDirectCosts: number;
    totalOperatingExpenses: number;
    totalExpenses: number;
  };
  paymentBreakdown: {
    cash: number;
    card: number;
    transfer: number;
    ussd: number;
    phone: number;
    unspecified: number;
    total: number;
  };
  /**
   * @requirement REQ-035 — tips received, broken down by the method
   * each tip arrived on. Tracked separately from `paymentBreakdown` so
   * tips never inflate revenue figures (paymentBreakdown.total stays
   * revenue-only). Sources:
   *   - Order.tipAmount keyed by `tipPaymentMethod ?? paymentMethod`.
   *   - Tab.partialPayments[].tipAmount keyed by the row's `paymentType`.
   */
  tipsBreakdown: {
    cash: number;
    card: number;
    transfer: number;
    ussd: number;
    phone: number;
    unspecified: number;
    total: number;
  };
  netProfit: number;
  /** REQ-139 — unpaid items, prior-day receipts, unallocated payments. */
  itemBuckets?: ReportItemBuckets;
  metrics: {
    grossProfitMargin: number;
    netProfitMargin: number;
    orderCount: number;
  };
  /**
   * @requirement REQ-098 AC6 — "Written off (bad debt)" section. Sourced
   * from `Order.paymentStatus: 'written-off'` within the reported
   * business-date range. These orders are already excluded from
   * `revenue.totalRevenue`/`metrics.orderCount` (both queries above filter
   * strictly on `paymentStatus: 'paid'`) — this section exists so that
   * exclusion is visible and explained on the report, not a silent drop.
   *
   * @requirement wgb#644 — `totalCost` is the ingredient/COGS cost of
   * these same orders' line items, computed with the same per-line-item
   * cost basis paid orders use for `grossProfit` (`OrderService.completeOrder`
   * deducts inventory at kitchen fulfillment regardless of payment
   * outcome, so a written-off order's cost was already incurred — it
   * just never appears in `grossProfit` because that's driven entirely
   * by paid orders). Netted against `netProfit` as a real expense, since
   * industry practice (comps/walkouts/bad debt) treats this as a
   * controllable-loss cost, not an untracked one.
   */
  writtenOff: {
    count: number;
    totalAmount: number;
    totalCost: number;
  };
}

/**
 * REQ-076 — Per-main-category report shape. Sibling to
 * `DailySummaryReport` but scoped to a single registered main slug.
 * Payments + tips deliberately omitted (see service-method JSDoc).
 *
 * @requirement REQ-076
 * @requirement SRS REQ-MENUMGT-006
 */
export interface MainCategoryReport {
  date: Date;
  startDate?: Date;
  endDate?: Date;
  mainCategorySlug: string;
  mainCategoryLabel: string;
  revenue: {
    items: Array<{
      name: string;
      quantity: number;
      price: number;
      total: number;
    }>;
    totalRevenue: number;
    itemCount: number;
  };
  costs: {
    items: Array<{
      name: string;
      quantity: number;
      costPerUnit: number;
      total: number;
    }>;
    totalCost: number;
  };
  grossProfit: number;
  grossProfitMargin: number;
  orderCount: number;
}

export class FinancialReportService {
  /**
   * @requirement REQ-098 AC6 — "Written off (bad debt)" section source.
   * Mirrors the same businessDate/legacy-paidAt `$or` shape as the
   * `paymentStatus: 'paid'` revenue queries, but for `'written-off'`
   * orders. Sums each order's own `total` (NOT `order.writeOff.amount` —
   * that field mirrors the tab-level aggregate write-off amount onto
   * every linked order for per-order audit display, so summing it across
   * sibling orders on the same tab would double-count).
   *
   * @requirement wgb#644 — also sums `totalCost`, the ingredient cost of
   * these orders' line items, using the same `costPerUnit || menuItem
   * fallback || 0` basis the paid-order item loop uses for `grossProfit`
   * (below). A written-off order's inventory was deducted in full at
   * kitchen fulfillment regardless of payment outcome, so this cost was
   * genuinely incurred — it just never appears in `grossProfit`, which is
   * computed only from paid orders' items.
   */
  private static async computeWrittenOffSummary(
    startDate: Date,
    endDate: Date,
    legacyStart: Date,
    legacyEnd: Date
  ): Promise<{ count: number; totalAmount: number; totalCost: number }> {
    const writtenOffOrders = await OrderModel.find({
      paymentStatus: 'written-off',
      $or: [
        { businessDate: { $gte: startDate, $lte: endDate } },
        {
          businessDate: { $exists: false },
          paidAt: { $gte: legacyStart, $lte: legacyEnd },
        },
        { businessDate: null, paidAt: { $gte: legacyStart, $lte: legacyEnd } },
      ],
    }).lean<
      Array<{
        total: number;
        items?: Array<{
          menuItemId?: { toString(): string } | string;
          quantity: number;
          costPerUnit?: number;
          costBasis?: string;
          portionSize?: string;
        }>;
      }>
    >();

    const totalAmount = writtenOffOrders.reduce(
      (sum, order) => sum + (order.total ?? 0),
      0
    );

    const costPerUnitCache = new Map<string, number>();
    let totalCost = 0;
    for (const order of writtenOffOrders) {
      for (const item of order.items ?? []) {
        // REQ-139 AC13: scale legacy full-portion costs to the sold portion.
        let costPerUnit = item.costPerUnit ? reportLineCostPerUnit(item) : 0;
        if (!costPerUnit && item.menuItemId) {
          const itemId = item.menuItemId.toString();
          if (!costPerUnitCache.has(itemId)) {
            const menuItem = await MenuItemModel.findById(itemId).lean<{
              costPerUnit?: number;
            } | null>();
            costPerUnitCache.set(itemId, menuItem?.costPerUnit ?? 0);
          }
          costPerUnit = scaledPortionCost(
            costPerUnitCache.get(itemId) ?? 0,
            item.portionSize
          );
        }
        totalCost += costPerUnit * (item.quantity ?? 0);
      }
    }

    return { count: writtenOffOrders.length, totalAmount, totalCost };
  }

  private static async createCategoryBreakdowns(): Promise<
    ReportCategoryBreakdown[]
  > {
    // Older unit-test doubles and pre-REQ-075 consumers only provide the
    // business-day setting. Keep the original two-category fallback for that
    // compatibility boundary; production always resolves the registry.
    const mainCategories =
      (await SystemSettingsService.getMainCategories?.()) ?? [
        { slug: 'food', label: 'Food', order: 0, isEnabled: true },
        { slug: 'drinks', label: 'Drinks', order: 1, isEnabled: true },
      ];
    return mainCategories.map((category) => ({
      slug: category.slug,
      label: category.label,
      revenue: { items: [], totalRevenue: 0 },
      costs: { items: [], totalCost: 0 },
      grossProfit: 0,
    }));
  }

  private static addCategoryItem(
    report: DailySummaryReport,
    mainCategory: string | undefined,
    revenueItem: ReportRevenueItem,
    costItem: ReportCostItem
  ) {
    const slug = mainCategory || 'unknown';
    let category = report.categories.find((entry) => entry.slug === slug);

    // Historical orders can reference a category deleted from the registry.
    // Keep them explicit rather than silently folding their money into a
    // currently configured category.
    if (!category) {
      category = {
        slug,
        label: `Unmapped historical data (${slug})`,
        unmapped: true,
        revenue: { items: [], totalRevenue: 0 },
        costs: { items: [], totalCost: 0 },
        grossProfit: 0,
      };
      report.categories.push(category);
    }

    category.revenue.items.push(revenueItem);
    category.revenue.totalRevenue += revenueItem.total;
    category.costs.items.push(costItem);
    category.costs.totalCost += costItem.total;
  }

  private static calculateCategoryTotals(report: DailySummaryReport) {
    for (const category of report.categories) {
      category.grossProfit =
        category.revenue.totalRevenue - category.costs.totalCost;
    }
    const itemRevenue = report.categories.reduce(
      (total, category) => total + category.revenue.totalRevenue,
      0
    );
    report.revenue.totalRevenue = report.paymentBreakdown.total || itemRevenue;
    report.costs.totalDirectCosts = report.categories.reduce(
      (total, category) => total + category.costs.totalCost,
      0
    );
    report.grossProfit.total = report.categories.reduce(
      (total, category) => total + category.grossProfit,
      0
    );
  }

  /**
   * Aggregates paid orders' line items into `report.categories`, keyed by
   * each item's sale-time mainCategory. Shared by `generateDailySummary`
   * and `generateDateRangeReport` — previously each carried its own copy
   * of this exact loop (REQ-100 follow-up: both copies independently
   * exhibited the same defect fixed in `generateMainCategoryReport`).
   *
   * Revenue/cost are accumulated per order line (preferring each line's
   * own `subtotal`) directly into the map entry, rather than derived from
   * a single stored price at the end — an item sold at more than one
   * price within the window (half- vs full-portion pricing, or a
   * mid-window menu price change) would otherwise be under/over-counted
   * as `(first-seen price) × (total summed quantity)`.
   */
  /**
   * A row key + display name for one order line's aggregation bucket.
   * Portion size (full/half/quarter) is part of identity, not just price —
   * two lines for the same `menuItemId` sold at different portion sizes are
   * different SKUs and must never be summed into one row (REQ-101). An
   * absent `portionSize` (legacy orders pre-dating the field) defaults to
   * 'full' so it still keys identically with an explicit 'full' line.
   */
  private static portionAggregationIdentity(
    menuItemId: string,
    portionSize: string | undefined,
    name: string
  ): { key: string; name: string } {
    const size = portionSize ?? 'full';
    if (size === 'full') {
      return { key: menuItemId, name };
    }
    const suffix = size === 'half' ? ' (Half)' : ' (Quarter)';
    return { key: `${menuItemId}:${size}`, name: `${name}${suffix}` };
  }

  private static async aggregateItemsIntoCategories(
    report: DailySummaryReport,
    orders: Array<{
      items: Array<{
        menuItemId: { toString(): string } | string;
        name: string;
        price: number;
        quantity: number;
        subtotal?: number;
        costPerUnit?: number;
        mainCategoryAtSale?: string;
        portionSize?: string;
        costBasis?: string;
      }>;
    }>
  ): Promise<void> {
    const itemMap = new Map<
      string,
      {
        name: string;
        mainCategory: string;
        quantity: number;
        revenue: number;
        cost: number;
        resolvedCostPerUnit: number;
      }
    >();

    for (const order of orders) {
      for (const item of order.items) {
        const { key: itemId, name: displayName } =
          FinancialReportService.portionAggregationIdentity(
            item.menuItemId.toString(),
            item.portionSize,
            item.name
          );
        const existing = itemMap.get(itemId);

        if (existing) {
          // REQ-139 AC13: legacy stored cost is a full-portion cost — scale it.
          const lineCostPerUnit = item.costPerUnit
            ? reportLineCostPerUnit(item)
            : existing.resolvedCostPerUnit || 0;
          const lineRevenue = item.subtotal ?? item.price * item.quantity;
          const lineCost = lineCostPerUnit * item.quantity;
          existing.quantity += item.quantity;
          existing.revenue += lineRevenue;
          existing.cost += lineCost;
        } else {
          // Prefer the immutable sale-time taxonomy. Current menu metadata
          // is only a legacy fallback for orders created before REQ-094.
          const menuItem = await MenuItemModel.findById(item.menuItemId).lean();
          const mainCategoryAtSale =
            item.mainCategoryAtSale ?? menuItem?.mainCategory;
          if (!mainCategoryAtSale) continue;

          const resolvedCostPerUnit = reportLineCostPerUnit({
            ...item,
            menuCostPerUnit: menuItem?.costPerUnit,
          });
          const lineRevenue = item.subtotal ?? item.price * item.quantity;
          const lineCost = resolvedCostPerUnit * item.quantity;
          itemMap.set(itemId, {
            name: displayName,
            mainCategory: mainCategoryAtSale,
            quantity: item.quantity,
            revenue: lineRevenue,
            cost: lineCost,
            resolvedCostPerUnit,
          });
        }
      }
    }

    for (const [, item] of itemMap) {
      const revenueItem = {
        name: item.name,
        quantity: item.quantity,
        price: item.quantity > 0 ? item.revenue / item.quantity : 0,
        total: item.revenue,
      };
      const costItem = {
        name: item.name,
        quantity: item.quantity,
        costPerUnit: item.quantity > 0 ? item.cost / item.quantity : 0,
        total: item.cost,
      };
      FinancialReportService.addCategoryItem(
        report,
        item.mainCategory,
        revenueItem,
        costItem
      );
    }
  }

  /**
   * @requirement REQ-013 - Aggregate partial payments from tabs into payment breakdown
   * @requirement REQ-035 - also accumulate per-row tip amounts into tipsBreakdown
   *
   * Queries Tab.partialPayments where paidAt falls in the date range and adds
   * amounts to the payment breakdown by payment type. Tips on the same rows
   * accumulate into a parallel tipsBreakdown — they do NOT count toward
   * `paymentBreakdown.total`. Also returns the total partial payment amount
   * per tab so order totals can be adjusted to avoid double-counting.
   */
  private static async aggregatePartialPayments(
    startDate: Date,
    endDate: Date,
    paymentBreakdown: Record<string, number>,
    tipsBreakdown?: Record<string, number>,
    legacyStartDate: Date = startDate,
    legacyEndDate: Date = endDate,
    days?: { startLabel: string; endLabel: string; cutoff: string }
  ): Promise<{
    tabPartialTotals: Map<string, number>;
    totalPartialPayments: number;
  }> {
    const validMethods = ['cash', 'card', 'transfer', 'ussd', 'phone'];
    const tabPartialTotals = new Map<string, number>();
    let totalPartialPayments = 0;

    // Find tabs with a partial payment that may count in this business date
    // range. REQ-139: each row counts on its own day (stamped businessDate,
    // else its time through the cutoff, else the closing/tab date), so the
    // candidates are widened to rows stamped or paid in the range; the exact
    // day is decided per row below.
    const tabsWithPartials = await TabModel.find({
      partialPayments: { $exists: true, $not: { $size: 0 } },
      $or: [
        { 'partialPayments.businessDate': { $gte: startDate, $lte: endDate } },
        {
          'partialPayments.paidAt': {
            $gte: legacyStartDate,
            $lte: legacyEndDate,
          },
        },
        { businessDate: { $gte: startDate, $lte: endDate } },
        {
          businessDate: { $exists: false },
          paidAt: { $gte: legacyStartDate, $lte: legacyEndDate },
        },
        {
          businessDate: null,
          paidAt: { $gte: legacyStartDate, $lte: legacyEndDate },
        },
      ],
    }).lean();

    for (const tab of tabsWithPartials) {
      for (const pp of tab.partialPayments || []) {
        if (days) {
          const day = partialPaymentBusinessLabel(
            pp as never,
            (tab as { businessDate?: Date }).businessDate,
            days.cutoff
          );
          // A row with no usable day was matched by its tab's date above.
          if (day && (day < days.startLabel || day > days.endLabel)) continue;
        }
        const method = pp.paymentType as string;
        const amount = pp.amount || 0;
        const tip = (pp as { tipAmount?: number }).tipAmount || 0;

        if (method && validMethods.includes(method)) {
          paymentBreakdown[method] += amount;
        } else {
          paymentBreakdown.unspecified += amount;
        }
        paymentBreakdown.total += amount;
        totalPartialPayments += amount;

        // REQ-035 — accumulate the row's tip into tipsBreakdown.
        // REQ-036 — prefer the row's explicit tipPaymentMethod over
        // paymentType so a card-paid bill + cash-paid tip lands in the
        // cash bucket. Falls back to paymentType for legacy rows.
        if (tipsBreakdown && tip > 0) {
          const tipMethod =
            (pp as { tipPaymentMethod?: string }).tipPaymentMethod ?? method;
          if (tipMethod && validMethods.includes(tipMethod)) {
            tipsBreakdown[tipMethod] += tip;
          } else {
            tipsBreakdown.unspecified += tip;
          }
          tipsBreakdown.total += tip;
        }

        // Track total partial payments per tab for double-counting prevention
        const tabId = tab._id.toString();
        tabPartialTotals.set(
          tabId,
          (tabPartialTotals.get(tabId) || 0) + amount
        );
      }
    }

    // REQ-139 — partial payments taken on single (non-tab) orders count as
    // money received on the day they were taken (same rules as tab rows).
    const ordersWithPartials = (await OrderModel.find({
      'partialPayments.paidAt': { $gte: legacyStartDate, $lte: legacyEndDate },
    }).lean()) as unknown as Array<{
      partialPayments?: Array<{
        amount?: number;
        paymentType?: string;
        paidAt?: Date;
        tipAmount?: number;
        tipPaymentMethod?: string;
      }>;
    }>;
    for (const order of ordersWithPartials) {
      for (const pp of order.partialPayments ?? []) {
        const paidAt = pp.paidAt ? new Date(pp.paidAt) : null;
        if (!paidAt || paidAt < legacyStartDate || paidAt > legacyEndDate) {
          continue;
        }
        const method = pp.paymentType as string;
        const amount = pp.amount || 0;
        const tip = pp.tipAmount || 0;
        if (method && validMethods.includes(method)) {
          paymentBreakdown[method] += amount;
        } else {
          paymentBreakdown.unspecified += amount;
        }
        paymentBreakdown.total += amount;
        totalPartialPayments += amount;
        if (tipsBreakdown && tip > 0) {
          const tipMethod = pp.tipPaymentMethod ?? method;
          if (tipMethod && validMethods.includes(tipMethod)) {
            tipsBreakdown[tipMethod] += tip;
          } else {
            tipsBreakdown.unspecified += tip;
          }
          tipsBreakdown.total += tip;
        }
      }
    }

    return { tabPartialTotals, totalPartialPayments };
  }

  /**
   * @requirement REQ-139 AC7–AC11 — fill categories from sold-and-paid lines,
   * add the cost of unpaid items to Cost of Goods Sold, and describe the
   * unpaid / prior-day / unallocated buckets.
   */
  private static async applyItemBuckets(
    report: DailySummaryReport,
    params: {
      startLabel: string;
      endLabel: string;
      cutoff: string;
      legacyStart: Date;
      legacyEnd: Date;
      paidOrders: Parameters<typeof loadItemBuckets>[0]['paidOrders'];
    }
  ): Promise<void> {
    const data = await loadItemBuckets(params);

    // Sold-and-paid lines feed the existing category aggregation unchanged
    // (the line cost is already scaled to its portion).
    const asOrders = [
      {
        items: data.soldPaid.map((l: BucketLine) => ({
          menuItemId: l.menuItemId,
          name: l.name,
          price: l.price,
          quantity: l.quantity,
          subtotal: l.amount,
          costPerUnit: l.costPerUnit,
          costBasis: 'portion',
          portionSize: l.portionSize,
          mainCategoryAtSale: l.mainCategory,
        })),
      },
    ];
    await FinancialReportService.aggregateItemsIntoCategories(report, asOrders);

    const labelOf = (slug: string) =>
      report.categories.find((c) => c.slug === slug)?.label ?? slug;

    // Unpaid items: revenue stays apart; cost is cost of goods sold.
    const unpaidByCat = groupByCategory(data.soldUnpaid);
    for (const cat of unpaidByCat) {
      let entry = report.categories.find((c) => c.slug === cat.mainCategory);
      if (!entry) {
        entry = {
          slug: cat.mainCategory,
          label: `Unmapped historical data (${cat.mainCategory})`,
          unmapped: true,
          revenue: { items: [], totalRevenue: 0 },
          costs: { items: [], totalCost: 0 },
          grossProfit: 0,
        };
        report.categories.push(entry);
      }
      entry.costs.unpaidCost = (entry.costs.unpaidCost ?? 0) + cat.cost;
      entry.costs.totalCost += cat.cost;
    }

    const prior = groupByDocument(data.priorPaid);
    const priorByCat = groupByCategory(data.priorPaid);

    report.itemBuckets = {
      unpaid: {
        totalRevenue: unpaidByCat.reduce((s, c) => s + c.total, 0),
        totalCost: unpaidByCat.reduce((s, c) => s + c.cost, 0),
        categories: unpaidByCat.map((c) => ({
          slug: c.mainCategory,
          label: labelOf(c.mainCategory),
          totalRevenue: c.total,
          totalCost: c.cost,
        })),
        lines: data.soldUnpaid.map((l: BucketLine) => ({
          orderNumber: l.orderNumber,
          orderId: l.orderId,
          tabNumber: l.tabNumber,
          tabId: l.tabId,
          name: l.name,
          quantity: l.quantity,
          amount: l.amount,
          mainCategory: l.mainCategory,
        })),
      },
      priorDays: {
        documents: prior.documents,
        subtotal: prior.subtotal,
        categories: priorByCat.map((c) => ({
          slug: c.mainCategory,
          label: labelOf(c.mainCategory),
          total: c.total,
          items: c.items.map(({ name, price, quantity, total }) => ({
            name,
            price,
            quantity,
            total,
          })),
        })),
      },
      unallocatedPayments: data.unallocated,
      receivedEarlier: data.receivedEarlier,
      // Filled in once headline Total Revenue is known (calculateCategoryTotals).
      reconciliation: { received: 0, accounted: 0, difference: 0 },
    };
  }

  /** @requirement REQ-139 — reconcile the headline to the buckets. */
  private static reconcileItemBuckets(report: DailySummaryReport) {
    const b = report.itemBuckets;
    if (!b) return;
    const paidItems = report.categories.reduce(
      (t, c) => t + c.revenue.totalRevenue,
      0
    );
    const accounted =
      paidItems +
      b.priorDays.subtotal +
      b.unallocatedPayments.total -
      b.receivedEarlier.total;
    b.reconciliation = {
      received: report.revenue.totalRevenue,
      accounted,
      difference: report.revenue.totalRevenue - accounted,
    };
  }

  /**
   * Generate daily summary report for a specific date
   */
  static async generateDailySummary(date: Date): Promise<DailySummaryReport> {
    await connectDB();

    // REQ-051 — query by the business day containing `date`, not the WAT
    // calendar day. The calendar-day approach returned ₦0 for any DFR
    // opened before the cutoff because orders' businessDate is attributed
    // to the previous business day (which runs from yesterday-cutoff to
    // today-cutoff). See compliance/plans/REQ-051/implementation-plan.md.
    const cutoff = await SystemSettingsService.getBusinessDayCutoff();
    const label = businessDateLabelForInstant(date, cutoff);
    const {
      businessDateStart: startDate,
      businessDateEnd: endDate,
      legacyStart,
      legacyEnd,
    } = businessDateQueryRange(label, label, cutoff);

    // Fetch all paid orders attributed to this business date.
    // Fall back to paidAt for records that pre-date the businessDate backfill.
    const orders = await OrderModel.find({
      paymentStatus: 'paid',
      $or: [
        { businessDate: { $gte: startDate, $lte: endDate } },
        {
          businessDate: { $exists: false },
          paidAt: { $gte: legacyStart, $lte: legacyEnd },
        },
        { businessDate: null, paidAt: { $gte: legacyStart, $lte: legacyEnd } },
      ],
    }).lean();

    // Snapshot the configured registry so every report surface uses the same
    // ordered categories for this request.
    const categories = await FinancialReportService.createCategoryBreakdowns();

    // REQ-098 AC6 — written-off (bad debt) section for this business date.
    const writtenOff = await FinancialReportService.computeWrittenOffSummary(
      startDate,
      endDate,
      legacyStart,
      legacyEnd
    );

    // Initialize report structure
    const report: DailySummaryReport = {
      date,
      writtenOff,
      revenue: {
        byOrderType: {
          'dine-in': { revenue: 0, orderCount: 0 },
          delivery: { revenue: 0, orderCount: 0 },
          pickup: { revenue: 0, orderCount: 0 },
          'pay-now': { revenue: 0, orderCount: 0 },
        },
        totalRevenue: 0,
      },
      costs: {
        totalDirectCosts: 0,
      },
      grossProfit: {
        total: 0,
      },
      categories,
      operatingExpenses: {
        directCosts: [],
        operatingCosts: [],
        totalDirectCosts: 0,
        totalOperatingExpenses: 0,
        totalExpenses: 0,
      },
      paymentBreakdown: {
        cash: 0,
        card: 0,
        transfer: 0,
        ussd: 0,
        phone: 0,
        unspecified: 0,
        total: 0,
      },
      tipsBreakdown: {
        cash: 0,
        card: 0,
        transfer: 0,
        ussd: 0,
        phone: 0,
        unspecified: 0,
        total: 0,
      },
      netProfit: 0,
      metrics: {
        grossProfitMargin: 0,
        netProfitMargin: 0,
        orderCount: orders.length,
      },
    };

    /**
     * @requirement REQ-013 - Aggregate partial payments from tabs first,
     * then aggregate order payments, subtracting partial payment amounts
     * from tab orders to avoid double-counting.
     * @requirement REQ-035 - also accumulate per-row tip amounts into
     * `report.tipsBreakdown` (independent of paymentBreakdown).
     */
    const {} = await FinancialReportService.aggregatePartialPayments(
      startDate,
      endDate,
      report.paymentBreakdown as Record<string, number>,
      report.tipsBreakdown as Record<string, number>,
      legacyStart,
      legacyEnd,
      { startLabel: label, endLabel: label, cutoff }
    );
    // REQ-139: each partial-payment row counts on its own business day.

    // Build a map of tabId -> total partial payments (all time, not just this period)
    // to correctly subtract from order totals when the tab is closed in this period
    const tabIdsWithPartials = new Set<string>();
    const allTimeTabPartials = new Map<string, number>();

    // For orders belonging to tabs, we need to know ALL partial payments on that tab
    // (not just ones in this date range) to correctly subtract from the order total
    for (const order of orders) {
      if (order.tabId) {
        tabIdsWithPartials.add(order.tabId.toString());
      }
    }

    if (tabIdsWithPartials.size > 0) {
      const tabsForOrders = await TabModel.find({
        _id: { $in: Array.from(tabIdsWithPartials) },
        'partialPayments.0': { $exists: true },
      }).lean();

      for (const tab of tabsForOrders) {
        const totalPP = (tab.partialPayments || []).reduce(
          (sum: number, pp: any) => sum + (pp.amount || 0),
          0
        );
        if (totalPP > 0) {
          allTimeTabPartials.set(tab._id.toString(), totalPP);
        }
      }
    }

    const validMethods = ['cash', 'card', 'transfer', 'ussd', 'phone'];
    for (const order of orders) {
      let amount = order.total || 0;
      // REQ-139 — a standalone order's earlier partial payments were already
      // counted when they were taken; only the remainder is new money.
      if (!order.tabId && order.partialPayments?.length) {
        const paidEarlier = order.partialPayments.reduce(
          (sum: number, pp: { amount?: number }) => sum + (pp.amount || 0),
          0
        );
        amount = Math.max(0, amount - paidEarlier);
      }
      const method = order.paymentMethod as string | undefined;

      // Bucket order by orderType BEFORE the partial-payment subtraction.
      // The orderType breakdown answers "what was sold per type today",
      // which uses each order's full total — not the cash-flow-adjusted
      // amount that paymentBreakdown tracks.
      const orderTotalForType = order.total || 0;
      const orderType = (order.orderType ?? 'pay-now') as OrderType;
      const bucket = report.revenue.byOrderType[orderType];
      if (bucket) {
        bucket.revenue += orderTotalForType;
        bucket.orderCount += 1;
      }

      // If this order belongs to a tab with partial payments, subtract the
      // partial payment total so only the final payment portion is attributed
      // to the closing day. The partial payments are counted separately above.
      if (order.tabId) {
        const tabId = order.tabId.toString();
        const ppTotal = allTimeTabPartials.get(tabId) || 0;
        if (ppTotal > 0) {
          // Distribute the subtraction proportionally across orders in the tab
          // For simplicity, subtract from the first order's attribution
          // by reducing the total attributed amount for this tab's orders
          const remaining = allTimeTabPartials.get(tabId) || 0;
          if (remaining > 0) {
            const subtract = Math.min(remaining, amount);
            amount -= subtract;
            allTimeTabPartials.set(tabId, remaining - subtract);
          }
        }
      }

      if (amount > 0) {
        if (method && validMethods.includes(method)) {
          (report.paymentBreakdown as Record<string, number>)[method] += amount;
        } else {
          report.paymentBreakdown.unspecified += amount;
        }
        report.paymentBreakdown.total += amount;
      }

      /**
       * @requirement REQ-035 — tips on this order roll into tipsBreakdown,
       * keyed by `tipPaymentMethod` (or `paymentMethod` for legacy rows).
       * Tab orders skip this path because the tab's partial-payment rows
       * are the source of truth for tab tips (avoids double-counting when
       * the closing payment is captured both as an Order.tipAmount and as
       * a partial-payment subdoc tipAmount). Express pay-now orders have
       * no tabId, so they always run this branch.
       */
      const tip = order.tipAmount || 0;
      if (!order.tabId && tip > 0) {
        const tipMethod =
          (order.tipPaymentMethod as string | undefined) ?? method;
        if (tipMethod && validMethods.includes(tipMethod)) {
          (report.tipsBreakdown as Record<string, number>)[tipMethod] += tip;
        } else {
          report.tipsBreakdown.unspecified += tip;
        }
        report.tipsBreakdown.total += tip;
      }
    }

    // Aggregate items by menu item into report.categories (REQ-100 follow-up:
    // shared with generateDateRangeReport — see aggregateItemsIntoCategories).
    await FinancialReportService.applyItemBuckets(report, {
      startLabel: label,
      endLabel: label,
      cutoff,
      legacyStart,
      legacyEnd,
      paidOrders: orders as never,
    });

    // Calculate totals
    // totalRevenue = money actually received (payment breakdown total)
    // food/drink totals remain item-based for the detailed breakdown
    FinancialReportService.calculateCategoryTotals(report);
    FinancialReportService.reconcileItemBuckets(report);

    // Fetch expenses for the date
    const expenses = await ExpenseModel.find({
      date: { $gte: startDate, $lte: endDate },
    })
      .populate('createdBy', 'firstName lastName')
      .lean();

    // Categorize expenses
    for (const expense of expenses) {
      const expenseItem = {
        category: expense.category,
        description: expense.description,
        amount: expense.amount,
      };

      if (expense.expenseType === 'direct-cost') {
        report.operatingExpenses.directCosts.push(expenseItem);
        report.operatingExpenses.totalDirectCosts += expense.amount;
      } else {
        report.operatingExpenses.operatingCosts.push(expenseItem);
        report.operatingExpenses.totalOperatingExpenses += expense.amount;
      }
    }

    report.operatingExpenses.totalExpenses =
      report.operatingExpenses.totalDirectCosts +
      report.operatingExpenses.totalOperatingExpenses;

    // Calculate net profit
    // Net Profit = Gross Profit - Operating Expenses (Overhead) - Written-off COGS
    // We exclude Direct Costs (Purchases) because COGS is already subtracted from Revenue to get Gross Profit.
    // Written-off COGS (wgb#644) is netted separately: it's inventory genuinely
    // consumed with no offsetting revenue, so unlike Direct Costs it isn't already
    // reflected anywhere in Gross Profit.
    report.netProfit =
      report.grossProfit.total -
      report.operatingExpenses.totalOperatingExpenses -
      report.writtenOff.totalCost;

    // Calculate metrics (margins based on item revenue, not payment total)
    const itemRevenue = report.categories.reduce(
      (total, category) => total + category.revenue.totalRevenue,
      0
    );
    if (itemRevenue > 0) {
      report.metrics.grossProfitMargin =
        (report.grossProfit.total / itemRevenue) * 100;
      report.metrics.netProfitMargin = (report.netProfit / itemRevenue) * 100;
    }

    return report;
  }

  /**
   * Generate report for a date range
   */
  static async generateDateRangeReport(
    startDate: Date,
    endDate: Date
  ): Promise<DailySummaryReport> {
    await connectDB();

    const cutoff = await SystemSettingsService.getBusinessDayCutoff();
    const startLabel = watCalendarDateKey(startDate);
    const endLabel = watCalendarDateKey(endDate);
    const {
      businessDateStart: start,
      businessDateEnd: end,
      legacyStart,
      legacyEnd,
    } = businessDateQueryRange(startLabel, endLabel, cutoff);

    // Fetch all paid orders attributed to this business date range.
    // Fall back to paidAt for records that pre-date the businessDate backfill.
    const orders = await OrderModel.find({
      paymentStatus: 'paid',
      $or: [
        { businessDate: { $gte: start, $lte: end } },
        {
          businessDate: { $exists: false },
          paidAt: { $gte: legacyStart, $lte: legacyEnd },
        },
        { businessDate: null, paidAt: { $gte: legacyStart, $lte: legacyEnd } },
      ],
    }).lean();

    const categories = await FinancialReportService.createCategoryBreakdowns();

    // REQ-098 AC6 — written-off (bad debt) section for this date range.
    const writtenOff = await FinancialReportService.computeWrittenOffSummary(
      start,
      end,
      legacyStart,
      legacyEnd
    );

    // Similar logic to generateDailySummary but for date range
    const report: DailySummaryReport = {
      date: startDate,
      startDate,
      endDate,
      writtenOff,
      revenue: {
        byOrderType: {
          'dine-in': { revenue: 0, orderCount: 0 },
          delivery: { revenue: 0, orderCount: 0 },
          pickup: { revenue: 0, orderCount: 0 },
          'pay-now': { revenue: 0, orderCount: 0 },
        },
        totalRevenue: 0,
      },
      costs: {
        totalDirectCosts: 0,
      },
      grossProfit: {
        total: 0,
      },
      categories,
      operatingExpenses: {
        directCosts: [],
        operatingCosts: [],
        totalDirectCosts: 0,
        totalOperatingExpenses: 0,
        totalExpenses: 0,
      },
      paymentBreakdown: {
        cash: 0,
        card: 0,
        transfer: 0,
        ussd: 0,
        phone: 0,
        unspecified: 0,
        total: 0,
      },
      tipsBreakdown: {
        cash: 0,
        card: 0,
        transfer: 0,
        ussd: 0,
        phone: 0,
        unspecified: 0,
        total: 0,
      },
      netProfit: 0,
      metrics: {
        grossProfitMargin: 0,
        netProfitMargin: 0,
        orderCount: orders.length,
      },
    };

    /**
     * @requirement REQ-013 - Same partial payment logic as generateDailySummary
     * @requirement REQ-035 - same tipsBreakdown aggregation
     */
    const {} = await FinancialReportService.aggregatePartialPayments(
      start,
      end,
      report.paymentBreakdown as Record<string, number>,
      report.tipsBreakdown as Record<string, number>,
      legacyStart,
      legacyEnd,
      { startLabel, endLabel, cutoff }
    );

    const rangeTabIdsWithPartials = new Set<string>();
    const rangeAllTimeTabPartials = new Map<string, number>();

    for (const order of orders) {
      if (order.tabId) {
        rangeTabIdsWithPartials.add(order.tabId.toString());
      }
    }

    if (rangeTabIdsWithPartials.size > 0) {
      const tabsForOrders = await TabModel.find({
        _id: { $in: Array.from(rangeTabIdsWithPartials) },
        'partialPayments.0': { $exists: true },
      }).lean();

      for (const tab of tabsForOrders) {
        const totalPP = (tab.partialPayments || []).reduce(
          (sum: number, pp: any) => sum + (pp.amount || 0),
          0
        );
        if (totalPP > 0) {
          rangeAllTimeTabPartials.set(tab._id.toString(), totalPP);
        }
      }
    }

    const validMethods = ['cash', 'card', 'transfer', 'ussd', 'phone'];
    for (const order of orders) {
      let amount = order.total || 0;
      // REQ-139 — a standalone order's earlier partial payments were already
      // counted when they were taken; only the remainder is new money.
      if (!order.tabId && order.partialPayments?.length) {
        const paidEarlier = order.partialPayments.reduce(
          (sum: number, pp: { amount?: number }) => sum + (pp.amount || 0),
          0
        );
        amount = Math.max(0, amount - paidEarlier);
      }
      const method = order.paymentMethod as string | undefined;

      // Bucket by orderType BEFORE the partial-payment subtraction — see
      // the matching block in generateDailySummary for the rationale.
      const orderTotalForType = order.total || 0;
      const orderType = (order.orderType ?? 'pay-now') as OrderType;
      const bucket = report.revenue.byOrderType[orderType];
      if (bucket) {
        bucket.revenue += orderTotalForType;
        bucket.orderCount += 1;
      }

      if (order.tabId) {
        const tabId = order.tabId.toString();
        const remaining = rangeAllTimeTabPartials.get(tabId) || 0;
        if (remaining > 0) {
          const subtract = Math.min(remaining, amount);
          amount -= subtract;
          rangeAllTimeTabPartials.set(tabId, remaining - subtract);
        }
      }

      if (amount > 0) {
        if (method && validMethods.includes(method)) {
          (report.paymentBreakdown as Record<string, number>)[method] += amount;
        } else {
          report.paymentBreakdown.unspecified += amount;
        }
        report.paymentBreakdown.total += amount;
      }

      // REQ-035 — non-tab orders (express pay-now) contribute their
      // Order.tipAmount to tipsBreakdown. Tab orders skip this branch
      // because their partial-payment subdocs already cover tab tips.
      const tip = order.tipAmount || 0;
      if (!order.tabId && tip > 0) {
        const tipMethod =
          (order.tipPaymentMethod as string | undefined) ?? method;
        if (tipMethod && validMethods.includes(tipMethod)) {
          (report.tipsBreakdown as Record<string, number>)[tipMethod] += tip;
        } else {
          report.tipsBreakdown.unspecified += tip;
        }
        report.tipsBreakdown.total += tip;
      }
    }

    // Aggregate items into report.categories (REQ-100 follow-up: shared with
    // generateDailySummary — see aggregateItemsIntoCategories).
    await FinancialReportService.applyItemBuckets(report, {
      startLabel,
      endLabel,
      cutoff,
      legacyStart,
      legacyEnd,
      paidOrders: orders as never,
    });

    FinancialReportService.calculateCategoryTotals(report);
    FinancialReportService.reconcileItemBuckets(report);

    // Fetch expenses
    const expenses = await ExpenseModel.find({
      date: { $gte: start, $lte: end },
    }).lean();

    for (const expense of expenses) {
      const expenseItem = {
        category: expense.category,
        description: expense.description,
        amount: expense.amount,
      };

      if (expense.expenseType === 'direct-cost') {
        report.operatingExpenses.directCosts.push(expenseItem);
        report.operatingExpenses.totalDirectCosts += expense.amount;
      } else {
        report.operatingExpenses.operatingCosts.push(expenseItem);
        report.operatingExpenses.totalOperatingExpenses += expense.amount;
      }
    }

    report.operatingExpenses.totalExpenses =
      report.operatingExpenses.totalDirectCosts +
      report.operatingExpenses.totalOperatingExpenses;

    // Written-off COGS (wgb#644) netted the same way as generateDailySummary above.
    report.netProfit =
      report.grossProfit.total -
      report.operatingExpenses.totalOperatingExpenses -
      report.writtenOff.totalCost;

    const rangeItemRevenue = report.categories.reduce(
      (total, category) => total + category.revenue.totalRevenue,
      0
    );
    if (rangeItemRevenue > 0) {
      report.metrics.grossProfitMargin =
        (report.grossProfit.total / rangeItemRevenue) * 100;
      report.metrics.netProfitMargin =
        (report.netProfit / rangeItemRevenue) * 100;
    }

    return report;
  }

  /**
   * REQ-076 — Per-main-category report.
   *
   * Replicates the Daily Report's revenue / costs / gross-profit / items
   * shape but scoped to one registered main-category slug. Reuses the
   * same order-fetch + item-aggregation logic as `generateDailySummary`
   * / `generateDateRangeReport`. Payments + tips are deliberately
   * omitted (order-level data doesn't cleanly attribute to a single
   * main when an order contains multiple categories). The aggregate
   * Daily Report continues to expose those breakdowns.
   *
   * `orderCount` = distinct orders containing at least one item whose
   * `mainCategory === mainCategorySlug`. Multi-main orders count toward
   * each main's report; sums won't tie out to the aggregate Daily
   * Report's order count by design.
   *
   * Label resolution: looks up the slug in
   * `SystemSettingsService.getMainCategories()` at report time. If the
   * slug isn't registered (e.g. just deleted), falls back to the slug
   * itself as the label and continues — the operator can still see what
   * data exists for the orphan slug.
   *
   * @requirement REQ-076
   * @requirement SRS REQ-MENUMGT-006
   */
  static async generateMainCategoryReport(
    startDate: Date,
    endDate: Date,
    mainCategorySlug: string
  ): Promise<MainCategoryReport> {
    await connectDB();

    const start = startOfDayWAT(startDate);
    const end = endOfDayWAT(endDate);

    // Same paid-orders fetch as the daily / range reports — keeps the
    // numbers aligned with the aggregate report for the same date(s).
    const orders = await OrderModel.find({
      paymentStatus: 'paid',
      $or: [
        { businessDate: { $gte: start, $lte: end } },
        {
          businessDate: { $exists: false },
          paidAt: { $gte: start, $lte: end },
        },
        { businessDate: null, paidAt: { $gte: start, $lte: end } },
      ],
    }).lean();

    // Resolve label from the registry. Fallback to slug if absent.
    const mainCategories = await SystemSettingsService.getMainCategories();
    const mainCategoryLabel =
      mainCategories.find((m) => m.slug === mainCategorySlug)?.label ??
      mainCategorySlug;

    // Aggregate by menuItemId — prefer the immutable sale-time taxonomy.
    // Older rows pre-date REQ-094 and use current menu metadata only as an
    // explicit legacy fallback; they must not be presented as historical fact.
    //
    // Revenue/cost are accumulated per line (REQ-100) rather than derived
    // from a single stored price at the end — an item sold at more than one
    // price within the window (half vs full portion, or a price change)
    // would otherwise be under/over-counted by (first-seen price) × (total
    // summed quantity).
    const itemMap = new Map<
      string,
      {
        name: string;
        category: string;
        mainCategory: string;
        quantity: number;
        revenue: number;
        cost: number;
        resolvedCostPerUnit: number;
      }
    >();
    const ordersContainingMain = new Set<string>();

    for (const order of orders) {
      let orderTouchedMain = false;
      for (const item of order.items) {
        const { key: itemId, name: displayName } =
          FinancialReportService.portionAggregationIdentity(
            item.menuItemId.toString(),
            item.portionSize,
            item.name
          );
        const existing = itemMap.get(itemId);

        if (existing) {
          // REQ-139 AC13: legacy stored cost is a full-portion cost — scale it.
          const lineCostPerUnit = item.costPerUnit
            ? reportLineCostPerUnit(item)
            : existing.resolvedCostPerUnit || 0;
          const lineRevenue = item.subtotal ?? item.price * item.quantity;
          const lineCost = lineCostPerUnit * item.quantity;
          existing.quantity += item.quantity;
          existing.revenue += lineRevenue;
          existing.cost += lineCost;
          if (existing.mainCategory === mainCategorySlug) {
            orderTouchedMain = true;
          }
        } else {
          const menuItem =
            item.mainCategoryAtSale && item.categoryAtSale
              ? null
              : await MenuItemModel.findById(item.menuItemId).lean();
          const category = item.categoryAtSale ?? menuItem?.category;
          const mainCategory =
            item.mainCategoryAtSale ?? menuItem?.mainCategory;
          if (!category || !mainCategory) continue;
          const resolvedCostPerUnit = reportLineCostPerUnit({
            ...item,
            menuCostPerUnit: menuItem?.costPerUnit,
          });
          const lineRevenue = item.subtotal ?? item.price * item.quantity;
          const lineCost = resolvedCostPerUnit * item.quantity;
          itemMap.set(itemId, {
            name: displayName,
            category,
            mainCategory,
            quantity: item.quantity,
            revenue: lineRevenue,
            cost: lineCost,
            resolvedCostPerUnit,
          });
          if (mainCategory === mainCategorySlug) {
            orderTouchedMain = true;
          }
        }
      }
      if (orderTouchedMain) {
        ordersContainingMain.add(order._id.toString());
      }
    }

    // Filter aggregated items to the selected main + build line totals.
    // `price`/`costPerUnit` on the output are derived as the quantity-weighted
    // average across the window — informational display only; `total` is the
    // authoritative summed figure and is never recomputed from them.
    const revenueItems: MainCategoryReport['revenue']['items'] = [];
    const costItems: MainCategoryReport['costs']['items'] = [];
    let totalRevenue = 0;
    let totalCost = 0;
    let itemCount = 0;

    for (const [, item] of itemMap) {
      if (item.mainCategory !== mainCategorySlug) continue;
      const lineRevenue = item.revenue;
      const lineCost = item.cost;
      revenueItems.push({
        name: item.name,
        quantity: item.quantity,
        price: item.quantity > 0 ? lineRevenue / item.quantity : 0,
        total: lineRevenue,
      });
      costItems.push({
        name: item.name,
        quantity: item.quantity,
        costPerUnit: item.quantity > 0 ? lineCost / item.quantity : 0,
        total: lineCost,
      });
      totalRevenue += lineRevenue;
      totalCost += lineCost;
      itemCount += item.quantity;
    }

    const grossProfit = totalRevenue - totalCost;
    const grossProfitMargin =
      totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

    return {
      date: startDate,
      startDate,
      endDate,
      mainCategorySlug,
      mainCategoryLabel,
      revenue: {
        items: revenueItems,
        totalRevenue,
        itemCount,
      },
      costs: {
        items: costItems,
        totalCost,
      },
      grossProfit,
      grossProfitMargin,
      orderCount: ordersContainingMain.size,
    };
  }
}
