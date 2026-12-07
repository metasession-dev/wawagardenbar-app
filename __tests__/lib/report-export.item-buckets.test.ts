/**
 * @requirement REQ-139 AC12 — export rows carry the same unpaid, prior-day and
 * unallocated figures as the screen, with order/tab numbers in their own column.
 */
import { describe, it, expect } from 'vitest';
import { itemBucketRows } from '@/lib/report-export';
import type { DailySummaryReport } from '@/services/financial-report-service';

const report = {
  itemBuckets: {
    unpaid: {
      totalRevenue: 500,
      totalCost: 600,
      categories: [],
      lines: [
        {
          orderNumber: 'WGB36010092',
          orderId: 'o1',
          tabNumber: 'TAB-7',
          tabId: 't1',
          name: 'Cola',
          quantity: 1,
          amount: 500,
          mainCategory: 'drinks',
        },
      ],
    },
    priorDays: {
      documents: [
        { kind: 'tab', docId: 't9', docNumber: 'TAB-9', amount: 4000 },
      ],
      subtotal: 4000,
      categories: [
        {
          slug: 'drinks',
          label: 'Drinks',
          total: 4000,
          items: [{ name: 'Wine', price: 4000, quantity: 1, total: 4000 }],
        },
      ],
    },
    unallocatedPayments: {
      total: 2000,
      documents: [
        { kind: 'tab', docId: 't3', docNumber: 'TAB-LEG', amount: 2000 },
      ],
    },
    receivedEarlier: {
      total: 500,
      documents: [
        { kind: 'tab', docId: 't4', docNumber: 'TAB-EARLY', amount: 500 },
      ],
    },
    reconciliation: { received: 11000, accounted: 11000, difference: 0 },
  },
} as unknown as DailySummaryReport;

describe('itemBucketRows', () => {
  const rows = itemBucketRows(report);
  const flat = rows.map((r) => r.join('|'));

  it('lists unpaid items with order and tab numbers in their own columns', () => {
    expect(flat).toContain('Order|Tab|Item|Quantity|Amount|Category');
    expect(flat).toContain('WGB36010092|TAB-7|Cola|1|500|drinks');
  });

  it('lists prior-day receipts one line per tab/order with a sub-total, then items by category', () => {
    expect(flat).toContain('Tab|TAB-9|4000');
    expect(flat).toContain('Sub-total (included in Total Revenue)||4000');
    expect(flat).toContain('Drinks|Wine|4000|1|4000');
  });

  it('lists unallocated payments', () => {
    expect(flat).toContain('Tab|TAB-LEG|2000');
  });

  it('lists payments received on earlier days as a deduction', () => {
    const rows = itemBucketRows(report);
    expect(rows).toContainEqual(['Tab', 'TAB-EARLY', 500]);
    expect(rows).toContainEqual(['Deducted from the lines above', '', -500]);
  });

  it('returns nothing when the report has no buckets', () => {
    expect(itemBucketRows({} as DailySummaryReport)).toEqual([]);
  });
});
