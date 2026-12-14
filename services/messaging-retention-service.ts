/**
 * @requirement REQ-131 — Twelve-month retention of message content (AC2)
 * @srs REQ-PRIVACY-006
 *
 * ADR-016: content is cleared, rows are kept. `IncomingMessage.body` and
 * `NotificationLog.templateParams` older than 12 months are cleared and
 * `contentPurgedAt` is stamped; statuses, template keys and timestamps stay so
 * the messaging-health history survives. Idempotent (rows already purged are
 * skipped), batched on the indexed date fields, and never throws into the
 * scheduler. The job only runs when `ENABLE_RETENTION_PURGE` is on.
 */
import { connectDB } from '@/lib/mongodb';
import IncomingMessageModel from '@/models/incoming-message-model';
import NotificationLogModel from '@/models/notification-log-model';
import MessagingHealthStateModel from '@/models/messaging-health-state-model';

export const RETENTION_MONTHS = 12;
export const RETENTION_BATCH_SIZE = 500;
/** Upper bound of batches per run so one tick cannot run for ever. */
export const RETENTION_MAX_BATCHES = 200;
export const RETENTION_STATE_KEY = 'retention-last-run';

export interface RetentionResult {
  incomingMessages: number;
  notificationLogs: number;
  cutoff: Date;
}

/** The instant before which content is past retention. */
export function retentionCutoff(now: Date = new Date()): Date {
  const d = new Date(now.getTime());
  d.setUTCMonth(d.getUTCMonth() - RETENTION_MONTHS);
  return d;
}

export function isRetentionPurgeEnabled(): boolean {
  return process.env.ENABLE_RETENTION_PURGE === 'true';
}

export class MessagingRetentionService {
  /** Clear expired content in batches. */
  static async purgeExpiredContent(
    now: Date = new Date(),
    batchSize: number = RETENTION_BATCH_SIZE
  ): Promise<RetentionResult> {
    await connectDB();
    const cutoff = retentionCutoff(now);
    const stamp = new Date(now.getTime());

    const incomingMessages = await this.purgeBatches(async () => {
      const rows = await IncomingMessageModel.find({
        receivedAt: { $lt: cutoff },
        contentPurgedAt: null,
      })
        .select('_id')
        .limit(batchSize)
        .lean<Array<{ _id: unknown }>>();
      if (rows.length === 0) return 0;
      const res = await IncomingMessageModel.updateMany(
        { _id: { $in: rows.map((r) => r._id) } } as any,
        { $set: { body: null, contentPurgedAt: stamp } }
      );
      return res.modifiedCount ?? rows.length;
    });

    const notificationLogs = await this.purgeBatches(async () => {
      const rows = await NotificationLogModel.find({
        attemptedAt: { $lt: cutoff },
        contentPurgedAt: null,
      })
        .select('_id')
        .limit(batchSize)
        .lean<Array<{ _id: unknown }>>();
      if (rows.length === 0) return 0;
      const res = await NotificationLogModel.updateMany(
        { _id: { $in: rows.map((r) => r._id) } } as any,
        { $set: { templateParams: null, contentPurgedAt: stamp } }
      );
      return res.modifiedCount ?? rows.length;
    });

    return { incomingMessages, notificationLogs, cutoff };
  }

  private static async purgeBatches(
    runBatch: () => Promise<number>
  ): Promise<number> {
    let total = 0;
    for (let i = 0; i < RETENTION_MAX_BATCHES; i++) {
      const n = await runBatch();
      if (n === 0) break;
      total += n;
    }
    return total;
  }

  /** Remember the last run (counts and time only) for the health page. */
  static async recordRun(result: RetentionResult, ranAt: Date): Promise<void> {
    try {
      await connectDB();
      await MessagingHealthStateModel.findOneAndUpdate(
        { key: RETENTION_STATE_KEY },
        {
          $set: {
            value: {
              ranAt: ranAt.toISOString(),
              cutoff: result.cutoff.toISOString(),
              incomingMessages: result.incomingMessages,
              notificationLogs: result.notificationLogs,
            },
          },
        },
        { upsert: true }
      );
    } catch (error) {
      console.error('[retention] could not record the last run:', error);
    }
  }

  static async getLastRun(): Promise<{
    ranAt: string;
    cutoff: string;
    incomingMessages: number;
    notificationLogs: number;
  } | null> {
    await connectDB();
    const doc = await MessagingHealthStateModel.findOne({
      key: RETENTION_STATE_KEY,
    }).lean<{ value?: Record<string, unknown> } | null>();
    const v = doc?.value;
    if (!v || typeof v.ranAt !== 'string') return null;
    return {
      ranAt: v.ranAt,
      cutoff: String(v.cutoff ?? ''),
      incomingMessages: Number(v.incomingMessages ?? 0),
      notificationLogs: Number(v.notificationLogs ?? 0),
    };
  }
}
