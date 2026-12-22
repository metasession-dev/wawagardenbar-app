/**
 * @requirement REQ-143 - Alert sound rings until acknowledged
 * @srs REQ-DASH-009
 *
 * The controller is tested with a fake audio element: the repo's Vitest setup
 * is node-only (no jsdom), and the real audio behaviour is covered by e2e and
 * the human UAT pack.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  AlertRingController,
  type AudioLike,
  type RingSnapshot,
  type SilenceStore,
} from '@/lib/staff-alerts/alert-ring-controller';

const A = { id: 'a', createdAt: '2026-12-22T09:00:00Z' };
const B = { id: 'b', createdAt: '2026-12-22T09:30:00Z' };

class FakeAudio implements AudioLike {
  paused = true;
  currentTime = 0;
  playCalls = 0;
  pauseCalls = 0;
  reject: { name: string } | null = null;
  private ended: Array<() => void> = [];
  play(): Promise<void> {
    this.playCalls += 1;
    if (this.reject) return Promise.reject(this.reject);
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
  }
  addEventListener(_t: 'ended', l: () => void): void {
    this.ended.push(l);
  }
  removeEventListener(_t: 'ended', l: () => void): void {
    this.ended = this.ended.filter((x) => x !== l);
  }
  listenerCount(): number {
    return this.ended.length;
  }
  /** The clip finished playing. */
  finish(): void {
    this.paused = true;
    for (const l of [...this.ended]) l();
  }
}

function setup(opts: { store?: SilenceStore; start?: number } = {}) {
  const audio = new FakeAudio();
  const clock = { t: opts.start ?? 1_000_000 };
  const changes: RingSnapshot[] = [];
  const c = new AlertRingController({
    audio,
    store: opts.store,
    now: () => clock.t,
    onChange: (s) => changes.push(s),
  });
  return { audio, clock, changes, c };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('AlertRingController', () => {
  it('starts ringing for an unacknowledged alert and reports it', async () => {
    const { audio, c, changes } = setup();
    c.update([A], 0);
    await flush();
    expect(audio.playCalls).toBe(1);
    expect(audio.paused).toBe(false);
    expect(c.getSnapshot()).toEqual({ state: 'ringing', audio: 'allowed' });
    expect(changes.at(-1)?.state).toBe('ringing');
  });

  it('repeats the clip from the ended event, with no timers', async () => {
    const { audio, c } = setup();
    c.update([A], 0);
    await flush();
    audio.finish();
    await flush();
    audio.finish();
    await flush();
    expect(audio.playCalls).toBe(3);
  });

  it('never plays a second sound for several alerts (one element, one play)', async () => {
    const { audio, c } = setup();
    c.update([A], 0);
    c.update([A, B], 0);
    c.update([A, B], 0);
    await flush();
    expect(audio.playCalls).toBe(1);
  });

  it('stops when the last alert is acknowledged and not before', async () => {
    const { audio, c } = setup();
    c.update([A, B], 0);
    await flush();
    c.update([A], 0);
    expect(audio.paused).toBe(false);
    c.update([], 0);
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(0);
    expect(c.getSnapshot().state).toBe('idle');
    // an ended event after the stop does not restart it
    audio.finish();
    await flush();
    expect(audio.paused).toBe(true);
  });

  it('rings for alerts already waiting at load (first update)', async () => {
    const { audio, c } = setup();
    c.update([A, B], 0);
    await flush();
    expect(audio.playCalls).toBe(1);
  });

  describe('autoplay blocked', () => {
    it('reports blocked on NotAllowedError and rings after enable()', async () => {
      const { audio, c } = setup();
      audio.reject = { name: 'NotAllowedError' };
      c.update([A], 0);
      await flush();
      expect(c.getSnapshot()).toEqual({ state: 'blocked', audio: 'blocked' });

      audio.reject = null; // the user has now interacted
      c.enable();
      await flush();
      expect(c.getSnapshot()).toEqual({ state: 'ringing', audio: 'allowed' });
      expect(audio.paused).toBe(false);
    });

    it('does not report blocked for other play errors', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { audio, c } = setup();
      audio.reject = { name: 'NotSupportedError' };
      c.update([A], 0);
      await flush();
      expect(c.getSnapshot().audio).not.toBe('blocked');
      expect(spy).toHaveBeenCalled();
      spy.mockRestore();
    });
  });

  describe('silence', () => {
    it('stops the sound, keeps the alerts, and a newer alert rings again', async () => {
      const store: SilenceStore & { v: number | null } = {
        v: null,
        get() {
          return this.v;
        },
        set(x) {
          this.v = x;
        },
      };
      const { audio, c } = setup({ store });
      c.update([A], 0);
      await flush();
      c.silence();
      expect(audio.paused).toBe(true);
      expect(c.getSnapshot().state).toBe('silenced');
      expect(store.v).toBe(Date.parse(A.createdAt));

      c.update([A, B], 0);
      await flush();
      expect(c.getSnapshot().state).toBe('ringing');
      expect(audio.paused).toBe(false);
    });

    it('a new controller on the same tab keeps the silence (reload)', () => {
      const store: SilenceStore = {
        get: () => Date.parse(A.createdAt),
        set() {},
      };
      const { c } = setup({ store });
      c.update([A], 0);
      expect(c.getSnapshot().state).toBe('silenced');
    });

    it('does nothing with no alerts', () => {
      const { c, audio } = setup();
      c.silence();
      expect(audio.pauseCalls).toBe(0);
    });
  });

  describe('maximum ring time', () => {
    it('stops at the end of the clip once the limit has passed', async () => {
      const { audio, clock, c } = setup();
      c.update([A], 1);
      await flush();
      expect(c.getSnapshot().state).toBe('ringing');
      clock.t += 61_000;
      audio.finish(); // the clip ends after the limit
      await flush();
      expect(c.getSnapshot().state).toBe('timed-out');
      expect(audio.paused).toBe(true);
      expect(audio.playCalls).toBe(1);
    });

    it('a newer alert after a time-out rings again', async () => {
      const { audio, clock, c } = setup();
      c.update([A], 1);
      await flush();
      clock.t += 61_000;
      audio.finish();
      await flush();
      c.update([A, B], 1);
      await flush();
      expect(c.getSnapshot().state).toBe('ringing');
      expect(audio.paused).toBe(false);
    });

    it('0 rings until acknowledged however long', async () => {
      const { audio, clock, c } = setup();
      c.update([A], 0);
      await flush();
      clock.t += 6 * 60 * 60_000;
      audio.finish();
      await flush();
      expect(c.getSnapshot().state).toBe('ringing');
    });
  });

  it('dispose pauses, resets and removes the ended listener', async () => {
    const { audio, c } = setup();
    c.update([A], 0);
    await flush();
    expect(audio.listenerCount()).toBe(1);
    c.dispose();
    expect(audio.paused).toBe(true);
    expect(audio.listenerCount()).toBe(0);
    c.update([A], 0); // ignored after dispose
    expect(audio.playCalls).toBe(1);
  });
});
