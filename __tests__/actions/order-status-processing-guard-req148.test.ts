/**
 * @requirement REQ-148 - Orders are processed only on the Kitchen Display
 * @srs REQ-ORDMGT-023
 *
 * Without the Kitchen Display marker the status action refuses every
 * processing status; cancelling is unaffected. Real guard, real marker.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('next/headers', () => ({ cookies: vi.fn().mockResolvedValue({}) }));
const session = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('iron-session', () => ({ getIronSession: async () => session.value }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
const findById = vi.hoisted(() => vi.fn());
vi.mock('@/models/order-model', () => ({ default: { findById } }));
vi.mock('@/models/tab-model', () => ({
  default: { exists: vi.fn().mockResolvedValue(null) },
}));
vi.mock('@/services', () => ({ TabService: {}, OrderService: {} }));
vi.mock('@/services/inventory-service', () => ({ default: {} }));
vi.mock('@/services/system-settings-service', () => ({
  SystemSettingsService: {
    getBusinessDayCutoff: vi.fn().mockResolvedValue('15:00'),
  },
}));
vi.mock('@/lib/business-date', () => ({
  deriveBusinessDate: vi.fn(() => new Date()),
}));
vi.mock('@/services/audit-log-service', () => ({
  AuditLogService: { createLog: vi.fn() },
}));
vi.mock('@/lib/socket-emit-helper', () => ({
  emitOrderUpdatedEvent: vi.fn(),
  emitBatchUpdateEvent: vi.fn(),
  emitOrderCancelledEvent: vi.fn(),
}));
const notify = vi.hoisted(() => vi.fn());
vi.mock('@/services/order-status-notifier', () => ({
  notifyOrderStatus: notify,
}));
vi.mock('@/services/staff-notification-service', () => ({
  StaffNotificationService: { acknowledgeForOrder: vi.fn() },
}));

import {
  updateOrderStatusAction,
  batchUpdateOrdersAction,
} from '@/app/actions/admin/order-management-actions';
import { runAsKitchenProcessing } from '@/lib/kitchen-processing-context';

const REFUSED = 'Orders are processed from the Kitchen Display';

function fakeOrder(status: string) {
  return {
    _id: { toString: () => 'o1' },
    status,
    orderType: 'dine-in',
    paymentStatus: 'paid',
    inventoryDeducted: true,
    statusHistory: { push: vi.fn() },
    save: vi.fn(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  session.value = {
    userId: 'u1',
    email: 'a@x',
    roles: ['admin'],
    role: 'admin',
  };
});

describe('[REQ-148][AC2] the status action outside the Kitchen Display', () => {
  it.each([
    ['pending', 'preparing'],
    ['preparing', 'ready'],
    ['ready', 'completed'],
    ['ready', 'out-for-delivery'],
    ['out-for-delivery', 'delivered'],
  ])('refuses %s -> %s and reads nothing', async (_from, to) => {
    const r = await updateOrderStatusAction('o1', to);
    expect(r).toEqual({ success: false, error: REFUSED });
    expect(findById).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('refuses for every staff role, including admin and super-admin', async () => {
    for (const role of ['csr', 'manager', 'admin', 'super-admin', 'kitchen']) {
      session.value = { userId: 'u1', roles: [role], role };
      expect((await updateOrderStatusAction('o1', 'ready')).error).toBe(
        REFUSED
      );
    }
  });

  it('refuses a batch status update and changes nothing', async () => {
    const r = await batchUpdateOrdersAction(['o1', 'o2'], 'updateStatus', {
      status: 'completed',
    });
    expect(r).toEqual({ success: false, error: REFUSED });
    expect(findById).not.toHaveBeenCalled();
  });

  it('still lets an order be cancelled', async () => {
    findById.mockResolvedValue(fakeOrder('pending'));
    const r = await updateOrderStatusAction('o1', 'cancelled');
    expect(r.success).toBe(true);
  });
});

describe('[REQ-148][AC2] the status action inside the Kitchen Display marker', () => {
  it('accepts a processing status', async () => {
    findById.mockResolvedValue(fakeOrder('pending'));
    const r = await runAsKitchenProcessing(() =>
      updateOrderStatusAction('o1', 'preparing')
    );
    expect(r.success).toBe(true);
  });

  it('does not leak the marker to a later call', async () => {
    findById.mockResolvedValue(fakeOrder('pending'));
    await runAsKitchenProcessing(() =>
      updateOrderStatusAction('o1', 'preparing')
    );
    expect((await updateOrderStatusAction('o1', 'preparing')).error).toBe(
      REFUSED
    );
  });
});
