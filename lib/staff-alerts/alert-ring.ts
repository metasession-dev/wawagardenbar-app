/**
 * @requirement REQ-143 - Alert sound rings until acknowledged
 * @srs REQ-DASH-009, REQ-SETTINGS-009
 *
 * Pure ring state for the dashboard bell. No DOM, no timers: the hook
 * (`hooks/use-alert-ring.ts`) feeds it the unacknowledged alerts and applies the
 * result to one audio element. All times are client time (`Date.now()`), never
 * the server's `createdAt`, so clock skew cannot start, stop or extend a ring.
 * The one exception is `createdAt`, used only to order alerts and to remember
 * which ones a Silence press covered.
 */

export type RingState =
  | 'idle'
  | 'ringing'
  | 'silenced'
  | 'timed-out'
  | 'blocked';

export type AudioPermission = 'unknown' | 'allowed' | 'blocked';

export interface RingAlert {
  id: string;
  /** ISO timestamp from the server; used for ordering and for the silence marker only. */
  createdAt: string;
}

export interface RingInput {
  /** The unacknowledged alerts visible to this user. */
  alerts: readonly RingAlert[];
  /** Client time (ms) at which this tab first saw each alert id. */
  firstSeen: ReadonlyMap<string, number>;
  /**
   * `createdAt` (ms) of the newest alert when the user pressed Silence, or null.
   * Alerts created at or before it stay silenced; a newer one rings again.
   */
  silencedThroughCreatedAt: number | null;
  /** Whole minutes; 0 means ring until acknowledged. */
  maxRingMinutes: number;
  /** Client time (ms). */
  now: number;
  audio: AudioPermission;
}

/** The newest alert by `createdAt` (ties broken by id so the choice is stable). */
export function newestAlert(alerts: readonly RingAlert[]): RingAlert | null {
  let best: RingAlert | null = null;
  for (const a of alerts) {
    if (
      best === null ||
      Date.parse(a.createdAt) > Date.parse(best.createdAt) ||
      (Date.parse(a.createdAt) === Date.parse(best.createdAt) && a.id > best.id)
    ) {
      best = a;
    }
  }
  return best;
}

/**
 * The ring episode belongs to the newest unacknowledged alert and starts when
 * this tab first saw it. Returns, in order of precedence:
 *   idle      no unacknowledged alerts
 *   silenced  the user pressed Silence for this alert or a newer one
 *   timed-out the maximum ring time has passed since the episode started
 *   blocked   it would ring, but the browser has not allowed audio yet
 *   ringing   otherwise
 */
export function ringState(input: RingInput): RingState {
  const newest = newestAlert(input.alerts);
  if (newest === null) return 'idle';

  const newestMs = Date.parse(newest.createdAt);
  if (
    input.silencedThroughCreatedAt !== null &&
    newestMs <= input.silencedThroughCreatedAt
  ) {
    return 'silenced';
  }

  if (input.maxRingMinutes > 0) {
    const start = input.firstSeen.get(newest.id) ?? input.now;
    if (input.now - start >= input.maxRingMinutes * 60_000) return 'timed-out';
  }

  if (input.audio === 'blocked') return 'blocked';
  return 'ringing';
}
