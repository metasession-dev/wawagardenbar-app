/**
 * @requirement REQ-ORDER-007 (REQ-124 AC1) — notifyOrderStatus rules.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.hoisted(() => vi.fn());
const orderFindById = vi.hoisted(() => vi.fn());
const orderClaim = vi.hoisted(() => vi.fn());
const userFindById = vi.hoisted(() => vi.fn());
const inboundFindOne = vi.hoisted(() => vi.fn());

vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
vi.mock('@/models', () => ({
  OrderModel: {
    findById: (...a: unknown[]) => orderFindById(...a),
    findOneAndUpdate: (...a: unknown[]) => orderClaim(...a),
  },
  UserModel: { findById: (...a: unknown[]) => userFindById(...a) },
}));
vi.mock('@/models/incoming-message-model', () => ({
  default: { findOne: (...a: unknown[]) => inboundFindOne(...a) },
}));
vi.mock('@/lib/auth-utils', () => ({
  phoneLookupVariants: (p: string) => [p],
}));
vi.mock('@/services/notification-service', () => ({
  NotificationService: { send },
}));

import {
  notifyOrderStatus,
  orderStatusPhrase,
} from '@/services/order-status-notifier';

const ID = '65a1b2c3d4e5f6a7b8c9d0e1';
const chain = <T>(value: T) => ({
  select: () => ({ lean: async () => value, then: undefined }),
});
const order = (o: Record<string, unknown> = {}) => ({
  _id: ID,
  orderNumber: 'WG1',
  orderType: 'pickup',
  origin: 'customer',
  userId: 'user-1',
  ...o,
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ORDER_TRACKING_SECRET = 's'.repeat(40);
  process.env.NEXT_PUBLIC_APP_URL = 'https://app.example.com';
  orderFindById.mockReturnValue(chain(order()));
  orderClaim.mockReturnValue({ select: async () => ({ _id: ID }) });
  userFindById.mockReturnValue(chain({ phone: '2348000000000' }));
  inboundFindOne.mockReturnValue({ sort: () => chain(null) });
  send.mockResolvedValue({ sentVia: 'whatsapp', success: true, attempts: [] });
});

describe('orderStatusPhrase', () => {
  // REQ-148: only `confirmed` and `completed` message the customer.
  it('maps confirmed and completed, and nothing for any processing step', () => {
    expect(orderStatusPhrase('confirmed', 'pickup')).toBe('confirmed');
    expect(orderStatusPhrase('completed', 'pickup')).toBe(
      'collected. Thank you'
    );
    expect(orderStatusPhrase('completed', 'delivery')).toBe(
      'delivered. Enjoy your order'
    );
    expect(orderStatusPhrase('completed', 'dine-in')).toBe(
      'completed. Thank you for dining with us'
    );
    for (const s of [
      'preparing',
      'ready',
      'out-for-delivery',
      'delivered',
      'cancelled',
      'pending',
      'nope',
    ]) {
      expect(orderStatusPhrase(s, 'pickup')).toBeNull();
      expect(orderStatusPhrase(s, 'delivery')).toBeNull();
    }
  });
});

describe('notifyOrderStatus', () => {
  it('[US-A4.1] sends order_status_update_v2 "collected. Thank you" with a token button outside the window', async () => {
    const r = await notifyOrderStatus(ID, 'completed');
    expect(r).toEqual({ sent: true, mode: 'template' });
    const arg = send.mock.calls[0][0];
    expect(arg.userId).toBe('user-1');
    expect(arg.templateKey).toBe('order_status_update_v2');
    expect(arg.whatsapp.params).toEqual(['WG1', 'collected. Thank you']);
    expect(arg.whatsapp.freeFormText).toBeUndefined();
    expect(arg.whatsapp.buttonParams[0].params[0]).toMatch(
      new RegExp(`^${ID}\\?t=\\d+\\.`)
    );
  });

  it('[US-A4.2][REQ-148][AC8] a delivery order set out-for-delivery sends no message', async () => {
    orderFindById.mockReturnValue(chain(order({ orderType: 'delivery' })));
    const r = await notifyOrderStatus(ID, 'out-for-delivery');
    expect(r).toEqual({ sent: false, reason: 'no_message_for_status' });
    expect(send).not.toHaveBeenCalled();
  });

  it('[REQ-148][AC7] a completed delivery order says "delivered. Enjoy your order"', async () => {
    orderFindById.mockReturnValue(chain(order({ orderType: 'delivery' })));
    await notifyOrderStatus(ID, 'completed');
    const arg = send.mock.calls[0][0];
    expect(arg.whatsapp.params).toEqual(['WG1', 'delivered. Enjoy your order']);
  });

  it('uses free-form text with the tracking link inside the 24-hour window', async () => {
    inboundFindOne.mockReturnValue({
      sort: () => chain({ receivedAt: new Date(Date.now() - 60 * 60 * 1000) }),
    });
    const r = await notifyOrderStatus(ID, 'confirmed');
    expect(r.mode).toBe('free_form');
    const text = send.mock.calls[0][0].whatsapp.freeFormText as string;
    expect(text).toContain('order #WG1 is confirmed');
    expect(text).toContain(`https://app.example.com/orders/${ID}?t=`);
  });

  it('uses the template when the last inbound message is older than 24 hours', async () => {
    inboundFindOne.mockReturnValue({
      sort: () =>
        chain({ receivedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) }),
    });
    expect((await notifyOrderStatus(ID, 'confirmed')).mode).toBe('template');
  });

  it('[US-A4.3] never messages for a staff-origin order', async () => {
    orderFindById.mockReturnValue(chain(order({ origin: 'staff' })));
    expect(await notifyOrderStatus(ID, 'completed')).toEqual({
      sent: false,
      reason: 'not_customer_order',
    });
    expect(send).not.toHaveBeenCalled();
    expect(orderClaim).not.toHaveBeenCalled();
  });

  it('[REQ-148][AC7] sends nothing for preparing, ready, out-for-delivery, delivered or cancelled', async () => {
    for (const st of [
      'preparing',
      'ready',
      'out-for-delivery',
      'delivered',
      'cancelled',
    ]) {
      expect((await notifyOrderStatus(ID, st)).reason).toBe(
        'no_message_for_status'
      );
    }
    orderFindById.mockReturnValue(chain(null));
    expect((await notifyOrderStatus(ID, 'completed')).reason).toBe(
      'order_not_found'
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('sends nothing when the order has no account to message', async () => {
    orderFindById.mockReturnValue(chain(order({ userId: undefined })));
    expect((await notifyOrderStatus(ID, 'completed')).reason).toBe(
      'no_recipient'
    );
  });

  it('does not send a status twice: a lost claim sends nothing', async () => {
    orderClaim.mockReturnValue({ select: async () => null });
    expect(await notifyOrderStatus(ID, 'completed')).toEqual({
      sent: false,
      reason: 'already_notified',
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('claims atomically on the status with $addToSet and a $ne filter', async () => {
    await notifyOrderStatus(ID, 'completed');
    const [filter, update] = orderClaim.mock.calls[0];
    expect(filter).toEqual({ _id: ID, notifiedStatuses: { $ne: 'completed' } });
    expect(update).toEqual({ $addToSet: { notifiedStatuses: 'completed' } });
  });

  it('concurrent calls: only the claim winner sends', async () => {
    let first = true;
    orderClaim.mockImplementation(() => ({
      select: async () => {
        const won = first;
        first = false;
        return won ? { _id: ID } : null;
      },
    }));
    const [a, b] = await Promise.all([
      notifyOrderStatus(ID, 'completed'),
      notifyOrderStatus(ID, 'completed'),
    ]);
    expect([a.sent, b.sent].sort()).toEqual([false, true]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('reports send_failed without throwing when no channel delivers', async () => {
    send.mockResolvedValue({ sentVia: 'none', success: false, attempts: [] });
    expect((await notifyOrderStatus(ID, 'completed')).reason).toBe(
      'send_failed'
    );
  });

  it('never throws when the database or service blows up', async () => {
    orderFindById.mockImplementation(() => {
      throw new Error('db down');
    });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await notifyOrderStatus(ID, 'completed')).toEqual({
      sent: false,
      reason: 'error',
    });
    spy.mockRestore();
  });
});
