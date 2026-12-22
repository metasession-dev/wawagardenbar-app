/**
 * @requirement REQ-143 - Maximum ring time, and the action line per alert type
 * @srs REQ-SETTINGS-009, REQ-DASH-004
 */
import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MAX_RING_MINUTES,
  MAX_RING_MINUTES_LIMIT,
  STAFF_ALERT_ACTIONS,
  STAFF_ALERT_LABELS,
  STAFF_ALERT_TYPES,
  mergeStaffAlertSoundSettings,
  parseMaxRingMinutes,
} from '@/lib/staff-alerts/staff-alert-rules';

describe('parseMaxRingMinutes (boundary values)', () => {
  it.each([0, 1, 5, 119, 120])('accepts %s', (v) => {
    expect(parseMaxRingMinutes(v)).toEqual({ ok: true, value: v });
  });
  it.each([-1, 121, 1.5, NaN, Infinity, '5', null, undefined, {}])(
    'rejects %s (never clamps)',
    (v) => {
      const r = parseMaxRingMinutes(v);
      expect(r.ok).toBe(false);
    }
  );
  it('states the limit in the message', () => {
    const r = parseMaxRingMinutes(121);
    expect(!r.ok && r.message).toContain(String(MAX_RING_MINUTES_LIMIT));
  });
});

describe('mergeStaffAlertSoundSettings', () => {
  it('defaults to ring until acknowledged', () => {
    expect(DEFAULT_MAX_RING_MINUTES).toBe(0);
    expect(mergeStaffAlertSoundSettings(undefined)).toEqual({
      maxRingMinutes: 0,
    });
    expect(mergeStaffAlertSoundSettings(null)).toEqual({ maxRingMinutes: 0 });
  });
  it('reads a valid stored value', () => {
    expect(mergeStaffAlertSoundSettings({ maxRingMinutes: 7 })).toEqual({
      maxRingMinutes: 7,
    });
  });
  it('falls back to the default for an invalid stored value', () => {
    expect(mergeStaffAlertSoundSettings({ maxRingMinutes: 999 })).toEqual({
      maxRingMinutes: 0,
    });
    expect(mergeStaffAlertSoundSettings({ maxRingMinutes: 'x' })).toEqual({
      maxRingMinutes: 0,
    });
    expect(mergeStaffAlertSoundSettings('x')).toEqual({ maxRingMinutes: 0 });
  });
});

describe('STAFF_ALERT_ACTIONS', () => {
  it('has an action line for every alert type', () => {
    for (const t of STAFF_ALERT_TYPES) {
      expect(STAFF_ALERT_ACTIONS[t]).toBeTruthy();
    }
  });
  it('words the order alert as an action', () => {
    expect(STAFF_ALERT_ACTIONS.order).toBe('Start preparing this paid order');
  });
  it('leaves the WhatsApp template label unchanged', () => {
    expect(STAFF_ALERT_LABELS.order).toBe('New order');
  });
});
