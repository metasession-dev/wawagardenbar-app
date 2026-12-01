/**
 * @requirement REQ-048 — In-process reward-expiry scheduler (#117 P0 #3)
 * @requirement REQ-058 — In-process Instagram-rewards scheduler (#117 IG-5)
 * @requirement REQ-066 — In-process inventory-deduction reconciliation + stale-paid-order visibility scan (#277)
 * @requirement REQ-078 — Env-var kill-switch for the inventory reconciliation job
 * @requirement REQ-088 — Daily admin incident summary cron
 * @requirement REQ-117 — Purge of customers created by a PIN request who never verified (AC6)
 * @requirement REQ-122 — Once-a-minute staff alert escalation (AC7, ADR-011)
 * @requirement REQ-123 — Unpaid customer order expiry (AC6) and abandoned-payment link (AC7), ADR-012
 * @requirement REQ-131 — Twelve-month content retention (AC2, ADR-016), messaging-health checks (AC4) and the admin WhatsApp summary (AC5)
 *
 * In-process scheduled jobs for the persistent Railway server. The app runs as
 * a long-lived custom Node server (`server.ts`), not serverless, so a simple
 * in-process scheduler is the lightest mechanism — no external cron service,
 * no new dependency. This module is the registry future scheduled jobs hook
 * into.
 *
 * Single-instance assumption: if multiple Railway replicas run, each runs these
 * jobs — so every job here MUST be idempotent and duplicate runs harmless.
 * Today: Railway runs one replica. If we scale to N>1, a future REQ should
 * add leader election (per-instance lock in Mongo, or a dedicated cron service).
 */
import { holdsAnyRoleFilter } from '@/lib/roles';
import { RewardsService } from '@/services/rewards-service';
import { InstagramService } from '@/services/instagram-service';
import InventoryService from '@/services/inventory-service';
import { OrderService } from '@/services/order-service';
import { TabService } from '@/services/tab-service';
import { SystemSettingsService } from '@/services/system-settings-service';
import { IncidentEventService } from '@/services/incident-event-service';
import { NotificationService } from '@/services/notification-service';
import { StaffNotificationService } from '@/services/staff-notification-service';
import UserModel from '@/models/user-model';
import OrderModel from '@/models/order-model';
import { PaymentService } from '@/services/payment-service';
import {
  PAYMENT_LINK_DELAY_MINUTES,
  UNPAID_ORDER_EXPIRY_MINUTES,
} from '@/lib/order-queue-gate';
import { paymentLinkParams } from '@/lib/whatsapp-template-params';
import {
  MessagingRetentionService,
  isRetentionPurgeEnabled,
} from '@/services/messaging-retention-service';
import { MessagingHealthService } from '@/services/messaging-health-service';
import MessagingHealthStateModel from '@/models/messaging-health-state-model';
import { connectDB } from '@/lib/mongodb';

/**
 * REQ-066 — Hours a paid order may sit outside completed/cancelled before
 * the visibility scan flags it as a stale-paid-order IncidentEvent. Hard-
 * coded for v1 — a future REQ can promote this to a SystemSettings field
 * if operations needs to tune it without a redeploy.
 */
const STALE_PAID_ORDER_THRESHOLD_HOURS = 2;

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const FIFTEEN_MIN_MS = 15 * MINUTE_MS;
const TEN_MIN_MS = 10 * MINUTE_MS;
const INITIAL_DELAY_MS = 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * HOUR_MS;

let started = false;

/**
 * Expire rewards whose `expiresAt` has passed. Idempotent — only flips
 * `active` → `expired`, so repeated runs are no-ops once caught up. Errors are
 * logged, never thrown: a scheduled tick must not crash the server.
 */
export async function runRewardExpiryJob(): Promise<number> {
  try {
    const expired = await RewardsService.expireOldRewards();
    if (expired > 0) {
      console.warn(
        `[scheduled-jobs] reward-expiry: expired ${expired} reward(s)`
      );
    }
    return expired;
  } catch (error) {
    console.error('[scheduled-jobs] reward-expiry job failed:', error);
    return 0;
  }
}

/**
 * Process Instagram-campaign post credits and award points to matching
 * customers. Wraps `InstagramService.processInstagramRewards` with the same
 * error-swallowing posture as `runRewardExpiryJob`: a failure must not crash
 * the server tick. Idempotent — `InstagramService.processRule` dedupes posts
 * via `hasProcessedPost(mediaId)` against the `PointsTransaction` description
 * field. IG-4 will replace that naive dedup with a proper `InstagramPostCredit`
 * model. REQ-058 (#117 IG-5).
 */
