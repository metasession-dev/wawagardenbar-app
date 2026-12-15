/**
 * @requirement REQ-131 — Messaging health page and alerts (AC3, AC4)
 * @srs REQ-WA-021, REQ-WA-022
 *
 * Reads the WhatsApp send history for the admin health page, and runs the
 * checks that raise an Incident plus an admin staff alert: the access token
 * (invalid or within 7 days of expiry), the failure rate (more than 10% of at
 * least 10 sends in an hour) and Meta's `message_template_status_update`
 * (REJECTED or PAUSED). Counts and template names only: never message bodies,
 * parameters or the token (R-91). Alerting never throws into the webhook or
 * the scheduler.
 */
import { connectDB } from '@/lib/mongodb';
import { WhatsAppService } from '@/lib/whatsapp';
import {
  FAILURE_RATE_WINDOW_MINUTES,
  assessToken,
  foldStatusCounts,
  isFailureRateBreach,
  templateEventNeedsAlert,
  tokenNeedsAlert,
  type TemplateStats,
  type TokenAssessment,
} from '@/lib/messaging-health';
import { TEMPLATE_CATEGORIES } from '@/lib/notification-templates';
import { HELD_TEMPLATE_PENDING } from '@/lib/notification-templates';
import { SUPPRESSED_LOG_CODE } from '@/lib/whatsapp-send-gate';
import NotificationLogModel from '@/models/notification-log-model';
import MessagingHealthStateModel from '@/models/messaging-health-state-model';
import WhatsAppTemplateStatusModel, {
  type TemplateStatus,
} from '@/models/whatsapp-template-status-model';
import type { IncidentEventKind } from '@/models/incident-event-model';
import { IncidentEventService } from '@/services/incident-event-service';
import { StaffNotificationService } from '@/services/staff-notification-service';
import { MessagingRetentionService } from '@/services/messaging-retention-service';

const ALERT_STATE_KEY = 'alert-state';
const CACHE_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Rows that are not delivery failures: a message held until Meta approves its
 * template, one an admin switched off, and a number that is not on WhatsApp
 * (a customer-side fact, not a sign the integration is unhealthy).
 */
export const NOT_A_SEND_FAILURE = [
  HELD_TEMPLATE_PENDING,
  SUPPRESSED_LOG_CODE,
  'NOT_ON_WHATSAPP',
] as const;

export interface TemplateStatusRow {
  name: string;
  /** Meta's status for this account, or `NOT_ON_ACCOUNT` when Meta lists none. */
  status: string;
  reason: string | null;
  /** `meta` when read live, `last-known` when Meta could not be reached. */
  source: 'meta' | 'last-known';
}

export interface MessagingHealth {
  generatedAt: string;
  windows: { days: 7 | 30; byTemplate: TemplateStats[] }[];
  /** Failed free-form (24-hour window) sends in the last 30 days. */
  windowMisses30d: number;
  /** Sends held until their template is approved, last 30 days, by template. */
  held30d: { template: string; count: number }[];
  /** Templates currently REJECTED or PAUSED. */
  rejections: { name: string; status: string; reason: string | null }[];
  templates: TemplateStatusRow[];
  templatesAvailable: boolean;
  token: TokenAssessment;
  retention: Awaited<ReturnType<typeof MessagingRetentionService.getLastRun>>;
  retentionEnabled: boolean;
}

let templateCache: {
  at: number;
  value: Awaited<ReturnType<typeof WhatsAppService.listTemplates>>;
} | null = null;
let tokenCache: { at: number; value: TokenAssessment } | null = null;

/** Test hook: forget the cached Meta reads. */
export function resetMessagingHealthCache(): void {
  templateCache = null;
  tokenCache = null;
}

interface AlertState {
  tokenBreachSince?: string | null;
  failureBreachSince?: string | null;
}

export class MessagingHealthService {
  // ---- page ----

  static async getHealth(now: Date = new Date()): Promise<MessagingHealth> {
    await connectDB();
    const [w7, w30, windowMisses30d, held30d, token, tpl, retention] =
      await Promise.all([
        this.statsSince(new Date(now.getTime() - 7 * DAY_MS)),
        this.statsSince(new Date(now.getTime() - 30 * DAY_MS)),
        this.windowMissesSince(new Date(now.getTime() - 30 * DAY_MS)),
        this.heldSince(new Date(now.getTime() - 30 * DAY_MS)),
        this.tokenAssessment(now),
        this.templateStatuses(),
        MessagingRetentionService.getLastRun(),
      ]);

    return {
      generatedAt: now.toISOString(),
      windows: [
        { days: 7, byTemplate: w7 },
        { days: 30, byTemplate: w30 },
      ],
      windowMisses30d,
      held30d,
      rejections: tpl.rows
        .filter((t) => t.status === 'REJECTED' || t.status === 'PAUSED')
        .map((t) => ({ name: t.name, status: t.status, reason: t.reason })),
      templates: tpl.rows,
      templatesAvailable: tpl.available,
      token,
      retention,
      retentionEnabled: process.env.ENABLE_RETENTION_PURGE === 'true',
    };
  }

