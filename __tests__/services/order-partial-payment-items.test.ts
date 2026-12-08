/**
 * @requirement REQ-139 AC2, AC3, AC4, AC5, AC6 — partial payment on a single
 * (non-tab) order with item selection (ADR-017).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/mongodb', () => ({ default: vi.fn(), connectDB: vi.fn() }));

const ORDER_ID = '65a1b2c3d4e5f6a7b8c9d0e1';
const USER = '65a1b2c3d4e5f6a7b8c9d0e2';

const findById = vi.hoisted(() => vi.fn());
const updateOne = vi.hoisted(() => vi.fn());
vi.mock('@/models/order-model', () => ({
  default: { findById, updateOne },
}));
vi.mock('@/services/system-settings-service', () => ({
  SystemSettingsService: { getBusinessDayCutoff: vi.fn().mockResolvedValue(0) },
}));
vi.mock('@/lib/business-date', () => ({ deriveBusinessDate: vi.fn() }));
vi.mock('@/services/audit-log-service', () => ({
  AuditLogService: { createLog: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/services/staff-notification-service', () => ({
  StaffNotificationService: {},
}));

import { OrderService } from '@/services/order-service';

const order = (over: Record<string, unknown> = {}) => ({
  _id: ORDER_ID,
  orderNumber: 'WGB100',
  status: 'confirmed',
  paymentStatus: 'pending',
  subtotal: 5000,
  serviceFee: 0, // service charge is optional: none here
  tax: 0,
  deliveryFee: 0,
  discount: 500,
  items: [
    { name: 'Beer', quantity: 2, subtotal: 3000 },
    { name: 'Suya', quantity: 1, subtotal: 2000 },
  ],
  ...over,
});

const doc = (o: Record<string, unknown>) => {
  const r = {
    ...o,
    lean: () => Promise.resolve(o),
    then: (f: (v: unknown) => unknown) => Promise.resolve(o).then(f),
  };
  return r;
};

beforeEach(() => {
  findById.mockReset();
  updateOne.mockReset().mockResolvedValue({ modifiedCount: 1 });
});

const base = {
  orderId: ORDER_ID,
  note: 'paid beers',
  paymentType: 'cash' as const,
  processedBy: USER,
};

describe('REQ-139 order partial payment', () => {
  it('derives item amounts after the discount (no service charge when none was added)', async () => {
    findById.mockReturnValue(doc(order()));
    const lines = await OrderService.getPaymentLines(ORDER_ID);
    // bill = 5000 − 500 = 4500, split 3000:2000 → 2700 / 1800
    expect(lines.map((l) => l.amount)).toEqual([2700, 1800]);
    expect(lines.every((l) => !l.paid)).toBe(true);
  });

  it('includes the service fee in item amounts when the order has one', async () => {
    findById.mockReturnValue(doc(order({ discount: 0, serviceFee: 500 })));
    const lines = await OrderService.getPaymentLines(ORDER_ID);
    expect(lines.map((l) => l.amount)).toEqual([3300, 2200]); // sums to 5500
  });

  it('records the payment with its allocation and marks the line paid', async () => {
    findById.mockReturnValue(doc(order()));
    await OrderService.recordPartialOrderPayment({
      ...base,
      amount: 2700,
      selectedLines: [{ orderId: ORDER_ID, lineIndex: 0 }],
    });
    // 1st call marks the line paid, 2nd pushes the payment row
    const push = updateOne.mock.calls[1][1].$push.partialPayments;
    expect(push.amount).toBe(2700);
    expect(push.allocation).toHaveLength(1);
    expect(push.allocation[0]).toMatchObject({
      lineIndex: 0,
      name: 'Beer',
      amount: 2700,
    });
  });

  it('rejects no selection, a mismatched amount and an already-paid line', async () => {
    findById.mockReturnValue(doc(order()));
    await expect(
      OrderService.recordPartialOrderPayment({
        ...base,
        amount: 100,
        selectedLines: [],
      })
    ).rejects.toThrow(/tick every menu item/);
    await expect(
      OrderService.recordPartialOrderPayment({
        ...base,
        amount: 2000,
        selectedLines: [{ orderId: ORDER_ID, lineIndex: 0 }],
      })
    ).rejects.toThrow(/expected ₦2,700/);

    findById.mockReturnValue(
      doc(
        order({
          items: [
            { name: 'Beer', quantity: 2, subtotal: 3000, paidAt: new Date() },
            { name: 'Suya', quantity: 1, subtotal: 2000 },
          ],
        })
      )
    );
    await expect(
      OrderService.recordPartialOrderPayment({
        ...base,
        amount: 2700,
        selectedLines: [{ orderId: ORDER_ID, lineIndex: 0 }],
      })
    ).rejects.toThrow(/already paid/);
  });

  it('treats ticking every unpaid item as settling the order, not a partial payment', async () => {
    findById.mockReturnValue(doc(order()));
    await expect(
      OrderService.recordPartialOrderPayment({
        ...base,
        amount: 4500,
        selectedLines: [
          { orderId: ORDER_ID, lineIndex: 0 },
          { orderId: ORDER_ID, lineIndex: 1 },
        ],
      })
    ).rejects.toThrow(/settles the order/);
  });

  it('refuses orders on a tab, cancelled or already-paid orders', async () => {
    const sel = [{ orderId: ORDER_ID, lineIndex: 0 }];
    findById.mockReturnValue(doc(order({ tabId: 'tab1' })));
    await expect(
      OrderService.recordPartialOrderPayment({
        ...base,
        amount: 2700,
        selectedLines: sel,
      })
    ).rejects.toThrow(/on a tab/);
    findById.mockReturnValue(doc(order({ status: 'cancelled' })));
    await expect(
      OrderService.recordPartialOrderPayment({
        ...base,
        amount: 2700,
        selectedLines: sel,
      })
    ).rejects.toThrow(/cancelled/);
    findById.mockReturnValue(doc(order({ paymentStatus: 'paid' })));
    await expect(
      OrderService.recordPartialOrderPayment({
        ...base,
        amount: 2700,
        selectedLines: sel,
      })
    ).rejects.toThrow(/already been paid/);
  });

  it('rolls the line back when the order was paid in the meantime', async () => {
    findById.mockReturnValue(doc(order()));
    updateOne
      .mockResolvedValueOnce({ modifiedCount: 1 }) // mark line
      .mockResolvedValueOnce({ modifiedCount: 0 }) // push guard fails
      .mockResolvedValue({ modifiedCount: 1 }); // rollback
    await expect(
      OrderService.recordPartialOrderPayment({
        ...base,
        amount: 2700,
        selectedLines: [{ orderId: ORDER_ID, lineIndex: 0 }],
      })
    ).rejects.toThrow(/paid in the meantime/);
    expect(updateOne).toHaveBeenCalledTimes(3);
    expect(updateOne.mock.calls[2][1].$unset).toBeDefined();
  });
});