export async function runInstagramRewardsJob(): Promise<void> {
  try {
    await InstagramService.processInstagramRewards();
  } catch (error) {
    console.error('[scheduled-jobs] instagram-rewards job failed:', error);
  }
}

/**
 * REQ-066 — Reconciliation + stale-paid-order visibility scan.
 * REQ-098 — Dormant-open-tab visibility scan (third pass).
 *
 * Three passes per tick, all read-only with respect to Order.status /
 * Tab state (the operator's rule: only kitchen-display staff may complete
 * an order; write-off is a human-approved action, never automatic).
 *
 *   1. `reconcileMissedDeductions` — retry deduction for orders the
 *      kitchen-completion chokepoint marked completed but for which the
 *      deduction threw. Writes IncidentEvent on persistent failure.
 *   2. `scanStalePaidOrders` — find paid orders sitting outside
 *      completed/cancelled longer than the configured threshold; log
 *      `stale_paid_order` IncidentEvents (deduped per 24h window).
 *   3. `scanDormantOpenTabs` — find open tabs older than the configured
 *      (SystemSettings-backed, default 24h) threshold; log
 *      `dormant_open_tab` IncidentEvents (deduped per 24h window) so a
 *      manager decides write-off / contact-customer / keep-open.
 */
export async function runInventoryReconciliationJob(): Promise<void> {
  try {
    const recon = await InventoryService.reconcileMissedDeductions();
    if (recon.attempted > 0) {
      console.warn(
        `[scheduled-jobs] inventory-reconcile: attempted=${recon.attempted} succeeded=${recon.succeeded} failed=${recon.failed}`
      );
    }
  } catch (error) {
    console.error('[scheduled-jobs] inventory-reconcile job failed:', error);
  }

  try {
    const scan = await OrderService.scanStalePaidOrders({
      thresholdHours: STALE_PAID_ORDER_THRESHOLD_HOURS,
    });
    if (scan.flagged > 0) {
      console.warn(
        `[scheduled-jobs] stale-paid-order scan: scanned=${scan.scanned} flagged=${scan.flagged} skippedAsDup=${scan.skippedAsDup} threshold=${STALE_PAID_ORDER_THRESHOLD_HOURS}h`
      );
    }
  } catch (error) {
    console.error('[scheduled-jobs] stale-paid-order scan failed:', error);
  }

  try {
    const thresholdHours =
      await SystemSettingsService.getDormantTabThresholdHours();
    const scan = await TabService.scanDormantOpenTabs({ thresholdHours });
    if (scan.flagged > 0) {
      console.warn(
        `[scheduled-jobs] dormant-open-tab scan: scanned=${scan.scanned} flagged=${scan.flagged} skippedAsDup=${scan.skippedAsDup} threshold=${thresholdHours}h`
      );
    }
  } catch (error) {
    console.error('[scheduled-jobs] dormant-open-tab scan failed:', error);
  }
}

/**
 * REQ-088 — Daily admin incident summary.
 *
 * Queries `IncidentEventService.getUnresolvedSummary` for incidents created
 * in the last 24h. If the total is > 0, sends a WhatsApp/email digest to
 * all admin + super-admin users via `NotificationService.send`. Idempotent —
 * sending the same summary twice is harmless (it's a digest, not a mutation).
 * Errors are logged, never thrown: a scheduled tick must not crash the server.
 */
