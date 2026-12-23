/**
 * @requirement REQ-143 - Alert cleared when the order is processed
 * @srs REQ-DASH-010, REQ-DASH-003, REQ-SETTINGS-009
 *
 * Raise guard, acknowledgeForOrder, the escalation backstop and the sound
 * settings validation.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));

const N = vi.hoisted(() => ({
  findOne: vi.fn(),
  create: vi.fn(),
  find: vi.fn(),
  updateMany: vi.fn(),
  findOneAndUpdate: vi.fn(),
}));
vi.mock('@/models/staff-notification-model', () => ({ default: N }));
const orderFind = vi.hoisted(() => vi.fn());
vi.mock('@/models/order-model', () => ({ default: { find: orderFind } }));
const settingsFindOne = vi.hoisted(() => vi.fn());
const settingsUpdate = vi.hoisted(() => vi.fn());
vi.mock('@/models/system-settings-model', () => ({
  default: { findOne: settingsFindOne, findOneAndUpdate: settingsUpdate },
}));
vi.mock('@/models/user-model', () => ({
  default: { find: () => ({ select: () => ({ lean: async () => [] }) }) },
}));
vi.mock('@/lib/whatsapp', () => ({ WhatsAppService: {} }));
vi.mock('@/services/notification-log-service', () => ({
  NotificationLogService: {},
}));
const emitSocketEvent = vi.hoisted(() => vi.fn());
vi.mock('@/lib/socket-emit-helper', () => ({ emitSocketEvent }));
vi.mock('@/lib/business-time', () => ({
  getCurrentBusinessHHMM: () => '12:00',
}));

import {
  ORDER_PROCESSED_ACTOR,
  StaffNotificationService,
} from '@/services/staff-notification-service';

const OID = '64b64c4f9d1e8a0012345678';
const chain = (rows: unknown[]) => ({
  sort: () => ({ limit: () => ({ lean: async () => rows }) }),
});

beforeEach(() => {
  vi.clearAllMocks();
  settingsFindOne.mockResolvedValue(null);
  N.findOne.mockReturnValue({ lean: async () => null });
  N.create.mockImplementation(async (d: Record<string, unknown>) => ({
    ...d,
    _id: 'n1',
  }));
  N.updateMany.mockResolvedValue({ modifiedCount: 1 });
  N.find.mockReturnValue(chain([]));
});

const paid = (status?: string) => ({
  _id: 'o1',
  orderNumber: 'WG1',
  origin: 'customer',
  ...(status ? { status } : {}),
});

describe('raise guard', () => {
  it.each(['pending', 'confirmed', undefined])(
    'raises for an order that is %s',
    async (status) => {
      await StaffNotificationService.raiseForPaidOrder(paid(status));
      expect(N.create).toHaveBeenCalledOnce();
    }
  );
  it.each(['preparing', 'ready', 'completed', 'cancelled', 'delivered'])(
    'does not raise for an order already %s',
    async (status) => {
      await StaffNotificationService.raiseForPaidOrder(paid(status));
      expect(N.create).not.toHaveBeenCalled();
    }
  );
});

describe('acknowledgeForOrder', () => {
  it('acknowledges unacknowledged order alerts for that order only, as the actor, and signals', async () => {
    const n = await StaffNotificationService.acknowledgeForOrder(OID, 'u9');
    expect(n).toBe(1);
    const [filter, update] = N.updateMany.mock.calls[0];
    expect(filter).toEqual({
      type: 'order',
      refModel: 'Order',
      refId: OID,
      acknowledgedAt: null,
    });
    expect(update.$set.acknowledgedBy).toBe('u9');
    await new Promise((r) => setTimeout(r, 0));
    expect(emitSocketEvent).toHaveBeenCalled();
  });
  it('sends no signal when nothing changed', async () => {
    N.updateMany.mockResolvedValue({ modifiedCount: 0 });
    expect(await StaffNotificationService.acknowledgeForOrder(OID, 'u9')).toBe(
      0
    );
    expect(emitSocketEvent).not.toHaveBeenCalled();
  });
  it('never throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    N.updateMany.mockRejectedValue(new Error('db down'));
    expect(await StaffNotificationService.acknowledgeForOrder(OID, 'u9')).toBe(
      0
    );
    spy.mockRestore();
  });
});

describe('escalation backstop', () => {
  const open = [{ _id: 'n1', type: 'order', refModel: 'Order', refId: OID }];

  it('acknowledges alerts of orders that are no longer pending/confirmed, as system:order-processed', async () => {
    N.find.mockReturnValue(chain(open));
    orderFind.mockReturnValue({
      select: () => ({ lean: async () => [{ _id: OID, status: 'preparing' }] }),
    });
    await StaffNotificationService.runEscalation(new Date());
    const call = N.updateMany.mock.calls.find(
      (c) => c[1]?.$set?.acknowledgedBy === ORDER_PROCESSED_ACTOR
    );
    expect(call).toBeTruthy();
  });

  it('leaves alerts of not-started orders and of orders that cannot be found', async () => {
    N.find.mockReturnValue(chain(open));
    orderFind.mockReturnValue({
      select: () => ({ lean: async () => [{ _id: OID, status: 'confirmed' }] }),
    });
    await StaffNotificationService.runEscalation(new Date());
    expect(N.updateMany).not.toHaveBeenCalled();

    orderFind.mockReturnValue({ select: () => ({ lean: async () => [] }) });
    await StaffNotificationService.runEscalation(new Date());
    expect(N.updateMany).not.toHaveBeenCalled();
  });
});

describe('sound settings', () => {
  it('defaults to 0 and reads a stored value', async () => {
    expect(await StaffNotificationService.getSoundSettings()).toEqual({
      maxRingMinutes: 0,
    });
    settingsFindOne.mockResolvedValue({ value: { maxRingMinutes: 5 } });
    expect(await StaffNotificationService.getSoundSettings()).toEqual({
      maxRingMinutes: 5,
    });
  });
  it('rejects invalid values without saving, saves valid ones with history', async () => {
    const bad = await StaffNotificationService.updateSoundSettings(
      { maxRingMinutes: 121 },
      OID
    );
    expect(bad.ok).toBe(false);
    expect(settingsUpdate).not.toHaveBeenCalled();
    const ok = await StaffNotificationService.updateSoundSettings(
      { maxRingMinutes: 120 },
      OID
    );
    expect(ok).toEqual({ ok: true, settings: { maxRingMinutes: 120 } });
    const update = settingsUpdate.mock.calls[0][1];
    expect(update.$set.value).toEqual({ maxRingMinutes: 120 });
    expect(update.$push.changeHistory.reason).toBeTruthy();
  });
});
