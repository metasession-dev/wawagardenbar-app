/**
 * @requirement REQ-139 AC7–AC11 — loads the order lines the Daily/range report
 * classifies into sold-and-paid, sold-unpaid and paid-for-earlier-sale
 * (ADR-017). The classification itself is the pure `lib/report-item-buckets`.
 */
import { Types } from 'mongoose';
import OrderModel from '@/models/order-model';
import TabModel from '@/models/tab-model';
import MenuItemModel from '@/models/menu-item-model';
import {
  businessDateLabelForInstant,
  businessDateQueryRange,
  watCalendarDateKey,
} from '@/lib/business-date';
import {
  CLOSING_ROW_NOTE,
  partialPaymentBusinessLabel,
} from '@/lib/partial-payment-day';
import { reportLineCostPerUnit } from '@/lib/portion-cost';
import {
  bucketLines,
  type BucketLine,
  type DocumentTotal,
} from '@/lib/report-item-buckets';

const DAY_MS = 24 * 60 * 60 * 1000;

type LeanOrder = {
  _id: Types.ObjectId;
  orderNumber?: string;
  tabId?: Types.ObjectId | string | null;
  paymentStatus?: string;
  status?: string;
  createdAt?: Date;
  paidAt?: Date;
  businessDate?: Date;
  items: Array<{
    menuItemId: Types.ObjectId | string;
    name: string;
    price: number;
    quantity: number;
    subtotal?: number;
    portionSize?: string;
    costPerUnit?: number;
    costBasis?: string;
    mainCategoryAtSale?: string;
    paidAt?: Date;
    paidViaPaymentId?: Types.ObjectId | string;
  }>;
};

export interface ItemBucketData {
  soldPaid: BucketLine[];
  soldUnpaid: BucketLine[];
  priorPaid: BucketLine[];
  /** Payments recorded before REQ-139 (no item allocation), by tab. */
  unallocated: { total: number; documents: DocumentTotal[] };
  /**
   * Payments on tabs settled in this period that were received on earlier
   * days: already counted in those days' Total Revenue, so deducted here.
   */
  receivedEarlier: { total: number; documents: DocumentTotal[] };
}

