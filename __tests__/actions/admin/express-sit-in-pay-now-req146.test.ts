/**
 * @requirement REQ-146 — "Sit-in & Pay Now": paid dine-in order with a required
 * free-text table, never added to a tab (server-side validation).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';

vi.mock('next/headers', () => ({
  cookies: vi.fn().mockResolvedValue({}),
}));
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));
vi.mock('iron-session', () => ({
  getIronSession: vi.fn().mockResolvedValue({
    userId: new Types.ObjectId().toString(),
    role: 'super-admin',
    email: 'admin@wawagardenbar.com',
  }),
}));

vi.mock('@/lib/mongodb', () => ({
  connectDB: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/models/menu-item-model', () => ({
  default: {
    find: vi.fn().mockReturnValue({
      lean: vi.fn().mockResolvedValue([
        {
          _id: new Types.ObjectId(),
          name: 'Test Item',
          price: 1000,
          customizations: [],
        },
      ]),
    }),
  },
}));

vi.mock('@/services', () => ({
  TabService: {
    addOrderToTab: vi.fn().mockResolvedValue({}),
  },
  SettingsService: {
    calculateOrderTotals: vi.fn().mockResolvedValue({
      subtotal: 1000,
      serviceFee: 50,
      deliveryFee: 0,
      tax: 75,
      total: 1125,
    }),
  },
}));

vi.mock('@/services/order-service', () => ({
  OrderService: {
    createOrder: vi.fn().mockResolvedValue({
      _id: new Types.ObjectId(),
      orderNumber: 'WGB12345678',
      total: 1125,
    }),
    completeOrderPaymentManually: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('@/services/category-service', () => ({
  CategoryService: {},
}));

vi.mock('@/models/tab-model', () => ({
  default: {
    find: vi.fn().mockResolvedValue([]),
    findById: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('@/models/inventory-model', () => ({
  default: {
    find: vi.fn().mockReturnValue({
      lean: vi.fn().mockResolvedValue([]),
    }),
  },
}));

vi.mock('@/lib/expense-inventory-link', () => ({
  computeInventoryStatus: vi.fn().mockReturnValue('in-stock'),
}));

vi.mock('@/lib/session', async () => ({
  // REQ-119 — keep the real role helpers (any-of checks); stub only the cookie options.
  ...(await import('@/lib/roles')),
  sessionOptions: {},
}));

vi.mock('@/lib/order-line-totals', () => ({
  reconcileAndValidateOrderLines: vi.fn(({ lines }) => ({
    valid: true,
    recomputedSubtotal: lines.reduce(
      (sum: number, l: any) => sum + 1000 * l.quantity,
      0
    ),
  })),
}));

import { expressCreateOrderAction } from '@/app/actions/admin/express-actions';
import { OrderService } from '@/services/order-service';
import { SettingsService, TabService } from '@/services';

const baseItem = {
  menuItemId: new Types.ObjectId().toString(),
  name: 'Test Item',
  price: 1000,
  quantity: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const baseParams = {
  items: [baseItem],
  sitInPayNow: true as const,
  orderType: 'dine-in' as const,
  paymentMethod: 'cash' as const,
};

describe('expressCreateOrderAction — REQ-146 sit-in pay-now', () => {
  it('[REQ-146][AC3] saves a paid dine-in order with the trimmed table and no tab', async () => {
    const result = await expressCreateOrderAction({
      ...baseParams,
      tableNumber: '  Patio 3 ',
    });

    expect(result.success).toBe(true);
    const createCall = vi.mocked(OrderService.createOrder).mock.calls[0][0];
    expect(createCall.orderType).toBe('dine-in');
    expect(createCall.dineInDetails).toEqual({ tableNumber: 'Patio 3' });
    expect(OrderService.completeOrderPaymentManually).toHaveBeenCalledTimes(1);
    expect(TabService.addOrderToTab).not.toHaveBeenCalled();
  });

  it('[REQ-146][AC5] accepts digits, codes and descriptions as entered', async () => {
    for (const table of ['12', 'A4', 'Bar stool by window']) {
      vi.clearAllMocks();
      const result = await expressCreateOrderAction({
        ...baseParams,
        tableNumber: table,
      });
      expect(result.success).toBe(true);
      expect(
        vi.mocked(OrderService.createOrder).mock.calls[0][0].dineInDetails
      ).toEqual({ tableNumber: table });
    }
  });

  it('[REQ-146][AC4] rejects a blank or missing table and saves nothing', async () => {
    for (const tableNumber of [undefined, '', '   ']) {
      vi.clearAllMocks();
      const result = await expressCreateOrderAction({
        ...baseParams,
        tableNumber,
      });
      expect(result).toEqual({
        success: false,
        error: 'Table is required for sit-in orders',
      });
      expect(OrderService.createOrder).not.toHaveBeenCalled();
      expect(OrderService.completeOrderPaymentManually).not.toHaveBeenCalled();
    }
  });

  it('[REQ-146][AC4] rejects a table over 40 characters', async () => {
    const result = await expressCreateOrderAction({
      ...baseParams,
      tableNumber: 'x'.repeat(41),
    });
    expect(result.success).toBe(false);
    expect(OrderService.createOrder).not.toHaveBeenCalled();
  });

  it('rejects a sit-in pay-now order that names a tab', async () => {
    const result = await expressCreateOrderAction({
      ...baseParams,
      tableNumber: '12',
      tabId: new Types.ObjectId().toString(),
    });
    expect(result.success).toBe(false);
    expect(OrderService.createOrder).not.toHaveBeenCalled();
    expect(TabService.addOrderToTab).not.toHaveBeenCalled();
  });

  it('rejects a sit-in pay-now order with another order type', async () => {
    const result = await expressCreateOrderAction({
      ...baseParams,
      orderType: 'pickup',
      tableNumber: '12',
    });
    expect(result.success).toBe(false);
    expect(OrderService.createOrder).not.toHaveBeenCalled();
  });

  it('rejects a sit-in pay-now order with no payment method', async () => {
    const result = await expressCreateOrderAction({
      ...baseParams,
      paymentMethod: undefined,
      tableNumber: '12',
    });
    expect(result).toEqual({
      success: false,
      error: 'Payment method is required',
    });
    expect(OrderService.createOrder).not.toHaveBeenCalled();
  });

  it('[REQ-146][AC9] never consults the order-type settings (customer-only toggles)', async () => {
    const settings = SettingsService as unknown as Record<string, unknown>;
    expect(settings.isOrderTypeEnabled).toBeUndefined();
    const result = await expressCreateOrderAction({
      ...baseParams,
      tableNumber: '12',
    });
    expect(result.success).toBe(true);
  });

  it('[REQ-146][AC8] dine-in without a tab and without the flag still needs no table', async () => {
    const result = await expressCreateOrderAction({
      items: [baseItem],
      orderType: 'dine-in',
      paymentMethod: 'cash',
    });
    expect(result.success).toBe(true);
    expect(
      vi.mocked(OrderService.createOrder).mock.calls[0][0].dineInDetails
    ).toBeUndefined();
  });
});
