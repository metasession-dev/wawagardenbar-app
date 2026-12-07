/**
 * @requirement REQ-139 — which business day a partial-payment row counts on.
 */
import { describe, it, expect } from 'vitest';
import {
  CLOSING_ROW_NOTE,
  partialPaymentBusinessLabel,
} from '@/lib/partial-payment-day';

const TAB_DAY = new Date('2026-10-30T23:00:00Z'); // 31 Oct (WAT midnight)

describe('REQ-139 partialPaymentBusinessLabel', () => {
  it('prefers the stamped business date, whatever the cutoff is now', () => {
    const row = {
      businessDate: new Date('2026-10-29T23:00:00Z'), // 30 Oct
      paidAt: new Date('2026-10-31T17:00:00Z'),
    };
    expect(partialPaymentBusinessLabel(row, TAB_DAY, '00:00')).toBe(
      '2026-10-30'
    );
  });

  it("puts a legacy closing row on the tab's (closing) business date", () => {
    const row = {
      note: CLOSING_ROW_NOTE,
      paidAt: new Date('2026-11-01T14:59:00Z'),
    };
    expect(partialPaymentBusinessLabel(row, TAB_DAY, '15:00')).toBe(
      '2026-10-31'
    );
  });

  it('runs an unstamped row through the current cutoff', () => {
    const row = { paidAt: new Date('2026-10-31T09:04:00Z') }; // 10:04 WAT
    expect(partialPaymentBusinessLabel(row, TAB_DAY, '15:00')).toBe(
      '2026-10-30'
    );
    expect(partialPaymentBusinessLabel(row, TAB_DAY, '04:00')).toBe(
      '2026-10-31'
    );
  });

  it("falls back to the tab's date when the row has no time", () => {
    expect(partialPaymentBusinessLabel({}, TAB_DAY, '15:00')).toBe(
      '2026-10-31'
    );
    expect(partialPaymentBusinessLabel({}, null, '15:00')).toBeNull();
  });
});
