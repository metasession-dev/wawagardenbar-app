/**
 * @requirement REQ-PRIVACY-006, REQ-WA-022, REQ-SETTINGS-008 (REQ-131 AC2, AC4, AC5) — scheduled jobs
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const purge = vi.hoisted(() => vi.fn());
const recordRun = vi.hoisted(() => vi.fn());
const runChecks = vi.hoisted(() => vi.fn());
const summary = vi.hoisted(() => vi.fn());
const sendAdminWhatsApp = vi.hoisted(() => vi.fn());
const send = vi.hoisted(() => vi.fn());
const userFind = vi.hoisted(() => vi.fn());
const claimSlot = vi.hoisted(() => vi.fn());

vi.mock('@/services/messaging-retention-service', () => ({
  MessagingRetentionService: { purgeExpiredContent: purge, recordRun },
  isRetentionPurgeEnabled: () => process.env.ENABLE_RETENTION_PURGE === 'true',
}));
vi.mock('@/services/messaging-health-service', () => ({
  MessagingHealthService: { runChecks },
}));
vi.mock('@/services/incident-event-service', () => ({
  IncidentEventService: { getUnresolvedSummary: summary },
}));
vi.mock('@/services/staff-notification-service', () => ({
  StaffNotificationService: { sendAdminWhatsApp, runEscalation: vi.fn() },
}));
vi.mock('@/services/notification-service', () => ({
  NotificationService: { send },
}));
vi.mock('@/models/user-model', () => ({ default: { find: userFind } }));
vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
vi.mock('@/models/messaging-health-state-model', () => ({
  default: { findOneAndUpdate: claimSlot },
}));
vi.mock('@/models/order-model', () => ({ default: {} }));
vi.mock('@/services/rewards-service', () => ({ RewardsService: {} }));
vi.mock('@/services/instagram-service', () => ({ InstagramService: {} }));
vi.mock('@/services/inventory-service', () => ({ default: {} }));
vi.mock('@/services/order-service', () => ({ OrderService: {} }));
vi.mock('@/services/tab-service', () => ({ TabService: {} }));
vi.mock('@/services/system-settings-service', () => ({
  SystemSettingsService: {},
}));
vi.mock('@/services/payment-service', () => ({ PaymentService: {} }));

import {
  ADMIN_SUMMARY_MIN_GAP_HOURS,
  claimAdminSummarySlot,
  runDailyIncidentSummaryJob,
  runMessagingHealthJob,
  runRetentionPurgeJob,
} from '@/lib/scheduled-jobs';

const NOW = new Date('2026-12-01T10:00:00Z');

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  delete process.env.ENABLE_RETENTION_PURGE;
});

describe('[AC2] runRetentionPurgeJob', () => {
  it('does nothing unless ENABLE_RETENTION_PURGE is on', async () => {
    expect(await runRetentionPurgeJob(NOW)).toBeNull();
    expect(purge).not.toHaveBeenCalled();
  });

  it('purges, records the run and returns the counts when on', async () => {
    process.env.ENABLE_RETENTION_PURGE = 'true';
    purge.mockResolvedValue({
      incomingMessages: 4,
      notificationLogs: 6,
      cutoff: NOW,
    });
    expect(await runRetentionPurgeJob(NOW)).toEqual({
      incomingMessages: 4,
      notificationLogs: 6,
    });
    expect(recordRun).toHaveBeenCalledTimes(1);
  });

  it('never throws', async () => {
    process.env.ENABLE_RETENTION_PURGE = 'true';
    purge.mockRejectedValue(new Error('db down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await runRetentionPurgeJob(NOW)).toBeNull();
  });
});

describe('[AC4] runMessagingHealthJob', () => {
  it('runs the checks and swallows errors', async () => {
    runChecks.mockRejectedValueOnce(new Error('x'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(runMessagingHealthJob()).resolves.toBeUndefined();
    expect(runChecks).toHaveBeenCalledTimes(1);
  });
});

describe('[AC5] daily incident summary also goes to admin WhatsApp', () => {
  const admin = { _id: { toString: () => 'a1' }, email: 'a@x.com' };
  const adminQuery = () => ({ select: () => ({ lean: async () => [admin] }) });

  it('asks the staff service to send the summary to admins', async () => {
    claimSlot.mockResolvedValue({ key: 'admin-whatsapp-summary' });
    summary.mockResolvedValue({ total: 3, byKind: [] });
    userFind.mockReturnValue(adminQuery());
    send.mockResolvedValue(undefined);
    await runDailyIncidentSummaryJob();
    expect(sendAdminWhatsApp).toHaveBeenCalledWith({
      label: 'Incident summary',
      reference: '3 incident(s)',
      path: 'incidents',
    });
  });

  it('sends nothing extra when there are no incidents', async () => {
    summary.mockResolvedValue({ total: 0, byKind: [] });
    await runDailyIncidentSummaryJob();
    expect(sendAdminWhatsApp).not.toHaveBeenCalled();
  });
});

describe('[AC5] the admin WhatsApp summary is sent at most once a day (#976 review)', () => {
  const admin = { _id: { toString: () => 'a1' }, email: 'a@x.com' };
  const adminQuery = () => ({ select: () => ({ lean: async () => [admin] }) });

  it('is not sent again when a restart re-runs the job inside the gap', async () => {
    summary.mockResolvedValue({ total: 3, byKind: [] });
    userFind.mockReturnValue(adminQuery());
    // Slot already taken: the filter matches nothing and the upsert collides.
    claimSlot.mockRejectedValueOnce(
      Object.assign(new Error('dup'), { code: 11000 })
    );
    await runDailyIncidentSummaryJob(NOW);
    expect(sendAdminWhatsApp).not.toHaveBeenCalled();
  });

  it('claims the slot only when the last send is older than the gap', async () => {
    claimSlot.mockResolvedValue({ key: 'admin-whatsapp-summary' });
    expect(await claimAdminSummarySlot(NOW)).toBe(true);
    const [filter, update] = claimSlot.mock.calls[0];
    const since = new Date(
      NOW.getTime() - ADMIN_SUMMARY_MIN_GAP_HOURS * 3600_000
    );
    expect(filter).toEqual({
      key: 'admin-whatsapp-summary',
      $or: [
        { 'value.sentAt': { $exists: false } },
        { 'value.sentAt': { $lt: since } },
      ],
    });
    expect(update).toEqual({ $set: { value: { sentAt: NOW } } });
  });

  it('sends nothing when the slot check fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    claimSlot.mockRejectedValueOnce(new Error('db down'));
    expect(await claimAdminSummarySlot(NOW)).toBe(false);
  });
});
