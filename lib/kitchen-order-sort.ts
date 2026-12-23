/**
 * @requirement REQ-145 — Kitchen Display lists orders oldest first (FIFO).
 *
 * Pure helpers so the ordering can be unit tested without React. Orders are
 * ordered by age only (status never groups them); equal times fall back to the
 * order id so cards do not swap places between refreshes.
 */

export interface KitchenSortable {
  _id: string;
  createdAt: string | Date;
}

function timeOf(value: string | Date): number {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}

/** Oldest first; an unreadable `createdAt` sorts last; ties break on `_id`. */
export function compareKitchenOrders(
  a: KitchenSortable,
  b: KitchenSortable
): number {
  const ta = timeOf(a.createdAt);
  const tb = timeOf(b.createdAt);
  const aBad = Number.isNaN(ta);
  const bBad = Number.isNaN(tb);
  if (aBad !== bBad) return aBad ? 1 : -1;
  if (!aBad && ta !== tb) return ta - tb;
  return String(a._id).localeCompare(String(b._id));
}

/** A new array, oldest order first. Never mutates its input. */
export function sortKitchenOrders<T extends KitchenSortable>(
  orders: readonly T[]
): T[] {
  return [...orders].sort(compareKitchenOrders);
}
