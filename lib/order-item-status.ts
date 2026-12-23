/**
 * @requirement REQ-144 - Process individual items on the Kitchen Display
 * @srs REQ-KITCHEN-012
 *
 * Pure rules for per-item kitchen status. The order status stays the single
 * source of truth for the order; item status is derived from it on read, so
 * orders processed at order level (the Orders page, the order-level buttons,
 * every other status route) never need to touch items.
 */

export type ItemKitchenStatus = 'pending' | 'preparing' | 'ready';
export type ItemAction = 'preparing' | 'ready';

export interface KitchenItemLike {
  kitchenStatus?: ItemKitchenStatus | null;
}

const READY_ORDER_STATUSES = [
  'ready',
  'out-for-delivery',
  'delivered',
  'completed',
];

/** Item mode: at least one item carries its own kitchen status. */
export function isItemMode(items: readonly KitchenItemLike[]): boolean {
  return items.some((i) => Boolean(i.kitchenStatus));
}

/** The status every item takes when the order has never been processed per item. */
function orderModeStatus(orderStatus: string): ItemKitchenStatus {
  if (orderStatus === 'preparing') return 'preparing';
  if (READY_ORDER_STATUSES.includes(orderStatus)) return 'ready';
  return 'pending';
}

/**
 * One effective status per item.
 * - Order mode (no item has a status): every item follows the order status.
 * - Item mode: each item is its own status (default pending), lifted to ready
 *   once the order is ready or later, never lowered.
 * - A cancelled order is not shown on the Kitchen Display: explicit values are
 *   returned unchanged.
 */
export function effectiveItemStatuses(
  orderStatus: string,
  items: readonly KitchenItemLike[]
): ItemKitchenStatus[] {
  if (!isItemMode(items)) {
    if (orderStatus === 'cancelled') return items.map(() => 'pending');
    const status = orderModeStatus(orderStatus);
    return items.map(() => status);
  }
  const lift =
    orderStatus !== 'cancelled' && READY_ORDER_STATUSES.includes(orderStatus);
  return items.map((i) => (lift ? 'ready' : (i.kitchenStatus ?? 'pending')));
}

const ACTIONABLE_ORDER_STATUSES = ['pending', 'confirmed', 'preparing'];

/** Why an item action is not allowed, or null when it is. */
export function itemActionError(
  orderStatus: string,
  effective: readonly ItemKitchenStatus[],
  indices: readonly number[],
  target: ItemAction
): string | null {
  if (!ACTIONABLE_ORDER_STATUSES.includes(orderStatus)) {
    return 'Items can only be processed on a pending, confirmed or preparing order';
  }
  if (indices.length === 0) return 'Select at least one item';
  const required: ItemKitchenStatus =
    target === 'preparing' ? 'pending' : 'preparing';
  for (const i of indices) {
    if (!Number.isInteger(i) || i < 0 || i >= effective.length) {
      return 'An item no longer exists on this order';
    }
    if (effective[i] !== required) {
      return target === 'preparing'
        ? 'Only items that have not started can be started'
        : 'Only items that are preparing can be marked ready';
    }
  }
  return null;
}

/**
 * The status values to write for an item action: in order mode every item is
 * materialised first (rule 2), then the selected items take the target.
 */
export function statusesAfterAction(
  effective: readonly ItemKitchenStatus[],
  indices: readonly number[],
  target: ItemAction
): ItemKitchenStatus[] {
  const next = [...effective];
  for (const i of indices) next[i] = target;
  return next;
}

/**
 * The order status steps implied by the item statuses, in the order they must
 * be applied (each through `updateOrderStatusAction`). Empty when nothing
 * changes. The order moves forward only.
 */
export function derivedOrderSteps(
  orderStatus: string,
  effective: readonly ItemKitchenStatus[]
): Array<'preparing' | 'ready'> {
  if (effective.length === 0) return [];
  const steps: Array<'preparing' | 'ready'> = [];
  let status = orderStatus;
  if (
    (status === 'pending' || status === 'confirmed') &&
    effective.some((s) => s === 'preparing' || s === 'ready')
  ) {
    steps.push('preparing');
    status = 'preparing';
  }
  if (status === 'preparing' && effective.every((s) => s === 'ready')) {
    steps.push('ready');
  }
  return steps;
}

/**
 * Edit-order carry-over (rule 7): each new item takes the status of the first
 * unused old item with the same menu item and portion; no match is pending.
 * In order mode nothing is set (returns undefined for every item).
 */
export function carryOverKitchenStatus(
  oldItems: ReadonlyArray<
    KitchenItemLike & { menuItemId?: unknown; portionSize?: string | null }
  >,
  newItems: ReadonlyArray<{ menuItemId?: unknown; portionSize?: string | null }>
): Array<ItemKitchenStatus | undefined> {
  if (!isItemMode(oldItems)) return newItems.map(() => undefined);
  const used = new Set<number>();
  return newItems.map((n) => {
    const at = oldItems.findIndex(
      (o, idx) =>
        !used.has(idx) &&
        String(o.menuItemId) === String(n.menuItemId) &&
        (o.portionSize ?? 'full') === (n.portionSize ?? 'full')
    );
    if (at === -1) return 'pending';
    used.add(at);
    return oldItems[at].kitchenStatus ?? 'pending';
  });
}
