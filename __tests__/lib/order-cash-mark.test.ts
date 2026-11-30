/**
 * @requirement REQ-ORDMGT-017 (REQ-132 AC1, AC2, AC3) — which orders completion marks as cash paid
 */
import { describe, expect, it } from 'vitest';
import {
  CASH_MARKABLE_PAYMENT_STATUSES,
  shouldAutoMarkCash,
} from '@/lib/order-cash-mark';

describe('[AC2] shouldAutoMarkCash: orders with no payment', () => {
  it.each(['pending', 'failed'])('marks a %s order', (status) => {
    expect(shouldAutoMarkCash(status, false)).toBe(true);
  });
  it('marks a legacy order with no status', () => {
    expect(shouldAutoMarkCash(undefined, false)).toBe(true);
    expect(shouldAutoMarkCash(null, false)).toBe(true);
  });
});

describe('[AC1][AC3] shouldAutoMarkCash: orders that carry a payment fact', () => {
  it.each([
    'paid',
    'partially_refunded',
    'refunded',
    'written-off',
    'payment_mismatch',
    'cancelled',
  ])('never marks a %s order', (status) => {
    expect(shouldAutoMarkCash(status, false)).toBe(false);
  });
  it('never marks a tab order, whatever its status', () => {
    expect(shouldAutoMarkCash('pending', true)).toBe(false);
    expect(shouldAutoMarkCash(undefined, true)).toBe(false);
  });
  it('lists exactly pending and failed as markable', () => {
    expect([...CASH_MARKABLE_PAYMENT_STATUSES]).toEqual(['pending', 'failed']);
  });
});
