/**
 * @requirement REQ-139 AC7–AC11 — each order line lands in exactly one bucket;
 * cross-day receipts are grouped by tab/order with a sub-total.
 */
import { describe, it, expect } from 'vitest';
import {
  classifyLine,
  bucketLines,
  groupByDocument,
  groupByCategory,
  type BucketLine,
} from '@/lib/report-item-buckets';

const D = '2026-10-30';

const line = (over: Partial<BucketLine> = {}): BucketLine => ({
  kind: 'tab',
  docId: 'tab1',
  docNumber: 'TAB-5',
  orderId: 'o1',
  orderNumber: 'WGB1',
  tabId: 'tab1',
  tabNumber: 'TAB-5',
  lineIndex: 0,
  menuItemId: 'm1',
  name: 'Beer',
  quantity: 2,
  price: 1000,
  amount: 2000,
  costPerUnit: 600,
  mainCategory: 'drinks',
  soldDay: D,
  payDay: D,
  ...over,
});

describe('classifyLine', () => {
  it('sold and paid in the period → sold_paid', () => {
    expect(classifyLine(line(), D, D)).toBe('sold_paid');
  });
  it('sold in the period, never paid → sold_unpaid', () => {
    expect(classifyLine(line({ payDay: null }), D, D)).toBe('sold_unpaid');
  });
  it('sold in the period but paid after it → sold_unpaid (as at period end)', () => {
    expect(classifyLine(line({ payDay: '2026-11-02' }), D, D)).toBe(
      'sold_unpaid'
    );
  });
  it('sold earlier, paid in the period → prior_paid', () => {
    expect(classifyLine(line({ soldDay: '2026-10-21' }), D, D)).toBe(
      'prior_paid'
    );
  });
  it('sold earlier and paid earlier, or sold later → none', () => {
    expect(
      classifyLine(line({ soldDay: '2026-10-20', payDay: '2026-10-21' }), D, D)
    ).toBe('none');
    expect(
      classifyLine(line({ soldDay: '2026-10-31', payDay: '2026-10-31' }), D, D)
    ).toBe('none');
  });
  it('works over a range', () => {
    expect(
      classifyLine(
        line({ soldDay: '2026-10-05', payDay: '2026-10-06' }),
        '2026-10-01',
        '2026-10-31'
      )
    ).toBe('sold_paid');
    expect(
      classifyLine(
        line({ soldDay: '2026-09-30', payDay: '2026-10-03' }),
        '2026-10-01',
        '2026-10-31'
      )
    ).toBe('prior_paid');
  });
});

describe('bucketLines: every line in at most one bucket', () => {
  it('splits a mixed set without overlap or loss', () => {
    const lines = [
      line({ lineIndex: 0 }), // sold_paid
      line({ lineIndex: 1, payDay: null, amount: 500 }), // unpaid
      line({ lineIndex: 2, soldDay: '2026-10-21' }), // prior
      line({ lineIndex: 3, soldDay: '2026-10-01', payDay: '2026-10-02' }), // none
    ];
    const b = bucketLines(lines, D, D);
    expect(b.soldPaid).toHaveLength(1);
    expect(b.soldUnpaid).toHaveLength(1);
    expect(b.priorPaid).toHaveLength(1);
    const ids = [...b.soldPaid, ...b.soldUnpaid, ...b.priorPaid].map(
      (l) => l.lineIndex
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('groupByDocument', () => {
  it('one entry per tab, and per order not on a tab, with a sub-total', () => {
    const lines = [
      line({ amount: 2000, lineIndex: 0 }),
      line({ amount: 3000, lineIndex: 1 }),
      line({
        kind: 'order',
        docId: 'o9',
        docNumber: 'WGB9',
        tabId: undefined,
        orderId: 'o9',
        amount: 700,
      }),
    ];
    const g = groupByDocument(lines);
    expect(g.documents).toHaveLength(2);
    expect(g.documents.find((d) => d.docId === 'tab1')?.amount).toBe(5000);
    expect(g.subtotal).toBe(5700);
  });
});

describe('groupByCategory', () => {
  it('groups by main category with item, price, quantity and total', () => {
    const g = groupByCategory([
      line({ name: 'Beer', amount: 2000, quantity: 2 }),
      line({ name: 'Beer', amount: 1000, quantity: 1, lineIndex: 1 }),
      line({
        name: 'Suya',
        menuItemId: 'm2',
        mainCategory: 'food',
        amount: 3000,
        quantity: 1,
        price: 3000,
        lineIndex: 2,
      }),
    ]);
    const drinks = g.find((c) => c.mainCategory === 'drinks')!;
    expect(drinks.items).toEqual([
      { name: 'Beer', quantity: 3, price: 1000, total: 3000, cost: 1800 },
    ]);
    expect(g.find((c) => c.mainCategory === 'food')!.total).toBe(3000);
  });

  it('keeps half and full portions as separate rows', () => {
    const g = groupByCategory([
      line({
        portionSize: 'half',
        price: 500,
        amount: 500,
        quantity: 1,
        costPerUnit: 425,
      }),
      line({
        portionSize: 'full',
        price: 1000,
        amount: 1000,
        quantity: 1,
        costPerUnit: 850,
        lineIndex: 1,
      }),
    ]);
    expect(g[0].items.map((i) => i.name)).toEqual(['Beer (Half)', 'Beer']);
  });
});
