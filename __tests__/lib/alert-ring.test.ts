/**
 * @requirement REQ-143 - Alert sound rings until acknowledged
 * @srs REQ-DASH-009, REQ-SETTINGS-009
 */
import { describe, it, expect } from 'vitest';
import {
  newestAlert,
  ringState,
  type RingInput,
} from '@/lib/staff-alerts/alert-ring';

const T0 = Date.parse('2026-12-22T10:00:00Z');
const A = { id: 'a', createdAt: '2026-12-22T09:00:00Z' };
const B = { id: 'b', createdAt: '2026-12-22T09:30:00Z' };

function input(over: Partial<RingInput> = {}): RingInput {
  return {
    alerts: [A],
    firstSeen: new Map([['a', T0]]),
    silencedThroughCreatedAt: null,
    maxRingMinutes: 0,
    now: T0 + 1000,
    audio: 'allowed',
    ...over,
  };
}

describe('newestAlert', () => {
  it('returns null for no alerts', () => {
    expect(newestAlert([])).toBeNull();
  });
  it('picks the newest by createdAt, ties broken by id', () => {
    expect(newestAlert([A, B])?.id).toBe('b');
    expect(
      newestAlert([
        { id: 'x', createdAt: B.createdAt },
        { id: 'y', createdAt: B.createdAt },
      ])?.id
    ).toBe('y');
  });
});

describe('ringState', () => {
  it('is idle with no unacknowledged alerts', () => {
    expect(ringState(input({ alerts: [] }))).toBe('idle');
  });

  it('rings for an unacknowledged alert with audio allowed or unknown', () => {
    expect(ringState(input())).toBe('ringing');
    expect(ringState(input({ audio: 'unknown' }))).toBe('ringing');
  });

  it('is blocked when audio is blocked', () => {
    expect(ringState(input({ audio: 'blocked' }))).toBe('blocked');
  });

  describe('silence', () => {
    it('is silenced for the alert silenced and for older ones', () => {
      const t = Date.parse(B.createdAt);
      expect(
        ringState(input({ alerts: [A, B], silencedThroughCreatedAt: t }))
      ).toBe('silenced');
      // B acknowledged elsewhere: the older A stays silenced.
      expect(
        ringState(input({ alerts: [A], silencedThroughCreatedAt: t }))
      ).toBe('silenced');
    });

    it('rings again for an alert newer than the silence marker', () => {
      const t = Date.parse(A.createdAt);
      expect(
        ringState(
          input({
            alerts: [A, B],
            firstSeen: new Map([
              ['a', T0],
              ['b', T0],
            ]),
            silencedThroughCreatedAt: t,
          })
        )
      ).toBe('ringing');
    });

    it('silence wins over blocked audio', () => {
      expect(
        ringState(
          input({
            audio: 'blocked',
            silencedThroughCreatedAt: Date.parse(A.createdAt),
          })
        )
      ).toBe('silenced');
    });
  });

  describe('maximum ring time (boundary values)', () => {
    it('0 means ring until acknowledged, however long', () => {
      expect(
        ringState(input({ maxRingMinutes: 0, now: T0 + 10 * 60 * 60_000 }))
      ).toBe('ringing');
    });

    it('rings just before the limit and times out at it', () => {
      const max = 2;
      expect(
        ringState(input({ maxRingMinutes: max, now: T0 + max * 60_000 - 1 }))
      ).toBe('ringing');
      expect(
        ringState(input({ maxRingMinutes: max, now: T0 + max * 60_000 }))
      ).toBe('timed-out');
    });

    it('measures from when this tab first saw the newest alert, not the server time', () => {
      // createdAt is hours old, but the tab only just saw it: still ringing.
      expect(
        ringState(
          input({
            alerts: [{ id: 'a', createdAt: '2026-12-22T01:00:00Z' }],
            maxRingMinutes: 1,
            now: T0 + 5_000,
          })
        )
      ).toBe('ringing');
    });

    it('a newer alert starts a new episode', () => {
      const first = new Map([
        ['a', T0],
        ['b', T0 + 5 * 60_000],
      ]);
      expect(
        ringState(
          input({
            alerts: [A, B],
            firstSeen: first,
            maxRingMinutes: 2,
            now: T0 + 5 * 60_000 + 1000,
          })
        )
      ).toBe('ringing');
    });

    it('treats an alert with no first-seen time as starting now', () => {
      expect(
        ringState(input({ firstSeen: new Map(), maxRingMinutes: 1 }))
      ).toBe('ringing');
    });

    it('timed-out wins over blocked audio', () => {
      expect(
        ringState(
          input({ audio: 'blocked', maxRingMinutes: 1, now: T0 + 60_000 })
        )
      ).toBe('timed-out');
    });
  });
});
