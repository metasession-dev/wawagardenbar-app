---
title: 'Implementation plan — REQ-148'
requirement_id: 'REQ-148'
risk_class: 'MEDIUM'
change_type: 'feat'
authored_by: 'sdlc-implementer (agent), operator-directed'
authored_at: '2026-12-24'
---

# Implementation plan — REQ-148

All order processing moves to the Kitchen Display, item by item, with a new per-item **Completed** step. The Orders page stops processing orders. The customer gets one message, when the order is Completed. Issue #1246.

**Bundle:** co-tracked member of the declared bundle REQ-145 (#1235, core) + REQ-146 (#1236) + REQ-147 (#1237) + REQ-148 (#1246). The operator asked on 2026-12-24 that this ride along with release PR #1242. Bundle ceremony stays at MEDIUM.

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (sections 1, 4, 9), ISO 27001 A.8.25 (section 5), GDPR Art. 25 (section 6), EU AI Act Art. 11 (section 7).

## 0. Decisions and grounding

Operator decisions (2026-12-24 and 2026-12-25, recorded in issue #1246):

- D1. Staff process orders only on the Kitchen Display. The Orders page and the order detail page keep view, Cancel, refund, payment, reconciliation, edit and print, and lose every status-progress control.
- D2. An item moves Not started → Preparing → Ready → **Completed**. Each step is taken by selecting the items and pressing **Start selected**, **Ready selected** or **Complete selected**. "Select all" stays.
- D3. Only items in the same status can be selected together (UI and server).
- D4. The order is Completed only when its last item is Completed, and only then does it leave the Kitchen Display. Ready and Completed stay separate steps, each taken by staff.
- D5. One customer message, when the order is Completed. No message for Preparing, Ready, Out for delivery or any item step.
- D6. For delivery and pickup, an item is Completed once it has been handed to the customer. **Out for delivery** stays as an optional order-level button (delivery only, no message); **Delivered is dropped**.
- D7. (Agent, to confirm at sign-off.) The `confirmed` message (sent when payment confirms the order) is not a processing step and is left as it is. Only the preparing, ready, out-for-delivery and delivered messages stop, and a completed message starts.
- D8. (Agent.) The order-level Start Preparing, Mark Ready and Complete Order buttons leave the kitchen card too, as the issue says; the only order-level kitchen buttons left are Out for delivery (delivery) and a one-off Complete for an order left in the old `delivered` status (F8).

Facts from the code (checked 2026-12-24 on `develop` at 841439a4):

- F1. `lib/order-item-status.ts` holds the pure rules: item values `pending | preparing | ready`, `effectiveItemStatuses`, `itemActionError`, `statusesAfterAction`, `derivedOrderSteps` (pending/confirmed → preparing on the first start; preparing → ready when every item is ready), `carryOverKitchenStatus`.
- F2. `app/actions/kitchen/order-item-actions.ts` writes `items.<i>.kitchenStatus`, then applies the derived steps through `updateOrderStatusAction(orderId, step, 'Item processing')`.
- F3. `updateOrderStatusAction` (`app/actions/admin/order-management-actions.ts:320`) is the one place that owns history, inventory (`OrderService.completeOrder`), auto cash mark, audit log, the socket event, `notifyOrderStatus` and staff-alert clearing. It accepts any csr, manager, admin, super-admin or kitchen caller, and is called from `order-card.tsx:136`, `order-actions-sidebar.tsx:82`, `kitchen-order-card.tsx:127`, the item action, and `batchUpdateOrdersAction` (`order-batch-actions.tsx`).
- F4. `lib/order-status-transitions.ts`: delivery orders go ready → out-for-delivery → delivered → completed; every type allows ready → completed.
- F5. `services/order-status-notifier.ts` (`notifyOrderStatus`, `orderStatusPhrase`) sends for confirmed, preparing, ready, out-for-delivery and delivered, and has **no phrase for completed**, so a completed order sends nothing today. One call site, claimed atomically per status in `notifiedStatuses`.
- F6. The Kitchen Display page lists `pending,confirmed,preparing,ready` (`app/dashboard/kitchen-display/page.tsx:18`) and the grid filters the same four in `kitchen-order-grid.tsx:67`; `out-for-delivery` and `delivered` are not shown today.
- F7. A second, unused `updateOrderStatusAction` exists in `app/actions/order/order-actions.ts:24`, callable by any signed-in user (a `TODO` notes the missing role check). `PATCH /api/public/orders/[orderId]` (API-key integration route) also changes status through `OrderService.updateOrderStatus`.
- F8. Orders already in `delivered` before this release have no way forward once the Delivered/Complete buttons leave the Orders page.

## 1. Goal + acceptance criteria

- **Goal:** One place and one way to process an order: item by item on the Kitchen Display, in creation order, with one customer message at the end.

| AC   | Description (Given / When / Then)                                                                                                                                                                                                                                                                                              | SRS-ID                      | Technique                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- | ------------------------ |
| AC1  | **Given** an order in any active status, **When** staff open Dashboard > Orders or the order detail page, **Then** no Start, Ready, Complete, Out for delivery or Delivered control and no "Mark as ..." item is offered, and no batch status update; Cancel, details and print remain.                                        | REQ-ORDMGT-023 (new)        | decision table           |
| AC2  | **Given** a progress status (preparing, ready, out-for-delivery, delivered, completed), **When** it is requested through the client-callable status action, the batch action or the old order action, **Then** the server refuses and changes nothing; the Kitchen Display actions still work.                                 | REQ-ORDMGT-023 (new)        | state transition         |
| AC3  | **Given** an order with three items, **When** staff tick one and press Start selected, then Ready selected, then Complete selected, **Then** that item is Preparing, then Ready, then Completed, the other two stay Not started, and the order is Preparing.                                                                   | REQ-KITCHEN-012 (updated)   | state transition         |
| AC4  | **Given** items in different statuses, **When** one is ticked, **Then** items in another status cannot be ticked, and the server refuses a request that mixes statuses or skips a step.                                                                                                                                        | REQ-KITCHEN-012 (updated)   | decision table           |
| AC5  | **Given** the kitchen card, **When** it renders, **Then** it has no Start Preparing, Mark Ready or Complete Order button; Select all ticks every item that has the same status as the first item that is not Completed.                                                                                                        | REQ-KITCHEN-012 (updated)   | equivalence partitioning |
| AC6  | **Given** items taken to Completed one by one, **When** the last one is completed, **Then** the order is Ready once every item is Ready or Completed, and Completed when the last item is Completed, with one history entry per status, inventory deducted once, and the card leaves the display without a reload; not before. | REQ-KITCHEN-013 (new)       | state transition         |
| AC7  | **Given** a customer order taken through every step, **When** it is Completed, **Then** exactly one customer message is recorded for the processing steps (a completed message), and none for preparing, ready or out-for-delivery.                                                                                            | REQ-ORDER-007 (updated)     | decision table           |
| AC8  | **Given** a delivery order with every item Ready, **When** staff press Out for delivery on the kitchen card, **Then** the order is `out-for-delivery`, no message is sent, the items are unchanged and it still completes with its last item; no order offers Delivered.                                                       | REQ-ORDMGT-020 (updated)    | state transition         |
| AC9  | **Given** orders created at different times and in different statuses, **When** items are processed, **Then** the Kitchen Display keeps them oldest first and no card moves until the order is Completed; a new order appears last.                                                                                            | REQ-KITCHEN-001 (updated)   | risk-based               |
| AC10 | **Given** an order saved before this release (order-level preparing or ready, or delivered), **When** staff open it on the Kitchen Display, **Then** its items show the order's state and it can be finished item by item (a delivered order has a one-off Complete).                                                          | REQ-KITCHEN-013 (new)       | equivalence partitioning |
| AC11 | **Given** a sit-in order with a free-text table, **When** it is processed end to end, **Then** the table label shows on the Kitchen Display and Dashboard > Orders throughout.                                                                                                                                                 | REQ-KITCHEN-010 (unchanged) | risk-based               |

## 2. Scope

- **In scope:**
  - `lib/order-item-status.ts`: add `completed`; `ItemAction` gains `completed`; `itemActionError` enforces one status and no skipped step; `derivedOrderSteps` steps (preparing, ready, completed); `effectiveItemStatuses` lifts and completes; new `selectableIndices` helper; `carryOverKitchenStatus` carries `completed`.
  - `models/order-model.ts` and `interfaces/order.interface.ts`: `kitchenStatus` enum gains `completed`.
  - New `lib/kitchen-processing-context.ts` (AsyncLocalStorage): the server-side marker that a status change comes from a Kitchen Display action.
  - `app/actions/admin/order-management-actions.ts`: `updateOrderStatusAction` refuses progress statuses outside the marker; `batchUpdateOrdersAction` drops `updateStatus`.
  - `app/actions/kitchen/order-item-actions.ts`: target `completed`, mixed-status guard, runs the derived steps inside the marker, completes the order with the last item.
  - New `app/actions/kitchen/order-status-actions.ts`: `markOutForDeliveryAction`, `completeDeliveredOrderAction`.
  - `app/actions/order/order-actions.ts`: remove the unused, unguarded `updateOrderStatusAction`.
  - `lib/order-status-transitions.ts`: delivery `out-for-delivery → completed`; legacy `delivered → completed` kept.
  - `services/order-status-notifier.ts`: phrases only for `confirmed` and `completed`.
  - `components/features/kitchen/kitchen-order-card.tsx` and `kitchen-order-grid.tsx`, `app/dashboard/kitchen-display/page.tsx`: the new controls, selection rule, statuses shown.
  - `components/features/admin/order-card.tsx`, `order-actions-sidebar.tsx`, `order-batch-actions.tsx`, `order-queue.tsx`: remove progress controls.
  - Customer order tracking: a completed delivery order reads "Delivered".
  - `docs/SRS.md`, `docs/ADR/ADR-022-...`, `compliance/risk-register.md`.
- **Out of scope:** Cancel, refunds, payments, reconciliation, the order-edit flow, customer checkout, Settings > Order toggles, `PATCH /api/public/orders/[orderId]` (an API-key integration route, see R-117), tab screens.

### Surface inventory

| Surface                       | URL / file                                                       | Status                      |
| ----------------------------- | ---------------------------------------------------------------- | --------------------------- |
| Kitchen Display card + grid   | `/dashboard/kitchen-display`                                     | In scope                    |
| Orders page card, menu, batch | `/dashboard/orders`, `order-card.tsx`, `order-batch-actions.tsx` | In scope (controls removed) |
| Order detail sidebar          | `/dashboard/orders/[orderId]`, `order-actions-sidebar.tsx`       | In scope (controls removed) |
| Status actions                | `order-management-actions.ts`, `order-item-actions.ts`           | In scope                    |
| Customer messages             | `services/order-status-notifier.ts`                              | In scope                    |
| Customer tracking page        | `app/(customer)/orders/...`                                      | In scope (label only)       |
| Public order API              | `app/api/public/orders/[orderId]/route.ts`                       | Unchanged (R-117)           |

### SRS items proposed/touched

| AC        | SRS item                   | Status    | Notes                                                          |
| --------- | -------------------------- | --------- | -------------------------------------------------------------- |
| AC1, AC2  | REQ-ORDMGT-023 (new)       | added     | The Orders page does not process orders; the server refuses it |
| AC3–AC5   | REQ-KITCHEN-012 (existing) | updated   | Completed step, same-status selection, no order-level buttons  |
| AC6, AC10 | REQ-KITCHEN-013 (new)      | added     | The order completes with its last item; legacy orders          |
| AC7       | REQ-ORDER-007 (existing)   | updated   | One message, at completion                                     |
| AC8       | REQ-ORDMGT-020 (existing)  | updated   | Out for delivery kept, no message; Delivered dropped           |
| AC9       | REQ-KITCHEN-001 (existing) | updated   | Order stays in creation order until completed                  |
| AC11      | REQ-KITCHEN-010 (existing) | unchanged | Trace only                                                     |

IDs checked against `docs/SRS.md`: REQ-KITCHEN-001 to 012 and REQ-ORDMGT-001 to 022 exist, so the next free are REQ-KITCHEN-013 and REQ-ORDMGT-023.

`requirements-aligner` (Stage 1, 2026-12-24): every AC traces to an SRS item; no summary-table/heading drift found for the KITCHEN, ORDMGT or ORDER prefixes. SRS updated in this cycle in `docs/SRS.md`, drafted by the agent for the operator to confirm at sign-off.

## 3. Architecture decisions

- **ADR-022 — One server-side processing path for order status (Kitchen Display only).** Accepted at operator sign-off. `docs/ADR/ADR-022-kitchen-display-is-the-only-order-processing-path.md`. Decision: progress statuses can only be set from code running inside `runAsKitchenProcessing`, an `AsyncLocalStorage` marker set by the Kitchen Display server actions; the client-callable `updateOrderStatusAction` refuses them otherwise. A client-supplied "source" argument was rejected because a client can forge it.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2. Specs in `e2e/critical/`, tagged `[REQ-148][ACn]`:

- AC1: the Orders page and the order detail page offer no progress control for orders in pending, preparing and ready; Cancel and details remain.
- AC2: the status action refuses a progress status outside the Kitchen Display (checked through a server action call from the page).
- AC3–AC5: item steps, same-status selection, no order-level buttons, Select all.
- AC6, AC7: the order completes with its last item; exactly one customer message (`messages` rows or the notifier log) at completion.
- AC8: delivery order, Out for delivery, no message, completes with the last item.
- AC9: four seeded orders keep creation order while items are processed; a new order appears last.
- AC10: legacy preparing, ready and delivered orders can be finished.
- AC11: the table label shows through the flow.

**Regression sweep:** the specs listed in issue #1246 that press order-level buttons or process from the Orders page (`kitchen-item-processing.spec.ts` AC6 and AC8, `kitchen-item-processing-legacy.spec.ts`, `staff-alert-clear-on-process.spec.ts`, `staff-no-email-processing.spec.ts`, `admin-order-inventory-delta.orders-page.spec.ts`, `admin-order-inventory-delta.kitchen-display.spec.ts`, `tab-order-no-false-cash-mark-req108.spec.ts`, `whatsapp-order-tracking.spec.ts`, `kitchen-display-oldest-first.spec.ts`, `express-sit-in-pay-now.spec.ts`) are updated through `e2e-test-engineer`; none is deleted without operator confirmation.

## 5. Threat model + security considerations

| Threat                                                                        | Likelihood | Impact | Mitigation                                                                                                                          |
| ----------------------------------------------------------------------------- | ---------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| A client calls the status action directly to skip the item steps              | Medium     | Medium | The server refuses progress statuses outside `runAsKitchenProcessing`, a marker a client cannot set (ADR-022); unit-tested          |
| An order is completed before every item is done                               | Low        | Medium | Completion happens only from the item action when the last item completes, and the status rules require the order to be ready first |
| Mixed-status or step-skipping requests change items the staff did not mean to | Low        | Low    | The server checks one status and no skipped step; the whole request is refused, nothing is written                                  |
| Customers stop getting the progress messages they expect                      | Medium     | Medium | Operator decision D5; one clear message at completion; R-116                                                                        |
| A stuck order cannot be corrected from the Orders page                        | Medium     | Medium | Cancel stays; the Kitchen Display can finish any order, including legacy ones (F8); R-117                                           |
| The public API route or another path still changes status                     | Low        | Medium | Unchanged and out of scope; recorded as R-117 for the operator                                                                      |

**Secrets / credentials:** none. **Dependencies introduced:** none (`AsyncLocalStorage` is built into Node).

### Risk register entries

Entries in `compliance/risk-register.md` (the repository uses `R-NNN` ids):

- **R-116 — Customers no longer receive preparing, ready or out-for-delivery messages (REQ-148)** — Status: OPEN (draft, operator signs off).
- **R-117 — The Orders page can no longer correct or advance a stuck order (REQ-148)** — Status: OPEN (draft, operator signs off).
- **R-118 — Items or orders end in the wrong state through the new Completed step or the legacy path (REQ-148)** — Status: OPEN (draft, operator signs off).

## 6. Data protection (GDPR Art. 25)

N/A — no new personal data. The number of customer messages falls from up to five to one; recipients and content (order number, status phrase, tracking link) are as today. ROPA and DPIA: not affected.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A — this REQ does not introduce or change AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the REQ-148 commits.
- **Data implications of rollback:** items already marked `completed` carry a value older code does not know. Older code treats an unknown `kitchenStatus` as pending through `?? 'pending'` only when it is missing, so a rollback after use needs a one-off update of `items.kitchenStatus: 'completed'` to `'ready'` on open orders (script in the rollback note); closed orders are unaffected.
- **Notification path if rollback during a release:** operator, on the release PR.

## 9. Verification

- **Unit tests:** `__tests__/lib/order-item-status.test.ts` (completed step, same-status rule, derived steps, legacy lift, carry-over); `__tests__/actions/kitchen/order-item-actions.test.ts` (completed target, mixed refusal, completion with the last item); `__tests__/actions/kitchen/order-status-actions.test.ts` (Out for delivery, legacy complete); `__tests__/actions/order-status-processing-guard-req148.test.ts` (refusal outside the marker, batch, cancel unaffected); `__tests__/services/order-status-notifier.test.ts` (phrases); `__tests__/lib/order-status-transitions.test.ts` (delivery transitions); `__tests__/components/kitchen-order-card.test.ts` (controls and selection rule).
- **E2E coverage:** section 4.
- **Manual smoke after deploy:** create a dine-in and a delivery order, process every item on the Kitchen Display, and check the order leaves once and one message was sent.

## 10. Implementation rules (follow exactly)

1. **`lib/order-item-status.ts`.** `ItemKitchenStatus` adds `'completed'`; `ItemAction` is `'preparing' | 'ready' | 'completed'`. Required status for each target: preparing ← pending; ready ← preparing; completed ← ready. `itemActionError` also returns `'Select items that are all in the same status'` when the selected items' effective statuses differ (check before the per-target message) and keeps the existing messages. Order-mode effective statuses: `preparing` → preparing; `ready` and `out-for-delivery` → ready; `delivered` and `completed` → completed. Item mode: an order in `completed` or `delivered` shows every item completed; an order in `ready` or `out-for-delivery` raises pending/preparing items to ready and leaves completed ones. `derivedOrderSteps` returns steps from `['preparing', 'ready', 'completed']` in order: preparing when the first item starts; ready when every item is ready or completed (from preparing); completed when every item is completed (from ready or out-for-delivery). `selectableIndices(effective, ticked)` returns the indices that may be ticked: all not-completed items when none is ticked, otherwise only those sharing the ticked items' status. `selectAllIndices(effective)` returns the indices whose status equals the first not-completed item's status.
2. **Model and interface**: add `'completed'` to the `kitchenStatus` enum and type.
3. **`lib/kitchen-processing-context.ts`**: `export const kitchenProcessing = new AsyncLocalStorage<true>()`; `runAsKitchenProcessing(fn)`; `inKitchenProcessing()`.
4. **`updateOrderStatusAction`**: first lines after the session check: if `newStatus` is one of `preparing | ready | out-for-delivery | delivered | completed` and `!inKitchenProcessing()`, return `{ success: false, error: 'Orders are processed from the Kitchen Display' }`. `cancelled` is unaffected. `batchUpdateOrdersAction`: for `action === 'updateStatus'` return the same error (the Orders page batch toolbar has no such button after rule 9; this closes the action itself).
5. **Item action** (`order-item-actions.ts`): accept `target` `'completed'`; after the conditional write, call the derived steps inside `runAsKitchenProcessing(() => updateOrderStatusAction(...))`, including `completed`. Success message for completed: `${n} item(s) completed`. Return `data.status` and `itemStatuses` as today (statuses now include `completed`).
6. **`app/actions/kitchen/order-status-actions.ts`** (`'use server'`): `markOutForDeliveryAction(orderId)` (delivery order, status `ready`, every effective item ready or completed) and `completeDeliveredOrderAction(orderId)` (status `delivered` only); each checks the same roles as the item action, then calls `updateOrderStatusAction` inside `runAsKitchenProcessing`.
7. **`lib/order-status-transitions.ts`**: `DELIVERY['out-for-delivery'] = ['completed', 'cancelled']`; keep `delivered: ['completed']` for legacy orders.
8. **Notifier**: `orderStatusPhrase` returns a phrase only for `confirmed` and `completed`; `completed`: dine-in "completed. Thank you for dining with us", delivery "delivered. Enjoy your order", other "collected. Thank you". Update the unit tests.
9. **Orders page**: delete the progress buttons and menu items from `order-card.tsx` (about lines 300–340 and 420–500) and `order-actions-sidebar.tsx` (about 200–290), and any batch status control; keep the status badges.
10. **Kitchen card**: remove the three order-level buttons; add `Complete selected (n)` (`data-testid="kitchen-items-complete"`) beside the existing start and ready buttons; each button is enabled only when every ticked item has the status it acts on; unticked items in other statuses get `disabled` with a `title` explaining the rule; status badge text `Completed`; `Out for delivery` button (`data-testid="order-out-for-delivery"`) for delivery orders when every item is ready or completed and status is `ready`; a `Complete` button only for an order in the legacy `delivered` status.
11. **Grid and page**: active statuses are `pending,confirmed,preparing,ready,out-for-delivery,delivered`; sorting by `lib/kitchen-order-sort.ts` unchanged.
12. **Customer tracking page**: a completed delivery order reads "Delivered".
13. **Do not** change Cancel, refund, payment or reconciliation, the public API route, or the Settings toggles.

## 11. Sign-off

- **Plan reviewer (eng):** pending — operator
- **Plan reviewer (security / DPO):** N/A
- **Plan approved by operator:** pending