export async function runDailyIncidentSummaryJob(
  now: Date = new Date()
): Promise<void> {
  try {
    const summary = await IncidentEventService.getUnresolvedSummary(24);
    if (summary.total === 0) {
      return;
    }
    const adminUsers = await UserModel.find(
      holdsAnyRoleFilter(['admin', 'super-admin'])
    )
      .select('_id email phone preferences.communicationPreferences')
      .lean<
        Array<{
          _id?: { toString(): string };
          email: string;
          phone?: string;
        }>
      >();
    if (adminUsers.length === 0) {
      console.warn(
        '[scheduled-jobs] incident-summary: no admin users found, skipping'
      );
      return;
    }
    for (const admin of adminUsers) {
      try {
        // REQ-115 (D3) — NotificationService resolves the recipient by user
        // `_id` (consent preferences + phone); the email used to be passed as
        // the id, so the lookup never matched and WhatsApp was never tried.
        // With no matching user, skip WhatsApp and say so.
        const userId = admin._id ? admin._id.toString() : null;
        if (!userId) {
          console.warn(
            `[scheduled-jobs] incident-summary: no user id for ${admin.email}, skipping WhatsApp`
          );
        }
        await NotificationService.send({
          templateKey: 'incident_summary',
          userId,
          ...(userId ? { whatsapp: { params: [String(summary.total)] } } : {}),
          email: async () => {
            console.log(
              `[scheduled-jobs] incident-summary email sent to ${admin.email}: ${summary.total} incidents`
            );
          },
        });
      } catch (sendError) {
        console.error(
          `[scheduled-jobs] incident-summary: failed to send to ${admin.email}:`,
          sendError
        );
      }
    }
    // REQ-131 (REQ-SETTINGS-008) — also to admins' verified WhatsApp alert
    // numbers when the "Admin WhatsApp" setting is on (it sends nothing when off).
    // The job also runs a minute after every restart, so the WhatsApp copy is
    // sent at most once in ADMIN_SUMMARY_MIN_GAP_HOURS (#976 review).
    if (await claimAdminSummarySlot(now)) {
      await StaffNotificationService.sendAdminWhatsApp({
        label: 'Incident summary',
        reference: `${summary.total} incident(s)`,
        path: 'incidents',
      });
    }
    console.warn(
      `[scheduled-jobs] incident-summary: sent to ${adminUsers.length} admin(s), total=${summary.total}`
    );
  } catch (error) {
    console.error('[scheduled-jobs] incident-summary job failed:', error);
  }
}

/** #976 review — minimum hours between two admin WhatsApp incident summaries. */
export const ADMIN_SUMMARY_MIN_GAP_HOURS = 20;
const ADMIN_SUMMARY_STATE_KEY = 'admin-whatsapp-summary';

/**
 * Claim today's admin WhatsApp summary. Atomic: only one caller (one process,
 * one restart) gets `true` until ADMIN_SUMMARY_MIN_GAP_HOURS have passed since
 * the last send. A database error answers `false` (no message rather than a
 * duplicate).
 */
export async function claimAdminSummarySlot(now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - ADMIN_SUMMARY_MIN_GAP_HOURS * HOUR_MS);
  try {
    await connectDB();
    const claimed = await MessagingHealthStateModel.findOneAndUpdate(
      {
        key: ADMIN_SUMMARY_STATE_KEY,
        $or: [
          { 'value.sentAt': { $exists: false } },
          { 'value.sentAt': { $lt: since } },
        ],
      },
      { $set: { value: { sentAt: now } } },
      { upsert: true, new: true }
    );
    return Boolean(claimed);
  } catch (error) {
    // A duplicate key here means the slot exists and is still fresh.
    if ((error as { code?: number })?.code !== 11000) {
      console.error('[scheduled-jobs] admin summary slot check failed:', error);
    }
    return false;
  }
}

/**
 * REQ-131 (REQ-PRIVACY-006, ADR-016) — clear message and notification content
 * older than 12 months (rows and counts stay). Runs only when
 * `ENABLE_RETENTION_PURGE=true`; idempotent; errors are logged, never thrown.
 */
export async function runRetentionPurgeJob(now: Date = new Date()): Promise<{
  incomingMessages: number;
  notificationLogs: number;
} | null> {
  if (!isRetentionPurgeEnabled()) return null;
  try {
    const result = await MessagingRetentionService.purgeExpiredContent(now);
    await MessagingRetentionService.recordRun(result, now);
    console.warn(
      `[scheduled-jobs] retention: cleared content on ${result.incomingMessages} message(s) and ${result.notificationLogs} notification log(s)`
    );
    return {
      incomingMessages: result.incomingMessages,
      notificationLogs: result.notificationLogs,
    };
  } catch (error) {
    console.error('[scheduled-jobs] retention job failed:', error);
    return null;
  }
}

/**
 * REQ-131 (REQ-WA-022) — the WhatsApp token and failure-rate checks. Each
 * breach raises one Incident and one admin alert. Never throws.
 */
export async function runMessagingHealthJob(): Promise<void> {
  try {
    await MessagingHealthService.runChecks();
  } catch (error) {
    console.error('[scheduled-jobs] messaging-health job failed:', error);
  }
}

