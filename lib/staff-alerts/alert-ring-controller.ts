/**
 * @requirement REQ-143 - Alert sound rings until acknowledged
 * @srs REQ-DASH-009, REQ-SETTINGS-009
 *
 * Drives ONE audio element from the pure ring state. It is a plain class with
 * an injected audio element, clock and storage so it can be tested without a
 * browser; `hooks/use-alert-ring.ts` is the thin React wrapper.
 *
 * Repeats come from the audio element's `ended` event, never from setInterval
 * or setTimeout: a hidden tab throttles timers to as little as once a minute,
 * but a playing audio element is not throttled. The maximum ring time is
 * therefore checked at each `ended` (so a ring stops at the end of the clip in
 * progress) and whenever the alerts change.
 */
import {
  newestAlert,
  ringState,
  type AudioPermission,
  type RingAlert,
  type RingState,
} from '@/lib/staff-alerts/alert-ring';

/** The slice of HTMLAudioElement the controller uses. */
export interface AudioLike {
  paused: boolean;
  currentTime: number;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: 'ended', listener: () => void): void;
  removeEventListener(type: 'ended', listener: () => void): void;
}

/** Where the Silence marker is kept (sessionStorage in the browser). */
export interface SilenceStore {
  get(): number | null;
  set(value: number | null): void;
}

export interface RingSnapshot {
  state: RingState;
  audio: AudioPermission;
}

export interface AlertRingControllerOptions {
  audio: AudioLike;
  store?: SilenceStore;
  /** Client clock in ms. */
  now?: () => number;
  onChange?: (snapshot: RingSnapshot) => void;
}

export class AlertRingController {
  private readonly audio: AudioLike;
  private readonly store: SilenceStore | undefined;
  private readonly now: () => number;
  private readonly onChange: ((s: RingSnapshot) => void) | undefined;

  private alerts: readonly RingAlert[] = [];
  private maxRingMinutes = 0;
  private readonly firstSeen = new Map<string, number>();
  private silencedThroughCreatedAt: number | null;
  private permission: AudioPermission = 'unknown';
  private playPending = false;
  private disposed = false;
  private last: RingSnapshot | null = null;

  private readonly handleEnded = () => {
    this.apply(true);
  };

  constructor(options: AlertRingControllerOptions) {
    this.audio = options.audio;
    this.store = options.store;
    this.now = options.now ?? (() => Date.now());
    this.onChange = options.onChange;
    this.silencedThroughCreatedAt = this.store?.get() ?? null;
    this.audio.addEventListener('ended', this.handleEnded);
  }

  /** Feed the current unacknowledged alerts and the maximum ring time. */
  update(alerts: readonly RingAlert[], maxRingMinutes: number): void {
    if (this.disposed) return;
    const now = this.now();
    const ids = new Set(alerts.map((a) => a.id));
    // An alert already waiting when the page loads starts its episode now, so it rings.
    for (const a of alerts) {
      if (!this.firstSeen.has(a.id)) this.firstSeen.set(a.id, now);
    }
    for (const id of [...this.firstSeen.keys()]) {
      if (!ids.has(id)) this.firstSeen.delete(id);
    }
    this.alerts = alerts;
    this.maxRingMinutes = maxRingMinutes;
    this.apply(false);
  }

  /** Stop the sound for the newest alert and anything older; a newer one rings again. */
  silence(): void {
    const newest = newestAlert(this.alerts);
    if (newest === null) return;
    this.silencedThroughCreatedAt = Date.parse(newest.createdAt);
    this.store?.set(this.silencedThroughCreatedAt);
    this.apply(false);
  }

  /** Call from a user gesture: tries to start (or unlock) audio. */
  enable(): void {
    if (this.disposed) return;
    this.apply(false, true);
  }

  getSnapshot(): RingSnapshot {
    return { state: this.currentState(), audio: this.permission };
  }

  dispose(): void {
    this.disposed = true;
    this.audio.removeEventListener('ended', this.handleEnded);
    if (!this.audio.paused) this.audio.pause();
    this.audio.currentTime = 0;
  }

  private currentState(): RingState {
    return ringState({
      alerts: this.alerts,
      firstSeen: this.firstSeen,
      silencedThroughCreatedAt: this.silencedThroughCreatedAt,
      maxRingMinutes: this.maxRingMinutes,
      now: this.now(),
      audio: this.permission,
    });
  }

  /**
   * Bring the audio element in line with the state. `restart` is true on the
   * `ended` event (play the clip again); `gesture` is true when called from a
   * user gesture, which may retry audio the browser had blocked.
   */
  private apply(restart: boolean, gesture = false): void {
    if (this.disposed) return;
    // A user gesture is allowed to retry blocked audio: treat it as unknown again.
    if (gesture && this.permission === 'blocked') this.permission = 'unknown';
    const state = this.currentState();

    if (state === 'ringing') {
      if (restart) this.audio.currentTime = 0;
      if (this.audio.paused || restart) this.tryPlay();
    } else if (!this.audio.paused) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    this.emit();
  }

  private tryPlay(): void {
    if (this.playPending) return;
    this.playPending = true;
    let result: Promise<void>;
    try {
      result = this.audio.play();
    } catch {
      this.playPending = false;
      this.block();
      return;
    }
    Promise.resolve(result).then(
      () => {
        this.playPending = false;
        if (this.disposed) return;
        if (this.permission !== 'allowed') {
          this.permission = 'allowed';
          this.emit();
        }
        // The alerts may have been acknowledged while play() was starting.
        if (this.currentState() !== 'ringing' && !this.audio.paused) {
          this.audio.pause();
          this.audio.currentTime = 0;
        }
      },
      (error: unknown) => {
        this.playPending = false;
        if (this.disposed) return;
        const name = (error as { name?: string } | null)?.name;
        // Only a NotAllowedError means "the browser wants a user gesture first".
        if (name === 'NotAllowedError') this.block();
        else console.error('[AlertRing] audio failed to play:', error);
      }
    );
  }

  private block(): void {
    if (this.permission !== 'blocked') {
      this.permission = 'blocked';
      this.emit();
    }
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    if (
      this.last &&
      this.last.state === snapshot.state &&
      this.last.audio === snapshot.audio
    ) {
      return;
    }
    this.last = snapshot;
    this.onChange?.(snapshot);
  }
}
