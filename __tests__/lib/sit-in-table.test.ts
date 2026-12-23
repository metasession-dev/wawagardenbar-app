/**
 * @requirement REQ-146 — Sit-in & Pay Now needs a free-text table.
 */
import { describe, expect, it } from 'vitest';
import { SIT_IN_TABLE_MAX, normaliseSitInTable } from '@/lib/sit-in-table';

describe('normaliseSitInTable — REQ-146', () => {
  it.each(['12', 'A4', 'Patio 3', 'Bar stool by window'])(
    '[REQ-146][AC5] accepts %s as entered',
    (raw) => {
      expect(normaliseSitInTable(raw)).toEqual({ ok: true, value: raw });
    }
  );

  it('[REQ-146][AC5] trims surrounding spaces', () => {
    expect(normaliseSitInTable('  Patio 3 ')).toEqual({
      ok: true,
      value: 'Patio 3',
    });
  });

  it.each(['', '   ', undefined, null, 12, {}])(
    '[REQ-146][AC4] rejects a blank or non-text table (%s)',
    (raw) => {
      expect(normaliseSitInTable(raw)).toEqual({
        ok: false,
        error: 'Table is required for sit-in orders',
      });
    }
  );

  it('[REQ-146][AC4] allows exactly the maximum and rejects one more', () => {
    expect(normaliseSitInTable('x'.repeat(SIT_IN_TABLE_MAX)).ok).toBe(true);
    const over = normaliseSitInTable('x'.repeat(SIT_IN_TABLE_MAX + 1));
    expect(over.ok).toBe(false);
  });

  it('counts the length after trimming', () => {
    expect(normaliseSitInTable(` ${'x'.repeat(SIT_IN_TABLE_MAX)} `).ok).toBe(
      true
    );
  });
});
