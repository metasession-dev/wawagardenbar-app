/**
 * @requirement REQ-132 (AC5) — recognise orders whose refund was overwritten by a cash mark
 */
import { describe, expect, it } from 'vitest';
import { findOverwrittenOrder } from '@/lib/overwritten-refund-orders';

const damaged = {
  orderNumber: 'WG2611260003',
  total: 2500,
  paymentStatus: 'paid',
  paymentMethod: 'cash',
  paymentReference: 'CASH-1764500000000',
};

describe('[AC5] findOverwrittenOrder', () => {
  it('flags a cash-marked order with a processed partial refund and suggests partially_refunded', () => {
    expect(
      findOverwrittenOrder(damaged, [
        { status: 'processed', amountKobo: 100000 },
      ])
    ).toEqual({
      orderNumber: 'WG2611260003',
      totalNaira: 2500,
      refundedNaira: 1000,
      suggestedStatus: 'partially_refunded',
    });
  });

  it('suggests refunded when the ledger covers the whole total', () => {
    const hit = findOverwrittenOrder(damaged, [
      { status: 'processed', amountKobo: 150000 },
      { status: 'processed', amountKobo: 100000 },
    ]);
    expect(hit?.suggestedStatus).toBe('refunded');
    expect(hit?.refundedNaira).toBe(2500);
  });

  it('ignores refunds that are pending or failed', () => {
    expect(
      findOverwrittenOrder(damaged, [
        { status: 'pending', amountKobo: 100000 },
        { status: 'failed', amountKobo: 100000 },
      ])
    ).toBeNull();
  });

  it('ignores an order with no refunds', () => {
    expect(findOverwrittenOrder(damaged, [])).toBeNull();
  });

  it.each([
    ['a card payment', { paymentMethod: 'card' }],
    ['a real payment reference', { paymentReference: 'PAYSTACK-REF-1' }],
    ['a refunded status', { paymentStatus: 'partially_refunded' }],
    ['no reference', { paymentReference: undefined }],
  ])('does not flag an order with %s', (_label, change) => {
    expect(
      findOverwrittenOrder({ ...damaged, ...change }, [
        { status: 'processed', amountKobo: 100000 },
      ])
    ).toBeNull();
  });
});