/** REQ-117 (AC6) — hours an unverified PIN-request account may exist. */
const UNVERIFIED_USER_MAX_AGE_HOURS = 24;

/**
 * REQ-117 (AC6) — delete customers created by a PIN request who never
 * verified. Deliberately narrow so it can never remove a real account: only
 * `customer` accounts that never verified a phone or email, never signed in,
 * have no email on file, are older than 24 hours AND have no orders. Idempotent;
 * errors are logged, never thrown.
 */
export async function runUnverifiedUserPurgeJob(): Promise<number> {
  try {
    const cutoff = new Date(
      Date.now() - UNVERIFIED_USER_MAX_AGE_HOURS * HOUR_MS
    );
    const candidates = await UserModel.find({
      role: 'customer',
      phoneVerified: { $ne: true },
      emailVerified: { $ne: true },
      lastLoginAt: { $exists: false },
      email: { $in: [null, ''] },
      isGuest: { $ne: true },
      createdAt: { $lt: cutoff },
    })
      .select('_id')
      .lean();
    if (candidates.length === 0) return 0;

    const ids = candidates.map((user) => user._id);
    const withOrders = new Set(
      (await OrderModel.distinct('userId', { userId: { $in: ids } })).map(
        (id: unknown) => String(id)
      )
    );
    const deletable = ids.filter((id) => !withOrders.has(String(id)));
    if (deletable.length === 0) return 0;

    const result = await UserModel.deleteMany({ _id: { $in: deletable } });
    const deleted = result.deletedCount ?? 0;
    if (deleted > 0) {
      console.warn(
        `[scheduled-jobs] unverified-user-purge: deleted ${deleted} unverified account(s)`
      );
    }
    return deleted;
  } catch (error) {
    console.error('[scheduled-jobs] unverified-user-purge job failed:', error);
    return 0;
  }
}

/**
 * REQ-122 (AC7, REQ-WA-014) — send each due staff WhatsApp alert level once.
 * Safe on every instance: a level is claimed with an atomic conditional update
 * before it is sent (ADR-011), so a duplicate run sends nothing. Never throws.
 */
export async function runStaffAlertEscalationJob(): Promise<{
  checked: number;
  sent: number;
}> {
  return StaffNotificationService.runEscalation(new Date());
}

/**
 * REQ-123 (AC6, REQ-PAY-009) — cancel customer orders still unpaid 30 minutes
 * after creation (`status='cancelled'`, `cancelReason='payment_timeout'`). No
 * kitchen event and no customer message. Before cancelling, ask Paystack: a
 * payment whose webhook was lost is confirmed through `markOrderPaid` instead
 * (ADR-012). An order Paystack cannot be reached about is left for the next
 * tick. Staff orders, paid orders and `payment_mismatch` orders are never
 * touched. `ENABLE_UNPAID_ORDER_EXPIRY=false` switches the job off. Idempotent;
 * errors are logged, never thrown.
 */
