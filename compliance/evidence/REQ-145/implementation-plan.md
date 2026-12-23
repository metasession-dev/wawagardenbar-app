---
title: 'Implementation plan — REQ-145'
requirement_id: 'REQ-145'
risk_class: 'LOW'
change_type: 'feat'
authored_by: 'sdlc-implementer (agent), operator-directed'
authored_at: '2026-12-23'
---

# Implementation plan — REQ-145

Kitchen Display lists orders oldest first (FIFO). Issue #1235.

**Bundle:** core of the declared bundle REQ-145 (#1235) + REQ-146 (#1236, co-tracked) + REQ-147 (#1237, co-tracked). Bundle ceremony runs at MEDIUM, the highest risk class in the set.

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (sections 1, 4, 9), ISO 27001 A.8.25 (section 5), GDPR Art. 25 (section 6), EU AI Act Art. 11 (section 7).

## 0. Decisions and grounding

Operator decisions (2026-12-23):

- D1. The Kitchen Display shows orders from the oldest at the top to the newest at the bottom, because that is the order they need to be fulfilled in.
- D2. The order is by age only. Status (pending, preparing, ready) no longer groups the orders.

Facts from the code (checked 2026-12-23 on `develop` at 26b1c552):

- F1. `components/features/kitchen/kitchen-order-grid.tsx` sorts `activeOrders` first by a status group (`pending`/`confirmed` = 0, `preparing` = 1, `ready` = 2) and only then by `createdAt` ascending. A newer pending order is therefore shown above an older preparing or ready one.
- F2. The grid is responsive (`grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`) and reads row by row, so "top to bottom" means reading order: the oldest order is first (top left), the newest last.
- F3. The store prepends new orders (`stores/order-store.ts`, `addOrder`) and the page fetches orders newest first (`getOrdersAction`, `sort({ createdAt: -1 })`). Neither matters, because the grid sorts on the client.
- F4. The grid component cannot be unit-tested here: `vitest.config.ts` runs only `__tests__/**/*.test.ts` in the `node` environment. The comparator is moved into a pure helper.

## 1. Goal + acceptance criteria

- **Goal:** Kitchen staff fulfil orders in the order they were placed, reading the display from the top.

| AC  | Description (Given / When / Then)                                                                                                                                                                       | SRS item                  | Technique                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------ |
| AC1 | **Given** active orders with mixed statuses on `/dashboard/kitchen-display`, **When** the display renders, **Then** the cards are in `createdAt` ascending order (oldest first), whatever their status. | REQ-KITCHEN-001 (updated) | equivalence partitioning |
| AC2 | **Given** the display is open, **When** a new order arrives over the socket, **Then** it appears last.                                                                                                  | REQ-KITCHEN-001 (updated) | state transition         |
| AC3 | **Given** two orders with the same `createdAt`, **When** the display renders, **Then** their relative order is stable (tie broken on `_id`), so cards do not swap on refresh.                           | REQ-KITCHEN-001 (updated) | boundary values          |
| AC4 | **Given** an order changes status (for example to preparing), **When** the display updates, **Then** the card keeps its position, and its status stays visible on the card.                             | REQ-KITCHEN-001 (updated) | state transition         |

## 2. Scope

- **In scope:**
  - New `lib/kitchen-order-sort.ts`: `compareKitchenOrders(a, b)` and `sortKitchenOrders(orders)` (rules in section 10).
  - `components/features/kitchen/kitchen-order-grid.tsx`: use `sortKitchenOrders`, drop the status grouping, update the comment and add `@requirement REQ-145`.
- **Out of scope:** the order card, the filter of active statuses, the page query, the orders page queue (`order-queue.tsx`).

### Surface inventory

| Surface              | URL / file                                             | Status    |
| -------------------- | ------------------------------------------------------ | --------- |
| Kitchen Display grid | `/dashboard/kitchen-display`, `kitchen-order-grid.tsx` | In scope  |
| Kitchen order card   | `kitchen-order-card.tsx`                               | Unchanged |
| Orders page queue    | `/dashboard/orders`, `order-queue.tsx`                 | Unchanged |

### SRS items proposed/touched

| AC      | SRS item                   | Status  | Notes                                      |
| ------- | -------------------------- | ------- | ------------------------------------------ |
| AC1–AC4 | REQ-KITCHEN-001 (existing) | updated | Adds the oldest-first ordering to the item |

`requirements-aligner` (Stage 1, 2026-12-23): every AC traces to an SRS item; no summary-table/heading drift for the MENU, DASH, ORDMGT or KITCHEN prefixes. SRS updated in this cycle (REQ-KITCHEN-001) in `docs/SRS.md`, drafted by the agent for operator review at the Stage 3 sign-off.

## 3. Architecture decisions

- **No ADR needed** — sort-order change in one component (`kitchen-order-grid.tsx`) plus one new pure helper (`lib/kitchen-order-sort.ts`); no dependency, schema, service or pattern change. Decided by `adr-author` (Stage 1, 2026-12-23).

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2. Expected scenario, tagged `[REQ-145][ACn]`: seed three paid staff orders with increasing `createdAt` and statuses ready (oldest), preparing, pending (newest); open `/dashboard/kitchen-display`; check the cards render oldest first (AC1); move the newest to preparing and check the positions do not change (AC4).

**Regression sweep:** search `e2e/` for specs that depend on the status-grouped order of kitchen cards (`kitchen-display`, `.first()` on kitchen cards) and update them through `e2e-test-engineer`.

## 5. Threat model + security considerations

| Threat                                           | Likelihood | Impact | Mitigation                                                                                                 |
| ------------------------------------------------ | ---------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| An order is hidden or duplicated by the new sort | Low        | Medium | The sort works on a copy and changes order only; unit tests check the output is a permutation of the input |
| An invalid `createdAt` breaks the sort (NaN)     | Low        | Low    | Invalid dates sort last, tie broken on `_id`; unit-tested                                                  |

**Secrets / credentials:** none. **Dependencies introduced:** none.

### Risk register entries

LOW risk: `risk-register-keeper` is skipped for LOW by default (`stage_1_min_risk_class`). No entry.

## 6. Data protection (GDPR Art. 25)

N/A — no personal data is read, stored or shown differently.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A — this REQ does not introduce or change AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the REQ-145 commit.
- **Data implications of rollback:** none.
- **Notification path if rollback during a release:** operator, on the release PR.

## 9. Verification

- **Unit tests (new):** `__tests__/lib/kitchen-order-sort.test.ts`: mixed statuses sort by age only (AC1); a newest order goes last (AC2); equal `createdAt` tie broken on `_id` (AC3); invalid dates last; input not mutated; output is a permutation.
- **E2E coverage:** section 4.
- **Manual smoke after deploy:** open the Kitchen Display with orders in several statuses; the oldest is first.

## 10. Implementation rules (follow exactly)

1. `compareKitchenOrders(a, b)`: `ta = Date.parse(a.createdAt)`, `tb = Date.parse(b.createdAt)`. If one is NaN, that one sorts after. If both are valid and different, return `ta - tb`. Otherwise return `String(a._id).localeCompare(String(b._id))`.
2. `sortKitchenOrders(orders)` returns `[...orders].sort(compareKitchenOrders)`. It never mutates its input.
3. In the grid, `sortedOrders = sortKitchenOrders(activeOrders)`. The active-status filter stays as it is.
4. Do not change the flash animation, the socket handlers or the auto-refresh.

## 11. Sign-off

- **Plan reviewer (eng):** pending — operator
- **Plan reviewer (security / DPO):** N/A
- **Plan approved by operator:** pending
