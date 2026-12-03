/**
 * @requirement REQ-WA-021, REQ-WA-022 (REQ-131 AC3, AC4) — messaging health service
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const checkToken = vi.hoisted(() => vi.fn());
const listTemplates = vi.hoisted(() => vi.fn());
const dedup = vi.hoisted(() => vi.fn());
const record = vi.hoisted(() => vi.fn());
const raise = vi.hoisted(() => vi.fn());
const sendAdminWhatsApp = vi.hoisted(() => vi.fn());
const countDocuments = vi.hoisted(() => vi.fn());
const aggregate = vi.hoisted(() => vi.fn());
const stateFindOne = vi.hoisted(() => vi.fn());
const stateUpdate = vi.hoisted(() => vi.fn());
const tplUpdate = vi.hoisted(() => vi.fn());
const tplFind = vi.hoisted(() => vi.fn());

vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
vi.mock('@/lib/whatsapp', () => ({
  WhatsAppService: { checkToken, listTemplates },
}));
vi.mock('@/models/notification-log-model', () => ({
  default: { countDocuments, aggregate },
}));
vi.mock('@/models/messaging-health-state-model', () => ({
  default: {
    findOne: () => ({ lean: stateFindOne }),
    findOneAndUpdate: stateUpdate,
  },
}));
vi.mock('@/models/whatsapp-template-status-model', () => ({
  default: {
    findOneAndUpdate: tplUpdate,
    find: () => ({ lean: tplFind }),
  },
}));
vi.mock('@/services/incident-event-service', () => ({
  IncidentEventService: { dedupRecent: dedup, recordIncident: record },
}));
vi.mock('@/services/staff-notification-service', () => ({
  StaffNotificationService: { raise, sendAdminWhatsApp },
}));
vi.mock('@/services/messaging-retention-service', () => ({
  MessagingRetentionService: { getLastRun: vi.fn(async () => null) },
}));

import {
  MessagingHealthService,
  resetMessagingHealthCache,
} from '@/services/messaging-health-service';

const NOW = new Date('2026-12-01T10:00:00Z');
const inDays = (d: number) =>
  Math.floor((NOW.getTime() + d * 86_400_000) / 1000);

beforeEach(() => {
  vi.clearAllMocks();
  resetMessagingHealthCache();
  process.env.ENABLE_WHATSAPP_NOTIFICATIONS = 'true';
  dedup.mockResolvedValue(false);
  raise.mockResolvedValue({ _id: 'n1' });
  stateFindOne.mockResolvedValue(null);
  checkToken.mockResolvedValue({
    isValid: true,
    expiresAtEpochSec: inDays(30),
  });
  countDocuments.mockResolvedValue(0);
});

describe('[AC4] handleTemplateStatusEvent', () => {
  const rejected = {
    event: 'REJECTED',
    message_template_id: 123,
    message_template_name: 'booking_received',
    message_template_language: 'en',
    reason: 'INVALID_FORMAT',
  };

  it('records one Incident and one admin alert for REJECTED', async () => {
    await MessagingHealthService.handleTemplateStatusEvent(
      rejected,
      1764583200
    );
    expect(tplUpdate).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.calls[0][0]).toMatchObject({
      kind: 'whatsapp_template_status',
    });
    expect(raise).toHaveBeenCalledTimes(1);
    expect(raise.mock.calls[0][0]).toBe('system');
    expect(sendAdminWhatsApp).toHaveBeenCalledTimes(1);
  });

  it('raises for PAUSED too', async () => {
    await MessagingHealthService.handleTemplateStatusEvent(
      { ...rejected, event: 'PAUSED' },
      1
    );
    expect(record).toHaveBeenCalledTimes(1);
  });

  it('raises nothing for APPROVED but still records the status', async () => {
    await MessagingHealthService.handleTemplateStatusEvent(
      { ...rejected, event: 'APPROVED' },
      1
    );
    expect(tplUpdate).toHaveBeenCalledTimes(1);
    expect(record).not.toHaveBeenCalled();
    expect(raise).not.toHaveBeenCalled();
  });

  it('raises nothing for a repeat of the same event', async () => {
    dedup.mockResolvedValue(true);
    await MessagingHealthService.handleTemplateStatusEvent(
      rejected,
      1764583200
    );
    expect(record).not.toHaveBeenCalled();
    expect(raise).not.toHaveBeenCalled();
  });

  it('never throws when alerting fails', async () => {
    record.mockRejectedValueOnce(new Error('db down'));
    await expect(
      MessagingHealthService.handleTemplateStatusEvent(rejected, 1)
    ).resolves.toBeUndefined();
  });

  it('ignores an event with no template name', async () => {
    await MessagingHealthService.handleTemplateStatusEvent({
      event: 'REJECTED',
    });
    expect(tplUpdate).not.toHaveBeenCalled();
  });
});

describe('[AC4] runChecks', () => {
  it('raises one alert when the token expires in 6 days', async () => {
    checkToken.mockResolvedValue({
      isValid: true,
      expiresAtEpochSec: inDays(6),
    });
    const out = await MessagingHealthService.runChecks(NOW);
    expect(out.tokenAlerted).toBe(true);
    expect(record.mock.calls[0][0]).toMatchObject({
      kind: 'whatsapp_token_problem',
    });
    expect(stateUpdate).toHaveBeenCalled();
  });

  it('does not alert again while the same breach is open', async () => {
    checkToken.mockResolvedValue({ isValid: false, expiresAtEpochSec: null });
    stateFindOne.mockResolvedValue({
      value: { tokenBreachSince: '2026-12-01T09:00:00.000Z' },
    });
    const out = await MessagingHealthService.runChecks(NOW);
    expect(out.tokenAlerted).toBe(false);
    expect(record).not.toHaveBeenCalled();
  });

  it('alerts when more than 10% of an hour of sends failed', async () => {
    // attempted 20, failed 3
    countDocuments.mockResolvedValueOnce(20).mockResolvedValueOnce(3);
    const out = await MessagingHealthService.runChecks(NOW);
    expect(out.failureAlerted).toBe(true);
    expect(record.mock.calls[0][0]).toMatchObject({
      kind: 'whatsapp_failure_rate',
    });
  });

  it('does not alert for 1 failure in 5 sends', async () => {
    countDocuments.mockResolvedValueOnce(5).mockResolvedValueOnce(1);
    const out = await MessagingHealthService.runChecks(NOW);
    expect(out.failureAlerted).toBe(false);
    expect(record).not.toHaveBeenCalled();
  });

  it('does nothing when WhatsApp sending is off', async () => {
    process.env.ENABLE_WHATSAPP_NOTIFICATIONS = 'false';
    checkToken.mockResolvedValue({ isValid: false, expiresAtEpochSec: null });
    const out = await MessagingHealthService.runChecks(NOW);
    expect(out).toEqual({ tokenAlerted: false, failureAlerted: false });
    expect(checkToken).not.toHaveBeenCalled();
  });

  it('never throws', async () => {
    checkToken.mockRejectedValue(new Error('network'));
    await expect(MessagingHealthService.runChecks(NOW)).resolves.toBeDefined();
  });
});

describe('[AC3] getHealth', () => {
  it('shows counts and template names, never message text or the token', async () => {
    aggregate.mockResolvedValue([
      { _id: { t: 'receipt', s: 'read' }, n: 4 },
      { _id: { t: 'receipt', s: 'failed' }, n: 1 },
    ]);
    countDocuments.mockResolvedValue(2);
    listTemplates.mockResolvedValue({
      ok: true,
      templates: [
        { name: 'receipt', language: 'en', status: 'APPROVED', reason: null },
        {
          name: 'booking_received',
          language: 'en',
          status: 'REJECTED',
          reason: 'INVALID_FORMAT',
        },
      ],
    });
    const h = await MessagingHealthService.getHealth(NOW);

    expect(h.windows.map((w) => w.days)).toEqual([7, 30]);
    expect(h.windows[0].byTemplate[0]).toMatchObject({
      template: 'receipt',
      read: 4,
      failed: 1,
    });
    expect(h.windowMisses30d).toBe(2);
    expect(h.templatesAvailable).toBe(true);
    expect(h.rejections).toEqual([
      {
        name: 'booking_received',
        status: 'REJECTED',
        reason: 'INVALID_FORMAT',
      },
    ]);
    const text = JSON.stringify(h);
    expect(text).not.toContain('Bearer');
    expect(text).not.toContain('templateParams');
  });

  it('shows the last known status when Meta cannot be reached', async () => {
    aggregate.mockResolvedValue([]);
    listTemplates.mockResolvedValue({ ok: false, error: 'TimeoutError' });
    tplFind.mockResolvedValue([
      { name: 'receipt', status: 'APPROVED', reason: null },
    ]);
    const h = await MessagingHealthService.getHealth(NOW);
    expect(h.templatesAvailable).toBe(false);
    expect(h.templates.find((t) => t.name === 'receipt')).toMatchObject({
      status: 'APPROVED',
      source: 'last-known',
    });
  });
});
