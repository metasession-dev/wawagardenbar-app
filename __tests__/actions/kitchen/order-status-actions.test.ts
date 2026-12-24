/**
 * @requirement REQ-148 - Out for delivery and completing a legacy delivered order
 * @srs REQ-ORDMGT-020, REQ-KITCHEN-013
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({})) }));
const session = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('iron-session', () => ({ getIronSession: async () => session.value }));
vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
const findById = vi.hoisted(() => vi.fn());
vi.mock('@/models/order-model', () => ({ default: { findById } }));
const updateStatus = vi.hoisted(() => vi.fn());
vi.mock('@/app/actions/admin/order-management-actions', () => ({
  updateOrderStatusAction: updateStatus,
}));

import { inKitchenProcessing } from '@/lib/kitchen-processing-context';
import {
  markOutForDeliveryAction,
  completeDeliveredOrderAction,
} from '@/app/actions/kitchen/order-status-actions';

const ID = 'a'.repeat(24);
const items = (...k: Array<string | undefined>) =>
  k.map((kitchenStatus) => ({ kitchenStatus }));
const order = (
  status: string,
  orderType: string,
  kitchen: Array<string | undefined>
) => ({
  _id: ID,
  status,
  orderType,
  items: items(...kitchen),
});

beforeEach(() => {
  vi.clearAllMocks();
  session.value = { userId: 'u1', roles: ['kitchen'], role: 'kitchen' };
  updateStatus.mockResolvedValue({ success: true });
});

describe('[REQ-148][AC8] markOutForDeliveryAction', () => {
  it('moves a ready delivery order out for delivery, inside the marker', async () => {
    findById.mockResolvedValue(
      order('ready', 'delivery', ['ready', 'completed'])
    );
    let inside = false;
    updateStatus.mockImplementation(async () => {
      inside = inKitchenProcessing();
      return { success: true };
    });
    const r = await markOutForDeliveryAction(ID);
    expect(r.success).toBe(true);
    expect(updateStatus.mock.calls[0].slice(0, 2)).toEqual([
      ID,
      'out-for-delivery',
    ]);
    expect(inside).toBe(true);
  });

  it('accepts a legacy ready order with no item statuses', async () => {
    findById.mockResolvedValue(
      order('ready', 'delivery', [undefined, undefined])
    );
    expect((await markOutForDeliveryAction(ID)).success).toBe(true);
  });

  it.each([
    ['a pickup order', order('ready', 'pickup', ['ready'])],
    ['a dine-in order', order('ready', 'dine-in', ['ready'])],
    ['an order that is not ready', order('preparing', 'delivery', ['ready'])],
  ])('refuses %s', async (_n, o) => {
    findById.mockResolvedValue(o);
    const r = await markOutForDeliveryAction(ID);
    expect(r.success).toBe(false);
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('refuses an unauthorised user and a bad id', async () => {
    session.value = { userId: 'u1', roles: ['customer'], role: 'customer' };
    expect((await markOutForDeliveryAction(ID)).error).toBe('Unauthorized');
    session.value = { userId: 'u1', roles: ['kitchen'], role: 'kitchen' };
    expect((await markOutForDeliveryAction('x')).error).toBe('Invalid request');
    expect(updateStatus).not.toHaveBeenCalled();
  });
});

describe('[REQ-148][AC10] completeDeliveredOrderAction', () => {
  it('completes an order left in delivered, inside the marker', async () => {
    findById.mockResolvedValue(order('delivered', 'delivery', [undefined]));
    let inside = false;
    updateStatus.mockImplementation(async () => {
      inside = inKitchenProcessing();
      return { success: true };
    });
    expect((await completeDeliveredOrderAction(ID)).success).toBe(true);
    expect(updateStatus.mock.calls[0].slice(0, 2)).toEqual([ID, 'completed']);
    expect(inside).toBe(true);
  });

  it('refuses any other status', async () => {
    findById.mockResolvedValue(order('ready', 'delivery', ['ready']));
    expect((await completeDeliveredOrderAction(ID)).success).toBe(false);
    expect(updateStatus).not.toHaveBeenCalled();
  });
});
