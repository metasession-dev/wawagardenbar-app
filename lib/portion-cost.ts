/**
 * @requirement REQ-139 AC13 — half/quarter portion cost is computed, not configured.
 *
 * A menu item's `costPerUnit` is the cost of one FULL portion. A half portion
 * costs half of that, a quarter a quarter. There is deliberately no setting
 * for this (operator decision on issue #990).
 *
 * `costBasis: 'portion'` on an order line marks a cost already scaled to the
 * line's portion (written by `enrichOrderItemsWithCosts` from REQ-139 on).
 * Lines without it were snapshotted before the fix and hold the FULL-portion
 * cost, so reports scale them at read time (no data rewrite).
 */

export type PortionSizeName = 'full' | 'half' | 'quarter';

export function portionFraction(size: string | undefined | null): number {
  if (size === 'half') return 0.5;
  if (size === 'quarter') return 0.25;
  return 1;
}

/** Full-portion cost scaled to the portion, rounded to 2 decimals (kobo). */
export function scaledPortionCost(
  fullPortionCost: number,
  size: string | undefined | null
): number {
  const cost = Number.isFinite(fullPortionCost) ? fullPortionCost : 0;
  return Math.round(cost * portionFraction(size) * 100) / 100;
}

/**
 * Cost per unit to report for one order line.
 * - a stored cost already scaled to the portion (`costBasis: 'portion'`) is used as is;
 * - a stored legacy cost is a full-portion cost, so it is scaled;
 * - with no stored cost the menu item's current full-portion cost is scaled.
 */
export function reportLineCostPerUnit(line: {
  costPerUnit?: number;
  costBasis?: string;
  portionSize?: string;
  menuCostPerUnit?: number;
}): number {
  if (line.costPerUnit) {
    return line.costBasis === 'portion'
      ? line.costPerUnit
      : scaledPortionCost(line.costPerUnit, line.portionSize);
  }
  return scaledPortionCost(line.menuCostPerUnit ?? 0, line.portionSize);
}
