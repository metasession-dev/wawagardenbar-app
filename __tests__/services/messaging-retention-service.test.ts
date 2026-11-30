/**
 * @requirement REQ-PRIVACY-006 (REQ-131 AC2) — twelve-month retention
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const msgFind = vi.hoisted(() => vi.fn());
const msgUpdate = vi.hoisted(() => vi.fn());
const logFind = vi.hoisted(() => vi.fn());
const logUpdate = vi.hoisted(() => vi.fn());

vi.mock('@/lib/mongodb', () => ({ connectDB: vi.fn() }));
vi.mock('@/models/incoming-message-model', () => ({
  default: { find: msgFind, updateMany: msgUpdate },
}));
vi.mock('@/models/notification-log-model', () => ({
  default: { find: logFind, updateMany: logUpdate },
}));
vi.mock('@/models/messaging-health-state-model', () => ({
  default: { findOneAndUpdate: vi.fn(), findOne: vi.fn() },
}));

import {
  MessagingRetentionService,
  isRetentionPurgeEnabled,
  retentionCutoff,
} from '@/services/messaging-retention-service';

const NOW = new Date('2026-12-01T10:00:00Z');
const chain = (rows: unknown[]) => ({
  select: () => ({ limit: () => ({ lean: async () => rows }) }),
});

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.ENABLE_RETENTION_PURGE;
});

describe('[AC2] retentionCutoff', () => {
  it('is exactly twelve months before now', () => {
    expect(retentionCutoff(NOW).toISOString()).toBe('2025-12-01T10:00:00.000Z');
  });
});

describe('[AC2] isRetentionPurgeEnabled', () => {
  it('is off unless explicitly turned on', () => {
    expect(isRetentionPurgeEnabled()).toBe(false);
    process.env.ENABLE_RETENTION_PURGE = 'true';
    expect(isRetentionPurgeEnabled()).toBe(true);
  });
});

describe('[AC2] purgeExpiredContent', () => {
  it('clears content older than the cutoff and keeps the rows', async () => {
    msgFind
      .mockReturnValueOnce(chain([{ _id: 'm1' }, { _id: 'm2' }]))
      .mockReturnValueOnce(chain([]));
    logFind
      .mockReturnValueOnce(chain([{ _id: 'l1' }]))
      .mockReturnValueOnce(chain([]));
    msgUpdate.mockResolvedValue({ modifiedCount: 2 });
    logUpdate.mockResolvedValue({ modifiedCount: 1 });

    const result = await MessagingRetentionService.purgeExpiredContent(NOW);

    expect(result.incomingMessages).toBe(2);
    expect(result.notificationLogs).toBe(1);
    // Only rows past the cutoff and not yet purged are selected.
    expect(msgFind).toHaveBeenCalledWith({
      receivedAt: { $lt: new Date('2025-12-01T10:00:00.000Z') },
      contentPurgedAt: null,
    });
    expect(logFind).toHaveBeenCalledWith({
      attemptedAt: { $lt: new Date('2025-12-01T10:00:00.000Z') },
      contentPurgedAt: null,
    });
    // Content is cleared and stamped, rows are updated, never deleted.
    expect(msgUpdate).toHaveBeenCalledWith(
      { _id: { $in: ['m1', 'm2'] } },
      { $set: { body: null, contentPurgedAt: NOW } }
    );
    expect(logUpdate).toHaveBeenCalledWith(
      { _id: { $in: ['l1'] } },
      { $set: { templateParams: null, contentPurgedAt: NOW } }
    );
  });

  it('is idempotent: a second run with nothing left changes nothing', async () => {
    msgFind.mockReturnValue(chain([]));
    logFind.mockReturnValue(chain([]));
    const result = await MessagingRetentionService.purgeExpiredContent(NOW);
    expect(result).toMatchObject({ incomingMessages: 0, notificationLogs: 0 });
    expect(msgUpdate).not.toHaveBeenCalled();
    expect(logUpdate).not.toHaveBeenCalled();
  });

  it('works through several batches', async () => {
    msgFind
      .mockReturnValueOnce(chain([{ _id: 'a' }]))
      .mockReturnValueOnce(chain([{ _id: 'b' }]))
      .mockReturnValueOnce(chain([]));
    logFind.mockReturnValue(chain([]));
    msgUpdate.mockResolvedValue({ modifiedCount: 1 });
    const result = await MessagingRetentionService.purgeExpiredContent(NOW, 1);
    expect(result.incomingMessages).toBe(2);
    expect(msgUpdate).toHaveBeenCalledTimes(2);
  });
});
