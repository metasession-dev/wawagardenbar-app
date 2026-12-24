/**
 * @requirement REQ-144 - Process individual items on the Kitchen Display
 * @srs REQ-KITCHEN-012
 *
 * Pure rules for per-item kitchen status. The order status stays the single
 * source of truth for the order; item status is derived from it on read, so
 * orders processed at order level (the Orders page, the order-level buttons,
 * every other status route) never need to touch items.
 */

export type ItemKitchenStatus = 'pending' | 'preparing' | 'ready' | 'completed';
export type ItemAction = 'preparing' | 'ready' | 'completed';

export interface KitchenItemLike {
  kitchenStatus?: ItemKitchenStatus | null;
}

/** Order statuses at which every item is at least Ready. */
const READY_ORDER_STATUSES = ['ready', 'out-for-delivery'];
/** Order statuses at which every item is Completed (REQ-148). */
const DONE_ORDER_STATUSES = ['delivered', 'completed'];

/** Item mode: at least one item carries its own kitchen status. */
export function isItemMode(items: readonly KitchenItemLike[]): boolean {
  return items.some((i) => Boolean(i.kitchenStatus));
}

/** The status every item takes when the order has never been processed per item. */
function orderModeStatus(orderStatus: string): ItemKitchenStatus {
  if (orderStatus === 'preparing') return 'preparing';
  if (READY_ORDER_STATUSES.includes(orderStatus)) return 'ready';
  if (DONE_ORDER_STATUSES.includes(orderStatus)) return 'completed';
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
  if (DONE_ORDER_STATUSES.includes(orderStatus)) {
    return items.map(() => 'completed');
  }
  const lift =
    orderStatus !== 'cancelled' && READY_ORDER_STATUSES.includes(orderStatus);
  return items.map((i) => {
    const own = i.kitchenStatus ?? 'pending';
    if (!lift) return own;
    return own === 'completed' ? 'completed' : 'ready';
  });
}

const ACTIONABLE_ORDER_STATUSES = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'out-for-delivery',
];

/** The status an item must have for each action (no step may be skipped). */
const REQUIRED_STATUS: Record<ItemAction, ItemKitchenStatus> = {
  preparing: 'pending',
  ready: 'preparing',
  completed: 'ready',
};

const STEP_ERROR: Record<ItemAction, string> = {
  preparing: 'Only items that have not started can be started',
  ready: 'Only items that are preparing can be marked ready',
  completed: 'Only items that are ready can be completed',
};

/** Why an item action is not allowed, or null when it is. */
export function itemActionError(
  orderStatus: string,
  effective: readonly ItemKitchenStatus[],
  indices: readonly number[],
  target: ItemAction
): string | null {
  if (!ACTIONABLE_ORDER_STATUSES.includes(orderStatus)) {
    return 'Items can only be processed on an order that is still being worked';
  }
  if (indices.length === 0) return 'Select at least one item';
  for (const i of indices) {
    if (!Number.isInteger(i) || i < 0 || i >= effective.length) {
      return 'An item no longer exists on this order';
    }
  }
  // REQ-148: one status at a time, checked before the per-step message.
  if (new Set(indices.map((i) => effective[i])).size > 1) {
    return 'Select items that are all in the same status';
  }
  for (const i of indices) {
    if (effective[i] !== REQUIRED_STATUS[target]) return STEP_ERROR[target];
  }
  return null;
}

/**
 * The indices that may be ticked given what is already ticked (REQ-148): with
 * nothing ticked, every item that is not Completed; otherwise only items that
 * share the ticked items' status.
 */
export function selectableIndices(
  effective: readonly ItemKitchenStatus[],
  ticked: readonly number[]
): number[] {
  const all = effective.map((_, i) => i);
  if (ticked.length === 0)
    return all.filter((i) => effective[i] !== 'completed');
  const status = effective[ticked[0]];
  return all.filter((i) => effective[i] === status && status !== 'completed');
}

/** "Select all": every item with the status of the first item not Completed. */
export function selectAllIndices(
  effective: readonly ItemKitchenStatus[]
): number[] {
  const first = effective.find((s) => s !== 'completed');
  if (!first) return [];
  return effective.map((s, i) => (s === first ? i : -1)).filter((i) => i >= 0);
}

/** The action that moves items out of this status, or null for Completed. */
export function nextItemAction(status: ItemKitchenStatus): ItemAction | null {
  if (status === 'pending') return 'preparing';
  if (status === 'preparing') return 'ready';
  if (status === 'ready') return 'completed';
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
 * changes. The order moves forward only: preparing when the first item starts,
 * ready when every item is Ready or Completed, completed when every item is
 * Completed (REQ-148).
 */
export function derivedOrderSteps(
  orderStatus: string,
  effective: readonly ItemKitchenStatus[]
): Array<'preparing' | 'ready' | 'completed'> {
  if (effective.length === 0) return [];
  const steps: Array<'preparing' | 'ready' | 'completed'> = [];
  let status = orderStatus;
  if (
    (status === 'pending' || status === 'confirmed') &&
    effective.some((s) => s !== 'pending')
  ) {
    steps.push('preparing');
    status = 'preparing';
  }
  if (
    status === 'preparing' &&
    effective.every((s) => s === 'ready' || s === 'completed')
  ) {
    steps.push('ready');
    status = 'ready';
  }
  if (
    (status === 'ready' || status === 'out-for-delivery') &&
    effective.every((s) => s === 'completed')
  ) {
    steps.push('completed');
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
