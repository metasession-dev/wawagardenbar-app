---
adr_id: 'ADR-022'
status: 'Proposed'
date: '2026-12-24'
authored_by: 'agent (adr-author) — operator to edit and accept'
related_reqs: ['REQ-148']
supersedes: []
superseded_by: null
---

# ADR-022: The Kitchen Display is the only order-processing path

## Status

**Proposed** (DRAFT — operator to flip to _Accepted_ at plan sign-off)

## Context

Orders could be moved through preparing, ready, completed, out-for-delivery and delivered from the Kitchen Display (whole order or per item, ADR-020), from the Orders page card and menu, from the order detail sidebar, and from a batch toolbar. The operator wants one way: items processed by selection on the Kitchen Display, one customer message at the end (issue #1246, REQ-148, SRS REQ-ORDMGT-023, REQ-KITCHEN-012, REQ-KITCHEN-013). Removing buttons is not enough: `updateOrderStatusAction` is a client-callable server action open to csr, manager, admin, super-admin and kitchen, so the old paths would still work by a direct call.

## Decision

1. **A server-side marker, not a client argument.** `lib/kitchen-processing-context.ts` exports an `AsyncLocalStorage` marker and `runAsKitchenProcessing(fn)`. Only the Kitchen Display server actions (item action, Out for delivery, completing a legacy delivered order) call the status change inside it.
2. **`updateOrderStatusAction` refuses `preparing`, `ready`, `out-for-delivery`, `delivered` and `completed` outside the marker** with "Orders are processed from the Kitchen Display". `cancelled` is unaffected. `batchUpdateOrdersAction` refuses `updateStatus`.
3. **The status change stays the one owner** of history, inventory deduction, cash mark, audit log, socket event, customer message and alert clearing. The item action keeps calling it; nothing is duplicated.
4. **An order completes only through its last item.** `derivedOrderSteps` adds `completed` when every item is Completed. Ready and Completed stay separate, staff-driven steps.
5. **Item steps are one status at a time.** `completed` joins the item statuses; the server rejects a request that mixes statuses or skips a step, so the rule does not rest on the screen.
6. **One customer message,** at completion (`orderStatusPhrase` has phrases for `confirmed` and `completed` only).
7. **Legacy orders** (order-level `preparing`/`ready`, no item statuses, or `delivered`) keep working through the existing order-mode lift and a one-off Complete for `delivered`.

## Consequences

- **Good:** one auditable path; the Orders page cannot move an order even by a direct call; fewer customer messages; the same code serves every caller.
- **Bad:** the Orders page can no longer correct a stuck order (Cancel remains; the Kitchen Display can finish any active order); the public API route `PATCH /api/public/orders/[orderId]` and the unused `app/actions/order/order-actions.ts` are separate paths (the latter is removed; the former is an API-key integration route left unchanged and recorded in R-117).
- **Neutral / tradeoffs:** `AsyncLocalStorage` ties the rule to one server request, which is what is wanted; it adds one small module.

## Alternatives considered

- **A `source` argument on `updateOrderStatusAction`:** ruled out because a client can pass any argument to a server action, so it only moves the check to the screen.
- **Remove the buttons only:** ruled out for the same reason; a direct call would still work.
- **A role split (only `kitchen` may process):** ruled out because csr, manager and admin staff also work the Kitchen Display today (REQ-KITCHEN-012 roles).
- **Move the logic into a service called only by the kitchen actions:** a larger refactor of a 960-line action with many callers; revisit later.

## Cross-references

- Implementation plan: `compliance/plans/REQ-148/implementation-plan.md`
- SRS items: REQ-ORDMGT-023, REQ-KITCHEN-012, REQ-KITCHEN-013, REQ-ORDMGT-020, REQ-ORDER-007
- Risk register: R-116, R-117, R-118
- Builds on: ADR-020 (per-item kitchen status, derived order status)
