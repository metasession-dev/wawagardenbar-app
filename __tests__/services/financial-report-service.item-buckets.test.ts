/**
 * @requirement REQ-139 AC7–AC11, AC14 — Daily Report buckets: sold-and-paid
 * (via item-level partial payments), sold-unpaid, paid-for-earlier-sale, and
 * unallocated legacy payments. Modelled on the 30 Oct 2026 open-tab case.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));

type Q = Record<string, unknown>;
const orderFind = vi.fn<(q: Q) => unknown[]>();
const tabFind = vi.fn<(q: Q) => unknown[]>();

vi.mock('@/models/order-model', () => ({
  default: { find: (q: Q) => ({ lean: async () => orderFind(q) }) },
}));
vi.mock('@/models/tab-model', () => ({
  default: { find: (q: Q) => ({ lean: async () => tabFind(q) }) },
}));
vi.mock('@/models/expense-model', () => ({
  ExpenseModel: {
    find: () => ({
      populate: () => ({ lean: async () => [] }),
      lean: async () => [],
    }),
  },
}));
vi.mock('@/models/menu-item-model', () => ({
  default: {
    findById: () => ({
      lean: async () => ({ mainCategory: 'drinks', costPerUnit: 600 }),
    }),
  },
}));
vi.mock('@/services/system-settings-service', () => ({
  SystemSettingsService: {
    getBusinessDayCutoff: vi.fn().mockResolvedValue('15:00'),
    getMainCategories: async () => [
      { slug: 'food', label: 'Food', order: 0, isEnabled: true },
      { slug: 'drinks', label: 'Drinks', order: 1, isEnabled: true },
    ],
  },
}));

import { FinancialReportService } from '@/services/financial-report-service';

const DAY = new Date('2026-10-30T16:00:00Z'); // business day 2026-10-30
const T1 = 'tab-1';
const PAY1 = 'pay-1';

const line = (
  name: string,
  qty: number,
  subtotal: number,
  cat: string,
  extra: Q = {}
) => ({
  menuItemId: `m-${name}`,
  name,
  price: subtotal / qty,
  quantity: qty,
  subtotal,
  costPerUnit: cat === 'drinks' ? 600 : 1200,
  costBasis: 'portion',
  portionSize: 'full',
  mainCategoryAtSale: cat,
  ...extra,
});

// Order A: on tab, both lines paid by a partial payment on the report day.
const orderA = {
  _id: 'oA',
  orderNumber: 'WGB06682196',
  tabId: T1,
  paymentStatus: 'pending',
  status: 'confirmed',
  createdAt: new Date('2026-10-30T16:30:00Z'),
  items: [
    line('Beer', 2, 2000, 'drinks', {
      paidAt: new Date('2026-10-30T17:00:00Z'),
      paidViaPaymentId: PAY1,
    }),
    line('Soup', 1, 3000, 'food', {
      paidAt: new Date('2026-10-30T17:00:00Z'),
      paidViaPaymentId: PAY1,
    }),
  ],
};
// Order B: same tab, one unpaid drink.
const orderB = {
  _id: 'oB',
  orderNumber: 'WGB36010092',
  tabId: T1,
  paymentStatus: 'pending',
  status: 'confirmed',
  createdAt: new Date('2026-10-30T18:00:00Z'),
  items: [line('Cola', 1, 500, 'drinks')],
};
// Order C: standalone, sold the day before, paid by a partial payment today.
const orderC = {
  _id: 'oC',
  orderNumber: 'WGB-OLD-1',
  paymentStatus: 'pending',
  status: 'confirmed',
  createdAt: new Date('2026-10-29T17:00:00Z'),
  items: [
    line('Wine', 1, 4000, 'drinks', {
      paidAt: new Date('2026-10-30T17:30:00Z'),
      paidViaPaymentId: 'pay-2',
    }),
  ],
};

beforeEach(() => {
  orderFind.mockReset().mockImplementation((q) => {
    if (q.paymentStatus === 'paid') return [];
    if (q['items.paidViaPaymentId']) return [orderA, orderC];
    if (q.paymentStatus === 'pending') return [orderA, orderB];
    return [];
  });
  tabFind.mockReset().mockImplementation((q) => {
    if (q.$or && q.$or.some((c: object) => 'partialPayments.paidAt' in c)) {
      return [
        // legacy tab with an unallocated payment, plus a closing row to ignore
        {
          _id: 'tab-legacy',
          tabNumber: 'TAB-LEG',
          partialPayments: [
            {
              amount: 2000,
              note: 'cash earlier',
              paidAt: new Date('2026-10-30T17:00:00Z'),
            },
            {
              amount: 900,
              note: 'Final payment (closing tab)',
              paidAt: new Date('2026-10-30T17:10:00Z'),
            },
          ],
        },
        // allocated payment: not "unallocated"
        {
          _id: T1,
          tabNumber: 'TAB-7',
          partialPayments: [
            {
              amount: 5000,
              note: 'part',
              paidAt: new Date('2026-10-30T17:00:00Z'),
              allocation: [{ lineIndex: 0 }],
            },
          ],
        },
      ];
    }
    return [{ _id: T1, tabNumber: 'TAB-7' }];
  });
});

describe('REQ-139 Daily Report item buckets', () => {
  it('counts partial-paid lines of an open tab as same-day revenue by category', async () => {
    const r = await FinancialReportService.generateDailySummary(DAY);
    const drinks = r.categories.find((c) => c.slug === 'drinks')!;
    const food = r.categories.find((c) => c.slug === 'food')!;
    expect(drinks.revenue.totalRevenue).toBe(2000); // Beer only; Cola unpaid, Wine prior-day
    expect(food.revenue.totalRevenue).toBe(3000);
  });

  it('lists the unpaid drink separately with order, tab, quantity and amount, and links', async () => {
    const r = await FinancialReportService.generateDailySummary(DAY);
    const u = r.itemBuckets!.unpaid;
    expect(u.totalRevenue).toBe(500);
    expect(u.lines).toEqual([
      expect.objectContaining({
        orderNumber: 'WGB36010092',
        orderId: 'oB',
        tabNumber: 'TAB-7',
        tabId: T1,
        name: 'Cola',
        quantity: 1,
        amount: 500,
        mainCategory: 'drinks',
      }),
    ]);
    // revenue is NOT added into received revenue categories
    expect(
      r.categories.find((c) => c.slug === 'drinks')!.revenue.totalRevenue
    ).toBe(2000);
  });

  it("includes the unpaid item's cost in Cost of Goods Sold, distinguishable by category", async () => {
    const r = await FinancialReportService.generateDailySummary(DAY);
    const drinks = r.categories.find((c) => c.slug === 'drinks')!;
    expect(drinks.costs.unpaidCost).toBe(600);
    expect(drinks.costs.totalCost).toBe(2 * 600 + 600); // Beer ×2 paid + Cola unpaid
    expect(r.costs.totalDirectCosts).toBe(2 * 600 + 600 + 1200);
  });

  it('shows prior-day sales paid today as one line per document, grouped by category, and sub-totalled', async () => {
    const r = await FinancialReportService.generateDailySummary(DAY);
    const p = r.itemBuckets!.priorDays;
    expect(p.documents).toEqual([
      expect.objectContaining({
        kind: 'order',
        docNumber: 'WGB-OLD-1',
        amount: 4000,
      }),
    ]);
    expect(p.subtotal).toBe(4000);
    expect(p.categories).toEqual([
      expect.objectContaining({
        slug: 'drinks',
        total: 4000,
        items: [
          expect.objectContaining({
            name: 'Wine',
            quantity: 1,
            price: 4000,
            total: 4000,
          }),
        ],
      }),
    ]);
  });

  it('puts legacy payments with no allocation on their own line and ignores closing rows', async () => {
    const r = await FinancialReportService.generateDailySummary(DAY);
    expect(r.itemBuckets!.unallocatedPayments.total).toBe(2000);
    expect(r.itemBuckets!.unallocatedPayments.documents).toEqual([
      expect.objectContaining({ docNumber: 'TAB-LEG', amount: 2000 }),
    ]);
  });

  it('counts each line exactly once across buckets', async () => {
    const r = await FinancialReportService.generateDailySummary(DAY);
    const paid = r.categories.reduce((s, c) => s + c.revenue.totalRevenue, 0);
    const lineTotal = 2000 + 3000 + 500 + 4000;
    expect(
      paid +
        r.itemBuckets!.unpaid.totalRevenue +
        r.itemBuckets!.priorDays.subtotal
    ).toBe(lineTotal);
  });

  it('reports a reconciliation against the headline Total Revenue', async () => {
    const r = await FinancialReportService.generateDailySummary(DAY);
    const rec = r.itemBuckets!.reconciliation;
    expect(rec.received).toBe(r.revenue.totalRevenue);
    expect(rec.accounted).toBe(5000 + 4000 + 2000);
    expect(rec.difference).toBe(rec.received - rec.accounted);
  });

  // D1 (UAT 2026-12-06): a tab that was closed and paid in the period has its
  // whole order value in the category lines already, so its earlier
  // un-allocated payment rows must not be listed (or summed) a second time.
  describe('closed tabs with legacy payments (D1)', () => {
    const orderD = {
      _id: 'oD',
      orderNumber: 'WGB-CLOSED-1',
      tabId: 'tab-closed',
      paymentStatus: 'paid',
      status: 'completed',
      createdAt: new Date('2026-10-30T16:20:00Z'),
      paidAt: new Date('2026-10-30T17:10:00Z'),
      businessDate: new Date('2026-10-29T23:00:00Z'),
      items: [line('Lager', 3, 4500, 'drinks')],
    };
    const closedTab = {
      _id: 'tab-closed',
      tabNumber: 'TAB-CLOSED',
      status: 'closed',
      paymentStatus: 'paid',
      orders: ['oD'],
      partialPayments: [
        {
          amount: 1500,
          note: 'cash earlier',
          paidAt: new Date('2026-10-30T16:50:00Z'),
        },
      ],
    };

    beforeEach(() => {
      orderFind.mockReset().mockImplementation((q) => {
        if (q.paymentStatus === 'paid') return [orderD];
        if (q['items.paidViaPaymentId']) return [];
        if (q.paymentStatus === 'pending') return [];
        return [];
      });
      tabFind.mockReset().mockImplementation((q) => {
        if (q.$or && q.$or.some((c: object) => 'partialPayments.paidAt' in c)) {
          return [
            closedTab,
            {
              _id: 'tab-open',
              tabNumber: 'TAB-OPEN-LEG',
              status: 'open',
              orders: ['oOpen'],
              partialPayments: [
                {
                  amount: 700,
                  note: 'open legacy',
                  paidAt: new Date('2026-10-30T17:00:00Z'),
                },
              ],
            },
          ];
        }
        return [];
      });
    });

    it("does not list a closed tab's earlier payment rows as unallocated", async () => {
      const r = await FinancialReportService.generateDailySummary(DAY);
      const u = r.itemBuckets!.unallocatedPayments;
      expect(u.documents.map((d) => d.docNumber)).toEqual(['TAB-OPEN-LEG']);
      expect(u.total).toBe(700);
    });

    it("still lists an open tab's legacy payment, and the lines reconcile to the headline", async () => {
      const r = await FinancialReportService.generateDailySummary(DAY);
      const rec = r.itemBuckets!.reconciliation;
      const paidItems = r.categories.reduce(
        (t, c) => t + c.revenue.totalRevenue,
        0
      );
      expect(paidItems).toBe(4500);
      // 4500 of paid items + 700 open-tab legacy payment; the closed tab's 1500 is not added twice
      expect(rec.accounted).toBe(4500 + 700);
    });
  });

  // REQ-139 — each partial payment counts on its own business day; a legacy tab
  // settled later deducts what was received on earlier days.
  describe('payment-day attribution', () => {
    const SETTLE_DAY = new Date('2026-10-31T16:00:00Z');
    const settledOrder = {
      _id: 'oS',
      orderNumber: 'WGB-SETTLED',
      tabId: 'tab-s',
      paymentStatus: 'paid',
      status: 'completed',
      createdAt: new Date('2026-10-30T16:20:00Z'),
      businessDate: new Date('2026-10-30T23:00:00Z'), // 31 Oct
      items: [line('Lager', 3, 9300, 'drinks')],
    };
    const settledTab = {
      _id: 'tab-s',
      tabNumber: 'TAB-S',
      status: 'closed',
      businessDate: new Date('2026-10-30T23:00:00Z'),
      orders: ['oS'],
      partialPayments: [
        // legacy rows taken on 30 Oct, no stamp (15:00 cutoff: 10:04 WAT = 29 Oct; use afternoon)
        { amount: 2000, note: 'a', paidAt: new Date('2026-10-30T16:00:00Z') },
        { amount: 7000, note: 'b', paidAt: new Date('2026-10-30T17:00:00Z') },
        // closing row, stamped with the day the tab was settled under
        {
          amount: 300,
          note: 'Final payment (closing tab)',
          paidAt: new Date('2026-10-31T17:00:00Z'),
          businessDate: new Date('2026-10-30T23:00:00Z'),
        },
      ],
    };
    beforeEach(() => {
      orderFind.mockReset().mockImplementation((q) => {
        if (q.paymentStatus === 'paid') {
          const r = q.$or?.[0]?.businessDate;
          const bd = settledOrder.businessDate.getTime();
          return r && bd >= r.$gte.getTime() && bd <= r.$lte.getTime()
            ? [settledOrder]
            : [];
        }
        return [];
      });
      tabFind.mockReset().mockImplementation((q) => {
        if (q.$or) return [settledTab];
        return [];
      });
    });

    it('on the earlier day lists the legacy payments and reconciles to the headline', async () => {
      const r = await FinancialReportService.generateDailySummary(DAY);
      expect(r.itemBuckets!.unallocatedPayments.total).toBe(9000);
      expect(r.itemBuckets!.receivedEarlier.total).toBe(0);
      expect(r.revenue.totalRevenue).toBe(9000);
      expect(r.itemBuckets!.reconciliation.difference).toBe(0);
    });

    it('on the settling day deducts what was received earlier and reconciles', async () => {
      const r = await FinancialReportService.generateDailySummary(SETTLE_DAY);
      const b = r.itemBuckets!;
      expect(b.unallocatedPayments.total).toBe(0);
      expect(b.receivedEarlier.total).toBe(9000);
      expect(b.receivedEarlier.documents[0]).toMatchObject({
        docNumber: 'TAB-S',
      });
      // headline is only the closing payment taken that day
      expect(r.revenue.totalRevenue).toBe(300);
      expect(b.reconciliation.difference).toBe(0);
    });
  });
});
