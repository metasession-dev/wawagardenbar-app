/**
 * @requirement REQ-139 AC3–AC6 — item-level partial-payment allocation (ADR-017).
 *
 * Pure helpers (no DB). Money is handled in integer kobo so item amounts sum
 * EXACTLY to the bill — no kobo is lost or invented when a service fee, tax or
 * discount is spread across lines.
 */

export interface LineRef {
  orderId: string;
  lineIndex: number;
}

export const lineKey = (ref: LineRef): string =>
  `${ref.orderId}:${ref.lineIndex}`;

export const toKobo = (naira: number): number => Math.round(naira * 100);
export const fromKobo = (kobo: number): number => kobo / 100;

/**
 * Spread `billKobo` over lines in proportion to their `subtotalsKobo`
 * (largest-remainder), so the result sums exactly to `billKobo`.
 * The bill is the order/tab total EXCLUDING tip: subtotal + serviceFee + tax
 * (+ deliveryFee) − discount. A service fee exists only when one was applied;
 * with none, the lines simply carry the discounted price.
 */
export function allocateBillToLines(
  subtotalsKobo: number[],
  billKobo: number
): number[] {
  const weights = subtotalsKobo.map((w) => Math.max(0, Math.round(w)));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const bill = Math.max(0, Math.round(billKobo));
  if (weights.length === 0) return [];
  if (totalWeight === 0) {
    // Nothing to weight by: spread evenly, remainder to the first lines.
    const base = Math.floor(bill / weights.length);
    let rest = bill - base * weights.length;
    return weights.map(() => base + (rest-- > 0 ? 1 : 0));
  }
  const exact = weights.map((w) => (bill * w) / totalWeight);
  const floors = exact.map(Math.floor);
  let remainder = bill - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floors[i] += 1;
    remainder -= 1;
  }
  return floors;
}

export interface AllocLine {
  key: string;
  amountKobo: number;
  paid: boolean;
}

export type SelectionError =
  | 'NO_ITEMS'
  | 'UNKNOWN_ITEM'
  | 'DUPLICATE_ITEM'
  | 'ALREADY_PAID'
  | 'AMOUNT_MISMATCH';

export type SelectionResult =
  | { ok: true; expectedKobo: number; settlesAll: boolean }
  | {
      ok: false;
      code: SelectionError;
      message: string;
      expectedKobo?: number;
    };

const naira = (kobo: number) =>
  `₦${fromKobo(kobo).toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/**
 * Validate a partial payment's item selection and amount against the stored
 * lines. The server calls this; the client total is display only.
 */
export function validatePartialSelection(input: {
  lines: AllocLine[];
  selected: string[];
  amountNaira: number;
}): SelectionResult {
  const { lines, selected, amountNaira } = input;
  if (selected.length === 0) {
    return {
      ok: false,
      code: 'NO_ITEMS',
      message:
        'Partial payment selected: tick every menu item this payment is for.',
    };
  }
  const byKey = new Map(lines.map((l) => [l.key, l]));
  const seen = new Set<string>();
  let expectedKobo = 0;
  for (const key of selected) {
    if (seen.has(key)) {
      return {
        ok: false,
        code: 'DUPLICATE_ITEM',
        message: 'An item was selected more than once.',
      };
    }
    seen.add(key);
    const line = byKey.get(key);
    if (!line) {
      return {
        ok: false,
        code: 'UNKNOWN_ITEM',
        message: 'A selected item is not on this order or tab.',
      };
    }
    if (line.paid) {
      return {
        ok: false,
        code: 'ALREADY_PAID',
        message: 'A selected item is already paid and cannot be paid again.',
      };
    }
    expectedKobo += line.amountKobo;
  }
  if (toKobo(amountNaira) !== expectedKobo) {
    return {
      ok: false,
      code: 'AMOUNT_MISMATCH',
      message: `Payment amount must equal the selected items: expected ${naira(expectedKobo)}.`,
      expectedKobo,
    };
  }
  const unpaid = lines.filter((l) => !l.paid);
  const settlesAll = unpaid.every((l) => seen.has(l.key));
  return { ok: true, expectedKobo, settlesAll };
}

export interface PayableLine {
  key: string;
  orderId: string;
  orderNumber?: string;
  lineIndex: number;
  name: string;
  quantity: number;
  portionSize?: string;
  amountKobo: number;
  paid: boolean;
}

/**
 * Build the payable lines of a tab or order. `billKobo` is the bill excluding
 * tip; it is spread over every line (paid ones included) so a line's amount
 * never changes after an earlier partial payment.
 */
export function buildPayableLines(
  orders: Array<{
    id: string;
    orderNumber?: string;
    items: Array<{
      name: string;
      quantity: number;
      subtotal: number;
      portionSize?: string;
      paidAt?: Date | string | null;
    }>;
  }>,
  billKobo: number
): PayableLine[] {
  const flat = orders.flatMap((o) =>
    o.items.map((it, lineIndex) => ({ o, it, lineIndex }))
  );
  const amounts = allocateBillToLines(
    flat.map(({ it }) => toKobo(it.subtotal)),
    billKobo
  );
  return flat.map(({ o, it, lineIndex }, i) => ({
    key: lineKey({ orderId: o.id, lineIndex }),
    orderId: o.id,
    orderNumber: o.orderNumber,
    lineIndex,
    name: it.name,
    quantity: it.quantity,
    portionSize: it.portionSize,
    amountKobo: amounts[i],
    paid: Boolean(it.paidAt),
  }));
}
