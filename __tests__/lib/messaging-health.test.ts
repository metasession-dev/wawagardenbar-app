/**
 * @requirement REQ-WA-021, REQ-WA-022 (REQ-131 AC3, AC4) — messaging health rules
 */
import { describe, expect, it } from 'vitest';
import {
  assessToken,
  foldStatusCounts,
  isFailureRateBreach,
  templateEventNeedsAlert,
  tokenNeedsAlert,
} from '@/lib/messaging-health';

const NOW = new Date('2026-12-01T10:00:00Z');
const inDays = (d: number) =>
  Math.floor((NOW.getTime() + d * 86_400_000) / 1000);

describe('[AC4] isFailureRateBreach', () => {
  it('is a breach above 10% of at least 10 sends', () => {
    expect(isFailureRateBreach({ attempted: 20, failed: 3 })).toBe(true);
    expect(isFailureRateBreach({ attempted: 10, failed: 2 })).toBe(true);
  });
  it('is not a breach at exactly 10%', () => {
    expect(isFailureRateBreach({ attempted: 20, failed: 2 })).toBe(false);
  });
  it('ignores too few sends (1 of 5)', () => {
    expect(isFailureRateBreach({ attempted: 5, failed: 1 })).toBe(false);
    expect(isFailureRateBreach({ attempted: 9, failed: 9 })).toBe(false);
  });
  it('handles no sends', () => {
    expect(isFailureRateBreach({ attempted: 0, failed: 0 })).toBe(false);
  });
});

describe('[AC4] assessToken', () => {
  it('alerts when the token expires in 6 days and is quiet at 8', () => {
    const six = assessToken(
      { isValid: true, expiresAtEpochSec: inDays(6) },
      NOW
    );
    expect(six).toMatchObject({ state: 'expiring', expiryKnown: true });
    expect(tokenNeedsAlert(six)).toBe(true);
    const eight = assessToken(
      { isValid: true, expiresAtEpochSec: inDays(8) },
      NOW
    );
    expect(eight.state).toBe('valid');
    expect(tokenNeedsAlert(eight)).toBe(false);
  });
  it('alerts at exactly 7 days', () => {
    expect(
      assessToken({ isValid: true, expiresAtEpochSec: inDays(7) }, NOW).state
    ).toBe('expiring');
  });
  it('treats expiry 0 as never expiring', () => {
    const a = assessToken({ isValid: true, expiresAtEpochSec: 0 }, NOW);
    expect(a).toEqual({ state: 'valid', daysLeft: null, expiryKnown: true });
  });
  it('alerts on an invalid token', () => {
    const a = assessToken({ isValid: false, expiresAtEpochSec: null }, NOW);
    expect(a.state).toBe('invalid');
    expect(tokenNeedsAlert(a)).toBe(true);
  });
  it('reads valid with unknown expiry without alerting', () => {
    const a = assessToken({ isValid: true, expiresAtEpochSec: null }, NOW);
    expect(a).toEqual({ state: 'valid', daysLeft: null, expiryKnown: false });
    expect(tokenNeedsAlert(a)).toBe(false);
  });
  it('does not alert when Meta could not be reached', () => {
    const a = assessToken({ isValid: null, expiresAtEpochSec: null }, NOW);
    expect(a.state).toBe('unknown');
    expect(tokenNeedsAlert(a)).toBe(false);
  });
});

describe('[AC4] templateEventNeedsAlert', () => {
  it('alerts on REJECTED and PAUSED only', () => {
    expect(templateEventNeedsAlert('REJECTED')).toBe(true);
    expect(templateEventNeedsAlert('paused')).toBe(true);
    expect(templateEventNeedsAlert('APPROVED')).toBe(false);
    expect(templateEventNeedsAlert('PENDING')).toBe(false);
    expect(templateEventNeedsAlert(undefined)).toBe(false);
  });
});

describe('[AC3] foldStatusCounts', () => {
  it('makes delivered and read cumulative and sorts by template', () => {
    const rows = foldStatusCounts([
      { template: 'receipt', status: 'sent', count: 2 },
      { template: 'receipt', status: 'delivered', count: 3 },
      { template: 'receipt', status: 'read', count: 4 },
      { template: 'receipt', status: 'failed', count: 1 },
      { template: 'booking_received', status: 'queued', count: 5 },
      { template: 'booking_received', status: 'failed', count: 2 },
    ]);
    expect(rows.map((r) => r.template)).toEqual([
      'booking_received',
      'receipt',
    ]);
    expect(rows[1]).toEqual({
      template: 'receipt',
      sent: 9,
      delivered: 7,
      read: 4,
      failed: 1,
    });
    expect(rows[0]).toMatchObject({ sent: 0, failed: 2 });
  });
});