export async function runUnpaidOrderExpiryJob(
  now: Date = new Date()
): Promise<{ cancelled: number; recovered: number; skipped: number }> {
  const result = { cancelled: 0, recovered: 0, skipped: 0 };
  if (process.env.ENABLE_UNPAID_ORDER_EXPIRY === 'false') return result;
  try {
    const cutoff = new Date(
      now.getTime() - UNPAID_ORDER_EXPIRY_MINUTES * MINUTE_MS
    );
    const candidates = await OrderModel.find({
      origin: 'customer',
      status: 'pending',
      paymentStatus: { $in: ['pending', 'failed'] },
      isDeleted: { $ne: true },
      createdAt: { $lt: cutoff },
    })
      .limit(100)
      .lean();

    for (const order of candidates) {
      try {
        if (order.paymentReference && order.paymentProvider === 'paystack') {
          let verified: Awaited<
            ReturnType<typeof PaymentService.verifyPayment>
          > | null = null;
          try {
            verified = await PaymentService.verifyPayment(
              order.paymentReference,
              'paystack'
            );
          } catch (error) {
            // Paystack has no record of the transaction: nothing was paid.
            // Anything else (network, 5xx) means we cannot tell: retry later.
            if (!/not found/i.test(String((error as Error)?.message))) {
              result.skipped += 1;
              continue;
            }
          }
          if (verified && PaymentService.isPaymentSuccessful(verified.status)) {
            if (
              Math.round(verified.amount * 100) ===
              Math.round(order.total * 100)
            ) {
              await OrderService.markOrderPaid(
                String(order._id),
                'expiry_job',
                {
                  transactionReference: verified.transactionReference,
                  paidAt: verified.paidAt,
                }
              );
              result.recovered += 1;
            } else {
              // Paid the wrong amount: leave it for staff (webhook path
              // records the incident); never cancel money that arrived.
              result.skipped += 1;
            }
            continue;
          }
        }

        const updated = await OrderModel.updateOne(
          {
            _id: order._id,
            status: 'pending',
            paymentStatus: { $in: ['pending', 'failed'] },
          },
          {
            $set: {
              status: 'cancelled',
              paymentStatus: 'cancelled',
              cancelReason: 'payment_timeout',
            },
            $push: {
              statusHistory: {
                status: 'cancelled',
                timestamp: now,
                note: `Cancelled: unpaid after ${UNPAID_ORDER_EXPIRY_MINUTES} minutes`,
              },
            },
          }
        );
        if (updated.modifiedCount > 0) result.cancelled += 1;
      } catch (orderError) {
        result.skipped += 1;
        console.error(
          `[scheduled-jobs] unpaid-order-expiry: order ${String(order._id)} failed:`,
          orderError
        );
      }
    }
    if (result.cancelled + result.recovered > 0) {
      console.warn(
        `[scheduled-jobs] unpaid-order-expiry: cancelled=${result.cancelled} recovered=${result.recovered} skipped=${result.skipped}`
      );
    }
  } catch (error) {
    console.error('[scheduled-jobs] unpaid-order-expiry job failed:', error);
  }
  return result;
}

/**
 * REQ-123 (AC7, REQ-PAY-010) — one `payment_link` WhatsApp message for a
 * customer who left without paying: unpaid 5 minutes after creation and not yet
 * expired. The send is claimed with an atomic conditional update on
 * `paymentLinkSentAt`, so a repeat run (or a second instance) sends nothing.
 * Goes through the consent-gated `NotificationService`; a template Meta has not
 * approved yet is logged as `held_template_pending`. Never throws.
 */
export async function runPaymentLinkJob(
  now: Date = new Date()
): Promise<{ sent: number }> {
  const result = { sent: 0 };
  if (process.env.ENABLE_UNPAID_ORDER_EXPIRY === 'false') return result;
  try {
    const ready = new Date(
      now.getTime() - PAYMENT_LINK_DELAY_MINUTES * MINUTE_MS
    );
    const expiry = new Date(
      now.getTime() - UNPAID_ORDER_EXPIRY_MINUTES * MINUTE_MS
    );
    const candidates = await OrderModel.find({
      origin: 'customer',
      status: 'pending',
      paymentStatus: 'pending',
      paymentProvider: 'paystack',
      paystackAccessCode: { $exists: true, $nin: [null, ''] },
      paymentLinkSentAt: { $in: [null] },
      isDeleted: { $ne: true },
      createdAt: { $lte: ready, $gt: expiry },
    })
      .limit(100)
      .lean();

    for (const order of candidates) {
      try {
        if (!order.userId || !order.paystackAccessCode) continue;
        const claimed = await OrderModel.updateOne(
          { _id: order._id, paymentLinkSentAt: { $in: [null] } },
          { $set: { paymentLinkSentAt: now } }
        );
        if (claimed.modifiedCount === 0) continue;

        const user = await UserModel.findById(order.userId)
          .select('firstName name')
          .lean<{ firstName?: string; name?: string }>();
        const minutesLeft = Math.max(
          1,
          UNPAID_ORDER_EXPIRY_MINUTES -
            Math.floor(
              (now.getTime() - new Date(order.createdAt).getTime()) / MINUTE_MS
            )
        );
        const params = paymentLinkParams({
          firstName: user?.firstName ?? user?.name,
          amount: `₦${Math.round(order.total).toLocaleString('en-NG')}`,
          accessCode: order.paystackAccessCode,
          expiresInMinutes: String(minutesLeft),
        });
        await NotificationService.send({
          userId: String(order.userId),
          templateKey: 'payment_link',
          whatsapp: {
            params: params.bodyParams ?? [],
            buttonParams: params.buttonParams,
          },
        });
        result.sent += 1;
      } catch (orderError) {
        console.error(
          `[scheduled-jobs] payment-link: order ${String(order._id)} failed:`,
          orderError
        );
      }
    }
  } catch (error) {
    console.error('[scheduled-jobs] payment-link job failed:', error);
  }
  return result;
}

