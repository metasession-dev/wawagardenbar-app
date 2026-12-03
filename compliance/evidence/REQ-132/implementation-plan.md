---
title: 'Implementation plan — REQ-132'
requirement_id: 'REQ-132'
risk_class: 'HIGH'
change_type: 'fix'
authored_by: 'sdlc-implementer (Claude Sonnet 5.5)'
authored_at: '2026-11-30'
---

# Implementation plan — REQ-132

Issue: [#1118](https://github.com/metasession-dev/wawagardenbar-app/issues/1118) — fix: completing a partially refunded order overwrites its payment status, method, reference and business date. Declared bundle with [#976](https://github.com/metasession-dev/wawagardenbar-app/issues/976) (REQ-131, the core): the operator asked on 2026-11-30 that this fix ship in the REQ-131 release ("we can't release this bug"). REQ-131 has not been submitted for UAT review yet, so the bundle is declared before any approval.

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (§1, §9), ISO 27001 A.8.25 (§5), GDPR Art. 25 (§6), EU AI Act Art. 11 (§7).

## 1. Goal + acceptance criteria

- **Goal:** Completing an order in the kitchen or dashboard changes only its fulfilment status. An order that already carries a payment fact (a partial refund, a refund, a write-off, a payment mismatch, a payment already received) keeps its payment status, method, reference, paid time and business date. Only an order with no payment (`pending`, or `failed`) is still marked cash on completion, as walk-in counter orders need.

### What the code does today (verified)

- `updateOrderStatusAction` (`app/actions/admin/order-management-actions.ts`, "Auto-mark non-tab orders as cash paid on completion") runs for any order that is not `paid` when it becomes `completed`. It sets `paymentStatus: 'paid'`, `paymentMethod: 'cash'`, `paymentReference: CASH-<time>`, `paidAt` and `businessDate`.
- The check is "not paid", so it also fires for `partially_refunded`, `refunded`, `written-off` and `payment_mismatch`.
- Found on UAT (2026-11-30): orders WG2611260003 and WG2611260004 were `partially_refunded` with processed partial refunds in the refund ledger (₦1,000 and ₦2,000); after "Complete Order" both read `paid`. The ledger rows were unchanged, so the order and ledger disagree, and the sale is re-booked on the completion day (it moves in the daily report).
- ADR-015 says an order's payment status changes only when Paystack confirms a refund. SRS REQ-ORDMGT-017 describes the cash mark for an order "not already paid" and does not mention refunded states.

### Decisions for approval

| #   | Decision                                                                                                                                    | Recommendation                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Which payment statuses are marked cash on completion.** Today every status except `paid`.                                                 | Only `pending` and `failed` (an order with no money received; a failed card payment settled in cash). Every other status (`partially_refunded`, `refunded`, `written-off`, `payment_mismatch`, `cancelled`, `paid`) is left as it is. |
| D2  | **Find the orders already damaged.** The bug has been live since orders were completed after a partial refund (REQ-128 and earlier states). | Add a read-only script that lists orders whose refund ledger has a processed refund but whose order reads `paid` with a `CASH-` reference. It changes nothing; the operator repairs the rows (AC5).                                   |
| D3  | **Repairing data.** The two UAT orders and any production orders found by D2.                                                               | An operator action (not in the code change); the script prints each order's ledger totals so the operator can restore `partially_refunded` or `refunded`. UAT can be repaired before UAT approval.                                    |
| D4  | **Bundle.** One release, one UAT, one approval with REQ-131.                                                                                | Yes (the operator's instruction). REQ-131 is the core; REQ-132 is co-tracked. The UAT pack is on REQ-131 and gains steps for REQ-132.                                                                                                 |

### Acceptance criteria

| AC  | Description (Given / When / Then)                                                                                                                                                                                                                                                                                     | SRS-ID                                                   | Verification       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------ |
| AC1 | **Given** a non-tab order whose payment status is `partially_refunded`, `refunded`, `written-off`, `payment_mismatch` or `cancelled`, **When** it is marked completed, **Then** its status becomes completed and its `paymentStatus`, `paymentMethod`, `paymentReference`, `paidAt` and `businessDate` are unchanged. | REQ-ORDMGT-017                                           | unit + e2e         |
| AC2 | **Given** a non-tab order with payment status `pending` or `failed`, **When** it is marked completed, **Then** it is marked cash paid with a reference, paid time and business date (existing behaviour).                                                                                                             | REQ-ORDMGT-017                                           | unit + e2e         |
| AC3 | **Given** an order already `paid`, or an order on a tab, **When** it is marked completed, **Then** its payment fields are not changed (existing behaviour, REQ-108).                                                                                                                                                  | REQ-ORDMGT-017                                           | unit + e2e         |
| AC4 | **Given** a partially refunded order paid on an earlier business day, **When** it is completed today, **Then** its business date stays the original day, so it adds nothing to today's revenue.                                                                                                                       | REQ-ORDMGT-017                                           | unit + e2e         |
| AC5 | **Given** an environment's data, **When** the operator runs `scripts/report-overwritten-refund-orders.ts`, **Then** it lists (read only) each order with a processed refund in the ledger whose order reads `paid` with a `CASH-` payment reference, with the ledger total.                                           | `@srs-deferred` (operator tooling, no product behaviour) | unit (the matcher) |

### SRS items proposed/touched

| AC      | SRS item                  | Status  | Notes                                                                                 |
| ------- | ------------------------- | ------- | ------------------------------------------------------------------------------------- |
| AC1-AC4 | REQ-ORDMGT-017 (existing) | updated | The cash mark applies only to an order with no payment; refunded states are protected |
| AC5     | `@srs-deferred`           | n/a     | A read-only diagnostic script                                                         |

Stories → tests (Meta not involved): `e2e/critical/complete-order-keeps-refund-status.spec.ts` (US-B6.1, B6.2); unit tests in `__tests__/actions/admin/order-management-actions.test.ts` and `__tests__/lib/order-cash-mark.test.ts`, `__tests__/scripts/report-overwritten-refund-orders.test.ts`.

## 2. Scope

- **In scope:** a pure rule `lib/order-cash-mark.ts` (`shouldAutoMarkCash(paymentStatus, isTabOrder)`) used by `updateOrderStatusAction`; `scripts/report-overwritten-refund-orders.ts` (read only) with its matcher in `lib/`; SRS REQ-ORDMGT-017; tests.
- **Out of scope:** repairing existing data (operator action, D3); other completion paths (`TabService` close, `markOrderPaid` already guard `paid`); changing refund processing.

### Surface inventory

| Surface                                       | Process   | Role gate                                                       |
| --------------------------------------------- | --------- | --------------------------------------------------------------- |
| `updateOrderStatusAction` (Complete Order)    | B (staff) | existing: admin and the roles that can update orders            |
| `scripts/report-overwritten-refund-orders.ts` | operator  | run by an operator against an environment's database; read only |

## 3. Architecture decisions

- **No ADR needed** — a bug fix in one function and one new pure rule. It restores ADR-015's rule (payment status of a refunded order changes only from Paystack) rather than changing it. Signals examined: no new dependency, service or data tier; no pattern change across more than three files; no schema change. Risk class HIGH (financial data) is the only signal, and the operator confirms at plan approval.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2 (`e2e/critical/complete-order-keeps-refund-status.spec.ts`: seeded partially refunded and pending orders completed from the order page; payment fields read from the database). Reuses `e2e/helpers/refund-seed.ts` and `db-assertions.ts`. UI regression sweep over `e2e/` for the order page and kitchen display completion specs.

## 5. Threat model + security considerations

| STRIDE                 | Threat                                                                   | Mitigation                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Tampering              | A routine completion silently rewrites a refunded order's payment record | The rule allows the cash mark only for `pending` and `failed`; unit and e2e tests for every protected status |
| Repudiation            | The overwritten payment reference loses the original Paystack reference  | The reference is no longer overwritten; the audit entry of a completion records the status change only       |
| Information disclosure | The diagnostic script prints order data                                  | Read only, order numbers and amounts only, no customer details; run by the operator                          |
| Elevation              | Staff use "Complete Order" to settle a refunded order as cash            | Refunded states are not settleable through completion; a payment is taken through the payment flow           |

No new dependency or secret.

### Risk register entries

Entries in `compliance/risk-register.md` (ids `R-NNN`). The operator signs off residual ratings at the Phase 3 exchange (drafts).

- **R-92 — A routine action rewrites the payment record of a refunded order** — OPEN, residual low × high. Cash mark restricted to `pending` and `failed`, tests for each status, a read-only script to find existing damage, and data repair by the operator.

## 6. Data protection (GDPR Art. 25)

No personal data is added, moved or removed. The change stops an order's payment data being altered by a fulfilment action (accuracy, Art. 5(1)(d)). The diagnostic script reads order numbers and amounts only.

## 7. AI / model considerations (EU AI Act Art. 11)

No AI in scope. AI assistance in authoring is disclosed in `ai-use-note.md`.

## 8. Rollback plan

Revert the PR. There is no schema or data migration. Orders completed under the fix keep their original payment fields; reverting restores the old overwrite. The diagnostic script is additive and read only.

## 9. Verification

`npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, the new critical spec, the UI regression sweep; UAT as part of the REQ-131 bundle on `https://wawagardenbar-uat.ostendo.io` (agent-executed): complete a partially refunded order and a pending order. Production smoke after release.

## 10. Sign-off

Plan authored 2026-11-30. HIGH risk: operator approval of this plan is required before code is written (decisions D1 to D4).

Approved by the operator on 2026-11-30 ("proceed"): decisions D1 to D4 stand as written.
