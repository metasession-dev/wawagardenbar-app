/**
 * @requirement REQ-SETTINGS-008 (REQ-131 AC5) — WhatsApp as an admin notification channel
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const settingFind = vi.hoisted(() => vi.fn());
const userFind = vi.hoisted(() => vi.fn());
const sendMessage = vi.hoisted(() => vi.fn());
const recordAttempt = vi.hoisted(() => vi.fn());

vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
vi.mock('@/models/system-settings-model', () => ({
  default: { findOne: () => ({ lean: settingFind }) },
}));
vi.mock('@/models/user-model', () => ({
  default: { find: userFind },
}));
vi.mock('@/models/staff-notification-model', () => ({ default: {} }));
vi.mock('@/lib/whatsapp', () => ({ WhatsAppService: { sendMessage } }));
vi.mock('@/services/notification-log-service', () => ({
  NotificationLogService: { recordAttempt },
}));

import { StaffNotificationService } from '@/services/staff-notification-service';

const admins = (rows: Array<{ _id: string; alertPhone?: string }>) => ({
  select: () => ({ lean: async () => rows }),
});

beforeEach(() => {
  vi.clearAllMocks();
  sendMessage.mockResolvedValue({ success: true, messageId: 'wamid.1' });
});

describe('[AC5] StaffNotificationService.sendAdminWhatsApp', () => {
  const input = {
    label: 'Incident summary',
    reference: '3 incident(s)',
    path: 'incidents',
  };

  it('sends nothing when the Admin WhatsApp setting is off (the default)', async () => {
    settingFind.mockResolvedValue(null);
    expect(await StaffNotificationService.sendAdminWhatsApp(input)).toBe(0);
    settingFind.mockResolvedValue({ value: { adminWhatsapp: false } });
    expect(await StaffNotificationService.sendAdminWhatsApp(input)).toBe(0);
    expect(userFind).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('sends the staff_alert template to each admin with a verified number when on', async () => {
    settingFind.mockResolvedValue({ value: { adminWhatsapp: true } });
    userFind.mockReturnValue(
      admins([
        { _id: 'a1', alertPhone: '+2348011111111' },
        { _id: 'a2', alertPhone: '+2348022222222' },
      ])
    );
    expect(await StaffNotificationService.sendAdminWhatsApp(input)).toBe(2);
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage.mock.calls[0][1]).toBe('staff_alert');
    expect(recordAttempt).toHaveBeenCalledTimes(2);
  });

  it('only selects admins and super-admins who verified an alert number and kept alerts on', async () => {
    settingFind.mockResolvedValue({ value: { adminWhatsapp: true } });
    userFind.mockReturnValue(admins([]));
    await StaffNotificationService.sendAdminWhatsApp(input);
    // #976 review: admins are found by `roles`, or by the legacy `role` on an
    // account that has no roles list yet (holdsAnyRoleFilter).
    expect(userFind).toHaveBeenCalledWith({
      $or: [
        { roles: { $in: ['admin', 'super-admin'] } },
        {
          role: { $in: ['admin', 'super-admin'] },
          $or: [{ roles: { $exists: false } }, { roles: { $size: 0 } }],
        },
      ],
      alertPhoneVerified: true,
      alertPhone: { $exists: true, $ne: '' },
      alertsEnabled: { $ne: false },
    });
  });

  it('skips an admin without a number and counts only successful sends', async () => {
    settingFind.mockResolvedValue({ value: { adminWhatsapp: true } });
    userFind.mockReturnValue(
      admins([{ _id: 'a1' }, { _id: 'a2', alertPhone: '+2348022222222' }])
    );
    sendMessage.mockResolvedValue({
      success: false,
      message: 'x',
      errorCode: 'E',
    });
    expect(await StaffNotificationService.sendAdminWhatsApp(input)).toBe(0);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it('never throws', async () => {
    settingFind.mockRejectedValue(new Error('db down'));
    await expect(
      StaffNotificationService.sendAdminWhatsApp(input)
    ).resolves.toBe(0);
  });
});
