/**
 * @requirement REQ-144 - Process individual items on the Kitchen Display
 * @requirement REQ-148 - Completed step, same-status rule, completion with the last item
 * @srs REQ-KITCHEN-012, REQ-KITCHEN-013
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({})) }));
const session = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('iron-session', () => ({ getIronSession: async () => session.value }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
const M = vi.hoisted(() => ({ findById: vi.fn(), updateOne: vi.fn() }));
vi.mock('@/models/order-model', () => ({ default: M }));
const createLog = vi.hoisted(() => vi.fn());
vi.mock('@/services/audit-log-service', () => ({
  AuditLogService: { createLog },
}));
const emit = vi.hoisted(() => vi.fn());
vi.mock('@/lib/socket-emit-helper', () => ({ emitOrderUpdatedEvent: emit }));
const updateStatus = vi.hoisted(() => vi.fn());
vi.mock('@/app/actions/admin/order-management-actions', () => ({
  updateOrderStatusAction: updateStatus,
}));

import { inKitchenProcessing } from '@/lib/kitchen-processing-context';
import { updateOrderItemsKitchenStatusAction as act } from '@/app/actions/kitchen/order-item-actions';

const ID = 'a'.repeat(24);
const MI1 = '1'.repeat(24);
const MI2 = '2'.repeat(24);
const MI3 = '3'.repeat(24);

function order(
  status: string,
  kitchen: Array<string | undefined> = [undefined, undefined, undefined]
) {
  return {
    _id: ID,
    status,
    items: [MI1, MI2, MI3].map((m, i) => ({
      menuItemId: { toString: () => m },
      kitchenStatus: kitchen[i],
    })),
  };
}
const pick = (...i: number[]) =>
  i.map((index) => ({ index, menuItemId: [MI1, MI2, MI3][index] }));

beforeEach(() => {
  vi.clearAllMocks();
  session.value = {
    userId: 'u1',
    email: 'k@x',
    roles: ['kitchen'],
    role: 'kitchen',
  };
  M.findById.mockResolvedValue(order('confirmed'));
  M.updateOne.mockResolvedValue({ matchedCount: 1 });
  updateStatus.mockResolvedValue({ success: true });
});

describe('access and input', () => {
  it('rejects a user without a kitchen-capable role', async () => {
    session.value = { userId: 'u1', roles: ['customer'], role: 'customer' };
    expect((await act(ID, pick(0), 'preparing', 3)).error).toBe('Unauthorized');
    expect(M.updateOne).not.toHaveBeenCalled();
  });
  it.each([
    ['bad order id', 'x', pick(0), 'preparing', 3],
    ['bad target', ID, pick(0), 'cancelled', 3],
    ['no items', ID, [], 'preparing', 3],
    ['duplicate index', ID, [...pick(0), ...pick(0)], 'preparing', 3],
    ['index out of range', ID, [{ index: 3, menuItemId: MI1 }], 'preparing', 3],
    ['negative index', ID, [{ index: -1, menuItemId: MI1 }], 'preparing', 3],
    ['bad menuItemId', ID, [{ index: 0, menuItemId: 'zz' }], 'preparing', 3],
    ['bad count', ID, pick(0), 'preparing', 0],
  ] as const)(
    'rejects %s without a database read',
    async (_n, id, items, t, c) => {
      const r = await act(
        id as string,
        items as never,
        t as never,
        c as number
      );
      expect(r).toEqual({ success: false, error: 'Invalid request' });
      expect(M.findById).not.toHaveBeenCalled();
    }
  );
});

describe('processing', () => {
  it('first action materialises every item and starts the selected ones, then the order moves to preparing', async () => {
    const r = await act(ID, pick(1), 'preparing', 3);
    expect(r.success).toBe(true);
    const [filter, update] = M.updateOne.mock.calls[0];
    expect(filter.status).toBe('confirmed');
    expect(filter.items).toEqual({ $size: 3 });
    expect(
      Object.keys(filter).filter((k) => k.endsWith('.menuItemId'))
    ).toEqual(['items.1.menuItemId']);
    expect(update.$set).toEqual({
      'items.0.kitchenStatus': 'pending',
      'items.1.kitchenStatus': 'preparing',
      'items.2.kitchenStatus': 'pending',
    });
    expect(updateStatus).toHaveBeenCalledTimes(1);
    expect(updateStatus).toHaveBeenCalledWith(
      ID,
      'preparing',
      'Item processing'
    );
    expect(emit.mock.calls[0][1]).toMatchObject({ status: 'confirmed' });
    expect(createLog.mock.calls[0][0]).toMatchObject({
      action: 'order.items.kitchen_status',
    });
    expect(r.data?.itemStatuses).toEqual(['pending', 'preparing', 'pending']);
  });

  it('in item mode only the selected items are written', async () => {
    M.findById.mockResolvedValue(
      order('preparing', ['preparing', 'pending', 'pending'])
    );
    await act(ID, pick(0), 'ready', 3);
    expect(M.updateOne.mock.calls[0][1].$set).toEqual({
      'items.0.kitchenStatus': 'ready',
    });
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('the last item ready moves the order to ready through updateOrderStatusAction', async () => {
    M.findById.mockResolvedValue(
      order('preparing', ['ready', 'ready', 'preparing'])
    );
    const r = await act(ID, pick(2), 'ready', 3);
    expect(updateStatus).toHaveBeenCalledWith(ID, 'ready', 'Item processing');
    expect(r.data?.status).toBe('ready');
  });

  it('an order-level preparing order (order mode) can have items marked ready', async () => {
    M.findById.mockResolvedValue(order('preparing'));
    const r = await act(ID, pick(0, 1), 'ready', 3);
    expect(r.success).toBe(true);
    expect(M.updateOne.mock.calls[0][1].$set).toEqual({
      'items.0.kitchenStatus': 'ready',
      'items.1.kitchenStatus': 'ready',
      'items.2.kitchenStatus': 'preparing',
    });
  });

  it('reports a failed order step without hiding that the items were saved', async () => {
    updateStatus.mockResolvedValue({
      success: false,
      error: 'Invalid transition',
    });
    const r = await act(ID, pick(0), 'preparing', 3);
    expect(r.success).toBe(false);
    expect(r.error).toMatch(
      /Items updated, but the order could not move to preparing/
    );
  });
});

describe('rejections write nothing', () => {
  it('wrong source status', async () => {
    M.findById.mockResolvedValue(
      order('preparing', ['preparing', 'pending', 'pending'])
    );
    const r = await act(ID, pick(0, 1), 'preparing', 3);
    expect(r.success).toBe(false);
    expect(M.updateOne).not.toHaveBeenCalled();
  });
  it('order not actionable', async () => {
    M.findById.mockResolvedValue(order('completed'));
    expect((await act(ID, pick(0), 'preparing', 3)).success).toBe(false);
    expect(M.updateOne).not.toHaveBeenCalled();
  });
  it('item count changed (stale tab)', async () => {
    M.findById.mockResolvedValue(order('confirmed'));
    const r = await act(ID, pick(0), 'preparing', 2);
    expect(r.error).toMatch(/changed/);
    expect(M.updateOne).not.toHaveBeenCalled();
  });
  it('menu item at that index changed', async () => {
    const r = await act(ID, [{ index: 0, menuItemId: MI2 }], 'preparing', 3);
    expect(r.error).toMatch(/changed/);
    expect(M.updateOne).not.toHaveBeenCalled();
  });
  it('lost the conditional write (status changed in between)', async () => {
    M.updateOne.mockResolvedValue({ matchedCount: 0 });
    const r = await act(ID, pick(0), 'preparing', 3);
    expect(r.error).toMatch(/changed/);
    expect(emit).not.toHaveBeenCalled();
    expect(updateStatus).not.toHaveBeenCalled();
  });
  it('order not found', async () => {
    M.findById.mockResolvedValue(null);
    expect((await act(ID, pick(0), 'preparing', 3)).error).toBe(
      'Order not found'
    );
  });
});

describe('[REQ-143][AC14] a staff session with no email', () => {
  it('processes items and writes an audit entry with a non-empty identity', async () => {
    session.value = {
      userId: 'u1',
      name: 'Kitchen Kemi',
      roles: ['kitchen'],
      role: 'kitchen',
    };
    const r = await act(ID, pick(0), 'preparing', 3);
    expect(r.success).toBe(true);
    expect(createLog).toHaveBeenCalledTimes(1);
    expect(createLog.mock.calls[0][0].userEmail).toBe('Kitchen Kemi');
  });
  it('falls back to the user id when the session has no email or name', async () => {
    session.value = { userId: 'u1', roles: ['kitchen'], role: 'kitchen' };
    const r = await act(ID, pick(0), 'preparing', 3);
    expect(r.success).toBe(true);
    expect(createLog.mock.calls[0][0].userEmail).toBe('user:u1');
  });
});

describe('[REQ-148] the completed step', () => {
  it('[AC3] completes only the selected ready item and leaves the order alone', async () => {
    M.findById.mockResolvedValue(
      order('preparing', ['ready', 'preparing', 'pending'])
    );
    const r = await act(ID, pick(0), 'completed', 3);
    expect(r.success).toBe(true);
    expect(M.updateOne.mock.calls[0][1].$set).toEqual({
      'items.0.kitchenStatus': 'completed',
    });
    expect(updateStatus).not.toHaveBeenCalled();
    expect(r.message).toBe('1 item(s) completed');
  });

  it('[AC6] the last item completed completes the order, inside the kitchen marker', async () => {
    M.findById.mockResolvedValue(
      order('ready', ['completed', 'completed', 'ready'])
    );
    let insideMarker = false;
    updateStatus.mockImplementation(async () => {
      insideMarker = inKitchenProcessing();
      return { success: true };
    });
    const r = await act(ID, pick(2), 'completed', 3);
    expect(updateStatus).toHaveBeenCalledWith(
      ID,
      'completed',
      'Item processing'
    );
    expect(insideMarker).toBe(true);
    expect(r.data?.status).toBe('completed');
  });

  it('[AC6] items completed while another is not does not complete the order', async () => {
    M.findById.mockResolvedValue(
      order('ready', ['ready', 'ready', 'completed'])
    );
    await act(ID, pick(0), 'completed', 3);
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('[AC4] a mixed-status selection is refused and writes nothing', async () => {
    M.findById.mockResolvedValue(
      order('preparing', ['ready', 'preparing', 'pending'])
    );
    const r = await act(ID, pick(0, 1), 'completed', 3);
    expect(r.success).toBe(false);
    expect(r.error).toMatch(/same status/);
    expect(M.updateOne).not.toHaveBeenCalled();
  });

  it('[AC4] skipping a step (not started straight to completed) is refused', async () => {
    const r = await act(ID, pick(0), 'completed', 3);
    expect(r.success).toBe(false);
    expect(M.updateOne).not.toHaveBeenCalled();
  });

  it('[AC10] a legacy ready order (no item statuses) can be completed item by item', async () => {
    M.findById.mockResolvedValue(order('ready'));
    const r = await act(ID, pick(0), 'completed', 3);
    expect(r.success).toBe(true);
    expect(M.updateOne.mock.calls[0][1].$set).toEqual({
      'items.0.kitchenStatus': 'completed',
      'items.1.kitchenStatus': 'ready',
      'items.2.kitchenStatus': 'ready',
    });
    expect(updateStatus).not.toHaveBeenCalled();
  });

  it('[AC10] a legacy ready order finishes with its last item', async () => {
    M.findById.mockResolvedValue(
      order('ready', ['completed', 'completed', 'ready'])
    );
    await act(ID, pick(2), 'completed', 3);
    expect(updateStatus).toHaveBeenCalledWith(
      ID,
      'completed',
      'Item processing'
    );
  });
});
