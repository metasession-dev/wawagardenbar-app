---
title: 'Implementation plan — REQ-144'
requirement_id: 'REQ-144'
risk_class: 'MEDIUM'
change_type: 'feat'
authored_by: 'sdlc-implementer (agent), operator-directed'
authored_at: '2026-12-22'
---

# Implementation plan — REQ-144

Process individual menu items on Kitchen Display orders. Issue #1215.

**Bundle:** co-tracked member of the declared bundle REQ-143 (#1216, core) + REQ-144. Implemented after REQ-143, whose acknowledge-on-process hook in `updateOrderStatusAction` this REQ relies on (AC9).

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (sections 1, 4, 9), ISO 27001 A.8.25 (section 5), GDPR Art. 25 (section 6), EU AI Act Art. 11 (section 7).

## 0. Decisions and grounding

Operator decisions (2026-12-22):

- D1. On the Kitchen Display, staff select individual items on an order and process only those.
- D2. The orders page (`/dashboard/orders`) also processes orders and must not change.

Facts from the code (checked 2026-12-22 on `develop` at 000d6431):

- F1. Order items have no status. `IOrderItem` (`interfaces/order.interface.ts`) and `orderItemSchema` (`models/order-model.ts`) have no workflow field. The schema is `{ _id: false }`, so **items have no id and are identified by array index**, as REQ-139's partial payments do.
- F2. Order status moves forward only, through one table (`lib/order-status-transitions.ts`): `pending|confirmed → preparing → ready → completed`, `cancelled` from any non-final state, plus delivery steps after `ready`. `canTransition` is shared by the server and the buttons.
- F3. `updateOrderStatusAction` (`app/actions/admin/order-management-actions.ts`) owns everything that happens on an order-level status change:
  - role check (csr, kitchen, manager, admin, super-admin) and `canTransition`;
  - `preparationStartedAt` and `statusHistory`;
  - completion through `OrderService.completeOrder` (inventory deduction) and the auto-cash mark;
  - the audit log, the `order-updated` socket event, the customer WhatsApp message (`notifyOrderStatus`, claimed once per status) and `revalidatePath`;
  - after REQ-143, the staff-alert acknowledge.

  This REQ must change order-level status only by calling it.

- F4. `KitchenOrderCard` (`components/features/kitchen/kitchen-order-card.tsx`) shows items read-only, keyed by index. Its buttons call `updateOrderStatusAction` for the whole order: Start Preparing (pending/confirmed), Mark Ready (preparing), Complete (ready).
- F5. `/dashboard/kitchen-display/page.tsx` loads orders through `getOrdersAction`. Its serialiser maps item fields **explicitly** (`menuItemId, name, price, quantity, portionSize, subtotal, customizations`), so a new item field is dropped unless it is added there. The page then passes the orders through `toKitchenOrder` (`lib/serving-label.ts`), which spreads the order and keeps item fields.
- F6. `KitchenOrderGrid` handles `order-updated` with `newStatus = data.status ?? data.updates?.status`, then `updateOrder(id, { status: newStatus })` and `router.refresh()`. **An event without `status` would set the order's status to `undefined` in the store** until the refresh lands. Every event this REQ emits must carry the order's current status.
- F7. `updateOrderItemsAction` / edit order (`app/actions/admin/order-edit-actions.ts`) allows editing any order that is not `cancelled` or `completed`, and rebuilds the array (`order.items = newItems`). Without care, a new item field is lost on edit.
- F8. Mongoose applies schema `default`s to missing paths when it hydrates a document. A default on the new field would turn every existing item into `pending` on hydrated reads and hide the "no status of its own" state. **The new field must have no default.**

## 1. Goal + acceptance criteria

- **Goal:** Kitchen staff can select individual items on an order in the Kitchen Display and move only those items forward. The order's own status follows the items, and the orders page is unchanged.

| AC   | Description (Given / When / Then)                                                                                                                                                                                                                                                                                                              | SRS item                    | Technique                |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------ |
| AC1  | **Given** an order with two or more items on `/dashboard/kitchen-display`, **When** staff tick items, **Then** each ticked item is highlighted and the item buttons show how many items they apply to ("Start selected (2)"); items that cannot take the action are not selectable.                                                            | REQ-KITCHEN-012 (new)       | equivalence partitioning |
| AC2  | **Given** a `pending` or `confirmed` order with items selected, **When** staff press Start selected, **Then** only the selected items show "Preparing", the others show "Not started", and the order becomes `preparing` (status history, audit log, customer message and staff-alert acknowledge happen once, as for the order-level button). | REQ-KITCHEN-012 (new)       | state transition         |
| AC3  | **Given** a `preparing` order with some items preparing, **When** staff select preparing items and press Ready selected, **Then** those items show "Ready"; the order stays `preparing` while any item is not ready and becomes `ready` when the last item is ready. Ready selected is not offered for items that have not started.            | REQ-KITCHEN-012 (new)       | state transition         |
| AC4  | **Given** per-item progress on an order, **When** the page is reloaded or a second Kitchen Display is open, **Then** both show the same item statuses (persisted; the second display updates on the socket event).                                                                                                                             | REQ-KITCHEN-012 (new)       | risk-based               |
| AC5  | **Given** an order with no per-item progress, **When** staff use the existing order-level buttons (Start Preparing, Mark Ready, Complete), **Then** the order moves exactly as today, and every item shows the order's state.                                                                                                                  | REQ-KITCHEN-001 (unchanged) | risk-based               |
| AC6  | **Given** an order with per-item progress, **When** staff use the order-level Mark Ready (or Complete when ready), **Then** the whole order moves as today and every item shows "Ready".                                                                                                                                                       | REQ-KITCHEN-012 (new)       | decision table           |
| AC7  | **Given** an order created before this change, **When** it shows on the Kitchen Display, **Then** it renders, and it can be processed per item or as a whole.                                                                                                                                                                                  | REQ-KITCHEN-012 (new)       | error guessing           |
| AC8  | **Given** staff process a whole order on `/dashboard/orders`, **When** its status changes, **Then** the orders page behaves exactly as before and the Kitchen Display shows every item at least at the order's state (ready or later means every item is ready).                                                                               | REQ-ORDMGT-001 (unchanged)  | risk-based               |
| AC9  | **Given** an order with an open staff alert, **When** staff start its first item, **Then** the order becomes `preparing` and the alert is acknowledged (REQ-143 hook).                                                                                                                                                                         | REQ-DASH-010 (new, REQ-143) | state transition         |
| AC10 | **Given** an order whose items were changed by someone else (edited, or advanced on another display), **When** staff submit an item action based on the old view, **Then** the action is rejected with "This order changed, refresh and try again" and nothing is written.                                                                     | REQ-KITCHEN-012 (new)       | error guessing           |
| AC11 | **Given** an order with per-item progress, **When** staff edit its items through the existing edit order flow, **Then** items kept unchanged keep their kitchen state and newly added items show "Not started".                                                                                                                                | REQ-ORDMGT-003 (changed)    | equivalence partitioning |

## 2. Scope

- **In scope:**
  - `interfaces/order.interface.ts`: `kitchenStatus?: KitchenItemStatus` on `IOrderItem`, and `export type KitchenItemStatus = 'pending' | 'preparing' | 'ready'`.
  - `models/order-model.ts`: `kitchenStatus: { type: String, enum: ['pending', 'preparing', 'ready'] }` in `orderItemSchema`, with **no default** (F8).
  - New `lib/order-item-status.ts`: pure functions `effectiveItemStatuses`, `derivedOrderStatus`, `canApplyItemAction` (rules in section 10).
  - New `app/actions/kitchen/order-item-actions.ts`: `updateOrderItemsKitchenStatusAction`.
  - `components/features/kitchen/kitchen-order-card.tsx`: selection, per-item status badges, Select all, item action buttons. The existing order-level buttons are kept unchanged.
  - `app/actions/admin/order-management-actions.ts`: **only** the item mapping in `getOrdersAction`'s serialiser gains `kitchenStatus: item.kitchenStatus` (F5; see the bundle note).
  - `app/actions/admin/order-edit-actions.ts`: carry `kitchenStatus` over to rebuilt items (rule 7 in section 10).
- **Out of scope:**
  - The orders page UI and buttons, `updateOrderStatusAction` and `batchUpdateOrdersAction` (unchanged; REQ-143 owns those functions).
  - `kitchen-order-grid.tsx` (REQ-143 removes its sound; its existing `router.refresh()` already reloads items).
  - Item-level completion or cancellation (completion stays order-level because of inventory deduction, `OrderService.completeOrder`).
  - Customer-facing per-item status (customer tracking stays order-level).
  - Delivery steps after `ready`.

### Surface inventory

| Surface                           | URL / file                                             | Status                                                               |
| --------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------- |
| Kitchen Display order card        | `/dashboard/kitchen-display`, `kitchen-order-card.tsx` | In scope                                                             |
| Kitchen Display grid              | `kitchen-order-grid.tsx`                               | Already works (refreshes on `order-updated`); edited only by REQ-143 |
| Edit order dialog                 | `edit-order-dialog.tsx` → `order-edit-actions.ts`      | In scope (server carry-over only; the dialog is unchanged)           |
| Orders page                       | `/dashboard/orders`, `order-card.tsx`                  | Already works; unchanged                                             |
| Customer order tracking           | `components/features/orders/order-status.tsx`          | Already works; unchanged (order-level)                               |
| Customer WhatsApp status messages | `services/order-status-notifier.ts`                    | Already works; reached only through `updateOrderStatusAction`        |

### SRS items proposed/touched

| AC                      | SRS item                             | Status    | Notes                                                    |
| ----------------------- | ------------------------------------ | --------- | -------------------------------------------------------- |
| AC1–AC4, AC6, AC7, AC10 | REQ-KITCHEN-012 (new)                | added     | Per-item processing on the Kitchen Display               |
| AC5                     | REQ-KITCHEN-001 (existing)           | unchanged | Trace only                                               |
| AC8                     | REQ-ORDMGT-001 (existing)            | unchanged | Trace only                                               |
| AC9                     | REQ-DASH-010 (new, added by REQ-143) | trace     | Cross-REQ trace                                          |
| AC11                    | REQ-ORDMGT-003 (existing)            | updated   | Editing items keeps the kitchen state of unchanged items |

SRS updated in this cycle (`docs/SRS.md`, drafted by the agent for operator review at the Stage 3 sign-off). IDs checked against `docs/SRS.md`: REQ-KITCHEN-001 to 011 exist, so the next free ID is REQ-KITCHEN-012. Customer messaging (REQ-ORDER-007) is not traced as changed, because this REQ does not alter it.

## 3. Architecture decisions

- **ADR-020 — Per-item kitchen status, with the order status derived from it** — Proposed by `adr-author`. Draft at `docs/ADR/ADR-020-per-item-kitchen-status-with-derived-order-status.md`. Operator flips status to _Accepted_ at plan approval.

## 4. E2E test coverage

**Required E2E scope:** the numbered scenario list in issue #1215 ("E2E test scope (must be implemented and run as part of UAT)") is the minimum `e2e-test-engineer` must implement for REQ-144. Each scenario is tagged `[REQ-144][ACn]` and runs on the feature PR and again against the UAT environment (`uat.mode: auto`) before UAT approval. The "manual real-browser" steps go into the human UAT pack.

Delegated to `e2e-test-engineer` in Phase 2. Expected scenarios:

- A two-item order: start one item, check the order is `preparing` and the other item is "Not started"; ready that item, check the order stays `preparing`; start and ready the second, check the order is `ready`.
- A legacy order, seeded without `kitchenStatus`.
- The order-level Mark Ready on a partially progressed order.
- The orders page processing the same order unchanged.
- A stale action rejected after an edit.

**Regression sweep:** these specs click the order-level buttons by the text "Start Preparing" or "Mark Ready" (search on 2026-12-22): `e2e/admin-order-inventory-delta.kitchen-display.spec.ts`, `e2e/admin-order-inventory-delta.orders-page.spec.ts`, `e2e/critical/admin-order-inventory-delta.sale-point.spec.ts`, `e2e/critical/admin-order-inventory-delta.over-sell.spec.ts`, `e2e/critical/whatsapp-order-tracking.spec.ts`, `e2e/critical/whatsapp-notification-settings.spec.ts`, `e2e/critical/staff-multi-role.spec.ts`, `e2e/critical/tab-order-no-false-cash-mark-req108.spec.ts`, `e2e/invariants/inventory-deduction-checkout.spec.ts`. Playwright's `getByRole('button', { name })` matches a substring and ignores case by default, so a label such as "Start preparing (2)" would make those lookups match two buttons and fail in strict mode. The item buttons therefore use labels that do not contain the order-level text, "Start selected (n)" and "Ready selected (n)", plus the test ids in rule 8. Every spec above is rerun in the regression sweep.

## 5. Threat model + security considerations

| Threat                                        | Likelihood | Impact | Mitigation                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------- | ---------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An unauthorised role changes item state       | Low        | Medium | The action uses the same session and role check as `updateOrderStatusAction` (csr, kitchen, manager, admin, super-admin)                                                                                                                                                                                         |
| A wrong or stale index changes the wrong item | Medium     | Medium | The client sends `{ index, menuItemId }` per item. The server checks that the index is in range and that `items[index].menuItemId` matches, and the write is conditional on the item count, each sent item's `menuItemId` and the order status read, so any change in between makes it fail with nothing written |
| Two displays act at once                      | Medium     | Low    | The conditional write above; the order-level change goes through `canTransition`, so a duplicate transition is rejected, not repeated                                                                                                                                                                            |
| Order and item states disagree                | Medium     | Medium | The derivation is one pure, tested function. Order-level changes only through `updateOrderStatusAction`. Ready or later on the order lifts every item to ready on read                                                                                                                                           |
| Customer message spam                         | Low        | Medium | Only order-level transitions notify, and the notifier claims each status once per order                                                                                                                                                                                                                          |
| An item action breaks completion or inventory | Low        | High   | Item actions never set `completed` and never call `completeOrder`                                                                                                                                                                                                                                                |

**Secrets / credentials:** none. **Dependencies introduced:** none.

### Risk register entries

Entries in `compliance/risk-register.md` (the repository uses `R-NNN` ids):

- **R-109 — Item states and the order status disagree** — Status: OPEN. Opened by `risk-register-keeper` (residual low × medium, draft). Operator edits the canonical row and signs off the residual rating before plan approval.
- **R-110 — A stale or wrong item index changes the wrong item** — Status: OPEN. Opened by `risk-register-keeper` (residual low × medium, draft). Operator edits the canonical row and signs off the residual rating before plan approval.
- **R-111 — A customer receives repeated or premature order status messages from item processing** — Status: OPEN. Opened by `risk-register-keeper` (residual low × medium, draft). Operator edits the canonical row and signs off the residual rating before plan approval.

## 6. Data protection (GDPR Art. 25)

N/A — no personal data. The new optional field holds a kitchen workflow state. ROPA and DPIA: not affected.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A — this REQ does not introduce or change AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the REQ-144 commit.
- **Data implications of rollback:** items keep an optional `kitchenStatus` that older code ignores and drops on the next edit. No migration.
- **Notification path if rollback during a release:** operator, immediately, on the release PR.

## 9. Verification

- **Unit tests (new):**
  - `__tests__/lib/order-item-status.test.ts`: the full truth tables in section 10.
  - `__tests__/actions/order-item-actions.test.ts`:
    - roles;
    - index out of range;
    - `menuItemId` mismatch;
    - stale count;
    - an order not in `pending`, `confirmed` or `preparing`;
    - forward-only rules;
    - materialisation on the first item action;
    - `updateOrderStatusAction` called with `preparing` and then `ready` only when derived, and not called otherwise;
    - the socket event always carries `status`.
  - `__tests__/components/kitchen-order-card.test.tsx`: selection, enabled and disabled buttons, badges.
  - An edit-carry-over test for `order-edit-actions.ts`.
- **Existing tests to rerun:** the kitchen and order-management unit suites, unchanged.
- **E2E coverage:** see section 4.
- **Manual smoke after deploy:** a two-item order processed per item; a whole-order process on the orders page.
- **Monitoring / alerting:** none new.

## 10. Implementation rules (follow exactly)

1. **Effective item status** (`effectiveItemStatuses(orderStatus, items)`, one value per item):
   - **Order mode** (no item has `kitchenStatus`): every item takes the order mapping: `pending`/`confirmed` → `pending`; `preparing` → `preparing`; `ready`/`out-for-delivery`/`delivered`/`completed` → `ready`.
   - **Item mode** (at least one item has `kitchenStatus`): each item is `kitchenStatus ?? 'pending'`, then lifted to `ready` if the order status is `ready`, `out-for-delivery`, `delivered` or `completed`. It is never lowered.
   - A `cancelled` order is not shown on the Kitchen Display; the function returns the explicit values unchanged.

   Why two modes: in order mode the whole order was started from the order-level button, so all items are preparing. In item mode, an item that was never started must stay "Not started" even though the order is `preparing`.

2. **Materialise on the first item action.** When the action runs on an order in order mode, first set `kitchenStatus` on **every** item to its order-mode effective value, then apply the action to the selected items, in the same write. From then on the order is in item mode.
3. **Allowed item actions** (`canApplyItemAction`):
   - `preparing` only for items whose effective status is `pending`;
   - `ready` only for items whose effective status is `preparing`;
   - only on orders whose status is `pending`, `confirmed` or `preparing`;
   - at least one item.

   Any invalid item rejects the whole request and nothing is written.

4. **Derived order status** (`derivedOrderStatus(orderStatus, effective)`), after the item write:
   - every item `ready` and the order `preparing` → `ready`;
   - any item `preparing` or `ready` and the order `pending`/`confirmed` → `preparing`;
   - otherwise no change.

   If the order is `pending`/`confirmed` and every item is now `ready`, which cannot happen because ready needs preparing first, still step through `preparing` then `ready`. Call `updateOrderStatusAction(orderId, target, 'Item processing')` once per step and stop if a step fails.

5. **Action signature:** `updateOrderItemsKitchenStatusAction(orderId: string, items: Array<{ index: number; menuItemId: string }>, target: 'preparing' | 'ready', expectedItemCount: number)`. The order of operations:
   1. session and role check;
   2. validate the input (integers, no duplicate index, `target` in the enum);
   3. load the order;
   4. check rule 3;
   5. conditional write: `OrderModel.updateOne` with filter `{ _id, status: <loaded status>, items: { $size: expectedItemCount }, 'items.<i>.menuItemId': <id> for each sent item }` and `$set` of `items.<i>.kitchenStatus` for every item (rule 2) or for the selected items;
   6. if `matchedCount === 0`, return `{ success: false, error: 'This order changed, refresh and try again' }`;
   7. emit `emitOrderUpdatedEvent(orderId, { status: <current order status>, itemStatuses: <effective array> }, 'item_status_update', <actor>)`. It must include `status` (F6);
   8. apply rule 4;
   9. audit log `order.items.kitchen_status` with the indices and the target;
   10. `revalidatePath('/dashboard/kitchen-display')`;
   11. return the new effective statuses.
6. **Serialiser:** add `kitchenStatus: item.kitchenStatus` to the item mapping in `getOrdersAction`. Nothing else in `order-management-actions.ts` changes in this REQ.
7. **Edit carry-over** (`order-edit-actions.ts`): before `order.items = newItems`, if the old order is in item mode, give each new item the `kitchenStatus` of the first unused old item with the same `menuItemId` and `portionSize` (each old item used at most once). Items with no match get `pending`. If the old order is in order mode, set nothing.
8. **Card UI:**
   - A checkbox per item row, `data-testid="kitchen-item-select-<index>"`, with a status badge reading "Not started", "Preparing" or "Ready".
   - "Select all" selects every item that can take the next action.
   - Item buttons: "Start selected (n)" (`data-testid="kitchen-items-start"`) and "Ready selected (n)" (`data-testid="kitchen-items-ready"`), enabled per rule 3.
   - A ready item's checkbox is disabled.
   - Clear the selection after a successful action and after any `orders` prop change.
   - Show the error toast on failure.
   - The existing order-level buttons stay where they are, with the same labels and behaviour.
9. **Do not touch** `updateOrderStatusAction`, `batchUpdateOrdersAction`, `cancelOrderAction`, `kitchen-order-grid.tsx`, the orders page components, or `lib/order-status-transitions.ts`.

## Bundle note: file overlap with REQ-143

Rule 6 edits `order-management-actions.ts`, a file REQ-143 also edits, in different functions. Each REQ's change stays in its own commit, so either reverts cleanly. Recorded for the operator's bundle decision.

## 11. Sign-off

- **Plan reviewer (eng):** pending — operator
- **Plan reviewer (security / DPO):** N/A
- **Plan approved by operator:** pending
