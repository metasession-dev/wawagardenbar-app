---
adr_id: 'ADR-020'
status: 'Proposed'
date: '2026-12-22'
authored_by: 'agent (adr-author) — operator to edit and accept'
related_reqs: ['REQ-144']
supersedes: []
superseded_by: null
---

# ADR-020: Per-item kitchen status, with the order status derived from it

## Status

**Proposed** (DRAFT — operator to flip to _Accepted_ at plan approval).

## Context

Kitchen staff must process individual items on an order (REQ-144, issue #1215, SRS REQ-KITCHEN-012), while the orders page and everything that reads `Order.status` (the transition table, status history, customer WhatsApp messages claimed once per status, completion and inventory deduction, the staff alert clearing of ADR-019) must keep working unchanged. Order items have no status and no id (`_id: false`); they are identified by array index, as in ADR-017. The orders page cannot change, and `updateOrderStatusAction` owns every order-level side effect.

## Decision

1. **A new optional field `kitchenStatus` (`pending | preparing | ready`) on each order item, with no schema default.** A default would make Mongoose fill the field on read and hide the "no status of its own" state of existing orders.
2. **Effective status is derived on read** (`lib/order-item-status.ts`), in two modes. _Order mode_ (no item has `kitchenStatus`): every item takes the order's state. _Item mode_ (at least one does): each item is its own value (missing means `pending`), lifted to `ready` when the order is `ready` or later, never lowered. This keeps the orders page unchanged, because a whole-order action needs no write to items, and keeps items from ever being behind the order.
3. **The first item action materialises the state of every item** in the same write, so items not started stay "Not started" although the order is `preparing`.
4. **The order status changes only through `updateOrderStatusAction`.** After the item write, the derived target (`preparing` once any item starts, `ready` once all are ready) is applied by calling that action, once per step. History, audit, the socket event, the customer message and the alert clearing therefore happen once per order-level change, never per item. Completion stays order-level because it triggers inventory deduction.
5. **Writes are conditional.** The item action writes with a filter on the order status read, the item count and each sent item's `menuItemId`, and rejects the whole request when nothing matched ("This order changed, refresh and try again"). Item indices are validated in range.
6. **Edits keep progress.** The edit-order action, which rebuilds `items`, carries `kitchenStatus` to kept items (same menu item and portion) and leaves new items without one.
7. **Real-time events always carry the order status**, because the grid sets the order's status from the event and would otherwise blank it.

## Consequences

- **Good:** no change to the orders page, the transition table or any existing side effect; legacy orders work with no migration; rollback leaves an ignored optional field.
- **Bad:** one more place that must carry the field (the Kitchen Display loader maps item fields explicitly, and the edit-order flow rebuilds items); two-mode derivation is a rule contributors must understand; items are addressed by index, so every item write needs the stale-view guard.
- **Neutral / tradeoffs:** per-item state is not shown to customers; item-level completion and cancellation are out of scope.

## Alternatives considered

- **Alternative 1: split an order into one order per item or batch.** Ruled out: it breaks totals, payments, numbering, the orders page and the customer view.
- **Alternative 2: write the order status directly from the item action.** Ruled out: it would duplicate or skip the transition table, history, audit, customer message and alert clearing that live in `updateOrderStatusAction`.
- **Alternative 3: write every item's status when the order status changes.** Ruled out: it needs edits in `updateOrderStatusAction`, the batch action and every other status route, and the orders page would be changed.
- **Alternative 4: a schema default of `pending`.** Ruled out: it hides legacy orders in the data (decision 1).

## Cross-references

- Implementation plan: `compliance/plans/REQ-144/implementation-plan.md`
- SRS items: REQ-KITCHEN-012, REQ-ORDMGT-003, REQ-DASH-010 (via REQ-143)
- Risk register: entries opened by `risk-register-keeper` for REQ-144
- Related ADRs: ADR-017 (item identity by index; item-level state), ADR-019 (alert clearing)
- Supersedes / superseded-by: none
