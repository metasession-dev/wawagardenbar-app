/**
 * @requirement REQ-139 AC1, AC3, AC4, AC5, AC6 — TabService.recordPartialPayment
 * with item selection (ADR-017).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/mongodb', () => ({ default: vi.fn(), connectDB: vi.fn() }));

const TAB_ID = '65a1b2c3d4e5f6a7b8c9d0e1';
const USER = '65a1b2c3d4e5f6a7b8c9d0e2';
const O1 = '65a1b2c3d4e5f6a7b8c9d0f1';
const O2 = '65a1b2c3d4e5f6a7b8c9d0f2';

const mockTabFindById = vi.fn();
vi.mock('@/models/tab-model', () => ({
  default: {
    findById: (...a: unknown[]) => {
      const r = mockTabFindById(...a);
      return {
        populate: () => r,
        lean: () => Promise.resolve(r),
        then: (f: (v: unknown) => unknown) => Promise.resolve(r).then(f),
      };
    },
  },
}));

const orders = [
  {
    _id: O1,
    orderNumber: 'WGB1',
    items: [
      { name: 'Beer', quantity: 2, subtotal: 2000 },
      { name: 'Suya', quantity: 1, subtotal: 3000 },
    ],
  },
  {
    _id: O2,
    orderNumber: 'WGB2',
    items: [{ name: 'Water', quantity: 1, subtotal: 500 }],
  },
];
const mockUpdateOne = vi.fn();
vi.mock('@/models/order-model', () => ({
  default: {
    find: () => ({ sort: () => ({ lean: () => Promise.resolve(orders) }) }),
    updateOne: (...a: unknown[]) => mockUpdateOne(...a),
    updateMany: vi.fn(),
    findById: vi.fn(),
  },
}));
vi.mock('@/services/system-settings-service', () => ({
  SystemSettingsService: { getBusinessDayCutoff: vi.fn().mockResolvedValue(0) },
}));
vi.mock('@/lib/business-date', () => ({
  deriveBusinessDate: vi.fn(() => new Date('2026-05-07T00:00:00Z')),
}));
vi.mock('@/services/audit-log-service', () => ({
  AuditLogService: { createLog: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/services/inventory-service', () => ({ default: {} }));

import { TabService } from '@/services/tab-service';

const buildTab = () => ({
  _id: TAB_ID,
  status: 'open',
  paymentStatus: 'pending',
  subtotal: 5500,
  serviceFee: 550, // 10%
  tax: 0,
  discountTotal: 0,
  total: 6050,
  tipAmount: 0,
  orders: [O1, O2],
  partialPayments: [] as Array<Record<string, unknown>>,
  customerEmail: '',
  save: vi.fn().mockResolvedValue(undefined),
  toObject() {
    return { ...this };
  },
});

beforeEach(() => {
  mockTabFindById.mockReset();
  mockUpdateOne.mockReset().mockResolvedValue({ modifiedCount: 1 });
});

const base = {
  tabId: TAB_ID,
  note: 'part',
  paymentType: 'cash' as const,
  processedBy: USER,
};

describe('REQ-139 tab partial payment with items', () => {
  it('lists payable lines whose amounts include the service fee and sum to the bill', async () => {
    mockTabFindById.mockReturnValue(buildTab());
    const lines = await TabService.getPaymentLines(TAB_ID);
    expect(lines).toHaveLength(3);
    expect(lines.reduce((s, l) => s + l.amount, 0)).toBeCloseTo(6050, 2);
    expect(lines[0].amount).toBeCloseTo(2200, 2); // 2000 + 10%
    expect(lines.every((l) => !l.paid)).toBe(true);
  });

  it('records the payment, stores the allocation and marks the lines paid', async () => {
    const tab = buildTab();
    mockTabFindById.mockReturnValue(tab);
    await TabService.recordPartialPayment({
      ...base,
      amount: 2200,
      selectedLines: [{ orderId: O1, lineIndex: 0 }],
    });
    const row = tab.partialPayments[0] as {
      allocation: Array<Record<string, unknown>>;
      amount: number;
    };
    expect(row.amount).toBe(2200);
    expect(row.allocation).toHaveLength(1);
    expect(row.allocation[0]).toMatchObject({
      lineIndex: 0,
      name: 'Beer',
      quantity: 2,
      amount: 2200,
    });
    expect(mockUpdateOne).toHaveBeenCalledTimes(1);
  });

  it('rejects when no item is selected', async () => {
    mockTabFindById.mockReturnValue(buildTab());
    await expect(
      TabService.recordPartialPayment({
        ...base,
        amount: 100,
        selectedLines: [],
      })
    ).rejects.toThrow(/tick every menu item/);
  });

  it('rejects an amount that differs from the selected items, naming the expected total', async () => {
    mockTabFindById.mockReturnValue(buildTab());
    await expect(
      TabService.recordPartialPayment({
        ...base,
        amount: 2000,
        selectedLines: [{ orderId: O1, lineIndex: 0 }],
      })
    ).rejects.toThrow(/expected ₦2,200/);
  });

  it('rejects selecting every unpaid item as a partial payment (settles the tab)', async () => {
    mockTabFindById.mockReturnValue(buildTab());
    await expect(
      TabService.recordPartialPayment({
        ...base,
        amount: 6050,
        selectedLines: [
          { orderId: O1, lineIndex: 0 },
          { orderId: O1, lineIndex: 1 },
          { orderId: O2, lineIndex: 0 },
        ],
      })
    ).rejects.toThrow(/settles the tab/);
  });

  it('rolls back and throws when a line was paid by someone else meanwhile', async () => {
    const tab = buildTab();
    mockTabFindById.mockReturnValue(tab);
    mockUpdateOne
      .mockResolvedValueOnce({ modifiedCount: 1 })
      .mockResolvedValueOnce({ modifiedCount: 0 }) // second line already paid
      .mockResolvedValue({ modifiedCount: 1 }); // rollback
    await expect(
      TabService.recordPartialPayment({
        ...base,
        amount: 5500,
        selectedLines: [
          { orderId: O1, lineIndex: 0 },
          { orderId: O1, lineIndex: 1 },
        ],
      })
    ).rejects.toThrow(/just paid/);
    expect(tab.partialPayments).toHaveLength(0);
    // 2 attempts + 1 rollback of the first line
    expect(mockUpdateOne).toHaveBeenCalledTimes(3);
  });

  it('legacy callers with no selection still record an unallocated payment', async () => {
    const tab = buildTab();
    mockTabFindById.mockReturnValue(tab);
    await TabService.recordPartialPayment({ ...base, amount: 1000 });
    const row = tab.partialPayments[0] as Record<string, unknown>;
    expect(row.allocation).toBeUndefined();
    expect(mockUpdateOne).not.toHaveBeenCalled();
  });
});