  private static async statsSince(since: Date): Promise<TemplateStats[]> {
    const rows = await NotificationLogModel.aggregate<{
      _id: { t: string; s: string };
      n: number;
    }>([
      {
        $match: {
          channel: 'whatsapp',
          attemptedAt: { $gte: since },
          errorCode: { $nin: [...NOT_A_SEND_FAILURE] },
        },
      },
      { $group: { _id: { t: '$templateKey', s: '$status' }, n: { $sum: 1 } } },
    ]);
    return foldStatusCounts(
      rows.map((r) => ({ template: r._id.t, status: r._id.s, count: r.n }))
    );
  }

  private static async windowMissesSince(since: Date): Promise<number> {
    return NotificationLogModel.countDocuments({
      channel: 'whatsapp',
      attemptedAt: { $gte: since },
      success: false,
      'templateParams.mode': 'text',
      errorCode: { $nin: [...NOT_A_SEND_FAILURE] },
    });
  }

  private static async heldSince(
    since: Date
  ): Promise<{ template: string; count: number }[]> {
    const rows = await NotificationLogModel.aggregate<{
      _id: string;
      n: number;
    }>([
      {
        $match: {
          channel: 'whatsapp',
          attemptedAt: { $gte: since },
          errorCode: HELD_TEMPLATE_PENDING,
        },
      },
      { $group: { _id: '$templateKey', n: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    return rows.map((r) => ({ template: r._id, count: r.n }));
  }

  private static async tokenAssessment(now: Date): Promise<TokenAssessment> {
    if (tokenCache && now.getTime() - tokenCache.at < CACHE_MS) {
      return tokenCache.value;
    }
    const value = assessToken(await WhatsAppService.checkToken(), now);
    tokenCache = { at: now.getTime(), value };
    return value;
  }

  /**
   * Meta's current status for every template this app uses. If Meta cannot be
   * reached the last status the webhook recorded is shown, marked as such, and
   * `available` is false so the page says so.
   */
  private static async templateStatuses(): Promise<{
    available: boolean;
    rows: TemplateStatusRow[];
  }> {
    const now = Date.now();
    if (!templateCache || now - templateCache.at >= CACHE_MS) {
      templateCache = { at: now, value: await WhatsAppService.listTemplates() };
    }
    const result = templateCache.value;
    const names = Object.keys(TEMPLATE_CATEGORIES).sort();

    if (result.ok) {
      const byName = new Map(result.templates.map((t) => [t.name, t]));
      return {
        available: true,
        rows: names.map((name) => {
          const t = byName.get(name);
          return {
            name,
            status: t ? t.status : 'NOT_ON_ACCOUNT',
            reason: t?.reason ?? null,
            source: 'meta' as const,
          };
        }),
      };
    }

    const known = await WhatsAppTemplateStatusModel.find({}).lean<
      Array<{ name: string; status: string; reason: string | null }>
    >();
    const byName = new Map(known.map((t) => [t.name, t]));
    return {
      available: false,
      rows: names.map((name) => {
        const t = byName.get(name);
        return {
          name,
          status: t ? t.status : 'UNAVAILABLE',
          reason: t?.reason ?? null,
          source: 'last-known' as const,
        };
      }),
    };
  }

  // ---- alerts ----

  /**
   * Handle one `message_template_status_update` (the webhook already verified
   * the signature). Records the status; REJECTED or PAUSED also raises one
   * Incident and one admin alert, and a repeat of the same event raises none.
   */
  static async handleTemplateStatusEvent(
    value: {
      event?: string;
      message_template_id?: number | string;
      message_template_name?: string;
      message_template_language?: string;
      reason?: string;
    },
    entryTime?: number
  ): Promise<void> {
    const name = value?.message_template_name;
    const event = String(value?.event ?? '').toUpperCase();
    if (!name || !event) return;
    await connectDB();
    const when = entryTime ? new Date(entryTime * 1000) : new Date();
    const reason =
      value.reason && value.reason !== 'NONE' ? String(value.reason) : null;

    await WhatsAppTemplateStatusModel.findOneAndUpdate(
      { name, language: value.message_template_language ?? 'en' },
      {
        $set: {
          status: event as TemplateStatus,
          reason,
          source: 'webhook',
          statusAt: when,
        },
      },
      { upsert: true }
    );
    templateCache = null;

    if (!templateEventNeedsAlert(event)) return;
    await this.raiseAlert({
      kind: 'whatsapp_template_status',
      entityId: `template:${value.message_template_id ?? name}:${event}:${entryTime ?? 'now'}`,
      summary: `WhatsApp template ${name} is now ${event}${reason ? ` (${reason})` : ''}`,
      reference: name,
      title: `WhatsApp template ${event.toLowerCase()}: ${name}`,
      details: { template: name, event, reason },
    });
  }

  /**
   * The scheduled checks (every 10 minutes): token and failure rate. Each
   * breach raises once when it starts and again only after it has cleared.
   * Never throws.
   */
  static async runChecks(
    now: Date = new Date()
  ): Promise<{ tokenAlerted: boolean; failureAlerted: boolean }> {
    const out = { tokenAlerted: false, failureAlerted: false };
    // WhatsApp sending is off (local, CI, a preview): nothing to monitor, and a
    // missing token must not raise an alert there.
    if (process.env.ENABLE_WHATSAPP_NOTIFICATIONS !== 'true') return out;
    try {
      await connectDB();
      const state = await this.getAlertState();
      const next: AlertState = { ...state };

      // Token
      const token = assessToken(await WhatsAppService.checkToken(), now);
      tokenCache = { at: now.getTime(), value: token };
      if (tokenNeedsAlert(token)) {
        if (!state.tokenBreachSince) {
          next.tokenBreachSince = now.toISOString();
          out.tokenAlerted = await this.raiseAlert({
            kind: 'whatsapp_token_problem',
            entityId: `whatsapp-token:${next.tokenBreachSince}`,
            summary:
              token.state === 'invalid'
                ? 'The WhatsApp access token is invalid'
                : `The WhatsApp access token expires in ${token.daysLeft} day(s)`,
            reference: 'WhatsApp token',
            title:
              token.state === 'invalid'
                ? 'WhatsApp token invalid'
                : `WhatsApp token expires in ${token.daysLeft} day(s)`,
            details: { state: token.state, daysLeft: token.daysLeft },
          });
        }
      } else if (token.state === 'valid') {
        next.tokenBreachSince = null;
      }

      // Failure rate
      const counts = await this.sendCountsSince(
        new Date(now.getTime() - FAILURE_RATE_WINDOW_MINUTES * 60 * 1000)
      );
      if (isFailureRateBreach(counts)) {
        if (!state.failureBreachSince) {
          next.failureBreachSince = now.toISOString();
          const pct = Math.round((counts.failed / counts.attempted) * 100);
          out.failureAlerted = await this.raiseAlert({
            kind: 'whatsapp_failure_rate',
            entityId: `whatsapp-failures:${next.failureBreachSince}`,
            summary: `${counts.failed} of ${counts.attempted} WhatsApp sends failed in the last hour (${pct}%)`,
            reference: `${pct}% failing`,
            title: `WhatsApp sends failing: ${pct}% in the last hour`,
            details: { ...counts, windowMinutes: FAILURE_RATE_WINDOW_MINUTES },
          });
        }
      } else {
        next.failureBreachSince = null;
      }

      await this.saveAlertState(next);
    } catch (error) {
      console.error('[messaging-health] checks failed:', error);
    }
    return out;
  }

  static async sendCountsSince(since: Date): Promise<{
    attempted: number;
    failed: number;
  }> {
    const base = {
      channel: 'whatsapp',
      attemptedAt: { $gte: since },
      errorCode: { $nin: [...NOT_A_SEND_FAILURE] },
    };
    const [attempted, failed] = await Promise.all([
      NotificationLogModel.countDocuments(base as any),
      NotificationLogModel.countDocuments({ ...base, success: false } as any),
    ]);
    return { attempted, failed };
  }

  /** One Incident plus one admin alert. Returns true when it raised. Never throws. */
  private static async raiseAlert(input: {
    kind: IncidentEventKind;
    entityId: string;
    summary: string;
    reference: string;
    title: string;
    details?: Record<string, unknown>;
  }): Promise<boolean> {
    try {
      if (
        await IncidentEventService.dedupRecent({
          kind: input.kind,
          entityId: input.entityId,
          withinHours: 24,
        })
      ) {
        return false;
      }
      await IncidentEventService.recordIncident({
        kind: input.kind,
        entityId: input.entityId,
        summary: input.summary,
        errorDetails: input.details ?? null,
      });
      const alert = await StaffNotificationService.raise(
        'system',
        {
          refModel: 'System',
          refId: input.entityId,
          reference: input.reference,
        },
        input.title
      );
      if (alert) {
        await StaffNotificationService.sendAdminWhatsApp({
          label: 'System alert',
          reference: input.reference,
          path: 'incidents',
        });
      }
      return true;
    } catch (error) {
      console.error('[messaging-health] could not raise alert:', error);
      return false;
    }
  }

  private static async getAlertState(): Promise<AlertState> {
    const doc = await MessagingHealthStateModel.findOne({
      key: ALERT_STATE_KEY,
    }).lean<{ value?: AlertState } | null>();
    return doc?.value ?? {};
  }

  private static async saveAlertState(state: AlertState): Promise<void> {
    await MessagingHealthStateModel.findOneAndUpdate(
      { key: ALERT_STATE_KEY },
      { $set: { value: state } },
      { upsert: true }
    );
  }
}