export async function loadItemBuckets(params: {
  startLabel: string;
  endLabel: string;
  cutoff: string;
  legacyStart: Date;
  legacyEnd: Date;
  /** The paid orders the report already attributes to the period. */
  paidOrders: LeanOrder[];
}): Promise<ItemBucketData> {
  const { startLabel, endLabel, cutoff, legacyStart, legacyEnd } = params;

  // Candidate orders: paid in the period; any order with a line paid by a
  // partial payment from the period on; unpaid orders created around it.
  const byId = new Map<string, LeanOrder>();
  for (const o of params.paidOrders) byId.set(String(o._id), o);

  const partialOrders = (await OrderModel.find({
    'items.paidViaPaymentId': { $exists: true },
    'items.paidAt': { $gte: legacyStart },
    status: { $ne: 'cancelled' },
    paymentStatus: { $in: ['paid', 'pending'] },
  }).lean()) as unknown as LeanOrder[];
  for (const o of partialOrders) byId.set(String(o._id), o);

  const unpaidOrders = (await OrderModel.find({
    paymentStatus: 'pending',
    status: { $ne: 'cancelled' },
    createdAt: {
      $gte: new Date(legacyStart.getTime() - DAY_MS),
      $lte: new Date(legacyEnd.getTime() + DAY_MS),
    },
  }).lean()) as unknown as LeanOrder[];
  for (const o of unpaidOrders) byId.set(String(o._id), o);

  const orders = Array.from(byId.values());
  const attributedIds = new Set(params.paidOrders.map((o) => String(o._id)));

  // Tab numbers and menu-item fallbacks, fetched once.
  const tabIds = Array.from(
    new Set(orders.filter((o) => o.tabId).map((o) => String(o.tabId)))
  );
  const tabs = tabIds.length
    ? ((await TabModel.find(
        { _id: { $in: tabIds } },
        'tabNumber'
      ).lean()) as unknown as Array<{
        _id: unknown;
        tabNumber?: string;
      }>)
    : [];
  const tabNumber = new Map(
    tabs.map((t) => [String(t._id), t.tabNumber ?? ''])
  );

  const needMenu = new Set<string>();
  for (const o of orders)
    for (const it of o.items)
      if (!it.mainCategoryAtSale || !it.costPerUnit)
        needMenu.add(String(it.menuItemId));
  const menu = new Map<
    string,
    { mainCategory?: string; costPerUnit?: number } | null
  >();
  for (const id of needMenu) {
    menu.set(
      id,
      (await MenuItemModel.findById(id).lean()) as unknown as {
        mainCategory?: string;
        costPerUnit?: number;
      } | null
    );
  }

  const lines: BucketLine[] = [];
  for (const o of orders) {
    // Orders the report already attributed to the period were queried as paid.
    const orderPaid =
      o.paymentStatus === 'paid' || attributedIds.has(String(o._id));
    let orderPayDay: string | null = null;
    if (orderPaid) {
      if (o.businessDate) {
        orderPayDay = watCalendarDateKey(new Date(o.businessDate));
      } else if (o.paidAt) {
        orderPayDay = businessDateLabelForInstant(new Date(o.paidAt), cutoff);
      } else if (attributedIds.has(String(o._id))) {
        // The report already attributed this paid order to the period.
        orderPayDay = startLabel;
      }
    }
    // A record with no creation time cannot be placed earlier than its
    // payment: treat it as sold when it was paid (the pre-REQ-139 behaviour).
    const soldDay = o.createdAt
      ? businessDateLabelForInstant(new Date(o.createdAt), cutoff)
      : (orderPayDay ?? startLabel);
    const tabId = o.tabId ? String(o.tabId) : undefined;

    o.items.forEach((it, lineIndex) => {
      // A line paid by a partial payment carries its own pay day; otherwise
      // it was paid when its order was.
      const payDay =
        it.paidViaPaymentId && it.paidAt
          ? businessDateLabelForInstant(new Date(it.paidAt), cutoff)
          : orderPayDay;
      const m = menu.get(String(it.menuItemId));
      const mainCategory = it.mainCategoryAtSale ?? m?.mainCategory;
      if (!mainCategory) return;
      const amount = it.subtotal ?? it.price * it.quantity;
      lines.push({
        kind: tabId ? 'tab' : 'order',
        docId: tabId ?? String(o._id),
        docNumber: tabId
          ? (tabNumber.get(tabId) ?? tabId)
          : (o.orderNumber ?? String(o._id)),
        orderId: String(o._id),
        orderNumber: o.orderNumber ?? '',
        tabId,
        tabNumber: tabId ? tabNumber.get(tabId) : undefined,
        lineIndex,
        menuItemId: String(it.menuItemId),
        name: it.name,
        portionSize: it.portionSize,
        quantity: it.quantity,
        price: it.quantity > 0 ? amount / it.quantity : it.price,
        amount,
        costPerUnit: reportLineCostPerUnit({
          costPerUnit: it.costPerUnit,
          costBasis: it.costBasis,
          portionSize: it.portionSize,
          menuCostPerUnit: m?.costPerUnit,
        }),
        mainCategory,
        soldDay,
        payDay,
      });
    });
  }

  const { soldPaid, soldUnpaid, priorPaid } = bucketLines(
    lines,
    startLabel,
    endLabel
  );

  // Payments with no item allocation (recorded before REQ-139). Each row
  // counts on its own business day (see lib/partial-payment-day).
  const range = businessDateQueryRange(startLabel, endLabel, cutoff);
  const attributedTabIds = Array.from(
    new Set(
      params.paidOrders.filter((o) => o.tabId).map((o) => String(o.tabId))
    )
  );
  const tabsWithRows = (await TabModel.find({
    $or: [
      { 'partialPayments.paidAt': { $gte: legacyStart, $lte: legacyEnd } },
      {
        'partialPayments.businessDate': {
          $gte: range.businessDateStart,
          $lte: range.businessDateEnd,
        },
      },
      ...(attributedTabIds.length ? [{ _id: { $in: attributedTabIds } }] : []),
    ],
  }).lean()) as unknown as Array<{
    _id: unknown;
    tabNumber?: string;
    businessDate?: Date;
    orders?: unknown[];
    partialPayments?: Array<{
      amount: number;
      note?: string;
      paidAt?: Date;
      businessDate?: Date;
      allocation?: unknown[];
    }>;
  }>;
  const docs = new Map<string, DocumentTotal>();
  const earlier = new Map<string, DocumentTotal>();
  const add = (
    m: Map<string, DocumentTotal>,
    t: (typeof tabsWithRows)[0],
    amount: number
  ) => {
    const key = String(t._id);
    const d = m.get(key) ?? {
      kind: 'tab' as const,
      docId: key,
      docNumber: t.tabNumber ?? key,
      amount: 0,
    };
    d.amount += amount;
    m.set(key, d);
  };
  for (const t of tabsWithRows) {
    // A tab the report already counts as paid in this period has its whole
    // order value in the category lines: its payment rows from this period are
    // part of that money (listing them would count them twice), and rows taken
    // on EARLIER days were received then, so they are shown as a deduction.
    const settledHere =
      attributedTabIds.includes(String(t._id)) ||
      (t.orders ?? []).some((id) => attributedIds.has(String(id)));
    for (const row of t.partialPayments ?? []) {
      if (row.allocation && row.allocation.length > 0) continue;
      if (row.note === CLOSING_ROW_NOTE) continue;
      const day = partialPaymentBusinessLabel(row, t.businessDate, cutoff);
      if (!day) continue;
      if (settledHere) {
        if (day < startLabel) add(earlier, t, row.amount ?? 0);
        continue;
      }
      if (day < startLabel || day > endLabel) continue;
      add(docs, t, row.amount ?? 0);
    }
  }
  const documents = Array.from(docs.values());
  const earlierDocs = Array.from(earlier.values());

  return {
    soldPaid,
    soldUnpaid,
    priorPaid,
    unallocated: {
      total: documents.reduce((s, d) => s + d.amount, 0),
      documents,
    },
    receivedEarlier: {
      total: earlierDocs.reduce((s, d) => s + d.amount, 0),
      documents: earlierDocs,
    },
  };
}
