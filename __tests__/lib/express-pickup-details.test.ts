/**
 * @requirement REQ-135 - Express Create Order saves the Pickup time (#1072)
 */
import { describe, it, expect } from 'vitest';
import { buildExpressPickupDetails } from '@/lib/express-pickup-details';

describe('[REQ-135][AC1] buildExpressPickupDetails', () => {
  it('stores the chosen time as preferredPickupTime (a Date), the key the order model requires', () => {
    const r = buildExpressPickupDetails('2026-12-02T18:30');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(Object.keys(r.details)).toEqual(['preferredPickupTime']);
      expect(r.details.preferredPickupTime).toBeInstanceOf(Date);
      expect(r.details.preferredPickupTime.getTime()).toBe(
        new Date('2026-12-02T18:30').getTime()
      );
    }
  });
});

describe('[REQ-135][AC2] buildExpressPickupDetails rejects a bad time', () => {
  it.each([undefined, '', '   ', 'tomorrow evening', '2026-13-45T99:00'])(
    'rejects %j',
    (value) => {
      const r = buildExpressPickupDetails(value as string | undefined);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/pickup time/i);
    }
  );
});
