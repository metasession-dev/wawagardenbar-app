/**
 * @requirement REQ-131 — Messaging health rules (AC3, AC4)
 * @srs REQ-WA-021, REQ-WA-022
 *
 * Pure rules for the messaging-health page and its alerts: when a failure rate
 * is a breach, how a token check reads, and which template status events raise
 * an alert. No I/O, so each decision is unit-tested with plain data (ADR-016,
 * ADR-011). Thresholds are the ones the plan fixes (D5, D6).
 */

/** Failure rate that raises an alert: more than this share of sends in the window. */
export const FAILURE_RATE_THRESHOLD = 0.1;
/** Fewer sends than this in the window is too little to judge (1 of 2 is not 50%). */
export const FAILURE_RATE_MIN_SENDS = 10;
/** Look-back for the failure-rate check, in minutes. */
export const FAILURE_RATE_WINDOW_MINUTES = 60;
/** Days before expiry at which the token alert is raised. */
export const TOKEN_EXPIRY_WARNING_DAYS = 7;

export interface SendCounts {
  /** WhatsApp sends attempted in the window, excluding held and switched-off rows. */
  attempted: number;
  /** Of those, how many failed. */
  failed: number;
}

/** Is the failure rate a breach? Strictly more than 10% of at least 10 sends. */
export function isFailureRateBreach(counts: SendCounts): boolean {
  if (counts.attempted < FAILURE_RATE_MIN_SENDS) return false;
  return counts.failed / counts.attempted > FAILURE_RATE_THRESHOLD;
}

export type TokenState = 'valid' | 'expiring' | 'invalid' | 'unknown';

export interface TokenAssessment {
  state: TokenState;
  /** Whole days until expiry, when Meta told us; null when unknown or never. */
  daysLeft: number | null;
  /** True when the expiry date is known (needs `WHATSAPP_APP_ID`). */
  expiryKnown: boolean;
}

export interface TokenCheckInput {
  /** `null` when the check could not be made (network or Meta error). */
  isValid: boolean | null;
  /** Expiry as epoch seconds; 0 means it never expires; null when not known. */
  expiresAtEpochSec: number | null;
}

/** Read a token check result. Never exposes the token itself. */
export function assessToken(
  check: TokenCheckInput,
  now: Date = new Date()
): TokenAssessment {
  if (check.isValid === null) {
    return { state: 'unknown', daysLeft: null, expiryKnown: false };
  }
  if (check.isValid === false) {
    return { state: 'invalid', daysLeft: null, expiryKnown: false };
  }
  if (check.expiresAtEpochSec === null) {
    return { state: 'valid', daysLeft: null, expiryKnown: false };
  }
  if (check.expiresAtEpochSec === 0) {
    return { state: 'valid', daysLeft: null, expiryKnown: true };
  }
  const msLeft = check.expiresAtEpochSec * 1000 - now.getTime();
  const daysLeft = Math.floor(msLeft / (24 * 60 * 60 * 1000));
  return {
    state: daysLeft <= TOKEN_EXPIRY_WARNING_DAYS ? 'expiring' : 'valid',
    daysLeft,
    expiryKnown: true,
  };
}

/** Does a token assessment raise an alert? */
export function tokenNeedsAlert(a: TokenAssessment): boolean {
  return a.state === 'invalid' || a.state === 'expiring';
}

/** Template events that raise an alert (the issue: REJECTED or PAUSED). */
export function templateEventNeedsAlert(event: string | undefined): boolean {
  const e = String(event ?? '').toUpperCase();
  return e === 'REJECTED' || e === 'PAUSED';
}

/** Per-template tally for the health page. */
export interface TemplateStats {
  template: string;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
}

export interface StatusCount {
  template: string;
  status: string;
  count: number;
}

/**
 * Fold per-(template, status) counts into the page's rows. The log's statuses
 * only move forward (sent, delivered, read), so each figure is cumulative: a
 * message that was read also counts as delivered and sent. `queued` rows are
 * not counted as sent.
 */
export function foldStatusCounts(counts: StatusCount[]): TemplateStats[] {
  const byTemplate = new Map<string, TemplateStats>();
  for (const c of counts) {
    const row = byTemplate.get(c.template) ?? {
      template: c.template,
      sent: 0,
      delivered: 0,
      read: 0,
      failed: 0,
    };
    if (c.status === 'sent') row.sent += c.count;
    if (c.status === 'delivered') {
      row.sent += c.count;
      row.delivered += c.count;
    }
    if (c.status === 'read') {
      row.sent += c.count;
      row.delivered += c.count;
      row.read += c.count;
    }
    if (c.status === 'failed') row.failed += c.count;
    byTemplate.set(c.template, row);
  }
  return [...byTemplate.values()].sort((a, b) =>
    a.template.localeCompare(b.template)
  );
}
