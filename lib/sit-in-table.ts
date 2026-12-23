/**
 * @requirement REQ-146 — "Sit-in & Pay Now" needs a table (free text).
 *
 * The table is whatever staff type to find the customer: `12`, `A4`,
 * `Patio 3`, `Bar stool by window`. It is trimmed and capped; it is never
 * required to be a number.
 */

export const SIT_IN_TABLE_MAX = 40;

export type SitInTableResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

export function normaliseSitInTable(raw: unknown): SitInTableResult {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value.length === 0) {
    return { ok: false, error: 'Table is required for sit-in orders' };
  }
  if (value.length > SIT_IN_TABLE_MAX) {
    return {
      ok: false,
      error: `Table must be ${SIT_IN_TABLE_MAX} characters or fewer`,
    };
  }
  return { ok: true, value };
}