/** One minute tick for the REQ-123 unpaid-order jobs (link first, then expiry). */
export async function runUnpaidOrderJobs(): Promise<void> {
  await runPaymentLinkJob();
  await runUnpaidOrderExpiryJob();
}

/**
 * Start all in-process scheduled jobs. Idempotent: guarded so repeated calls
 * (or dev hot-reloads) don't stack intervals.
 */
export function startScheduledJobs(): void {
  if (started) {
    return;
  }
  started = true;

  // Reward expiry — a catch-up run shortly after boot, then hourly. (#117 P0 #3)
  setTimeout(() => void runRewardExpiryJob(), INITIAL_DELAY_MS);
  setInterval(() => void runRewardExpiryJob(), HOUR_MS);

  // Instagram rewards — a catch-up run shortly after boot, then hourly.
  // (#117 IG-5; REQ-058). Hourly cadence is conservative against the
  // ~200 calls/hour Graph API rate limit and well within the 24h `mentioned_media`
  // window.
  setTimeout(() => void runInstagramRewardsJob(), INITIAL_DELAY_MS);
  setInterval(() => void runInstagramRewardsJob(), HOUR_MS);

  // REQ-066 — Inventory reconciliation + stale-paid-order scan, every 15 min.
  // REQ-078 — Operational kill-switch: set `DISABLE_INVENTORY_RECONCILIATION_JOB=true`
  // in the env (Railway env var on prod) to skip registration. Reward-expiry +
  // instagram-rewards stay on — only this job is gated. Match is strict `'true'`
  // so common ambiguous values ('false', '1', '0', '') do not gate.
  const inventoryReconcileDisabled =
    process.env.DISABLE_INVENTORY_RECONCILIATION_JOB === 'true';
  if (!inventoryReconcileDisabled) {
    setTimeout(() => void runInventoryReconciliationJob(), INITIAL_DELAY_MS);
    setInterval(() => void runInventoryReconciliationJob(), FIFTEEN_MIN_MS);
  }

  // REQ-088 — Daily incident summary for admins. Runs every 24h.
  setTimeout(() => void runDailyIncidentSummaryJob(), INITIAL_DELAY_MS);
  setInterval(() => void runDailyIncidentSummaryJob(), TWENTY_FOUR_HOURS_MS);

  // REQ-131 — daily content retention (off unless ENABLE_RETENTION_PURGE=true)
  // and the 10-minute WhatsApp token / failure-rate checks.
  setTimeout(() => void runRetentionPurgeJob(), INITIAL_DELAY_MS);
  setInterval(() => void runRetentionPurgeJob(), TWENTY_FOUR_HOURS_MS);
  setTimeout(() => void runMessagingHealthJob(), INITIAL_DELAY_MS);
  setInterval(() => void runMessagingHealthJob(), TEN_MIN_MS);

  // REQ-117 — purge never-verified PIN-request accounts, hourly.
  setTimeout(() => void runUnverifiedUserPurgeJob(), INITIAL_DELAY_MS);
  setInterval(() => void runUnverifiedUserPurgeJob(), HOUR_MS);

  // REQ-122 — staff alert escalation, every minute. It compares elapsed
  // minutes, so a missed tick delays an alert by one tick rather than skipping it.
  setTimeout(() => void runStaffAlertEscalationJob(), INITIAL_DELAY_MS);
  setInterval(() => void runStaffAlertEscalationJob(), MINUTE_MS);

  // REQ-123 — abandoned-payment link (5 min) and unpaid-order expiry (30 min),
  // checked every minute. Idempotent; ENABLE_UNPAID_ORDER_EXPIRY=false stops both.
  setTimeout(() => void runUnpaidOrderJobs(), INITIAL_DELAY_MS);
  setInterval(() => void runUnpaidOrderJobs(), MINUTE_MS);

  console.warn(
    `[scheduled-jobs] started (unpaid-order-jobs: 1min, staff-alert-escalation: 1min, reward-expiry: hourly, unverified-user-purge: hourly, instagram-rewards: hourly, inventory-reconcile: ${
      inventoryReconcileDisabled ? 'DISABLED' : '15min'
    }, incident-summary: 24h)`
  );
}
