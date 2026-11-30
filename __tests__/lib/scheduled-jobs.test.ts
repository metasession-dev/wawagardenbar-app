/**
 * @requirement REQ-048 — Reward-expiry job scheduled in-process (#117 P0 #3)
 * @requirement REQ-058 — Instagram-rewards job scheduled in-process (#117 IG-5)
 * @requirement REQ-078 — Env-var kill-switch for the inventory reconciliation job
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockExpire = vi.fn();
vi.mock('@/services/rewards-service', () => ({
  RewardsService: { expireOldRewards: (...a: unknown[]) => mockExpire(...a) },
}));

const mockProcessIG = vi.fn();
vi.mock('@/services/instagram-service', () => ({
  InstagramService: {
    processInstagramRewards: (...a: unknown[]) => mockProcessIG(...a),
  },
}));

// Inventory + order services are also imported by scheduled-jobs (REQ-066).
// Mock them out so REQ-078 startup tests can register the job without
// touching the real services or the DB.
vi.mock('@/services/inventory-service', () => ({
  default: {
    reconcileMissedDeductions: vi
      .fn()
      .mockResolvedValue({ attempted: 0, succeeded: 0, failed: 0 }),
  },
}));
vi.mock('@/services/order-service', () => ({
  OrderService: {
    scanStalePaidOrders: vi
      .fn()
      .mockResolvedValue({ scanned: 0, flagged: 0, skippedAsDup: 0 }),
  },
}));

vi.mock('@/services/staff-notification-service', () => ({
  StaffNotificationService: { runEscalation: vi.fn() },
}));
vi.mock('@/services/incident-event-service', () => ({
  IncidentEventService: {
    getUnresolvedSummary: vi.fn().mockResolvedValue({ total: 0, byKind: [] }),
  },
}));

vi.mock('@/services/notification-service', () => ({
  NotificationService: {
    send: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('@/models/user-model', () => ({
  default: {
    find: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([]),
    }),
  },
}));

import {
  runRewardExpiryJob,
  runInstagramRewardsJob,
} from '@/lib/scheduled-jobs';

const ENV_KEY = 'DISABLE_INVENTORY_RECONCILIATION_JOB';

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env[ENV_KEY];
});

describe('REQ-048: runRewardExpiryJob', () => {
  it('calls expireOldRewards and returns the count', async () => {
    mockExpire.mockResolvedValue(3);
    const n = await runRewardExpiryJob();
    expect(mockExpire).toHaveBeenCalledOnce();
    expect(n).toBe(3);
  });

  it('swallows errors and returns 0 (a tick must not crash the server)', async () => {
    mockExpire.mockRejectedValue(new Error('db down'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const n = await runRewardExpiryJob();
    expect(n).toBe(0);
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});

describe('REQ-058: runInstagramRewardsJob', () => {
  it('calls processInstagramRewards', async () => {
    mockProcessIG.mockResolvedValue(undefined);
    await runInstagramRewardsJob();
    expect(mockProcessIG).toHaveBeenCalledOnce();
  });

  it('swallows errors and does not throw (a tick must not crash the server)', async () => {
    mockProcessIG.mockRejectedValue(new Error('graph api down'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(runInstagramRewardsJob()).resolves.toBeUndefined();
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});

describe('REQ-048 + REQ-058 + REQ-078: startScheduledJobs', () => {
  beforeEach(() => {
    vi.resetModules(); // fresh module per case so the `started` flag resets
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function loadFreshModule() {
    return await import('@/lib/scheduled-jobs');
  }

  it('registers NINE intervals by default (env var unset) and is idempotent', async () => {
    vi.useFakeTimers();
    const intervalSpy = vi.spyOn(global, 'setInterval');
    const { startScheduledJobs } = await loadFreshModule();
    startScheduledJobs();
    startScheduledJobs(); // second call must not stack intervals
    // REQ-048 reward-expiry (hourly) + REQ-058 instagram-rewards (hourly)
    // + REQ-066 inventory-reconcile + stale-paid scan (15-min)
    // + REQ-088 daily-incident-summary (24h)
    // + REQ-117 unverified-user-purge (hourly)
    // + REQ-122 staff-alert-escalation (every minute)
    // + REQ-123 unpaid-order jobs (every minute)
    // + REQ-131 retention purge (24h) and messaging-health checks (10 min) = 9 intervals.
    // Idempotency guard prevents stacking on the second call.
    expect(intervalSpy).toHaveBeenCalledTimes(9);
    // REQ-122 AC7 — escalation runs every minute.
    expect(intervalSpy.mock.calls.map((c) => c[1])).toContain(60000);
  });

  it('REQ-078 AC1 — DISABLE_INVENTORY_RECONCILIATION_JOB=true skips the inventory-reconcile registration', async () => {
    vi.useFakeTimers();
    process.env[ENV_KEY] = 'true';
    const intervalSpy = vi.spyOn(global, 'setInterval');
    const timeoutSpy = vi.spyOn(global, 'setTimeout');
    const { startScheduledJobs } = await loadFreshModule();
    startScheduledJobs();
    // Eight intervals — reward-expiry + instagram-rewards + daily-incident-summary
    // + retention-purge + messaging-health (REQ-131)
    // + unverified-user-purge + staff-alert-escalation + unpaid-order-jobs. NOT inventory-reconcile.
    expect(intervalSpy).toHaveBeenCalledTimes(8);
    // Eight setTimeout calls (the initial-delay catch-ups for the same jobs).
    expect(timeoutSpy).toHaveBeenCalledTimes(8);
  });

  it('REQ-078 AC2 — env var unset behaves as today (inventory-reconcile registered)', async () => {
    vi.useFakeTimers();
    // ENV_KEY not set — beforeEach deleted it.
    const intervalSpy = vi.spyOn(global, 'setInterval');
    const { startScheduledJobs } = await loadFreshModule();
    startScheduledJobs();
    expect(intervalSpy).toHaveBeenCalledTimes(9);
  });

  it('REQ-078 AC2 — env=false does NOT disable (only literal "true" matches)', async () => {
    vi.useFakeTimers();
    process.env[ENV_KEY] = 'false';
    const intervalSpy = vi.spyOn(global, 'setInterval');
    const { startScheduledJobs } = await loadFreshModule();
    startScheduledJobs();
    expect(intervalSpy).toHaveBeenCalledTimes(9);
  });

  it('REQ-078 AC2 — arbitrary non-"true" string does NOT disable', async () => {
    vi.useFakeTimers();
    process.env[ENV_KEY] = '1';
    const intervalSpy = vi.spyOn(global, 'setInterval');
    const { startScheduledJobs } = await loadFreshModule();
    startScheduledJobs();
    expect(intervalSpy).toHaveBeenCalledTimes(9);
  });

  it('REQ-078 AC3 — startup log reflects the gate decision', async () => {
    vi.useFakeTimers();
    process.env[ENV_KEY] = 'true';
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { startScheduledJobs } = await loadFreshModule();
    startScheduledJobs();
    // The bottom log line includes either `inventory-reconcile: 15min`
    // (active) or `inventory-reconcile: DISABLED` (gated).
    const lines = warnSpy.mock.calls.map((c) => String(c[0])).join('\n');
    expect(lines).toContain('inventory-reconcile: DISABLED');
    warnSpy.mockRestore();
  });

  it('REQ-078 AC4 — gate only affects inventory-reconcile; reward-expiry + instagram-rewards still register', async () => {
    vi.useFakeTimers();
    process.env[ENV_KEY] = 'true';
    const intervalSpy = vi.spyOn(global, 'setInterval');
    const { startScheduledJobs } = await loadFreshModule();
    startScheduledJobs();
    // Eight intervals registered (reward + IG + incident-summary + REQ-131 retention + REQ-131 messaging-health
    // + purge + staff alerts + unpaid-order jobs).
    // HOUR_MS = 3600000 used for reward + IG + purge; 86400000 (24h) for incident-summary and retention;
    // 600000 (10 min) for the REQ-131 messaging-health checks;
    // 60000 (1 min) for the REQ-122 staff-alert escalation.
    const intervalDelays = intervalSpy.mock.calls.map((c) => c[1]);
    expect(intervalDelays).toEqual([
      3600000, 3600000, 86400000, 86400000, 600000, 3600000, 60000, 60000,
    ]);
    // 15-minute interval (900000) should NOT appear.
    expect(intervalDelays).not.toContain(900000);
  });
});

describe('REQ-122 AC7: runStaffAlertEscalationJob', () => {
  it('runs the staff alert escalation and returns its result', async () => {
    vi.resetModules();
    const { StaffNotificationService } = await import(
      '@/services/staff-notification-service'
    );
    (
      StaffNotificationService.runEscalation as ReturnType<typeof vi.fn>
    ).mockResolvedValue({ checked: 3, sent: 2 });
    const { runStaffAlertEscalationJob } = await import('@/lib/scheduled-jobs');
    expect(await runStaffAlertEscalationJob()).toEqual({ checked: 3, sent: 2 });
    expect(StaffNotificationService.runEscalation).toHaveBeenCalledOnce();
  });
});
