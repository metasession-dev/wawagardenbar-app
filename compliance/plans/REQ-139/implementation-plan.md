---
title: 'Implementation plan — REQ-139'
requirement_id: 'REQ-139'
risk_class: 'HIGH'
change_type: 'feat'
authored_by: 'agent (sdlc-implementer) for operator'
authored_at: '2026-12-06'
---

# Implementation plan — REQ-139

Issue: [#990](https://github.com/metasession-dev/wawagardenbar-app/issues/990). Operator confirmed on 2026-12-06 to ship it as one REQ (not split).

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (§1, §9), ISO 27001 A.8.25 (§5), GDPR Art. 25 (§6), EU AI Act Art. 11 (§7).

## 1. Goal + acceptance criteria

- **Goal:** staff record which menu items each partial payment covers (on tabs and on single orders), the Daily Report then shows unpaid items and cross-day receipts by main category, and half/quarter portions are costed proportionally.

| AC   | Description                                                                                                                                                                                                                                                                                                                                                                                        | SRS item                    |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| AC1  | **Given** staff open the partial-payment dialog on a tab, **When** it renders, **Then** every still-unpaid item line has an unchecked checkbox, items covered by an earlier partial payment show as "already paid" and are disabled.                                                                                                                                                               | REQ-PAY-015 (new — stub)    |
| AC2  | **Given** staff open Pay on a single (non-tab) order, **When** they choose partial payment, **Then** the same item checkboxes and rules apply and the order records the partial payment.                                                                                                                                                                                                           | REQ-PAY-016 (new — stub)    |
| AC3  | **Given** staff tick items, **When** they tick or un-tick, **Then** the partial-payment total is calculated automatically from the item amounts (price after discount, plus the item's share of `serviceFee` when the order has one); staff do not type it.                                                                                                                                        | REQ-PAY-015                 |
| AC4  | **Given** a partial payment is submitted with no item ticked, or with an amount that does not equal the sum of ticked item amounts (server recomputes), **Then** it is rejected with a specific inline error (the mismatch error shows the expected total).                                                                                                                                        | REQ-PAY-015                 |
| AC5  | **Given** every remaining unpaid item is ticked, **Then** the payment is treated as settling the rest of the order/tab (not a partial payment).                                                                                                                                                                                                                                                    | REQ-PAY-015                 |
| AC6  | **Given** a partial payment is saved, **Then** the payment row stores the items/quantities it covers and each order line stores its paid/unpaid state; pre-existing partial payments with no allocation remain valid and are shown as "unallocated".                                                                                                                                               | REQ-PAY-017 (new — stub)    |
| AC7  | **Given** the Daily Report P&L, **Then** under Total Revenue "Unpaid menu items" appear as separate lines grouped by main category (same order as the "– X Revenue" lines), not added into received revenue, and their cost is included in Cost of Goods Sold in the "– X Costs" lines with unpaid cost distinguishable.                                                                           | REQ-REPORT-008 (new — stub) |
| AC8  | **Given** items sold on an earlier business day were paid by a partial payment on the report's day, **Then** the P&L shows one line per tab (or per order not on a tab) with a link and amount, no individual items, a sub-total, and that sub-total is added into the day's Total Revenue; each item is counted once (sold-and-paid, sold-unpaid, or paid-for-earlier-sale).                      | REQ-REPORT-009 (new — stub) |
| AC9  | **Given** the report's Revenue section, **Then** a "Revenue from prior days" group, grouped by main category, lists each item with item, price, quantity and total, and its total equals the P&L cross-day sub-total.                                                                                                                                                                              | REQ-REPORT-009              |
| AC10 | **Given** a tab/order with items sold on different business days, **Then** the cross-day line covers only earlier-day items paid on the report day; same-day items count as normal same-day revenue or unpaid.                                                                                                                                                                                     | REQ-REPORT-009              |
| AC11 | **Given** the report has unpaid items, standalone-order unpaid items and unallocated legacy payments, **Then** the unpaid list shows order number, tab (blank for standalone), item, quantity, amount, main category with links; unallocated payments appear on their own line with a link; the report reconciles to Total Revenue; Net profit carries a note of how much relates to unpaid items. | REQ-REPORT-008              |
| AC12 | **Given** a date-range report or Excel/CSV export, **Then** it shows the same figures (order/tab number in its own column in the export).                                                                                                                                                                                                                                                          | REQ-REPORT-009              |
| AC13 | **Given** a half or quarter portion is sold, **Then** the recorded cost is the full `costPerUnit` × portion fraction (half 0.5, quarter 0.25), computed, with no new setting; the report fallback applies the same rule; existing half/quarter lines are reported at the corrected cost.                                                                                                           | REQ-ORDER-009 (new — stub)  |
| AC14 | **Given** the 30 Oct 2026 data, **Then** the 26 lines of `WGB06682196` and the ₦500 drink of `WGB36010092` display correctly and the figures reconcile to headline Total Revenue.                                                                                                                                                                                                                  | REQ-REPORT-008              |

> SRS-IDs allocated by `requirements-aligner` (docs/SRS.md edited; stubs carry `@srs-stub` until the operator confirms the prose).

### SRS items proposed/touched

| AC                   | SRS item                  | Status                | Notes                                                                       |
| -------------------- | ------------------------- | --------------------- | --------------------------------------------------------------------------- |
| AC1, AC3, AC4, AC5   | REQ-PAY-015 (new)         | stub                  | item selection, auto total, validation                                      |
| AC2                  | REQ-PAY-016 (new)         | stub                  | single-order partial payment                                                |
| AC6                  | REQ-PAY-017 (new)         | stub                  | persisted allocation, legacy unallocated                                    |
| AC1                  | REQ-PAY-004 (existing)    | stale — update needed | tab partial payments now carry item allocation; update on operator sign-off |
| AC7, AC11, AC14      | REQ-REPORT-008 (new)      | stub                  | unpaid items, unallocated payments                                          |
| AC8, AC9, AC10, AC12 | REQ-REPORT-009 (new)      | stub                  | prior-days revenue, export parity                                           |
| AC7–AC12             | REQ-REPORT-001 (existing) | stale — update needed | report structure gains new sections                                         |
| AC12                 | REQ-REPORT-004 (existing) | stale — update needed | export gains order/tab column                                               |
| AC13                 | REQ-ORDER-009 (new)       | stub                  | proportional half/quarter cost                                              |

SRS drift (Step 4a): none found for the PAY/REPORT/ORDER prefixes (table and headings agree at the old maxima).

## 2. Scope

- **In scope:** `models/tab-model.ts`, `models/order-model.ts`, `interfaces/` (payment allocation types); `services/tab-service.ts` (`recordPartialPayment`), `services/order-service.ts` (new `recordPartialOrderPayment`, `enrichOrderItemsWithCosts`), a shared allocation helper (`lib/` or `services/`) for item amounts and validation; `app/actions/tabs/tab-actions.ts`, `app/actions/payment/payment-actions.ts` (order partial action); `components/features/admin/tabs/admin-pay-tab-dialog.tsx` and the admin order pay dialog; `services/financial-report-service.ts` (daily, range, main-category reports) and report components (`profit-section.tsx`, `revenue-section.tsx`), export code; one-off backfill/report-time recalculation for half/quarter cost.
- **Out of scope:** the "Unpaid Orders & Open Tabs" ageing report, data cleanup of `WG2609200001`, orphan-tab orders and stale pending orders, the kitchen-payable panel, per-line quantity selection inside a single line (a line is paid or unpaid as a whole in this REQ), customer-facing (non-staff) partial payment, refunds interplay beyond keeping existing behaviour.

### Surface inventory

| Surface                                            | URL / file                                                                                                                            | Status                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Tab partial payment dialog                         | `components/features/admin/tabs/admin-pay-tab-dialog.tsx`                                                                             | In scope                                                                 |
| Tab detail page (paid/unpaid per line, allocation) | `app/dashboard/orders/tabs/[tabId]/page.tsx`                                                                                          | In scope                                                                 |
| Single-order Pay dialog (staff)                    | admin order payment flow via `app/actions/payment/payment-actions.ts` / `OrderService` pay method (~`services/order-service.ts:1165`) | In scope — locate exact component in Phase 2; new partial-payment mode   |
| Daily Report P&L                                   | `components/features/reports/profit-section.tsx`                                                                                      | In scope                                                                 |
| Daily Report Revenue section                       | `components/features/reports/revenue-section.tsx`                                                                                     | In scope                                                                 |
| Date-range report and export                       | `FinancialReportService.generateDateRangeReport`, export route                                                                        | In scope                                                                 |
| Order/tab detail links from the report             | `/dashboard/orders/...`                                                                                                               | In scope (links only)                                                    |
| Customer checkout                                  | `app/actions/payment/...` customer flow                                                                                               | Already works — unchanged                                                |
| Refund flow                                        | `services/refund-service.ts`                                                                                                          | Already works — must not regress (refund caps use existing order totals) |

## 3. Architecture decisions

> Populated by `adr-author`.

- **ADR-017 — Item-level payment allocation and report classification** — Proposed by `adr-author` (HIGH risk; schema-level data model change; report pattern change across several files). Draft at `docs/ADR/ADR-017-item-level-payment-allocation-and-report-classification.md`. Accepted by the operator on plan approval 2026-12-06.

## 4. E2E test coverage

> Populated by `e2e-test-engineer` in Phase 2.

- **Spec(s):** to be written under `e2e/` by `e2e-test-engineer`: tab partial payment with item selection (AC1, AC3–AC6), single-order partial payment (AC2), Daily Report P&L/Revenue sections (AC7–AC11, AC14).
- **ACs covered:** AC1–AC12, AC14 (AC13 by unit tests).

## 5. Threat model + security considerations

| Threat                                                                                              | Likelihood | Impact                        | Mitigation                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------- | ---------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Staff submit a client-computed amount that differs from the ticked items to under-record a payment  | Medium     | High (revenue misstatement)   | Server recomputes the amount from stored order lines and rejects any mismatch; client total is display only                                                              |
| The same item is allocated twice (double-submit, two staff, replay)                                 | Medium     | High (double-counted revenue) | Allocation written with an atomic conditional update (`updateOne` with the line still unpaid); already-paid items rejected server-side; idempotency on the submit action |
| Non-admin calls the new action                                                                      | Low        | High                          | Reuse `requireAdmin`-style role check used by `recordPartialPaymentAction`; unit test for the denial                                                                     |
| Rounding drift when a service fee is split across items                                             | Medium     | Medium                        | Integer-kobo largest-remainder allocation so item amounts sum exactly to the order total; property-style unit tests                                                      |
| Report double counts (item both unpaid and cross-day, or counted by order status and by allocation) | Medium     | High                          | Single classification function with one bucket per item line; reconciliation unit tests against headline Total Revenue                                                   |
| Backfill or recalculation corrupts historical cost                                                  | Low        | High                          | Report-time recalculation for half/quarter (no data rewrite) as the default; any backfill is dry-run first and logged                                                    |
| Audit trail gap on payment allocation                                                               | Low        | Medium                        | Extend the existing `tab.partial_payment` audit log with item ids; add the equivalent for order partial payments                                                         |

**Secrets / credentials:** none.
**Dependencies introduced:** none.

### Risk register entries

> Populated by `risk-register-keeper`.

- **R-97 — Wrong amount or double-paid item on a partial payment** — Status: OPEN. Opened by `risk-register-keeper`.
- **R-98 — Report double-counts or drops an item and stops reconciling** — Status: OPEN.
- **R-99 — Rounding or half/quarter cost correction changes historical figures** — Status: OPEN.

(The project's register numbers risks `R-NN`; these continue its sequence.) Operator signs off residual ratings before plan approval.

## 6. Data protection (GDPR Art. 25)

**Personal data processed by this REQ:** no new personal data. Staff user ids already recorded as `processedBy` on payments; the new allocation stores order line identifiers and quantities only. No change to retention. ROPA unchanged; no DPIA required.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A — this REQ does not introduce or change AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the release; schema additions are optional fields (`allocation`, line `paidAt`/`paymentId`), so the previous code ignores them.
- **Data implications:** payments written with an allocation remain valid under old code (amount unchanged); the old report would simply ignore the allocation. Half/quarter cost correction is report-time, so reverting restores the old figures with no data repair.
- **Notification path:** operator notified through the release/UAT channel on the portal; Production issues follow the incident playbook.

## 9. Delivery slices (implementation order)

1. **Portion cost (AC13):** pure helper `scaledPortionCost(costPerUnit, portionSize)`; use in `enrichOrderItemsWithCosts` and the report fallback; report-time correction for existing half/quarter lines. Independent, lowest risk, lands first.
2. **Allocation model + helper (AC3–AC6):** item amount derivation (discount, `serviceFee`, kobo-exact split), validation, line paid/unpaid state and payment-row allocation fields; legacy "unallocated".
3. **Tab partial payment (AC1, AC3–AC6):** service, action and dialog.
4. **Order partial payment (AC2):** new service method + action + dialog mode.
5. **Report classification + P&L, Revenue section, unpaid list (AC7–AC11, AC14).**
6. **Date-range report and export parity (AC12).**
7. Tests (unit, integration, E2E via `e2e-test-engineer`) alongside each slice.

## 10. Verification

- **Unit + integration:** portion-cost helper; item amount allocation (discount/serviceFee/rounding, sums exactly to total); validation errors; double-allocation rejection; report classification buckets and reconciliation with 30 Oct fixture; date-range parity; legacy unallocated handling.
- **E2E:** see §4.
- **Manual smoke after deploy:** open an existing open tab, confirm earlier partials show "unallocated"; take a small partial payment on a test tab and confirm the Daily Report; check a half-portion item cost.
- **Monitoring:** payment action errors via existing logs; audit-log entries for allocations.

## 11. Sign-off

- **Plan approved by operator:** approved 2026-12-06 (HIGH risk checkpoint).
