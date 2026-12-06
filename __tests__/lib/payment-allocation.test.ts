/**
 * @requirement REQ-139 AC3, AC4, AC5 — item amounts sum exactly to the bill;
 * selection and amount are validated against the stored lines.
 */
import { describe, it, expect } from 'vitest';
import {
  allocateBillToLines,
  validatePartialSelection,
  lineKey,
  toKobo,
} from '@/lib/payment-allocation';

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('allocateBillToLines', () => {
  it('returns the lines unchanged when bill equals subtotal (no fee, no discount)', () => {
    expect(allocateBillToLines([50000, 30000], 80000)).toEqual([50000, 30000]);
  });

  it('spreads a service fee proportionally and sums exactly', () => {
    const out = allocateBillToLines([100000, 100000, 100000], 330000);
    expect(out).toEqual([110000, 110000, 110000]);
    expect(sum(out)).toBe(330000);
  });

  it('never loses or invents a kobo on awkward splits', () => {
    for (const bill of [1, 2, 99999, 100001, 333333]) {
      const out = allocateBillToLines([33333, 33333, 33334], bill);
      expect(sum(out)).toBe(bill);
      out.forEach((v) => expect(Number.isInteger(v)).toBe(true));
    }
  });

  it('applies a discount (bill below subtotal) proportionally', () => {
    const out = allocateBillToLines([60000, 40000], 90000);
    expect(out).toEqual([54000, 36000]);
  });

  it('handles empty and zero-weight inputs', () => {
    expect(allocateBillToLines([], 100)).toEqual([]);
    expect(sum(allocateBillToLines([0, 0, 0], 100))).toBe(100);
  });
});

describe('validatePartialSelection', () => {
  const a = lineKey({ orderId: 'o1', lineIndex: 0 });
  const b = lineKey({ orderId: 'o1', lineIndex: 1 });
  const c = lineKey({ orderId: 'o2', lineIndex: 0 });
  const lines = [
    { key: a, amountKobo: 50000, paid: false },
    { key: b, amountKobo: 30000, paid: true },
    { key: c, amountKobo: 20000, paid: false },
  ];

  it('rejects an empty selection with the specific message', () => {
    const r = validatePartialSelection({
      lines,
      selected: [],
      amountNaira: 500,
    });
    expect(r).toMatchObject({ ok: false, code: 'NO_ITEMS' });
    expect(!r.ok && r.message).toMatch(/tick every menu item/);
  });

  it('rejects an already-paid item', () => {
    expect(
      validatePartialSelection({ lines, selected: [b], amountNaira: 300 })
    ).toMatchObject({ ok: false, code: 'ALREADY_PAID' });
  });

  it('rejects unknown and duplicate items', () => {
    expect(
      validatePartialSelection({ lines, selected: ['x:9'], amountNaira: 1 })
    ).toMatchObject({ ok: false, code: 'UNKNOWN_ITEM' });
    expect(
      validatePartialSelection({ lines, selected: [a, a], amountNaira: 1000 })
    ).toMatchObject({ ok: false, code: 'DUPLICATE_ITEM' });
  });

  it('rejects an amount that differs from the selected items and shows the expected total', () => {
    const r = validatePartialSelection({
      lines,
      selected: [a],
      amountNaira: 400,
    });
    expect(r).toMatchObject({
      ok: false,
      code: 'AMOUNT_MISMATCH',
      expectedKobo: 50000,
    });
    expect(!r.ok && r.message).toContain('500');
  });

  it('accepts a matching amount and reports a partial payment', () => {
    expect(
      validatePartialSelection({ lines, selected: [a], amountNaira: 500 })
    ).toEqual({ ok: true, expectedKobo: 50000, settlesAll: false });
  });

  it('reports settlesAll when every still-unpaid line is selected', () => {
    expect(
      validatePartialSelection({ lines, selected: [a, c], amountNaira: 700 })
    ).toEqual({ ok: true, expectedKobo: 70000, settlesAll: true });
  });

  it('compares in kobo so float noise does not reject a valid amount', () => {
    const l = [{ key: 'k', amountKobo: toKobo(0.1 + 0.2), paid: false }];
    expect(
      validatePartialSelection({ lines: l, selected: ['k'], amountNaira: 0.3 })
    ).toMatchObject({ ok: true });
  });
});
