/**
 * @requirement REQ-145 — Kitchen Display lists orders oldest first (FIFO).
 */
import { describe, expect, it } from 'vitest';
import {
  compareKitchenOrders,
  sortKitchenOrders,
} from '@/lib/kitchen-order-sort';

const o = (_id: string, createdAt: string | Date, status = 'pending') => ({
  _id,
  createdAt,
  status,
});

describe('sortKitchenOrders — REQ-145', () => {
  it('[REQ-145][AC1] orders by age only, whatever the status', () => {
    const orders = [
      o('new-pending', '2026-12-23T10:30:00Z', 'pending'),
      o('old-ready', '2026-12-23T10:00:00Z', 'ready'),
      o('mid-preparing', '2026-12-23T10:15:00Z', 'preparing'),
    ];
    expect(sortKitchenOrders(orders).map((x) => x._id)).toEqual([
      'old-ready',
      'mid-preparing',
      'new-pending',
    ]);
  });

  it('[REQ-145][AC2] a newly arrived order goes last', () => {
    const orders = [
      o('a', '2026-12-23T10:00:00Z'),
      o('b', '2026-12-23T10:05:00Z'),
    ];
    const withNew = [o('c', '2026-12-23T10:10:00Z'), ...orders];
    expect(sortKitchenOrders(withNew).at(-1)?._id).toBe('c');
  });

  it('[REQ-145][AC3] equal times break on _id so the order is stable', () => {
    const t = '2026-12-23T10:00:00Z';
    const a = sortKitchenOrders([o('b', t), o('a', t), o('c', t)]);
    const b = sortKitchenOrders([o('c', t), o('b', t), o('a', t)]);
    expect(a.map((x) => x._id)).toEqual(['a', 'b', 'c']);
    expect(b.map((x) => x._id)).toEqual(['a', 'b', 'c']);
  });

  it('[REQ-145][AC4] a status change does not move a card', () => {
    const before = [
      o('a', '2026-12-23T10:00:00Z', 'pending'),
      o('b', '2026-12-23T10:05:00Z', 'pending'),
    ];
    const after = before.map((x) =>
      x._id === 'b' ? { ...x, status: 'preparing' } : x
    );
    expect(sortKitchenOrders(after).map((x) => x._id)).toEqual(
      sortKitchenOrders(before).map((x) => x._id)
    );
  });

  it('accepts Date objects as well as ISO strings', () => {
    const sorted = sortKitchenOrders([
      o('late', new Date('2026-12-23T11:00:00Z')),
      o('early', '2026-12-23T09:00:00Z'),
    ]);
    expect(sorted.map((x) => x._id)).toEqual(['early', 'late']);
  });

  it('an unreadable createdAt sorts last', () => {
    const sorted = sortKitchenOrders([
      o('bad', 'not-a-date'),
      o('good', '2026-12-23T10:00:00Z'),
    ]);
    expect(sorted.map((x) => x._id)).toEqual(['good', 'bad']);
  });

  it('does not mutate its input and returns every order once', () => {
    const orders = [
      o('b', '2026-12-23T10:05:00Z'),
      o('a', '2026-12-23T10:00:00Z'),
    ];
    const copy = [...orders];
    const sorted = sortKitchenOrders(orders);
    expect(orders).toEqual(copy);
    expect(sorted).not.toBe(orders);
    expect([...sorted].sort((x, y) => x._id.localeCompare(y._id))).toEqual(
      [...orders].sort((x, y) => x._id.localeCompare(y._id))
    );
  });

  it('compareKitchenOrders is antisymmetric for different times', () => {
    const a = o('a', '2026-12-23T10:00:00Z');
    const b = o('b', '2026-12-23T10:05:00Z');
    expect(compareKitchenOrders(a, b)).toBeLessThan(0);
    expect(compareKitchenOrders(b, a)).toBeGreaterThan(0);
  });
});
