# Risk Register — WGB (wawagardenbar-app)

Accepted residual risks, each with date accepted, rationale, compensating control, and target close. Sits alongside `compliance/RTM.md` (requirements) — this tracks accepted risks. Closed risks move to "Closed" with their resolution.

---

## Open

### R-001 — Pre-onboarding baseline: REQ-038/039/040 + REQ-042/043/044/045 deployed before the DevAudit gated flow

**Accepted:** 2026-05-24 (at DevAudit re-onboarding); **scope expanded** 2026-05-25 to cover a second batch.
**Severity:** Medium aggregate
**Owner:** WGB maintainer

**The gap (batch 1, 2026-05-17):** REQ-038 (#84, MEDIUM), REQ-039 (#88, MEDIUM) and REQ-040 (#89, LOW) — a bundled set — were implemented and **merged to `main` (production) on 2026-05-17**, during the window when WGB's DevAudit integration had been removed. They have repo-side evidence (`compliance/evidence/REQ-038|039|040/`) and release tickets, but **no DevAudit release record, no four-eyes review, and no uploaded gate evidence**.

**The gap (batch 2, 2026-05-23):** REQ-042 (#113, MEDIUM — super-admin tab delete with optional inventory revert), REQ-043 (#114, LOW — delete-dialog radio UX), REQ-044 (#115, MEDIUM — `trackByLocation` inventory routing fix), and REQ-045 (#116, LOW — the release PR bundling the above) were **merged to `main` on 2026-05-23** via release PR #116 (`bba04c8`), still within the pre-re-onboarding window. They had neither repo-side evidence nor release tickets at deploy time — they were authored on the false assumption (stale assistant memory) that the SDLC had been retired permanently. RTM scaffolding has been **backfilled retroactively** on 2026-05-25 (rows added with `PRE-ONBOARDING BASELINE` markers; minimal evidence placeholders).

**Decision:** Grandfather both batches as a pre-onboarding baseline rather than fabricate a retroactive "gated" approval (which would be dishonest — the gate did not run before deploy). RTM rows for all seven REQs are marked `PRE-ONBOARDING BASELINE` referencing this entry.

**Compensating controls:**

1. Code is in `main` and observed in production (batch 1 since 2026-05-17, batch 2 since 2026-05-23) — no incidents attributed.
2. Batch 1 has repo-side evidence; batch 2 has retroactive RTM scaffolding + the PR descriptions themselves (which carry detailed change rationale, test plans, and UAT walk-throughs preserved on GitHub).
3. The DevAudit gated flow (CI gates → UAT four-eyes → prod four-eyes → released) is now active and applies to **every new requirement from REQ-046 onward**. No further work ships ungated. REQ-046 (PR #124, IG-1 cadence schema) is the first post-batch-2 gated REQ.

**Target close:** N/A (historical baseline). Bounded — applies only to REQ-038/039/040 and REQ-042/043/044/045.

---

### R-003 — IncidentRetryButton remediation regression when relocated into expansion container (REQ-077)

**Opened:** 2026-06-10 (REQ-077, plan APPROVAL)
**Severity:** Inherent medium × high → Residual low × high
**Owner:** WGB maintainer

**The risk:** REQ-077 wraps each `/dashboard/incidents` row in a new `<IncidentRow>` client component to deliver expand/collapse behaviour. The existing `<IncidentRetryButton>` — load-bearing for REQ-066 AC10 retry-now remediation of stuck inventory deductions — is reused inside the new expansion panel. If the relocation regresses the button's behaviour (event handlers don't fire, props don't propagate, or the action's idempotency guard breaks), admins cannot remediate stuck deductions until the next deploy cycle. Inherent likelihood medium (refactor surface), inherent impact high (loss of operational remediation path for a known failure class).

**Mitigations applied in this REQ:**

1. `<IncidentRetryButton>` is imported and rendered unchanged — same component, same `orderId` prop, no wrapping changes its rendering or event handlers.
2. Unit test in `__tests__/services/incident-event-service.list-with-linked-orders.test.ts` pins the `inventoryDeducted` join logic so the conditional "Retry now visible vs ✓ Deducted" branch keeps firing.
3. E2E spec at `e2e/critical/incidents-expansion.spec.ts` (delegated to `e2e-test-engineer`) covers AC4: "Given an undeducted `inventory_deduction_failed` incident, When I expand the row, Then `<IncidentRetryButton>` is visible inside the expansion AND clicking it triggers the existing `retryInventoryDeductionAction` flow with no regression".
4. Critical-tier project (`retries: 0` per #352) gates the e2e on PR-to-main — a regression here fails the release gate.

**Residual:** low likelihood (controls demonstrably preserve behaviour; component is referentially identical), high impact (the operational remediation path stays load-bearing — if the controls did fail, the consequence is unchanged from inherent).

**Framework cross-references:**

- ISO 27001 A.8.25 — Secure development life cycle (regression risk on existing security control)
- SOC 2 CC8.1 — Change management

**Review due:** 2027-06-10 (default 365d for MITIGATED entries on a UI surface; OPEN until residual demonstrated effective by the post-merge regression run on `main`).

**Cross-links:** [REQ-077 implementation plan](plans/REQ-077/implementation-plan.md); REQ-066 (originating REQ for retry mechanism); REQ-INV-013 (SRS item for retry-now behaviour).

---

### R-004 — URL-hash-driven expansion state: fidelity + injection-surface defence (REQ-077)

**Opened:** 2026-06-10 (REQ-077, plan APPROVAL)
**Severity:** Inherent medium × medium → Residual low × low
**Owner:** WGB maintainer

**The risk:** REQ-077 introduces a URL hash mechanism (`#open=<id1>,<id2>`) so an admin sharing a URL preserves the set of expanded rows. Two failure classes share this surface:

1. **State fidelity:** if the hash is read or written incorrectly, expanded rows collapse on reload (breaking AC6) or unrelated rows expand. UX regression, not a security issue.
2. **Injection surface:** the hash is user-controlled input. If a hash segment is interpolated into the DOM via `dangerouslySetInnerHTML` or passed unsanitised into an `eval`/`new Function`-like sink, this is a stored-XSS class on a privileged page (`incidentsAccess` permission required, but staff own that permission). Inherent impact medium because the audience is admins.

**Mitigations applied in this REQ:**

1. Hash segments validated against `/^[a-f0-9]+$/` ObjectId regex inside `<IncidentRow>` parse path. Non-matching segments are silently discarded.
2. Validated hash IDs drive `useState(initial)` for expansion state ONLY — never `dangerouslySetInnerHTML`, never `eval`, never any DOM-string-injection sink.
3. On parse failure (no valid IDs found) the page defaults to all rows collapsed — graceful degradation, no errored UI.
4. E2E spec at `e2e/critical/incidents-expansion.spec.ts` AC6 covers a round-trip: navigate with `?kind=...#open=<id>` → reload → assert expanded state persisted for the named ID. AC6 negative path: `#open=<garbage>` → assert no-op + page renders.
5. Unit test in `__tests__/components/incident-row.hash-parse.test.tsx` pins the regex-validation contract.

**Residual:** low likelihood (regex-validated, controls demonstrably keep the surface clean), low impact (no DOM-injection sink in the parsed-hash path; failures degrade to "no rows expanded" rather than to a security or correctness regression).

**Framework cross-references:**

- ISO 27001 A.8.28 — Secure coding (regex-validated user-input on a privileged page)
- OWASP ASVS V4 §5 — Validation, sanitisation, and encoding (input validation at the boundary)

**Review due:** 2027-06-10 (default 365d for MITIGATED entries; OPEN until residual demonstrated effective by the post-merge regression run on `main`).

**Cross-links:** [REQ-077 implementation plan](plans/REQ-077/implementation-plan.md); REQ-INV-017 (SRS item for the URL-hash behaviour).

### R-005 — Category cascade hides valid sellable items or disrupts express order context (REQ-081)

**Opened:** 2026-06-15 (REQ-081, plan APPROVAL)
**Severity:** Inherent medium × medium → Residual low × medium
**Owner:** WGB maintainer
**Review due:** 2027-06-15

**The risk:** REQ-081 changes the way staff and admins discover menu items in the express order, menu management, and sellable inventory surfaces. If the cascade derives categories incorrectly, fails to handle legacy rows, or drops local state during back navigation, staff may be unable to find valid sellable items or may lose an in-progress express order/cart context. Inherent likelihood medium (shared UI/data-selection change across multiple admin surfaces); inherent impact medium (front-of-house order-entry friction and admin management mistakes, but no direct payment or data-loss path).

**Controls / mitigations:**

- Use `CategoryService.getCategories()` / configured registry data as the source of truth rather than hardcoded category lists.
- Keep server-side express search filtering explicit on both `mainCategory` and `category` while retaining `kind:'menu-item'` and availability filters.
- Keep selected order/cart/task items independent from category navigation state; changing main clears stale sub-category/item selection only.
- Add empty states for no enabled sub-categories and no available items so valid zero-result states are observable rather than silent failures.
- Add automated coverage for express cascade, back navigation, cross-main item selection, and at least one admin management surface.

**Residual risk after controls:** low likelihood x medium impact. Remaining risk is stale/incorrect category metadata in production; the UI will make empty states visible and the registry/settings flow remains the correction path.

**Cross-links:** [REQ-081 implementation plan](plans/REQ-081/implementation-plan.md); [#387](https://github.com/metasession-dev/wawagardenbar-app/issues/387); SRS REQ-ORDMGT-008 / REQ-MENUMGT-007 / REQ-INV-018.

---

### R-006 — Admin payment options leak into customer checkout after path separation (REQ-084)

**Opened:** 2026-06-22 (REQ-084, plan APPROVAL)
**Severity:** Inherent low × medium → Residual low × low
**Owner:** WGB maintainer
**Review due:** 2027-06-22

**The risk:** REQ-084 strips admin logic from the shared `CheckoutForm` and renames it to `CustomerCheckoutForm`. If the separation is incomplete — admin payment options (manual cash/transfer/card) remain renderable on `/checkout` — customers could see payment methods intended for staff use only. Inherent likelihood low (the refactor explicitly removes all `isAdmin` branching and `AdminPaymentOption` import); inherent impact medium (customers seeing admin-only UI is a UX + trust issue, not a direct security breach since Monnify gateway is the only functional payment path).

**Mitigations applied in this REQ:**

1. All `isAdmin` conditional branches removed from `customer-checkout-form.tsx`; `PaymentMethodStep` no longer accepts `isAdmin` prop.
2. `AdminPaymentOption` import removed from `PaymentMethodStep`; component always renders Monnify gateway options only.
3. AC3 + AC9 verify no admin payment options are visible on `/checkout` and no `isAdmin` branching exists in the customer component.

**Residual:** low likelihood (controls demonstrably remove the surface), low impact (worst case is a UX confusion, not a payment-security breach).

**Framework cross-references:**

- ISO 27001 A.8.25 — Secure development life cycle (separation of concerns in payment UI)
- SOC 2 CC8.1 — Change management

**Cross-links:** [REQ-084 implementation plan](plans/REQ-084/implementation-plan.md); [#406](https://github.com/metasession-dev/wawagardenbar-app/issues/406); SRS REQ-CHECKOUT-001 / REQ-CHECKOUT-010.

---

### R-007 — Price override logic remains accessible to non-admin users after removal from createOrder (REQ-084)

**Opened:** 2026-06-22 (REQ-084, plan APPROVAL)
**Severity:** Inherent low × high → Residual low × high
**Owner:** WGB maintainer
**Review due:** 2027-06-22

**The risk:** REQ-084 removes the admin price override validation block from `createOrder` server action in `payment-actions.ts`. The price override capability moves to `expressCreateOrderAction` which requires admin session. If the removal is incomplete or the customer-facing `createOrder` still accepts price override parameters, a non-admin user could submit modified item prices. Inherent likelihood low (the validation block is explicitly removed and `createOrder` no longer processes price override fields); inherent impact high (price manipulation on customer checkout is a financial integrity issue).

**Mitigations applied in this REQ:**

1. Price override validation block (including `hasOverrides` / `priceOverridden` logic) removed entirely from `createOrder` in `payment-actions.ts`.
2. Price override capability moves to `expressCreateOrderAction` which is gated by `requireAdminSession`.
3. AC8 verifies no `isAdmin` / `priceOverridden` / `hasOverrides` branching exists in `createOrder`.

**Residual:** low likelihood (the surface is removed, not just gated), high impact (if controls failed, price manipulation is a financial integrity issue — the impact is unchanged from inherent).

**Framework cross-references:**

- ISO 27001 A.8.25 — Secure development life cycle (removal of privileged functionality from customer-facing surface)
- SOC 2 CC8.1 — Change management
- SOC 2 CC6.1 — Logical access controls (price override restricted to admin session)

**Cross-links:** [REQ-084 implementation plan](plans/REQ-084/implementation-plan.md); [#406](https://github.com/metasession-dev/wawagardenbar-app/issues/406); SRS REQ-ORDMGT-004.

---

### R-008 — Tab payment resets order status causing kitchen display re-population and double inventory deduction (REQ-085)

**Opened:** 2026-06-25 (REQ-085); **Mitigated:** 2026-06-25 (REQ-085)
**Severity:** High (payments + inventory intersection)
**Owner:** WGB maintainer

**The risk:** `TabService.markTabPaid` and `TabService.completeTabPaymentManually` unconditionally set `status: 'confirmed'` on all tab orders during payment processing. This regresses completed/preparing/ready orders back to `confirmed`, causing them to reappear on the kitchen display. If kitchen staff re-process these orders to `completed`, a second inventory deduction can occur (partial deduction edge case), and duplicate `IncidentEvent` rows are created with "insufficient stock" errors.

**Mitigations applied in this REQ:**

1. Removed `status: 'confirmed'` from the `$set` in both `markTabPaid` and `completeTabPaymentManually` `updateMany` calls — tab payment now only updates payment-related fields (`paymentStatus`, `paidAt`, `paymentMethod`, `businessDate`).
2. Added labeled "Kitchen:" and "Payment:" badges to order surfaces so staff can distinguish fulfillment status from payment status.
3. Added payment status indicator on kitchen order card for kitchen staff awareness.

**Residual likelihood × impact:** low × high (the root cause is removed; residual risk is that already-affected orders in production need manual correction — operational artifact, not a code risk)

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC — bug fix in payment path); SOC2.CC7.2 (system monitoring — prevents spurious inventory incidents)

**Review due:** 2027-06-25 (annual review — verify no regression introduced the field back)

**Cross-links:** [REQ-085 implementation plan](plans/REQ-085/implementation-plan.md); [#410](https://github.com/metasession-dev/wawagardenbar-app/issues/410); SRS REQ-TABMGT-006, REQ-KITCHEN-007.

---

### R-013 — Role-gate bypass on order/tab delete override (REQ-096)

**Status:** MITIGATED
**Opened:** 2026-07-28
**Owner:** WGB maintainer
**Review due:** 2027-07-28 (annual review)

**The risk:** The order/tab delete override (super-admin-only: bypasses the default-safe guards, unlocks inventory/payment revert on a live order or tab) is action-layer gated, matching the existing `deleteTabAction` pattern. If the server-side role check is missing, weakened, or bypassable via a direct call, a non-super-admin could force-delete a live, paid order/tab and revert its payment/inventory without authorization.

**Controls landed:**

1. `deleteOrderAction` re-enforces `session.role === 'super-admin'` server-side for the override path, independent of any client-side disabled state — mirroring `deleteTabAction`'s existing check exactly.
2. Unit tests assert the action rejects an override attempt from a non-super-admin session regardless of what the client sends — `__tests__/actions/admin/order-management-actions.test.ts` ("rejects an override attempt from a non-super-admin").

**Residual risk:** Low likelihood × high impact residual — server-side gate is proven by test, matching an existing shipped pattern (`deleteTabAction`).

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC6.1 (logical access controls).

---

### R-014 — Double-submission double-reverts payment or duplicates audit log entries (REQ-096)

**Status:** MITIGATED
**Opened:** 2026-07-28
**Owner:** WGB maintainer
**Review due:** 2027-07-28 (annual review)

**The risk:** An accidental double-click or retried request on the delete confirmation could, in principle, run the revert logic twice — double-reverting a payment (no-op if idempotent, but worth proving) or writing duplicate `order.delete`/`tab.delete` audit-log entries, muddying the audit trail.

**Controls landed:**

1. `revertPayment` only calls `updatePaymentStatus(..., 'refunded')` when the order's current `paymentStatus === 'paid'` at call time — a second call is a no-op since the guard condition is already false.
2. `isDeleted` is set unconditionally to `true` (idempotent — a second delete attempt on an already-deleted order is a no-op status-wise).
3. Unit test proves the no-op branch: `order-service.delete-order.test.ts` ("is a no-op when the order is not paid (idempotent — R-014)").

**Residual risk:** Low × low — the idempotency guard is proven by test; UI-level disable-after-delete is a secondary, not primary, control.

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.2 (system monitoring / data integrity).

---

### R-015 — Soft-deleted order leaks into a list/report surface that wasn't updated to filter `isDeleted` (REQ-096)

**Status:** MITIGATED (structural residual ACCEPTED)
**Opened:** 2026-07-28
**Owner:** WGB maintainer
**Review due:** 2027-07-28 (annual review)

**The risk:** ADR-002 introduces a new `isDeleted` soft-delete concept with no query-builder-level enforcement (no Mongoose default scope) — every current and future query that lists/aggregates orders must remember to filter it. A surface that isn't updated (or a future one that's added without knowing about the convention) would show a "deleted" order as if it were still active.

**Controls landed:**

1. `OrderService.getActiveOrders()`, `OrderService.getRecentOrders()`, and `getOrdersAction`'s default query all filter `isDeleted: { $ne: true }`.
2. E2E test (`e2e/critical/delete-order.spec.ts`, AC1) proves a soft-deleted order disappears from `/dashboard/orders`; unit tests cover the query construction.
3. ADR-002 explicitly documents the enumerated-surfaces tradeoff (vs. a structural default-scope) as a known limitation, with a follow-up issue recommended if a fourth un-filtered surface is found later.

**Residual risk:** Low × medium. Structural residual: no compile-time or query-builder guarantee against a _future_ un-filtered surface — accepted as a documented tradeoff in ADR-002 rather than solved in this REQ.

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.2.

---

### R-016 — Tab-level payment-revert double-counts or misreports revenue when the tab has `partialPayments` (REQ-096)

**Status:** MITIGATED
**Opened:** 2026-07-28
**Owner:** WGB maintainer
**Review due:** 2027-07-28 (annual review)

**The risk:** `Tab.partialPayments` is a separate itemized split-payment ledger with no reversal/void concept of its own. If tab-level payment-revert only flips constituent orders' `paymentStatus` without accounting for recorded partial payments, a tab with split cash/card payments could have its revenue misreported after a revert (either double-counted or dropped incorrectly, since partial-payment amounts are read separately from order `paymentStatus` elsewhere in `financial-report-service.ts`).

**Controls landed:**

1. `TabService.deleteTab`'s `revertPayment` branch refuses (server-side, not just UI-disabled) when `tab.partialPayments.length > 0`, directing the operator to reconcile those payments manually — explicit v1 scope limitation, not silent mishandling.
2. Unit test (`tab-service.delete-payment-revert.test.ts`, "refuses revertPayment when the tab has partial payments") and e2e test (`delete-tab-payment-revert.spec.ts`, AC7) both prove the refusal fires and the tab can still be deleted via the inventory-revert choice.

**Residual risk:** Low × medium. Full partial-payment reversal is explicitly out of scope for REQ-096 (plan §2) — tracked as a known limitation, not a residual defect.

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC3.2 (risk identification — known limitation documented rather than silently absorbed).

---

### R-017 — Payment-revert checkbox used to disguise an unauthorized refund without evidence (REQ-096)

**Status:** ACCEPTED
**Opened:** 2026-07-28
**Owner:** WGB maintainer
**Review due:** 2027-07-28 (annual review, or immediately if payment-provider refund API integration is added)

**The risk:** The payment-revert mechanic only flips `paymentStatus` for reporting purposes — the actual monetary refund remains a manual, out-of-band process (matching the existing precedent in `communication-actions.ts`). An admin could use it to make a report "look correct" without a genuine refund having occurred, or vice versa, with no built-in reconciliation against the manual refund actually happening.

**Required controls before implementation proceeds:**

1. `order.delete`/`tab.delete` audit-log entries explicitly record `revertPayment`/`paymentReverted` booleans and the acting user, per AC8 — the existing append-only audit log is the control (unchanged mechanism, extended detail fields).
2. No new control is introduced to verify the manual refund actually occurred outside the app — this REQ does not change that existing gap (pre-existing in the `communication-actions.ts` precedent) and is explicitly out of scope (plan §2, "Payment provider refund API integration").

**Residual risk:** ACCEPTED as a pre-existing operational control (manual refund reconciliation is a business process, not an application control) rather than newly introduced by this REQ. Re-validate if payment-provider refund API integration is ever added.

**Framework cross-references:** SOC 2 CC5.1 (control activities); ISO 27001 A.8.25.

---

### R-023 — Same first-seen-price accumulation defect may exist in other financial report functions (REQ-100)

**Status:** MITIGATED (updated Iteration 2, 2026-09-04)
**Opened:** 2026-08-27
**Owner:** WGB maintainer
**Review due:** 2027-08-27 (annual review)

**The risk:** `FinancialReportService.generateMainCategoryReport()` aggregated order line items into a `Map` keyed by `menuItemId`; on a repeat item it correctly accumulated `quantity` but froze `price`/`costPerUnit` at whichever order line was seen first, so an item sold at more than one price within a reporting window (half- vs full-portion pricing, or a mid-window menu price change) was under/over-counted as `(first-seen price) × (total summed quantity)` instead of the sum of each line's actual revenue/cost. This entry was opened when REQ-100's original fix covered `generateMainCategoryReport()` only, flagging that other per-item aggregation functions in the same file were **not audited** for the same pattern.

**What was confirmed:** the operator found `/dashboard/reports/daily` (the Daily Financial Report — in fact the actual page the original bug report's screenshot came from) still exhibiting the exact symptom after the original fix deployed to UAT. Investigation confirmed `generateDailySummary()` carried an independent copy of the identical bug, and a third copy existed in `generateDateRangeReport()` (its own code comment read "same logic as daily report").

**Controls landed:**

1. Extracted the accumulation logic into one shared, tested private helper — `FinancialReportService.aggregateItemsIntoCategories()` — accumulating `revenue`/`cost` per order line (preferring each line's own `subtotal`) rather than deriving totals from a single stored price at the end.
2. `generateDailySummary()` and `generateDateRangeReport()` both refactored to call the shared helper instead of each carrying their own copy of the buggy loop — structurally prevents a fourth independent copy of this defect.
3. 2 new unit tests (one per function) in `__tests__/services/financial-report-service.dynamic-main-categories.test.ts`, reproducing the exact multi-price scenario; all 3 pre-existing tests in that file, and the full unit suite (1384 tests), continue to pass.
4. Operator independently verified the corrected figures directly against live UAT data for the exact business date/category from the original bug report (₦32,000 total, ₦15,500 Beef line — matching expected).

**Iteration 2 (REQ-101, 2026-09-04, discovered via issue #689):** the Iteration 1 "Low × low" residual rating was premature — it verified that per-line _revenue summation_ was correct, but did not audit per-line _identity/grouping_. The shared `aggregateItemsIntoCategories()` helper (and the structurally-identical map in `generateMainCategoryReport()`) keyed its aggregation `Map` by `menuItemId` alone, so an item sold at full portion (₦1000) and half portion (₦500) — same `menuItemId`, different `portionSize` — was correctly summed but blended into a single displayed row, producing a quantity-weighted average price (₦940) that doesn't match any actual sale price. Verified against production-synced UAT data: "Peppered Meat" — 54 lines at ₦1000 (`portionSize: 'full'`), 16 lines at ₦500 (`portionSize: 'half'`), none price-overridden; `menuitempricehistories` confirms no price change in the window, ruling out the Iteration-1 defect class.

**Controls landed (Iteration 2):**

1. Both aggregation maps (`aggregateItemsIntoCategories()` and `generateMainCategoryReport()`) re-keyed by `${menuItemId}:${portionSize ?? 'full'}` instead of `menuItemId` alone.
2. Resulting rows for a non-full portion get a display-name suffix (`(Half)` / `(Quarter)`) so the report reads as two distinct SKUs rather than one blended row.
3. New unit tests pin both the fixed behaviour (mixed-portion split) and the REQ-100 regression case (same-portion, different price → still blended into one row, unaffected by this change).
4. SRS REQ-REPORT-001 and REQ-MENUMGT-006 updated with an explicit per-`portionSize` row-splitting Given/When/Then (the prior wording only required correct _summation_, silent on row granularity — the actual gap).

**Residual risk (revised):** Low × low retained — but the Iteration-1 rating is now understood to have covered only the summation half of the "multi-line-per-item" surface, not the grouping/identity half. No further known dimension (price override, mid-window price change, portion size) remains unaudited for this pair of aggregation functions as of Iteration 2.

**Framework cross-references:** ISO 27001 A.8.25 (secure SDLC — arithmetic correctness in a financial calculation path, same clause R-018 closed under).

**Cross-links:** [REQ-100 implementation plan](plans/REQ-100/implementation-plan.md); [REQ-101 implementation plan](plans/REQ-101/implementation-plan.md); [#676](https://github.com/metasession-dev/wawagardenbar-app/issues/676); [#689](https://github.com/metasession-dev/wawagardenbar-app/issues/689); SRS REQ-MENUMGT-006, REQ-REPORT-001.

---

### R-018 — Silent under-charging on admin-created portioned orders (REQ-097)

**Status:** MITIGATED
**Opened:** 2026-07-30
**Owner:** WGB maintainer
**Review due:** 2027-07-30 (annual review)

**The risk:** The portion surcharge configured on a menu item (`halfPortionSurcharge`/`quarterPortionSurcharge`) was never persisted to any order created via Admin Express Create Order, Admin Order Edit, or the public checkout API — `MenuItemForReconcile` and `computeLineTotal` had no path for it. Real revenue was silently lost on every such order, with no error, no log entry, and no discrepancy visible anywhere except a manual reconciliation against the menu editor's own displayed price. Compounding this, the picker's own preview showed an inflated (wrong-in-the-other-direction) price, so staff had no reliable number to sanity-check against at the point of sale.

**Controls landed:**

1. `MenuItemForReconcile` (`lib/order-line-totals.ts`) extended to carry `portionOptions`; the shared reconciler resolves the flat portion surcharge for the selected size from the menu item, never from the client request.
2. `computeLineTotal` (`lib/cart-line-math.ts`) gains an optional flat `portionSurcharge` term, added after the percentage fraction is applied to base price and scaled by quantity, but not itself fractioned — matching the already-correct reference implementations in `menu-item-edit-form.tsx` and `menu-item-detail-modal.tsx`.
3. All three consumers of the reconciler (`express-actions.ts`, `order-edit-actions.ts`, `app/api/public/orders/route.ts`) updated in lock-step so the fix can't drift back out of sync across the duplicated per-line persistence math.
4. Portion-picker preview (`portion-picker-dialog.tsx`, `create-order/page.tsx`) corrected to the same formula, so the number staff see at pick time matches what's actually charged.
5. Unit tests cover a non-zero portion surcharge in `cart-line-math.test.ts` and `order-line-totals.test.ts`, plus an admin-flow test asserting the persisted price.

**Residual risk:** Low × low — the surcharge is resolved server-side from the menu record keyed by `menuItemId`, never from client input, so there's no new client-tamper surface; the fix is a straightforward additive term verified by unit tests across all four affected files.

**Framework cross-references:** ISO 27001 A.8.25 (secure SDLC — arithmetic correctness in a financial calculation path); SOC 2 CC7.2 (system monitoring / data integrity — the tamper-check tolerance in `reconcileAndValidateOrderLines` is the compensating control that a future regression would trip against, once REQ-097's test cases are in place).

**Cross-links:** [REQ-097 implementation plan](plans/REQ-097/implementation-plan.md); [#613](https://github.com/metasession-dev/wawagardenbar-app/issues/613); SRS REQ-ORDMGT-015, REQ-ORDMGT-016.

---

### R-034 — `csr` granted destructive tab/order-management actions previously restricted to admin/super-admin

**Status:** ACCEPTED
**Opened:** 2026-09-29 (REQ-109)
**Owner:** WGB maintainer
**Review due:** 2027-09-29 (annual review)

**The risk:** REQ-109 widens `csr`'s server-side role checks to match `admin`/`super-admin` across `app/actions/admin/express-actions.ts`, `app/actions/tabs/tab-actions.ts`, and `app/actions/admin/order-management-actions.ts`, so `csr` can now call `deleteOrderAction`, `deleteTabAction`'s general (non-override) path, and `writeOffTabAction` — actions previously restricted to `admin`/`super-admin` only. This is an intentional scope decision (issue [#902](https://github.com/metasession-dev/wawagardenbar-app/issues/902), operator-confirmed), not an oversight, but it is a genuine, real increase in what a `csr` account can do to financial/order records if that account is compromised or misused.

**Mitigations applied in this REQ:**

1. Scope is deliberately narrow: only the general (non-override) delete/write-off/cancel paths are widened; `deleteTabAction`'s `superAdminOverride` path is explicitly excluded and remains `super-admin`-only (see R-035 for the regression risk this could be accidentally loosened too, and its mitigation).
2. Every widened action already writes to `AuditLogService` (unchanged by this REQ) — `csr`-performed deletions, write-offs, and cancellations remain individually attributable by actor, action, and timestamp in the existing audit log, so misuse is detectable after the fact even though not prevented up front.
3. `csr` already had read access to the same tabs/orders data via the dashboard's other cards (Tabs Display, Kitchen Display) before this REQ — this REQ lets `csr` _act_ on data it could already see, not see new data.

**Residual likelihood × impact:** low × medium (likelihood is low — this requires a `csr` account to be compromised or a `csr` staff member to act maliciously/carelessly, and the action is logged; impact if it did occur is real — a wrongly deleted order or written-off tab affects financial reporting and requires manual correction).

**Framework cross-references:** SOC2.CC6.1 (logical access — role-based restriction of destructive actions); SOC2.CC7.2 (system monitoring — audit-log attribution as the compensating control).

**Cross-links:** [REQ-109 implementation plan](plans/REQ-109/implementation-plan.md); [#902](https://github.com/metasession-dev/wawagardenbar-app/issues/902); SRS REQ-ORDMGT-018, REQ-TABMGT-010.

---

### R-035 — Role-guard widening for `csr` could accidentally also loosen the `super-admin`-only delete-tab override

**Status:** MITIGATED
**Opened:** 2026-09-29 (REQ-109)
**Owner:** WGB maintainer
**Review due:** 2027-09-29 (annual review)

**The risk:** REQ-109 edits allowed-role string arrays/checks in up to ten call sites across three action files to admit `csr`. `deleteTabAction` (`app/actions/tabs/tab-actions.ts`) has two independent role checks — a general check (widened to admit `csr`, per R-034) and a separate `superAdminOverride` check (`session.role !== 'super-admin'`) gating a more privileged path (bypassing closed/paid guards, with inventory/payment revert). A careless edit could merge or conflate the two checks, accidentally admitting `csr` or `admin` into the override path. A related, lower-probability risk: a typo in any of the widened checks could admit a role beyond `csr` (e.g. `customer`).

**Mitigations applied in this REQ:**

1. The two `deleteTabAction` checks are edited independently — the general check's allowed-roles list gains `csr`; the `superAdminOverride` check (`tab-actions.ts:674`) is explicitly left untouched, verified by diff review.
2. AC7 (implementation plan §1) adds an explicit regression test asserting `csr` and `admin` are both rejected when `superAdminOverride: true` is passed — this is a permanent regression guard, not a one-time review.
3. Every other widened check is a small, independently reviewable one-line edit (adding `'csr'` to an existing array/condition); unit/integration tests assert `customer`-role and unauthenticated callers remain rejected on every widened action.

**Residual likelihood × impact:** low × high (the explicit AC7 regression test substantially reduces likelihood of this shipping or persisting undetected; impact would be high if it did — the override path bypasses financial guards intentionally reserved for the most trusted role).

**Framework cross-references:** SOC2.CC6.1 (logical access — segregation between general and privileged-override permission tiers); ISO27001.A.8.25 (secure SDLC — regression test as a durable control against future re-introduction).

**Cross-links:** [REQ-109 implementation plan](plans/REQ-109/implementation-plan.md); [#902](https://github.com/metasession-dev/wawagardenbar-app/issues/902); SRS REQ-TABMGT-010, REQ-TABMGT-004 (unchanged override behaviour).

---

## Closed

### R-002 — `xlsx` (SheetJS) high advisory — CLOSED (REQ-041, 2026-05-24)

**Original gap (accepted at onboarding 2026-05-24):** `xlsx` `^0.18.5` carried two high CVEs — CVE-2023-30533 (prototype pollution) and CVE-2024-22363 (ReDoS) — reachable via the expense-import parse path (`XLSX.read` on uploaded files in `app/actions/expenses/csv-import-actions.ts`). No fix exists on the npm registry (SheetJS publishes patched builds only via its CDN), so `npm audit fix` could not resolve it; `xlsx` was whitelisted in `sdlc-config.json` `accepted_dep_risks` to let onboarding proceed.

**Resolution (REQ-041, 2026-05-24):** Pinned `xlsx` to the patched SheetJS CDN build **0.20.3** (≥ 0.19.3 and ≥ 0.20.2, fixing both CVEs) in `package.json`; lockfile refreshed. `npm audit --audit-level=high` now exits 0 — `xlsx` is no longer flagged at any level (7 residual moderate advisories remain, below the `--audit-level=high` gate). `xlsx` removed from `accepted_dep_risks` and `ci.yml` regenerated, so the dependency-audit gate is now fully strict (hard-fails on any unaccepted high/critical). Evidence: `compliance/evidence/REQ-041/`.

### R-009 — Per-item deduction contract change breaks callers if return type assumption leaks (REQ-087)

**Accepted:** 2026-06-28
**Severity:** low × high
**Owner:** WGB maintainer

**The gap:** `deductStockForOrder` changed from `Promise<void>` (throws on failure) to `Promise<IDeductionResult>` (returns structured result object). Any future caller that assumes the old throw-on-failure contract would silently ignore failures instead of catching the throw.

**Mitigations landed in this REQ:**

1. Only two callers exist: `completeOrder` (order-service.ts) and `reconcileMissedDeductions` (inventory-service.ts). Both updated to consume `IDeductionResult`.
2. 7 new unit tests verify both callers handle the result object correctly (partial failure, skip-on-retry, all-succeed).
3. TypeScript compiler enforces the new return type — any missed caller would fail `tsc --noEmit`.

**Residual likelihood × impact:** low × high (TypeScript type system prevents silent contract violations; residual risk is a future caller using `any` typing to bypass the compiler check)

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC — contract change in financial data path); SOC2.CC3.2 (risk identification)

**Review due:** 2027-06-28 (annual review — verify no new callers bypass type checking)

**Cross-links:** [REQ-087 implementation plan](evidence/REQ-087/implementation-plan.md); [#411](https://github.com/metasession-dev/wawagardenbar-app/issues/411); SRS REQ-INV-012, REQ-INV-013.

---

### R-010 — Existing orders without `inventoryDeductionDetails` field cause null-reference errors (REQ-087)

**Accepted:** 2026-06-28
**Severity:** low × medium
**Owner:** WGB maintainer

**The gap:** Existing orders in production do not have the `inventoryDeductionDetails` subdocument array. Code that accesses this field without a null/empty check could throw a null-reference error.

**Mitigations landed in this REQ:**

1. Mongoose schema defines `inventoryDeductionDetails` with `default: []` — existing documents get an empty array on access.
2. `reconcileMissedDeductions` iterates only items in the array; empty array = treat all items as pending (existing behaviour preserved).
3. Unit test `AC2 — skip-on-retry` verifies backward-compatible behaviour with empty `inventoryDeductionDetails`.

**Residual likelihood × impact:** low × medium (Mongoose default handles the gap; residual risk is direct MongoDB queries bypassing Mongoose schema defaults)

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC — schema backward compatibility); SOC2.CC3.2 (risk identification)

**Review due:** 2027-06-28 (annual review — verify no direct MongoDB queries assume field presence)

**Cross-links:** [REQ-087 implementation plan](evidence/REQ-087/implementation-plan.md); [#411](https://github.com/metasession-dev/wawagardenbar-app/issues/411); SRS REQ-INV-012.

---

### R-011 — Price override bypass via customer flow after removal from cart UI (REQ-089)

**Status:** MITIGATED
**Opened:** 2026-07-02 (REQ-089)
**Owner:** WGB maintainer

**The gap:** Price override is being removed from the customer-facing cart UI. The cart store methods (`overrideItemPrice`/`resetItemPrice`) remain for admin surfaces. A determined user could potentially call these methods via browser dev tools, bypassing the UI removal.

**Mitigations applied in this REQ:**

1. Customer-facing `cart-item.tsx` no longer renders the override button or `PriceOverrideDialog` — no UI path to trigger the methods.
2. `menu-item-detail-modal.tsx` no longer forwards `allowManualPriceOverride` to cart lines — the flag is not present in customer cart data.
3. Server-side `reconcileAndValidateOrderLines` recomputes prices from the menu — client-supplied prices are ignored unless an explicit admin override path is used in the server action.
4. `expressCreateOrderAction` and `updateOrderItemsAction` require admin session — price override fields are only accepted when the session role is admin/super-admin.

**Residual likelihood × impact:** low × high (UI removal + server-side validation makes bypass unlikely; if bypassed, financial impact is high)

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC — price override removal from customer surface); SOC2.CC3.2 (risk identification); SOC2.CC7.1 (system monitoring — server-side price recompute is the monitoring control)

**Review due:** 2027-07-02 (annual review — verify no new customer components call override methods)

**Cross-links:** [REQ-089 implementation plan](plans/REQ-089/implementation-plan.md); [#452](https://github.com/metasession-dev/wawagardenbar-app/issues/452); SRS REQ-ORDMGT-011.

---

### R-012 — Financial-history attribution and migration integrity (REQ-094)

**Status:** OPEN
**Opened:** 2026-07-18
**Owner:** WGB maintainer
**Review due:** Before REQ-094 plan approval and again at production review.

**The risk:** Profitability and category reports currently derive some historical category information from the current menu item and use inconsistent date conventions. A menu reclassification or server-timezone difference can therefore alter the apparent history of financial activity. A migration that writes current category data without provenance would make that misstatement harder to detect.

**Required controls before implementation proceeds:**

1. Persist immutable main-category and category snapshots for new order items at sale time.
2. Use one WAT business-date contract across profitability, Daily, per-main-category, and snapshot flows.
3. Make the legacy fallback visible to reviewers; it must not be described as sale-time history.
4. Make the migration dry-runnable, idempotent, counted, and non-destructive, with an explicit rollback/read-path strategy.
5. Prove the contract with boundary, reclassification, category-filter, migration, and authorisation tests.

**Residual risk:** Pending plan approval and evidence from the controls above. No migration may run against production before independent review.

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC3.2; SOC 2 CC8.1; ISO 29119 §3.4.

**Cross-links:** [REQ-094 implementation plan](plans/REQ-094/implementation-plan.md); [#439](https://github.com/metasession-dev/wawagardenbar-app/issues/439); [#514](https://github.com/metasession-dev/wawagardenbar-app/issues/514); SRS REQ-REPORT-002, REQ-REPORT-003, REQ-INV-003, REQ-INV-007.

---

### R-019 — Write-off action misused to hide unpaid revenue as bad debt (REQ-098)

**Status:** MITIGATED
**Opened:** 2026-08-03
**Owner:** WGB maintainer
**Review due:** 2027-08-03 (annual review)

**The risk:** Unlike `deleteTab`, `writeOffTab` is deliberately designed to accept tabs with `partialPayments` — the exact shape of a legitimately dormant tab, but also the exact shape a dishonest staff member could exploit to reclassify real, collectible unpaid revenue as "written off" rather than chasing payment or escalating it, quietly reducing what the business appears to be owed.

**Controls landed:**

1. Server-side RBAC gate identical to `deleteTabAction` (admin/super-admin only) — never trust client-side UI gating alone. Proven by `__tests__/actions/tabs/tab-actions.write-off.test.ts`.
2. `reason` is a required field at both the service-method signature and the UI dialog — no silent/blank write-off. Proven by `__tests__/services/tab-service.write-off.test.ts` ("requires a non-empty reason").
3. Every write-off writes an audit-log entry (`tab.write_off`) recording the acting user, reason, and amount — the same append-only audit log already used for `tab.delete`/`order.cancel`. Proven by `__tests__/services/tab-service.write-off.test.ts` ("writes a tab.write_off audit log entry").
4. The dormancy incident (R-021 below) surfaces long-open tabs to a manager proactively, rather than relying solely on staff self-reporting a write-off need — a structural check against a tab quietly aging past the point a manager would notice.

**Residual risk:** Low × medium — server-side gate is proven by test, matching an existing shipped pattern (`deleteTabAction`). Does not add reconciliation against write-off volume/frequency by staff member — worth a follow-up issue if abuse patterns are ever suspected (out of scope for REQ-098, which is additive-only).

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC6.1 (logical access controls); SOC 2 CC5.1 (control activities).

**Cross-links:** [REQ-098 implementation plan](plans/REQ-098/implementation-plan.md); [#626](https://github.com/metasession-dev/wawagardenbar-app/issues/626); SRS REQ-TABMGT-007.

---

### R-020 — One-time remediation script writes off tabs/orders outside the intended 2026-07-31 contamination event (REQ-098)

**Status:** MITIGATED (script not yet run against production)
**Opened:** 2026-08-03
**Owner:** WGB maintainer
**Review due:** Before the remediation script is run against production; not a recurring/annual review item since this is a one-time script.

**The risk:** `scripts/write-off-dormant-tabs-2026-07-31.ts` is scoped narrowly to the specific 2026-07-31 bulk-manual-close contamination event, selecting on business-date window + a `createdAt`-before-`paidAt` gap threshold. An overly loose selection criterion, an off-by-one on the business-date window, or running the script twice against different environments could write off tabs/orders that were never part of the actual contamination — a direct, hard-to-reverse (without a backup) misstatement of production financial records.

**Controls landed:**

1. Selection criteria hard-coded to the exact business-date window (`businessDateQueryRange('2026-07-31','2026-07-31', cutoffTime)`) AND a `createdAt`-before-`paidAt` gap threshold of **30+ days** (operator-confirmed 2026-08-03) matching the known contamination profile — not a general-purpose/parameterized bulk tool.
2. `mongodump` backup of the `tabs`/`orders` collections to a timestamped directory immediately before the confirmed-write step, mirroring `scripts/sync-prod-to-uat.sh`'s backup pattern — the data-level rollback path.
3. Dry-run mode prints the exact candidate tab/order list + amounts before any write; the confirmed-write step requires an explicit typed `yes`, mirroring `sync-prod-to-uat.sh`'s confirmation pattern.
4. The script is idempotent on rerun — a tab already `'written-off'` is skipped, not re-processed, so an accidental second invocation is a no-op rather than a double-write-off. Proven by `__tests__/scripts/write-off-dormant-tabs-2026-07-31.test.ts` ("is idempotent...").
5. Dry-run test against a seeded fixture matching the 51-order profile (`__tests__/scripts/write-off-dormant-tabs-2026-07-31.test.ts`) proves the selection criteria — boundary-tested at exactly 30 days and 29 days 23 hours.

**Residual risk:** Low × high — selection logic proven correct by test; the confirmed-write mode has not yet been run against production. No invocation of the confirmed-write mode may occur before the dry-run output has been reviewed by the operator against the known 51-tab list from the original incident.

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.2 (system monitoring / data integrity); SOC 2 CC8.1 (change management).

**Cross-links:** [REQ-098 implementation plan](plans/REQ-098/implementation-plan.md); [#626](https://github.com/metasession-dev/wawagardenbar-app/issues/626); ADR-003.

---

### R-021 — Dormant-tab incident scan false positives / alert fatigue (REQ-098)

**Status:** MITIGATED
**Opened:** 2026-08-03
**Owner:** WGB maintainer
**Review due:** 2027-08-03 (annual review)

**The risk:** A poorly-tuned dormancy threshold or missing dedup could flood `/dashboard/incidents` with `dormant_open_tab` rows, training managers to ignore the incidents surface generally (the same alert-fatigue failure mode the existing `stale_paid_order` kind already had to guard against).

**Controls landed:**

1. `scanDormantOpenTabs` dedups per 24h window via the existing `IncidentEventService.dedupRecent` mechanism — identical to `scanStalePaidOrders`'s already-shipped pattern. Proven by `__tests__/services/tab-service.dormant-scan.test.ts` ("dedups per 24h window").
2. The dormancy threshold is configurable (default 24h) via `SystemSettingsModel`, not hard-coded, so an operator can tune it without a code change if the default proves too sensitive for this venue's actual table-turnover patterns.

**Residual risk:** Low × low — this mirrors an already-shipped, already-tuned pattern (`stale_paid_order`/REQ-INV-011) rather than introducing a novel scanning mechanism.

**Framework cross-references:** SOC 2 CC7.1 (system monitoring).

**Cross-links:** [REQ-098 implementation plan](plans/REQ-098/implementation-plan.md); [#626](https://github.com/metasession-dev/wawagardenbar-app/issues/626); SRS REQ-INV-019.

---

### R-022 — Double write-off or missing refusal corrupts the write-off audit trail (REQ-098)

**Status:** MITIGATED
**Opened:** 2026-08-03
**Owner:** WGB maintainer
**Review due:** 2027-08-03 (annual review)

**The risk:** If `writeOffTab` doesn't robustly refuse re-invocation on an already-`'written-off'` tab, a double-click, retried request, or the one-time remediation script's idempotent-rerun path could overwrite the original `writeOff` record (amount/reason/actor/timestamp) with a second one, destroying the original audit trail of who wrote the tab off and why.

**Controls landed:**

1. `writeOffTab` explicitly refuses (throws) when `tab.paymentStatus === 'written-off'` already, mirroring `completeTabPaymentManually`'s existing-`'paid'` refusal pattern.
2. Unit test proves the refusal fires on a second invocation and the original `writeOff` subdocument is unmodified — `__tests__/services/tab-service.write-off.test.ts` ("refuses to write off a tab that is already written-off").
3. The remediation script (R-020) treats "already written off" as a skip condition, not an error or a re-write, on rerun — proven by `__tests__/scripts/write-off-dormant-tabs-2026-07-31.test.ts`.

**Residual risk:** Pending implementation and evidence from the controls above; structurally mirrors an already-shipped idempotency pattern (R-014).

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.2 (system monitoring / data integrity).

**Cross-links:** [REQ-098 implementation plan](plans/REQ-098/implementation-plan.md); [#626](https://github.com/metasession-dev/wawagardenbar-app/issues/626); ADR-003.

---

### R-024 — Time-window price precedence bug charges the wrong price (REQ-102)

**Status:** OPEN
**Opened:** 2026-09-04
**Owner:** WGB maintainer
**Review due:** 2027-09-04 (annual review)

**The risk:** REQ-102 adds a happy-hour price and a show price on top of the existing default price, each activated by its own independently-configurable daily window, with a defined precedence (happy-hour > show > default) when windows overlap. A bug in this precedence logic charges the wrong price at the point of sale — unlike REQ-100/R-023's reporting-only defect, this has immediate financial impact (over/undercharging) the moment it ships, which is the reason this REQ is classified HIGH rather than MEDIUM.

**Mitigations planned in this REQ:**

1. Precedence is centralized in one function, `SettingsService.resolveActivePriceField()`, per ADR-004 — every consumer (order reconciler, public menu display, bulk-edit page) calls this one function rather than re-implementing the comparison.
2. Unit tests cover all four window-state combinations (neither active / show-only / happy-hour-only / both active) directly against `resolveActivePriceField()` and against `reconcileAndValidateOrderLines()`.
3. Manual smoke test after deploy: enable the happy-hour window briefly, place a real test order via both POS and public checkout, confirm charged price matches.

**Residual likelihood × impact:** low × high (centralized, unit-tested resolution function makes a precedence bug unlikely; if one ships, financial impact is high — same impact profile as R-023, smaller likelihood due to the single-function design)

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC — arithmetic/logical correctness in a financial calculation path, same clause R-018/R-023 closed under); SOC2.CC7.1 (system monitoring — unit test suite as the control)

**Cross-links:** [REQ-102 implementation plan](plans/REQ-102/implementation-plan.md); [#696](https://github.com/metasession-dev/wawagardenbar-app/issues/696); ADR-004; R-023 (prior financial-calculation defect in the same order-pricing lineage).

---

### R-025 — Missing `showPrice`/`happyHourPrice` on legacy documents breaks order creation (REQ-102)

**Status:** OPEN — CONFIRMED LIVE, MITIGATED
**Opened:** 2026-09-04
**Owner:** WGB maintainer
**Review due:** 2027-09-04 (annual review)

**The risk:** `showPrice` and `happyHourPrice` are added as required fields on `MenuItem`. Every menu item created before this REQ shipped lacks both fields. If any order-creating or price-display code path reads `menuItem.showPrice`/`menuItem.happyHourPrice` before a migration backfills them, the read resolves to `undefined`, which could either throw (if strictly typed/validated) or silently charge `NaN`/`0` — both are order-creation-breaking failure modes on the entire existing menu, not a narrow edge case.

**2026-09-05 update — materialized on Railway UAT:** A super-admin hit "This page couldn't load" navigating to `/dashboard/menu/edit-all`, confirming the predicted failure mode against pre-migration legacy menu items via `.lean()` reads (which bypass Mongoose schema defaults). Fixed same-day with `?? price` fallbacks at all five read sites (`services/category-service.ts` ×5 call sites, both menu-item edit pages, `lib/order-line-totals.ts`) plus a regression-pin unit test (`__tests__/lib/order-line-totals.price-windows.test.ts`). This is a defensive stopgap, not the permanent fix — see mitigation 1 below, still pending as an operator action.

**Mitigations planned in this REQ:**

1. A one-off migration script (`scripts/migrate-show-happy-hour-prices.ts`) backfills `showPrice = price` and `happyHourPrice = price` for every `MenuItem` document missing them. **Not yet run against UAT/prod — pending operator action**, tracked in the release ticket.
2. Manual verification against a dev DB copy confirms every `MenuItem` has non-null `showPrice`/`happyHourPrice` after the migration runs, before the change reaches `develop`.
3. **Added 2026-09-05:** `?? price` fallback at every read site, so the app no longer crashes on legacy documents even before the backfill runs (see update above).

**Residual likelihood × impact:** low × high (straightforward, verifiable backfill script; if the migration is skipped or fails partially, impact is high — the entire menu could fail to order). Impact of the underlying gap is now bounded by mitigation 3, but the migration remains the authoritative fix — the fallback silently masks stale pricing rather than resolving it.

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC — data migration integrity); SOC2.CC8.1 (change management — migration sequenced before dependent code path)

**Cross-links:** [REQ-102 implementation plan](plans/REQ-102/implementation-plan.md); [#696](https://github.com/metasession-dev/wawagardenbar-app/issues/696); R-012 (prior financial-history migration-integrity precedent, REQ-094).

---

### R-026 — Bulk "Edit All" page broadens blast radius of a compromised/careless super-admin session (REQ-102)

**Status:** OPEN
**Opened:** 2026-09-04
**Owner:** WGB maintainer
**Review due:** 2027-09-04 (annual review)

**The risk:** The new bulk-edit page lets one super-admin session change cost price, all three selling prices, name, category, and availability across the entire menu in a single page, with less friction per-change than the existing single-item flow. A compromised or careless super-admin session can do more damage, faster, through this surface than through the existing per-item Price Management form.

**Mitigations planned in this REQ:**

1. The bulk action reuses the exact same RBAC gate as the existing single-item price action (`super-admin` only) — no new, weaker authorization path is introduced for the bulk surface.
2. Every price change made through the bulk page — like every change made through the single-item form — writes an audited price-history snapshot row via the same generalized `PriceHistoryService` call. No bulk path bypasses the audit trail; a full menu-wide price change is fully reconstructable after the fact from price history.

**Updated by REQ-103 (2026-09-08):** Mitigation #1 above described the _actual shipped_ gate as `super-admin` only, but that gate was a bug — it was supposed to check the `menuManagement` permission (per the permission's own UI description, "Manage menu items, categories, and pricing") and instead hard-coded the role check, which is why `menuManagement`-permitted admins couldn't save at all. REQ-103 fixes the gate to check `menuManagement` as originally intended. This **widens** the actor set for this risk from "super-admin only" to "super-admin or any admin with `permissions.menuManagement === true`" — a materially larger pool of accounts now carries the bulk-edit blast radius described above. This was always the intended design (the permission exists specifically to delegate menu/pricing management), not a new exposure introduced by REQ-103.

**Residual likelihood × impact:** low × high, revised to **low-medium × high** — likelihood ticks up slightly because the actor pool is now `menuManagement`-permitted admins (potentially several accounts) rather than only `super-admin` accounts (typically one or two). Mitigations #1 and #2 above are unchanged and still apply verbatim to the widened actor set — the RBAC gate is still a single, auditable permission check, and the audit trail is still universal. Compensating control: `menuManagement` is a per-admin toggle the super-admin controls (Settings → Manage Permissions) and is off by default (`DEFAULT_ADMIN_PERMISSIONS.menuManagement = false`), so the actor pool is intentionally curated, not "every admin."

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC — no new authorization surface, corrected to the intended one); SOC2.CC7.2 (system monitoring / data integrity — audit trail via price-history snapshots)

**Cross-links:** [REQ-102 implementation plan](plans/REQ-102/implementation-plan.md); [REQ-103 implementation plan](plans/REQ-103/implementation-plan.md); [#696](https://github.com/metasession-dev/wawagardenbar-app/issues/696); [#715](https://github.com/metasession-dev/wawagardenbar-app/issues/715); R-028.

---

### R-027 — Manual price override loses precedence to time-window price resolution (REQ-102)

**Status:** OPEN
**Opened:** 2026-09-04
**Owner:** WGB maintainer
**Review due:** 2027-09-04 (annual review)

**The risk:** REQ-089's manual price override (R-011) is meant to always win when a staff member explicitly sets one. REQ-102 inserts a new window-based price resolution step ahead of the existing override branch in `lib/order-line-totals.ts`. If the new resolution is wired in incorrectly (e.g. ahead of, rather than feeding into, the override check), a staff-entered override could be silently discarded in favour of the happy-hour/show price during an active window.

**Mitigations planned in this REQ:**

1. AC5 pins the expected behaviour explicitly: override wins regardless of window state.
2. The window-resolved `basePrice` is computed and then fed into the existing, otherwise-untouched override branch (`line.priceOverride !== undefined && menuItem.allowManualPriceOverride ? line.priceOverride : basePrice`) — the override branch's structure is unchanged, only what it falls back to changes.
3. A dedicated unit test asserts an override is charged even when the happy-hour window is simultaneously active.

**Residual likelihood × impact:** low × high (single, unchanged conditional structure; a dedicated regression test directly guards this interaction)

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC); SOC2.CC7.1 (system monitoring — regression test as the control)

**Cross-links:** [REQ-102 implementation plan](plans/REQ-102/implementation-plan.md); [#696](https://github.com/metasession-dev/wawagardenbar-app/issues/696); R-011 (the original manual-override control this REQ must not regress); ADR-004.

---

### R-028 — Menu/pricing save actions widen from super-admin-only to menuManagement-permission-holders (REQ-103)

**Status:** OPEN
**Opened:** 2026-09-08
**Owner:** WGB maintainer
**Review due:** 2027-09-08 (annual review)

**The risk:** REQ-103 fixes three save actions (`updateMenuItemRowAction` "Edit All", the new `updatePricingWindowsAction`, and `updateMenuItemPriceAction` single-item Price Management) that were incorrectly hard-coded to `role === 'super-admin'` instead of checking the `menuManagement` permission the feature's own UI description promises. The fix is corrective — it grants access the permission was always meant to grant — but any authorization-gate change carries risk of being implemented incorrectly in a way that either (a) still blocks legitimate `menuManagement` holders (denial-of-service on a real workflow, not a security risk but an availability one) or (b) over-widens and grants save access to sessions that hold neither `super-admin` nor `menuManagement` (a real security regression).

**Mitigations planned in this REQ:**

1. A single, narrowly-scoped `hasSessionPermission(session, permission)` helper is introduced and reused across all three call sites, rather than three independent inline checks — one place to get right, one place to unit-test directly.
2. AC5 (see `compliance/plans/REQ-103/implementation-plan.md` §1) is an explicit negative acceptance criterion: an admin _without_ `menuManagement` must still be rejected on all three save paths — required by unit tests and e2e coverage, not left as an assumption.
3. The new `updatePricingWindowsAction` accepts a narrow, typed input (`{ showPriceWindow, happyHourWindow }` only) rather than passing through an arbitrary request body — AC6 plus a dedicated unit test assert no other `Settings` field can ride along through this new path, closing the exact class of surface-widening the generic `/api/settings` PUT it replaces would have risked if loosened wholesale instead (the issue's own proposed resolution explicitly rejected loosening that generic endpoint).
4. `app/api/settings/route.ts` PUT is deliberately left untouched (still `super-admin`-only) — it also guards unrelated settings (business hours, fees, delivery config) that must not become reachable by `menuManagement` holders. Not touching it removes an entire class of over-widening risk from this REQ's scope.

**Residual likelihood × impact:** low × medium (single shared helper + explicit negative-case tests directly guard the over-widening failure mode; impact is medium because a mis-implementation would affect authorization on a pricing surface, not authentication or data exfiltration)

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC — authorization-gate change with explicit test coverage for both the positive and negative case); SOC2.CC6.1 (logical access controls — permission-based, not role-hard-coded)

**Cross-links:** [REQ-103 implementation plan](plans/REQ-103/implementation-plan.md); [#715](https://github.com/metasession-dev/wawagardenbar-app/issues/715); R-026 (the sibling entry this REQ's actor-set change updates).

---

### R-029 — Cash Position adjustment bypassing the super-admin gate via a direct action call (REQ-106)

**Status:** OPEN
**Opened:** 2026-09-14
**Owner:** WGB maintainer
**Review due:** 2027-09-14 (annual review)

**The risk:** `recordCashPositionAdjustmentAction` is the only write path to the till-balance audit ledger. If the `requireSuperAdmin` guard were mis-implemented or omitted, any admin (not just super-admin) could silently alter the reported Current Cash Position — a financial-reporting integrity issue, not a data-exfiltration one, but one that directly affects a figure the business uses to catch petty-cash discrepancies.

**Mitigations planned in this REQ:**

1. `recordCashPositionAdjustmentAction`/`listCashPositionAdjustmentsAction` enforce `requireSuperAdmin` unconditionally at the action layer — the same guard function already used by `approvePendingExpenseGroupAction`/`assignBatchAction`, not a new bespoke check.
2. Every adjustment is an append-only, fully attributed row (`createdBy`/`createdAt`/optional `note`) — never a silent overwrite of a single mutable value — so even a successful unauthorized write would be individually visible in the audit-trail list, not hidden inside an aggregate.
3. A dedicated unit test asserts a non-super-admin session is rejected by the action before it reaches `CashPositionService.recordAdjustment`.

**Residual likelihood × impact:** low × medium (single reused guard function + explicit negative-case test; impact is medium because it's a reporting-integrity surface, not an authentication or payment-processing one)

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC); SOC2.CC6.1 (logical access controls)

**Cross-links:** [REQ-106 implementation plan](plans/REQ-106/implementation-plan.md); [#769](https://github.com/metasession-dev/wawagardenbar-app/issues/769).

---

### R-030 — Mixed cash/transfer payment methods within one transfer batch causing ambiguous till deduction (REQ-106)

**Status:** OPEN
**Opened:** 2026-09-14
**Owner:** WGB maintainer
**Review due:** 2027-09-14 (annual review)

**The risk:** `PendingExpenseGroup`s can be batched together (`paymentBatchId`) for one shared `confirmTransfer` call. If a batch mixed cash-method and transfer-method groups, `CashPositionService`'s on-demand cash-out calculation (which sums `paymentMethod:'cash'` transferred groups only) would still work correctly per-group — but the shared `transferReference` field's semantics (mandatory bank reference vs. optional cash handover note) become ambiguous for a mixed batch, and the UI's single reference input can't represent both at once.

**Mitigations planned in this REQ:**

1. A batch payment-method homogeneity check is enforced in **both** `assignBatch` (at batch-formation time) and `confirmTransfer` (defense in depth, since a batch could theoretically be re-assigned or `confirmTransfer` called directly against an ad-hoc `groupIds` list) — rejecting the operation with a clear error rather than silently misattributing cash flow or producing an ambiguous UI state.
2. `assignBatch`'s check unions the batch's already-existing members with the newly-added group IDs, not just the incoming array in isolation, closing the batch-reassignment race edge case.
3. Dedicated unit tests cover both rejection paths (mixed batch formation, mixed direct-transfer call).

**Residual likelihood × impact:** low × low (structural validation at two independent call sites; the failure mode if missed is a rejected operation with a clear error, not silent data corruption)

**Framework cross-references:** ISO27001.A.8.25 (secure SDLC — input validation)

**Cross-links:** [REQ-106 implementation plan](plans/REQ-106/implementation-plan.md); [#769](https://github.com/metasession-dev/wawagardenbar-app/issues/769).

---

### R-031 — Backdated cash-position corrections could obscure a genuine shortfall (REQ-106)

**Status:** ACCEPTED
**Opened:** 2026-09-14
**Owner:** WGB maintainer
**Review due:** 2027-09-14 (annual review)

**The risk:** A super-admin can record a `CashPositionAdjustment` with any `effectiveDate`, including one in the past. In principle this lets an admin "correct" the position to a figure that papers over a genuine cash shortfall rather than a legitimate miscount, and the on-demand computation model means the correction takes effect retroactively for any report date on or after `effectiveDate` with no special handling needed to make that "work" — which is also exactly what makes it easy to misuse.

**Mitigations planned in this REQ:**

1. Every adjustment (including backdated ones) is an individually visible, permanently retained row in the audit-trail list — `who`, `when` (both `effectiveDate` and the immutable `createdAt`), `amount`, and an optional `note` — never a silent overwrite. A reviewer comparing `createdAt` against `effectiveDate` can always see that a correction was backdated and by how much.
2. This REQ does not add any additional guard beyond visibility — restricting _who_ can record an adjustment (R-029) and _making every adjustment visible_ are judged sufficient controls for a single-super-admin/solo-operator project; a stronger control (e.g. requiring a second super-admin's countersignature on backdated entries) is explicitly out of scope for this REQ.

**Residual likelihood × impact:** low × medium (the operator-acknowledged trade-off: full visibility deters casual misuse but does not structurally prevent a determined single bad-actor super-admin; accepted because this project has one human operator and the compensating control is the same "one trusted human, full audit log" posture already accepted elsewhere in this project, e.g. the `solo_with_gap` approval-mode control gap)

**Framework cross-references:** SOC2.CC7.2 (system monitoring — audit trail as the primary control, no automated prevention)

**Cross-links:** [REQ-106 implementation plan](plans/REQ-106/implementation-plan.md); [#769](https://github.com/metasession-dev/wawagardenbar-app/issues/769).

### R-032 — Tab orders falsely auto-marked cash-paid on kitchen completion (REQ-108)

**Status:** MITIGATED
**Opened:** 2026-09-21
**Owner:** WGB maintainer
**Review due:** 2027-09-21 (annual review)

**The risk:** `updateOrderStatusAction`'s completion-time auto-cash-mark feature (commit c3731ca) intentionally excludes tab-linked orders via `!order.tabId`, but `order.tabId` was never reliably set by two of three tab-attach code paths (`app/api/public/orders/route.ts`, `expressCreateOrderAction`). The guard failed open, so tab orders were silently marked `paymentStatus: 'paid'`/`paymentMethod: 'cash'` on kitchen completion while their tab was still open/unpaid — corrupting revenue and cash-method reporting and the cash-position tracking feature (REQ-106/107). This is a confirmed, already-occurring production defect, not a hypothetical.

**Mitigations applied in this REQ:**

1. Root-cause fix at the single chokepoint (`TabService.addOrderToTab`) sets `order.tabId` on every attach, present and future, instead of requiring each call site to remember to do it.
2. Defense-in-depth: `updateOrderStatusAction`'s guard also checks `TabModel.exists({ orders: order._id })` independently of `order.tabId`, so the exclusion doesn't rest on a single field staying in sync across two documents — the same failure shape that caused this bug (two independent call sites each individually forgetting) is now structurally harder to reintroduce.
3. Unit tests cover both the non-tab auto-mark (regression guard) and both tab-exclusion paths (`tabId` set, and the `TabModel.exists` fallback — the actual historical bug scenario); an e2e regression test drives a real `expressCreateOrderAction`-attached order through kitchen completion and asserts payment status is untouched.
4. A separate backfill script (written in this REQ, run by the operator afterward — see R-033) will correct existing production/UAT data already affected.

**Residual likelihood × impact:** low × low (two independent enforcement mechanisms — a reliable source-of-truth field plus an independent membership check — cover the identified failure mode; a future change would need to break both simultaneously to reintroduce the bug)

**Framework cross-references:** SOC2.CC7.2 (system monitoring/ops impact — a financial-reporting regression); ISO27001.A.8.25 (secure SDLC — defense-in-depth control design)

**Cross-links:** [REQ-108 implementation plan](plans/REQ-108/implementation-plan.md); [#815](https://github.com/metasession-dev/wawagardenbar-app/issues/815).

---

### R-033 — Backfill script for REQ-108 could incorrectly revert a legitimately-paid order

**Status:** ACCEPTED
**Opened:** 2026-09-21
**Owner:** WGB maintainer
**Review due:** 2027-09-21 (annual review)

**The risk:** `scripts/backfill-order-tabid.ts` (written in REQ-108, executed separately by the operator afterward) offers an opt-in `--revert-false-positives` flag that resets payment fields on orders matching the auto-mark-cash fingerprint. If run against a tab that was subsequently, legitimately paid through the normal `TabService.markTabPaid`/`completeTabPaymentManually` flow after the bug's original false mark, an overly broad match could incorrectly revert a now-genuinely-paid order back to `pending`.

**Mitigations planned in this REQ:**

1. `--revert-false-positives` is opt-in, not the default behavior — the default run only reports candidates for manual review.
2. The revert path is scoped narrowly: only orders on tabs that are still `open` and not `paymentStatus: 'paid'` at the tab level are eligible; orders on already-closed/paid tabs are excluded entirely and left for manual reconciliation.
3. The script is never run automatically as part of this REQ's deployment — it is a deliberate, separate, operator-initiated step, dry-run first against UAT, then production, per this project's existing migration-script practice (e.g. `scripts/backfill-business-dates.ts`).

**Residual likelihood × impact:** low × medium (narrow scoping + opt-in flag + human-reviewed dry-run report substantially reduce likelihood; impact if it did occur is a real, if rare, reintroduced financial-reporting error requiring manual correction)

**Framework cross-references:** SOC2.CC7.2 (change management — controlled, reviewed data migration)

**Cross-links:** [REQ-108 implementation plan](plans/REQ-108/implementation-plan.md); [#815](https://github.com/metasession-dev/wawagardenbar-app/issues/815).

---

### R-036 — `braces@3.0.3` ReDoS advisory has no patched upstream release (REQ-110)

**Status:** ACCEPTED
**Opened:** 2026-10-16 (REQ-110, plan APPROVAL)
**Owner:** WGB maintainer
**Review due:** 2026-11-15 (matches the risk-acceptance expiry in `compliance/security/accepted-vulnerabilities.json`)

**The risk:** `GHSA-vfj7-8cjw-p6xm` (a ReDoS in `braces`) has no fix available — `3.0.3` is the latest published release on npm as of 2026-10-16, so there is nothing to upgrade to. `braces` is a transitive dev/build-tooling dependency (`chokidar`/`fast-glob`/`tailwindcss`/`eslint` chain), not reachable from user input. Unlike the `nodemailer` and `brace-expansion` advisories tracked alongside it in #910 — both resolved outright by REQ-110 — this one remains genuinely open after this REQ ships, since the remediation is entirely upstream-gated.

**Inherent likelihood × impact:** low × low (dev/build-tooling-only execution path; repository-controlled inputs, not attacker-controlled; bounded CI resources)

**Mitigations applied in this REQ:** None available — no patched release exists to adopt. The existing risk acceptance in `compliance/security/accepted-vulnerabilities.json` is renewed (re-verified still the latest release at implementation time) rather than removed.

**Residual likelihood × impact:** low × low (unchanged — no new exposure introduced, no mitigation possible yet)

**Framework cross-references:** ISO27001.A.8.25 (secure development — tracked dependency risk awaiting upstream fix)

**Cross-links:** [REQ-110 implementation plan](plans/REQ-110/implementation-plan.md); [#910](https://github.com/metasession-dev/wawagardenbar-app/issues/910).

---

### R-037 — Account-recovery hint disclosure via WhatsApp (REQ-111)

**Status:** ACCEPTED (v1 design limitation, documented)
**Opened:** 2026-10-20 (REQ-111, plan APPROVAL)
**Owner:** WGB maintainer
**Review due:** 2027-10-20 (annual review, or immediately if a `YES`/`NEW` reply handler for `account_recovery` is ever built)

**The risk:** REQ-111 adds detection that resolves an inbound WhatsApp message's body (email address or order number) to an existing account whose phone differs from the sender's, then sends that account's `account_recovery` template — which reveals the account's last-4 phone digits — to the inbound sender. Order numbers are sequential (`WG` + date + zero-padded counter) and not secret; emails are commonly known or leaked (e.g. via a receipt). An attacker who knows either could trigger the send and learn a real customer's last-4 phone digits. Inherent likelihood medium (both identifiers are low-entropy/guessable or commonly available); inherent impact low-medium (a hint is disclosed, not an account takeover).

**Mitigations applied in this REQ:**

1. The detector only _sends a message_ — it never links the new phone to the account or grants any access. No code anywhere handles the `account_recovery` template's own implied `YES`/`NEW` reply (confirmed by code search), so an attacker who receives the last-4-digit hint gains no further access via this REQ's code.
2. Detection requires an exact DB match (`UserModel.findOne`/`OrderModel.findOne`) on the identifier — a non-matching guess returns no mismatch and falls through to ordinary new-customer handling (proven by AC3/AC4 tests), bounding the blast radius to "this exact identifier belongs to a real account."
3. Explicitly documented in `compliance/plans/REQ-111/implementation-plan.md` §5 and in the PR description as a known, accepted v1 limitation — not a silently-introduced gap.

**Residual likelihood × impact:** medium × low (the disclosure itself is still possible — this REQ does not prevent an attacker who knows a valid email/order number from triggering the hint — but the impact ceiling is "learn last-4 digits," not "gain account access," since no reply-handling code exists to escalate further).

**Required control before any future escalation:** a future handler for the `account_recovery` template's `YES`/`NEW` reply must require a second factor (e.g. re-verification via PIN sent to the _original_ phone) before linking the new phone or granting any access — email/order-number knowledge alone is forgeable and must never be sufficient on its own. This is a precondition for closing this risk further, not optional hardening.

**Framework cross-references:** ISO 27001 A.8.25 (secure development life cycle — information disclosure via a new messaging surface); SOC 2 CC3.2 (risk identification — documented acceptance rather than silent exposure).

**Cross-links:** [REQ-111 implementation plan](plans/REQ-111/implementation-plan.md); [#933](https://github.com/metasession-dev/wawagardenbar-app/issues/933); SRS REQ-WA-007.

### R-038 — `zod@3.25.76` memory-exhaustion advisory GHSA-mrhx-c7xc-m3w5 (REQ-114)

**Status:** OPEN — becomes MITIGATED when REQ-114 merges to `develop` with the dependency-audit gate green
**Opened:** 2026-10-23 (REQ-114, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-11-23 (monthly while OPEN)

**The risk:** GHSA-mrhx-c7xc-m3w5 (high), published 2026-10-23: _"Zod can exhaust memory while validating oversized constrained collections"_, affecting every `zod <4.6.6`. The app runs zod server-side in server actions (`app/actions/profile/profile-actions.ts`, `app/actions/admin/{menu,reward-rules}-actions.ts`), so a crafted oversized payload could tie up memory on the Node process. Inherent likelihood low-medium (most zod use is client-side form validation; server-side schemas sit behind authentication, and Next.js caps server-action bodies); inherent impact medium (process memory pressure → degraded or restarted app). The CI dependency-audit gate fails closed on it, blocking every PR into `develop` until it is resolved.

**Mitigations applied in REQ-114:**

1. Upgrade `zod` to `^4.6.7` (first patched release 4.6.6) and `@hookform/resolvers` to `^5.9.2` (required for zod 4).
2. Operator chose to fix rather than risk-accept (2026-10-23), so no `accepted-vulnerabilities.json` exception is added.

**Residual likelihood × impact:** low × low once merged (patched release; gate re-run green).

**Framework cross-references:** ISO 27001 A.8.8 (management of technical vulnerabilities); ISO 27001 A.8.25 (secure development life cycle); SOC 2 CC7.1 (vulnerability identification).

**Cross-links:** [REQ-114 implementation plan](plans/REQ-114/implementation-plan.md); [#956](https://github.com/metasession-dev/wawagardenbar-app/issues/956); R-039 (regression risk introduced by the fix); unblocks REQ-113 (#954).

### R-039 — Validation behaviour change from the zod 3 → 4 major upgrade (REQ-114)

**Status:** OPEN — operator to move to MITIGATED at Stage 3 if the controls below are demonstrated
**Opened:** 2026-10-23 (REQ-114, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-11-23 (monthly while OPEN)

**The risk:** Fixing R-038 swaps the validation library under 41 files, including login, guest checkout, customer and tab checkout, payment settings, profile and address forms, and three server actions. zod 4 changes behaviour that still compiles: default error-message text, stricter `.email()`/`.url()` parsing, `.default()` inside `.optional()`, and `z.number()` rejecting `Infinity`. Two failure directions: (a) **invalid input accepted**, where a rule silently loosens and bad data reaches the database or a payment/checkout path; (b) **valid input rejected**, where a stricter check blocks a real customer from logging in or checking out. Two major-version bumps also widen the supply-chain surface slightly, though both are the same maintained packages already in the tree. Inherent likelihood medium (major-version semantics changes are common); inherent impact medium-high (checkout and login are revenue and access paths).

**Mitigations planned in REQ-114:**

1. Type-check catches every removed/renamed API (34 errors in 19 files found by a trial install).
2. Error customisations migrated semantics-preservingly: v3 `required_error` becomes a v4 `error` callback that fires only for `undefined` input with the same message.
3. Default-message and behaviour audit of every validator without a custom message, plus every `.email()`/`.url()` use; v3 messages pinned where v4's differ.
4. New unit tests asserting accept/reject and exact messages for the server-action schemas and audited validators; full existing unit suite, unweakened.
5. Full E2E regression (login, checkout, profile, expenses, settings flows) compared against `develop`.
6. Lockfile pins the exact versions.

**Residual likelihood × impact:** low × medium if controls 1–5 pass (to be confirmed by the operator at Stage 3).

**Framework cross-references:** ISO 27001 A.8.25 (secure development life cycle); ISO 27001 A.8.29 (security testing in development and acceptance); SOC 2 CC8.1 (change management).

**Cross-links:** [REQ-114 implementation plan](plans/REQ-114/implementation-plan.md); [#956](https://github.com/metasession-dev/wawagardenbar-app/issues/956); R-038.

### R-040 — Weak customer sign-in PIN: 4 digits from a non-cryptographic RNG (REQ-115)

**Status:** OPEN — operator to move to MITIGATED at Stage 3 once the controls below are demonstrated
**Opened:** 2026-10-24 (REQ-115, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-11-24 (monthly while OPEN)

**The risk:** Customer sign-in PINs are 4 digits (10^4 values) generated with `Math.random`, which is predictable. An attacker who knows a customer's phone number can guess a PIN within its 10-minute validity. Meta now also rejects authentication sends that are not exactly 6 digits, so the weakness cannot simply be left in place.

**Mitigations planned in REQ-115:**

1. PIN is 6 digits from `crypto.randomInt(0, 1_000_000)`, zero-padded.
2. Verify actions and the login form reject anything that is not exactly 6 digits with the normal invalid-PIN message; 4-digit PINs already issued expire with `pinExpiresAt`.
3. Unit tests for generation (length, charset, padding) and for rejection of 4-digit entries.
4. Residual gap, tracked: no per-phone attempt limit on PIN verification. That is addressed in WA-04 (#966), which owns PIN hardening. Taken on by REQ-117 and tracked as R-047.

**Residual likelihood × impact:** low × high until WA-04 adds attempt limiting; medium × high would apply without control 1 (to be confirmed by the operator at Stage 3).

**Framework cross-references:** ISO 27001 A.8.5 (secure authentication); ISO 27001 A.8.25 (secure development life cycle); SOC 2 CC6.1 (logical access).

**Cross-links:** [REQ-115 implementation plan](plans/REQ-115/implementation-plan.md); [#963](https://github.com/metasession-dev/wawagardenbar-app/issues/963); WA-04 [#966](https://github.com/metasession-dev/wawagardenbar-app/issues/966); R-037.

### R-041 — Phone normalisation collides or mis-matches accounts (REQ-115, ADR-006)

**Status:** OPEN — operator to move to MITIGATED once the migration dry-run report has been reviewed on UAT
**Opened:** 2026-10-24 (REQ-115, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-11-24 (monthly while OPEN)

**The risk:** Phone is the sign-in identity. Rewriting stored numbers to one format, and matching inbound WhatsApp senders by the same format, can make two existing accounts resolve to the same number, or route a sender to the wrong account. A careless merge of duplicates would hand one person's orders and data to another.

**Mitigations planned in REQ-115:**

1. The migration script never merges or deletes; it reports duplicates and leaves both accounts unchanged.
2. Dry-run is the default; applying requires an explicit flag, and a before/after file is written so values can be restored.
3. The same `normalizePhone` is applied to both the stored value and the lookup input.
4. The operator runs the migration only after UAT approval and reviews the duplicate report first.
5. Unit tests for the format cases and an e2e test that a `+234…` user is found from a `234…` sender with no second user created.

**Residual likelihood × impact:** low × medium (to be confirmed by the operator at Stage 3).

**Framework cross-references:** ISO 27001 A.8.25; ISO 27001 A.5.15 (access control); GDPR Art. 5(1)(d) (accuracy).

**Cross-links:** [REQ-115 implementation plan](plans/REQ-115/implementation-plan.md); ADR-006; [#963](https://github.com/metasession-dev/wawagardenbar-app/issues/963).

### R-042 — WhatsApp access token present in git history (REQ-115)

**Status:** MITIGATED — operator reported the old token revoked in Meta on 2026-10-29 (AC8). Not independently verified by the agent; the token value is not recorded anywhere. Operator sign-off of the residual rating is still required before CLOSED.
**Opened:** 2026-10-24 (REQ-115, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-11-07 (two weeks; short because it is an exposed credential)

**The risk:** A WhatsApp Cloud API access token is recoverable from repository history. Anyone with read access could send messages as the business or read its WhatsApp configuration.

**Mitigations planned in REQ-115:**

1. Operator rotates the token in Meta and updates Railway UAT and production secrets.
2. The old token is confirmed revoked; the date is recorded in evidence (the token value is never written to evidence).
3. No new secrets are added by this REQ; docs call out the `--from-env-file` trailing-comment trap.

**Residual likelihood × impact:** low × medium once the old token is revoked (to be confirmed by the operator).

**Framework cross-references:** ISO 27001 A.5.17 (authentication information); ISO 27001 A.8.24 (use of cryptography / key management); SOC 2 CC6.1.

**Cross-links:** [REQ-115 implementation plan](plans/REQ-115/implementation-plan.md); [#963](https://github.com/metasession-dev/wawagardenbar-app/issues/963).

### R-043 — WhatsApp webhook accepts unsigned events when the app secret is missing (REQ-116)

**Status:** OPEN
**Opened:** 2026-10-29 (REQ-116, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-11-29

**The risk:** Today an unset `WHATSAPP_APP_SECRET` makes signature validation return true, so anyone who finds the URL can post forged messages (fake STOP/START, spoofed support text, ticket spam). Inherent: medium × high.

**Mitigations planned in REQ-116:**

1. Fail closed with 503 when the secret is unset (AC1).
2. Length check then `timingSafeEqual` on the raw-body HMAC; 403 on any malformed signature (AC2).
3. Operator confirms `WHATSAPP_APP_SECRET` is set in UAT and production before deploy; otherwise the webhook returns 503 and inbound processing stops.

**Residual likelihood × impact:** low × medium (operational: a missing secret now stops inbound handling rather than weakening security).

**Framework cross-references:** ISO 27001 A.8.25 (secure development), A.8.26 (application security requirements); SOC 2 CC6.1.

**Cross-links:** [REQ-116 implementation plan](plans/REQ-116/implementation-plan.md); [#964](https://github.com/metasession-dev/wawagardenbar-app/issues/964).

### R-044 — Per-phone rate limit is in memory, per instance, and resets on restart (REQ-116)

**Status:** OPEN → ACCEPTED at operator sign-off
**Opened:** 2026-10-29 (REQ-116, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-11-29

**The risk:** The 20-per-10-minutes limit lives in process memory (ADR-007), so a sender can exceed it across instances or after a restart and still trigger ticket or notification side effects. Inherent: medium × low.

**Mitigations planned in REQ-116:**

1. Messages over the limit are still stored, so abuse is visible (AC7).
2. Meta applies its own sender limits upstream.
3. Revisit with a persisted counter if abuse is observed (ADR-007 alternative 2).

**Residual likelihood × impact:** medium × low (accepted).

**Framework cross-references:** ISO 27001 A.8.6 (capacity management), A.8.16 (monitoring); SOC 2 CC7.2.

**Cross-links:** [REQ-116 implementation plan](plans/REQ-116/implementation-plan.md); [#964](https://github.com/metasession-dev/wawagardenbar-app/issues/964).

### R-045 — STOP now clears marketing consent only; transactional messages continue after STOP (REQ-116)

**Status:** OPEN
**Opened:** 2026-10-29 (REQ-116, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-11-29

**The risk:** REQ-WA-005 previously cleared both consent flags on STOP citing Meta WABA policy. REQ-116 (programme decision in #953) keeps order and booking messages on after STOP. If Meta policy or local law reads STOP as covering all business messages, the business could send messages a customer believes they stopped. Inherent: low × medium.

**Mitigations planned in REQ-116:**

1. The STOP confirmation says explicitly that order and booking messages continue and how to opt back in (AC6).
2. Only transactional-category templates are sent while `whatsappTransactional` is on; marketing is gated on `whatsappMarketing`.
3. Operator confirms the policy position before plan approval (plan §10).

**Residual likelihood × impact:** low × low once the operator confirms the position.

**Framework cross-references:** GDPR Art. 7 (conditions for consent), Art. 21 (right to object); ISO 27001 A.5.34 (privacy and protection of PII).

**Cross-links:** [REQ-116 implementation plan](plans/REQ-116/implementation-plan.md); [#964](https://github.com/metasession-dev/wawagardenbar-app/issues/964).

### R-046 — Customer sign-in PIN not delivered on WhatsApp (`#131008`) (REQ-116)

**Status:** OPEN
**Opened:** 2026-10-29 (REQ-116, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-11-29

**The risk:** The `verification_pin` template is an AUTHENTICATION template with a Copy-code URL button, but the code only sends the body parameter, so Meta rejects the send with `#131008` on UAT and production and customers cannot sign in by WhatsApp. Inherent: high × high (already occurring).

**Mitigations planned in REQ-116:**

1. Send the code in both the body and the button parameter (AC9), with an exact-payload unit test and an extension of the template contract test.
2. Live UAT round-trip recorded as evidence (AC10).

**Residual likelihood × impact:** low × medium after the live round-trip passes.

**Framework cross-references:** ISO 27001 A.5.15 (access control), A.8.5 (secure authentication); SOC 2 CC6.1, A1.2 (availability).

**Cross-links:** [REQ-116 implementation plan](plans/REQ-116/implementation-plan.md); [#964](https://github.com/metasession-dev/wawagardenbar-app/issues/964).

### R-047 — Customer PIN brute force and PIN stored in plaintext (REQ-117)

**Status:** OPEN
**Opened:** 2026-11-05 (REQ-117, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-05

**The risk:** Customer sign-in PINs are stored as plaintext on the user document and there is no per-PIN attempt limit or per-phone request limit, so a database copy reveals live PINs and an attacker who knows a phone number can guess a six-digit PIN repeatedly within its window. This closes the residual gap recorded in R-040.

**Mitigations planned in REQ-117:**

1. Store only a keyed hash (HMAC-SHA-256, key derived from `SESSION_PASSWORD`) and compare with `timingSafeEqual` (AC5, ADR-008).
2. Invalidate the PIN after five wrong attempts and allow at most five PIN requests per phone per hour, counted on the user document so the limit survives restarts and works across instances (AC5).
3. Ten-minute expiry kept; unit tests for hashing, attempts, request limit and expiry; live UAT sign-in recorded as evidence.

**Residual likelihood × impact:** low × medium after the live UAT sign-in passes.

**Framework cross-references:** ISO 27001 A.5.17 (authentication information), A.8.5 (secure authentication); SOC 2 CC6.1; GDPR Art. 32.

**Cross-links:** [REQ-117 implementation plan](plans/REQ-117/implementation-plan.md); ADR-008; R-040; [#966](https://github.com/metasession-dev/wawagardenbar-app/issues/966).

### R-048 — Customer sign-in and checkout unavailable when WhatsApp is down (REQ-117)

**Status:** ACCEPTED
**Opened:** 2026-11-05 (REQ-117, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-05

**The risk:** With WhatsApp as the only customer identity channel, an outage, an expired token or a rejected template stops all customer sign-in, checkout and booking. This is a programme decision recorded in tracker #953, accepted here with compensating controls.

**Mitigations planned in REQ-117:**

1. Show "Online ordering is temporarily unavailable. Please order at the counter or call us." on sign-in, `/checkout` and `/book` (AC9).
2. Create an Incident so staff are alerted (AC9, kind `notification_delivery_failed`).
3. Counter and phone ordering remain available.

**Residual likelihood × impact:** medium × medium (accepted; availability is a business decision).

**Framework cross-references:** ISO 27001 A.8.14 (redundancy), A.5.30 (ICT readiness); SOC 2 A1.2.

**Cross-links:** [REQ-117 implementation plan](plans/REQ-117/implementation-plan.md); [#953](https://github.com/metasession-dev/wawagardenbar-app/issues/953).

### R-049 — 90-day customer session lifetime (REQ-117)

**Status:** ACCEPTED
**Opened:** 2026-11-05 (REQ-117, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-05

**The risk:** Customer sessions last 90 days and are refreshed on activity (staff stay at 7 days). A stolen or shared device keeps a signed-in customer session for much longer than before.

**Mitigations planned in REQ-117:**

1. Cookie stays httpOnly, secure in production and sameSite lax; customers can sign out (existing logout action).
2. Customer sessions carry no staff capability (AC10, REQ-AUTHC-006); checkout and booking still need the session and prepayment protects order value.
3. The session lifetime is set in one place and covered by a seal/unseal test (AC7).

**Residual likelihood × impact:** low × medium.

**Framework cross-references:** ISO 27001 A.8.5; SOC 2 CC6.1.

**Cross-links:** [REQ-117 implementation plan](plans/REQ-117/implementation-plan.md); ADR-008.

### R-050 — Legacy account phone attachment on first WhatsApp sign-in (REQ-117)

**Status:** OPEN
**Opened:** 2026-11-05 (REQ-117, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-05

**The risk:** An existing account with no verified phone (email-only or SMS-only) re-verifies by WhatsApp on first sign-in and the phone is attached. A wrong attachment would give one person access to another person's account or split one customer across two accounts.

**Mitigations planned in REQ-117:**

1. The phone is attached only after the WhatsApp PIN round-trip proves control of that number (AC8).
2. No merge and no delete of any account; duplicates found are reported, not resolved automatically (ADR-006 rule).
3. Unit and e2e tests for the legacy path.

**Residual likelihood × impact:** low × medium.

**Framework cross-references:** ISO 27001 A.5.16 (identity management); GDPR Art. 5(1)(d) accuracy.

**Cross-links:** [REQ-117 implementation plan](plans/REQ-117/implementation-plan.md); ADR-006; R-041.

### R-051 — Support reply sent in the wrong mode or outside the 24-hour window (REQ-118)

**Status:** OPEN
**Opened:** 2026-11-05 (REQ-118, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-05

**The risk:** Staff replies go out as a free-form text inside the 24-hour customer-service window and as the `support_reply` template outside it. A wrong mode makes the send fail or reach the customer in an unapproved form, and until Meta approves the template on both accounts replies outside the window fall through to email.

**Mitigations planned in REQ-118:**

1. Compute the mode on the server from the last inbound message time, never from the client (AC2).
2. Show the mode to staff in the reply box (AC2).
3. Submit `support_reply` to both WhatsApp accounts at plan approval (AC4, operator task) and record a live UAT round-trip once approved.

**Residual likelihood × impact:** low × low after the live round-trip.

**Framework cross-references:** ISO 27001 A.5.14 (information transfer); GDPR Art. 5(1)(f).

**Cross-links:** [REQ-118 implementation plan](plans/REQ-118/implementation-plan.md); [#972](https://github.com/metasession-dev/wawagardenbar-app/issues/972).

### R-052 — Access change from the role-check sweep (REQ-119)

**Status:** OPEN
**Opened:** 2026-11-06 (REQ-119, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-06

**The risk:** About 261 direct comparisons of `session.role` in 74 files are replaced by any-of helpers, and two new roles (`kitchen`, `manager`) are added. A mistake in the sweep could silently give a role access it should not have (privilege escalation) or take access away from an existing role (outage for staff).

**Mitigations planned in REQ-119:**

1. Two-step sweep: first a list-for-list replacement that changes no one's access, then deliberate grants to the new roles only where the plan's defaults table says so (ADR-009).
2. `isAdmin` keeps meaning "csr or above" and excludes `kitchen`; explicit allowlists for the new roles (AC2, AC8).
3. A guard test fails the build if a direct role comparison is added outside the helper module (AC2).
4. Existing single-role specs (`csr-order-tab-parity-req109`, `main-category-report-access-control`, `kitchen/permission-gating`) run unchanged; negative tests for `kitchen`, `manager` and customer sessions (AC6).

**Residual likelihood × impact:** low × high until the unchanged regression specs and the negative tests pass; low × medium after.

**Framework cross-references:** ISO 27001 A.5.15 (access control), A.8.3 (information access restriction); SOC 2 CC6.1, CC6.3.

**Cross-links:** [REQ-119 implementation plan](plans/REQ-119/implementation-plan.md); ADR-009; SRS REQ-AUTHA-004, REQ-AUTHA-005; [#965](https://github.com/metasession-dev/wawagardenbar-app/issues/965).

### R-053 — Stale staff sessions after a role change (REQ-119)

**Status:** OPEN
**Opened:** 2026-11-06 (REQ-119, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-06

**The risk:** Staff sessions are sealed 7-day cookies that carry a snapshot of the roles, and nothing re-reads the user document per request. A role removed in the new role-management flow stays effective in that member's signed-in browser until the cookie expires (up to 7 days). This is a delay in removing access, which matters most when a member is demoted for cause.

**Mitigations planned in REQ-119:**

1. Plan decision D3, recommended option A: accept for this release; the dialog states that a change takes effect at the member's next sign-in (AC3).
2. Compensating control: suspending an account (`updateStatus`) remains the immediate way to cut access; the operator is told this in the dialog help text.
3. Follow-up issue for a session-version check (`rolesVersion` compared in `requireRole`, `requireAdmin` and the dashboard layout), filed at plan approval if the operator keeps option A.

**Residual likelihood × impact:** medium × medium while accepted; low × low if the follow-up ships.

**Framework cross-references:** ISO 27001 A.5.18 (access rights), A.8.2; SOC 2 CC6.2, CC6.3.

**Cross-links:** [REQ-119 implementation plan](plans/REQ-119/implementation-plan.md) §3 (D3); ADR-009; SRS REQ-AUTHA-006.

### R-054 — Staff role data migration (REQ-119)

**Status:** OPEN
**Opened:** 2026-11-06 (REQ-119, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-06

**The risk:** `scripts/migrate-staff-roles.ts` writes `roles` on every staff user document on UAT and then production. A defect could leave a staff member with the wrong or empty roles and no access, or run twice with a different result.

**Mitigations planned in REQ-119:**

1. The code reads `[role]` when `roles` is missing, so the application is correct before, during and after the migration, and a rollback leaves `role` intact (AC4, AC9, ADR-009).
2. The script is idempotent, only sets `roles` when it is empty, never modifies `role`, and has a dry-run mode; tested with before and after fixtures (AC4).
3. Operator runs it as a dry run first on UAT, records the counts and a before and after access check as evidence, then repeats on production.

**Residual likelihood × impact:** low × low.

**Framework cross-references:** ISO 27001 A.8.32 (change management); SOC 2 CC8.1.

**Cross-links:** [REQ-119 implementation plan](plans/REQ-119/implementation-plan.md); ADR-009; SRS REQ-AUTHA-007.

### R-055 — Role-grant escalation through the new role-management flow (REQ-119)

**Status:** OPEN
**Opened:** 2026-11-06 (REQ-119, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-06

**The risk:** The new create and edit-roles flow lets staff change roles. If its rules are enforced only in the dialog, an admin could grant themselves or someone else `admin` or `super-admin`, change a super-admin's roles, or demote the last super-admin and lock the system.

**Mitigations planned in REQ-119:**

1. Rules enforced in the server action and service, not only the dialog: at least one role; only a super-admin grants or removes `admin` or `super-admin` and changes the roles of an `admin` or `super-admin` holder; no self-edit; the last super-admin cannot be demoted (AC3, plan decision D4).
2. Unit tests on the service for every rejection path, and an e2e test that a direct call from an admin is refused (AC3).
3. Every creation and change writes an audit row with actor, target, before, after, added and removed (AC5).

**Residual likelihood × impact:** low × medium.

**Framework cross-references:** ISO 27001 A.5.15, A.5.18, A.8.2 (privileged access rights); SOC 2 CC6.1, CC6.3; segregation of duties.

**Cross-links:** [REQ-119 implementation plan](plans/REQ-119/implementation-plan.md) §3 (D4); ADR-009; SRS REQ-AUTHA-006.

### R-56 — Order money path rewritten behind one service (REQ-120)

**Status:** OPEN
**Opened:** 2026-11-10 (REQ-120, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-10

**The risk:** Moving every customer order through `createCustomerOrder` changes how totals, fees and order numbers are produced. A mistake could mis-price orders, reject valid orders (hours, minimum, radius, `maxOrdersPerHour`) or block checkout entirely.

**Mitigations planned in REQ-120:**

1. Reuse the existing reconciliation and `SettingsService.calculateOrderTotals`; no new price logic (AC2).
2. Unit tests for every validation and typed error, including `maxOrdersPerHour` unset/zero meaning unlimited (decision D3).
3. Critical e2e specs for out-of-hours, below-minimum, out-of-radius and idempotency, plus a happy-path checkout; operator places a live order on UAT before release.

**Residual likelihood × impact:** low × high

**Framework cross-references:** ISO 27001 A.8.25, A.8.28; SOC 2 CC8.1.

**Cross-links:** [REQ-120 implementation plan](plans/REQ-120/implementation-plan.md); ADR-010; SRS REQ-CHECKOUT-012.

### R-57 — Customer tab removal leaves legacy open tabs (REQ-120)

**Status:** OPEN
**Opened:** 2026-11-10 (REQ-120, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-10

**The risk:** Customers with an open tab created before release lose the pages that showed and paid it. The tab and its debt remain, and staff must settle it.

**Mitigations planned in REQ-120:**

1. Staff tab flows are untouched, so `/dashboard/orders/tabs` can settle any legacy tab (AC6).
2. Operator lists open customer-created tabs on production before release and tells those customers (plan D2).
3. Tab actions reject customers on the server, so no half-working UI remains.

**Residual likelihood × impact:** medium × low

**Framework cross-references:** SOC 2 CC8.1; ISO 27001 A.8.32.

**Cross-links:** [REQ-120 implementation plan](plans/REQ-120/implementation-plan.md); ADR-010; SRS REQ-TABMGT-011.

### R-58 — API-key binding breaks existing integrations or mis-attributes orders (REQ-120)

**Status:** OPEN
**Opened:** 2026-11-10 (REQ-120, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-10

**The risk:** Customer-role API keys must now be bound to a `userId`, and keys with no role are refused for order writes. An existing integration would start failing, and a wrongly bound key would attribute orders to the wrong customer.

**Mitigations planned in REQ-120:**

1. Order `userId` is taken from the key, never the body; unbound customer keys and role-less keys are refused with a clear error (AC8).
2. Staff-role keys keep the staff path, so staff integrations are unaffected (decision D1).
3. Operator identifies integrations using customer keys before release (plan task 3); unit tests for each key shape.

**Residual likelihood × impact:** medium × medium

**Framework cross-references:** ISO 27001 A.5.15, A.8.2; SOC 2 CC6.1.

**Cross-links:** [REQ-120 implementation plan](plans/REQ-120/implementation-plan.md); ADR-010; SRS REQ-API-007.

### R-59 — Order origin migration mislabels orders (REQ-120)

**Status:** OPEN
**Opened:** 2026-11-10 (REQ-120, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-10

**The risk:** `origin` is derived from `createdByRole` for existing orders. A wrong mapping would mis-attribute customer versus staff orders in reports and later refund or notification rules.

**Mitigations planned in REQ-120:**

1. Idempotent script with dry run, sets `origin` only when missing, never changes other fields (AC5).
2. `origin` defaults to `staff` in the schema so old writers stay valid and deploy order does not matter.
3. Counts and a before and after sample recorded as evidence on UAT, then production.

**Residual likelihood × impact:** low × low

**Framework cross-references:** ISO 27001 A.8.32; SOC 2 CC8.1.

**Cross-links:** [REQ-120 implementation plan](plans/REQ-120/implementation-plan.md); ADR-010; SRS REQ-ORDMGT-019.

---

### R-60 — Customer checkout rewritten as one page: money path regression (REQ-121)

**Status:** OPEN
**Opened:** 2026-11-16 (REQ-121, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-16

**The risk:** The customer checkout form is replaced by a single page and the tip becomes part of the charge. A defect could mis-total an order, drop the tip, let an order through while closed, or charge a different amount than the summary showed.

**Mitigations planned in REQ-121:**

1. Totals, delivery fee and tip are recomputed server-side by `createCustomerOrder` (ADR-010); the client value is never trusted (AC4, AC6).
2. The server rejects a closed-hours order with a typed error, not only the disabled button (AC6).
3. Unit tests for tip maths and field rules, and critical e2e US-A2.1 to US-A2.12 tagged to REQ-121 gate the merge.
4. Agent-executed UAT on the UAT environment with a named independent reviewer before release.

**Residual likelihood × impact:** low × high

**Framework cross-references:** ISO 27001 A.8.25, A.8.32; SOC 2 CC8.1, PI1.2.

**Cross-links:** [REQ-121 implementation plan](plans/REQ-121/implementation-plan.md); ADR-010; SRS REQ-CHECKOUT-014, REQ-CHECKOUT-006, REQ-CHECKOUT-018.

---

### R-61 — Saved name and delivery address handled automatically at checkout (REQ-121)

**Status:** OPEN
**Opened:** 2026-11-16 (REQ-121, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-16

**The risk:** Checkout now saves the first name and the delivery address to the profile without a checkbox and preselects the saved address. A wrong or stale address could be preselected and delivered to, or one customer's data could be read for another.

**Mitigations planned in REQ-121:**

1. The saved address and name are read and written only for the session's own user id (AC2, AC3).
2. The preselected address is shown before Pay with the delivery fee and out-of-radius error, so the customer sees where the order goes.
3. Less data is collected than before: no email, no street2, postal code or country (GDPR Art. 25 minimisation).
4. Unit and e2e tests for the saved-address path and for a user with no saved address.

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.5.34, A.8.25; GDPR Art. 5(1)(c), Art. 25; SOC 2 C1.1.

**Cross-links:** [REQ-121 implementation plan](plans/REQ-121/implementation-plan.md); SRS REQ-CHECKOUT-015, REQ-CHECKOUT-016.

---

### R-62 — Payment-method step removed before the WA-07 Paystack work (REQ-121)

**Status:** OPEN
**Opened:** 2026-11-16 (REQ-121, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-16

**The risk:** The payment-method step is removed and Pay starts the active provider with all methods, but the move to Paystack hosted checkout and the paid-only kitchen gate are WA-07. If the provider does not offer a method the customer chose before, or the initialisation fails, customers cannot pay.

**Mitigations planned in REQ-121:**

1. Pay calls the existing `initializePayment` action with every payment method, so the provider's hosted page offers the choice (G1, option b).
2. Payment initialisation errors are typed and shown inline (AC6); the order is not created as paid.
3. Provider mock in the critical e2e; a live payment round-trip on UAT recorded in the UAT evidence.
4. WA-07 (#969) is the follow-up that owns the provider switch and the kitchen gate.

**Residual likelihood × impact:** low × high

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC8.1, A1.2.

**Cross-links:** [REQ-121 implementation plan](plans/REQ-121/implementation-plan.md); SRS REQ-CHECKOUT-014, REQ-CHECKOUT-010 (stale, see requirements gap G1).

---

### R-63 — Missed or late staff alerts (REQ-122)

**Status:** OPEN
**Opened:** 2026-11-16 (REQ-122, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-16

**The risk:** A paid customer order or support message goes unseen because the escalation job is not running, the `staff_alert` template is not yet approved, nobody is on shift, or no staff number is verified. Customers wait with no one aware.

**Mitigations planned in REQ-122:**

1. Alerts are persisted and shown in the dashboard until acknowledged, independent of the WhatsApp path (AC1, AC2, AC3).
2. Escalation goes straight to the escalation roles when nobody is on shift, and to a second level when the first is not acknowledged (AC7).
3. While the template is pending, sends are held (`held_template_pending`) and in-app alerts continue; the UAT round-trip is recorded after approval.
4. Escalation uses elapsed minutes, so a missed tick delays an alert by one tick rather than dropping it (ADR-011).

**Residual likelihood × impact:** low × high

**Framework cross-references:** ISO 27001 A.5.24, A.8.16; SOC 2 CC7.2, A1.2.

**Cross-links:** [REQ-122 implementation plan](plans/REQ-122/implementation-plan.md); ADR-011; SRS REQ-DASH-003, REQ-DASH-004, REQ-WA-014.

---

### R-64 — Duplicate, runaway or noisy WhatsApp alerts to staff (REQ-122)

**Status:** OPEN
**Opened:** 2026-11-16 (REQ-122, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-16

**The risk:** A bug or a second app instance could send the same alert repeatedly, one user could receive a message per role, or alerts could arrive during quiet hours, causing alert fatigue, ignored alerts and message cost.

**Mitigations planned in REQ-122:**

1. Each level is sent once: the level change is an atomic conditional update and only the winner sends (AC7, ADR-011).
2. A user with several roles gets one message per level (AC7).
3. Quiet hours keep alerts in-app only and delays are configurable (AC6).
4. Unit tests with fake timers for the levels, the dedup and the on-shift fallback.

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.8.16; SOC 2 CC7.2.

**Cross-links:** [REQ-122 implementation plan](plans/REQ-122/implementation-plan.md); ADR-011; SRS REQ-WA-014, REQ-SETTINGS-006.

---

### R-65 — Staff alert numbers: wrong or hijacked number, consent and retention (REQ-122)

**Status:** OPEN
**Opened:** 2026-11-16 (REQ-122, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-16

**The risk:** Staff phone numbers become new personal data. An unverified or wrong number could receive internal alerts, a number could be treated as staff without verification, or numbers could outlive the account.

**Mitigations planned in REQ-122:**

1. A number counts only after WhatsApp PIN verification, with a stored consent timestamp (AC4); unverified numbers never receive `staff_alert` and are not treated as staff by the router (AC8).
2. The alert number is separate from the customer `phone`; only a reference and a title go in the message, no order contents (AC8).
3. The ROPA is updated; the number is removed with the staff account; retention rules follow in WA-14.
4. Unit and e2e tests for verification, routing and exclusion from the customer pipeline.

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.5.34, A.8.25; GDPR Art. 6, Art. 25, Art. 30; SOC 2 C1.1.

**Cross-links:** [REQ-122 implementation plan](plans/REQ-122/implementation-plan.md); ADR-011; SRS REQ-AUTHA-008, REQ-WA-015.

---

### R-66 — Staff alerts shown or sent to the wrong role (REQ-122)

**Status:** OPEN
**Opened:** 2026-11-16 (REQ-122, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-16

**The risk:** Notification audiences are computed from roles and rules. A wrong rule or role check could show an alert, order link or customer detail to a role that should not see it, or let a user acknowledge items outside their scope.

**Mitigations planned in REQ-122:**

1. Audience is resolved only through the any-of role helpers of ADR-009; no new direct `session.role ===` checks.
2. Editing alert rules requires an admin permission; acknowledge is limited to items visible to the user (AC2, AC6).
3. Notification titles carry a reference and a short title, not customer personal data.
4. Unit tests for audience resolution across single and multiple roles.

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.5.15, A.8.2; SOC 2 CC6.1, CC6.3.

**Cross-links:** [REQ-122 implementation plan](plans/REQ-122/implementation-plan.md); ADR-009; ADR-011; SRS REQ-DASH-004, REQ-SETTINGS-006.

---

### R-67 — Money path: a customer order confirmed for the wrong amount or by a forged webhook (REQ-123)

**Status:** OPEN
**Opened:** 2026-11-19 (REQ-123, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-19

**The risk:** A forged `charge.success`, an under-payment, or a signature checked on a re-serialised body could confirm an order that was not paid in full, so the kitchen prepares food that was not paid for.

**Mitigations planned in REQ-123:**

1. Signature is HMAC-SHA512 over the raw body with a constant-time compare, before any parsing (AC3).
2. The kobo amount must equal `round(total*100)`; a mismatch becomes `payment_mismatch` with an Incident and no confirmation (AC3).
3. `verifyPayment` (redirect) applies the same amount check; charge amount is the server order total (REQ-121).
4. Unit and e2e tests for a bad signature, an amount mismatch and a replay (US-A2.14 to US-A2.16).

**Residual likelihood × impact:** low × high

**Framework cross-references:** ISO 27001 A.8.25, A.8.26; SOC 2 CC6.1, CC7.2, PI1.2.

**Cross-links:** [REQ-123 implementation plan](plans/REQ-123/implementation-plan.md); ADR-012; SRS REQ-PAY-007, REQ-PAY-008.

---

### R-68 — Webhook idempotency and lost-webhook recovery: a payment processed twice or never (REQ-123)

**Status:** OPEN
**Opened:** 2026-11-19 (REQ-123, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-19

**The risk:** Two paths (webhook and redirect) can mark the same order paid at once, and a webhook that never arrives leaves a paid order unconfirmed. A dedup row written before the order lookup also swallows Paystack's retry after a 404.

**Mitigations planned in REQ-123:**

1. `markOrderPaid` is one atomic conditional update; only the winner emits the kitchen event, awards rewards and sends messages (AC4).
2. Order is looked up before the dedup row is written; an unknown reference returns 404 with no row so Paystack retries (AC3).
3. The redirect `verifyPayment` and the expiry job both ask Paystack and call the same `markOrderPaid`, so a lost webhook is recovered (AC6).
4. Concurrency test: webhook and redirect together yield one kitchen event and one message per template.

**Residual likelihood × impact:** low × high

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.2, PI1.3.

**Cross-links:** [REQ-123 implementation plan](plans/REQ-123/implementation-plan.md); ADR-012; SRS REQ-PAY-007, REQ-PAY-008; REQ-049.

---

### R-69 — Paid-only kitchen gate hides a real order, or lets an unpaid one through (REQ-123)

**Status:** OPEN
**Opened:** 2026-11-19 (REQ-123, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-19

**The risk:** Every live queue must apply the same predicate (`origin='staff'` or `paymentStatus='paid'`). A query that misses it shows unpaid customer orders; a wrong predicate hides staff or tab orders from the kitchen.

**Mitigations planned in REQ-123:**

1. One shared predicate used by `getActiveOrders`, the kitchen page, the kitchen display and `getOrdersAction` (AC5).
2. A test per queue for an unpaid customer order, a staff express order and a csr tab order (US-B1.3, US-B1.4).
3. An "Awaiting payment" filter on `/dashboard/orders` keeps unpaid customer orders visible to staff.

**Residual likelihood × impact:** low × high

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.2, PI1.1.

**Cross-links:** [REQ-123 implementation plan](plans/REQ-123/implementation-plan.md); ADR-012; SRS REQ-KITCHEN-009.

---

### R-70 — Expiry job cancels an order the customer has paid for (REQ-123)

**Status:** OPEN
**Opened:** 2026-11-19 (REQ-123, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-19

**The risk:** A scheduled job cancels customer orders unpaid after 30 minutes. If the webhook was lost or late, a paid order could be cancelled and the customer charged for nothing.

**Mitigations planned in REQ-123:**

1. The job asks Paystack before cancelling; a successful transaction runs `markOrderPaid` instead (AC6).
2. Only `origin='customer'`, unpaid, `pending` orders are touched; staff and paid orders never are.
3. Kill-switch `ENABLE_UNPAID_ORDER_EXPIRY=false` and a log line per cancellation; Paystack reference kept on the order so staff can recover a late payment (refunds arrive with WA-11).

**Residual likelihood × impact:** low × high

**Framework cross-references:** ISO 27001 A.8.25, A.8.16; SOC 2 CC7.2.

**Cross-links:** [REQ-123 implementation plan](plans/REQ-123/implementation-plan.md); ADR-012; SRS REQ-PAY-009.

---

### R-71 — Payment messages held or wrong when WhatsApp templates are not approved (REQ-123)

**Status:** OPEN
**Opened:** 2026-11-19 (REQ-123, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-19

**The risk:** `order_confirmation`, `receipt` and `payment_link` need Meta approval on each WhatsApp account. Switching a message on before approval, or with the wrong parameters, fails or confuses the customer; a missed submission delays go-live.

**Mitigations planned in REQ-123:**

1. Templates submitted to the UAT and production accounts at plan approval (AC8) and status recorded per environment.
2. A message for a template not yet approved on the environment is held as `held_template_pending`, not sent.
3. The template contract test checks the JSON, `TEMPLATE_CATEGORIES` and the param builders; sends go through the consent gate (REQ-WA-002).

**Residual likelihood × impact:** medium × low

**Framework cross-references:** ISO 27001 A.5.34; SOC 2 CC7.2; GDPR Art. 7 (consent gate).

**Cross-links:** [REQ-123 implementation plan](plans/REQ-123/implementation-plan.md); SRS REQ-WA-002, REQ-PAY-010.

---

### R-72 — Placeholder email derived from the phone number sent to Paystack (REQ-123)

**Status:** OPEN
**Opened:** 2026-11-19 (REQ-123, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-19

**The risk:** An account with no email sends `<phone>@customers.wawagardenbar.com` to Paystack so a transaction can open. This discloses the phone number to Paystack inside an email-shaped field and could be mistaken for a real mailbox.

**Mitigations planned in REQ-123:**

1. Only the existing processor (Paystack) receives it, and it is used only to open the transaction (GDPR Art. 6(1)(b), Art. 25).
2. The domain is ours and receives no mail; no receipt email is sent to it.
3. Recorded in the ROPA update (plan section 6); the value is never logged.

**Residual likelihood × impact:** low × low

**Framework cross-references:** ISO 27001 A.5.34; GDPR Art. 5(1)(c), Art. 25, Art. 30.

**Cross-links:** [REQ-123 implementation plan](plans/REQ-123/implementation-plan.md); SRS REQ-PAY-006.

---

### R-73 — Order tracking page and socket open to anyone with an order id (REQ-124)

**Status:** OPEN
**Opened:** 2026-11-21 (REQ-124, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-21

**The risk:** Today `/orders/[orderId]` and the socket `join-order` room need only an order id (a guessable ObjectId). Anyone can read another customer's items, address and live status. Closing this adds a gate that could also lock out legitimate owners and guests if a link producer is missed.

**Mitigations planned in REQ-124:**

1. Owner session or valid signed token required for the page, its sub-routes and `join-order`; 404 otherwise (AC3, REQ-ORDER-008).
2. Every producer of a customer order link updated to carry the token; e2e covers guest-with-token, owner-signed-in and no-token paths.
3. `Referrer-Policy: no-referrer` on the page; token never logged.

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.5.15, A.8.3; SOC 2 CC6.1; GDPR Art. 32.

**Cross-links:** [REQ-124 implementation plan](plans/REQ-124/implementation-plan.md); ADR-013.

**Operator sign-off:** residual low × medium accepted by the operator (william@ostendo.io) on 2026-11-23, on the REQ-124 agent-executed UAT evidence: steps 10 to 14 (signed link opens, 404 without token, 404 for a second customer, owner opens without token, 404 with altered token); step 12 (a second signed-in customer gets 404). Status stays OPEN until the review due date; the release reviewer confirms on the portal.

---

### R-74 — Tracking token forged, leaked or secret misconfigured (REQ-124)

**Status:** OPEN
**Opened:** 2026-11-21 (REQ-124, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-21

**The risk:** The tracking link is a bearer credential. A weak, missing or leaked `ORDER_TRACKING_SECRET`, or a link forwarded or exposed in logs, gives access to that order for up to 30 days.

**Mitigations planned in REQ-124:**

1. HMAC-SHA256 over order id and expiry, constant-time compare, token bound to one order, 30-day expiry in the signed payload.
2. Fail closed when the secret is unset or short (no tokens created or accepted); secret set per environment by the operator, never committed.
3. Rotating the secret revokes all links (documented incident response).

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.8.24, A.5.17; SOC 2 CC6.1; GDPR Art. 32.

**Cross-links:** [REQ-124 implementation plan](plans/REQ-124/implementation-plan.md); ADR-013.

**Operator sign-off:** residual low × medium accepted by the operator (william@ostendo.io) on 2026-11-23, on the REQ-124 agent-executed UAT evidence: step 14 (altered token returns 404), step 10 (the signed link from the message opens the order) and `ORDER_TRACKING_SECRET` set on UAT and production. Status stays OPEN until the review due date; the release reviewer confirms on the portal.

---

### R-75 — Customer status messages duplicated, mistargeted or held (WA-08) (REQ-124)

**Status:** OPEN
**Opened:** 2026-11-21 (REQ-124, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-21

**The risk:** `order_status_update` could be sent twice for one status, to a staff-origin order, or outside the consent gate, and the changed template (body and URL button) may not be approved on an environment yet.

**Mitigations planned in REQ-124:**

1. Atomic once-per-status claim on `notifiedStatuses` before send; `origin='customer'` only; consent gate and `NotificationLog` unchanged.
2. `notifyOrderStatus` runs after the status is saved inside try/catch and never fails the staff action.
3. Template submitted to UAT and production at plan approval; unapproved copy held as `held_template_pending`.

**Residual likelihood × impact:** medium × low

**Framework cross-references:** ISO 27001 A.5.34; SOC 2 CC7.2; GDPR Art. 6(1)(b), Art. 7 (consent gate).

**Cross-links:** [REQ-124 implementation plan](plans/REQ-124/implementation-plan.md); ADR-013.

---

### R-76 — Kitchen display exposes customer personal data / serving check shows wrong person (REQ-124)

**Status:** OPEN
**Opened:** 2026-11-21 (REQ-124, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-21

**The risk:** The kitchen card shows a customer's full name, phone and email to anyone near the display. The new serving header could also show the wrong first name or none, leading to a drink handed to the wrong customer.

**Mitigations planned in REQ-124:**

1. Kitchen card shows first name only; phone, email and full name removed there and kept on the role-gated `/dashboard/orders/[orderId]` (AC4).
2. Single `servingLabel` helper with unit tests for first-name extraction, `No name`, pickup and delivery.
3. Delivery address shown on the kitchen card only for delivery orders (AC5).

**Residual likelihood × impact:** low × low

**Framework cross-references:** ISO 27001 A.5.34; GDPR Art. 5(1)(c), Art. 25.

**Cross-links:** [REQ-124 implementation plan](plans/REQ-124/implementation-plan.md); ADR-013.

**Operator sign-off:** residual low × low accepted by the operator (william@ostendo.io) on 2026-11-23, on the REQ-124 agent-executed UAT evidence: steps 1, 2, 3 (serving header `Delivery · UAT`, `Pickup · UAT`, `Table … · UAT`; kitchen card shows first name and delivery address only, no phone, email or surname). Status stays OPEN until the review due date; the release reviewer confirms on the portal.

---

### R-77 — Admin notification switches suppress the sign-in PIN or silently drop messages (REQ-125)

**Status:** OPEN
**Opened:** 2026-11-25 (REQ-125, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-25

**The risk:** The new gate in `WhatsAppService.sendMessage` decides whether each WhatsApp template is sent. A defect, a wrong catalogue entry or a settings read failure could suppress the sign-in PIN (sign-in is WhatsApp-only, so every customer would be locked out) or drop customer messages with no visible cause.

**Mitigations planned in REQ-125:**

1. The PIN is on a code-level always-on list; the gate returns before reading settings for it, and a unit test sends it with the master switch off (AC4).
2. A settings read failure sends the message (fail open) (AC3).
3. A catalogue completeness test fails if a template is neither catalogued nor on the always-on list (AC1).
4. Suppressed sends are logged as `suppressed_admin_disabled`, distinct from failures, and filterable (AC3, AC7).
5. Default is every switch ON when no setting exists (AC2), so deploying changes no behaviour.

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.8.25, A.5.15; SOC 2 CC6.1, CC7.2.

**Cross-links:** [REQ-125 implementation plan](plans/REQ-125/implementation-plan.md); ADR-014; REQ-WA-016.

---

### R-78 — Switching off staff alerts or payment reminders removes an operational safety net (REQ-125)

**Status:** OPEN
**Opened:** 2026-11-25 (REQ-125, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-25

**The risk:** An admin can switch off WhatsApp staff alerts (the escalation chain for unattended orders, bookings, support and refunds) or payment reminders (abandoned-order recovery), by mistake or without understanding the effect, and the loss is not noticed until orders are missed.

**Mitigations planned in REQ-125:**

1. Every switch shows purpose, why it matters and the consequence of switching it off (AC5).
2. Switching off staff alerts, payment reminders or status updates needs a confirmation dialog that repeats the consequence (AC6).
3. Every change is audit-logged with who, key, before and after (AC7).
4. Admin and super-admin only, with negative tests for csr, kitchen and customer sessions (AC8).
5. The in-app bell for staff alerts is unaffected by the WhatsApp switch.

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.5.15, A.8.15; SOC 2 CC6.3, CC7.2.

**Cross-links:** [REQ-125 implementation plan](plans/REQ-125/implementation-plan.md); ADR-014; REQ-SETTINGS-007; REQ-122 (staff alerts).

---

### R-79 — Order-status enquiry by WhatsApp discloses another customer's order or floods the support queue (REQ-126)

**Status:** OPEN
**Opened:** 2026-11-25 (REQ-126, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-25

**The risk:** A customer could try to learn another customer's order by texting an order number, or repeated status messages could create many urgent tickets and bury real ones.

**Mitigations planned in REQ-126:**

1. The reply is a fixed acknowledgement and never contains order status or order data; an order number belonging to another phone reveals nothing (AC2, AC6).
2. An open ticket is escalated and appended, never duplicated (AC3).
3. The existing per-sender rate limit from WA-02 applies.
4. The ticket is for role-gated staff only.

**Residual likelihood × impact:** low × low

**Framework cross-references:** ISO 27001 A.5.34, A.8.12; GDPR Art. 5(1)(f), Art. 25.

**Cross-links:** [REQ-126 implementation plan](plans/REQ-126/implementation-plan.md); REQ-WA-018; REQ-WA-013.

---

### R-80 — Checkout retry charges the wrong amount or pays for a stale or duplicate order (REQ-127)

**Status:** OPEN
**Opened:** 2026-11-25 (REQ-127, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-25

**The risk:** Reusing the order after a failed payment start could pay for an order whose items no longer match the cart, or a returning customer could create a second Pending order for the same items. The change is on the money path.

**Mitigations planned in REQ-127:**

1. The stored attempt is tied to a cart fingerprint; a changed cart gets a new key and a new order (AC2).
2. The amount sent to payment is read from the order the server returns, not recomputed from the cart (AC2).
3. The superseded unpaid order is cancelled with the customer's own owner-scoped cancel action; if that fails, unpaid orders expire after 30 minutes (WA-07).
4. e2e with the gateway forced to fail asserts one order after two attempts (AC4).
5. The stored attempt holds only an opaque key, an order id and a hash, and is cleared on success (AC3).

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.8.25, A.8.28; SOC 2 CC7.1, PI1.2.

**Cross-links:** [REQ-127 implementation plan](plans/REQ-127/implementation-plan.md); REQ-CHECKOUT-019; REQ-CHECKOUT-008; ADR-010.

---

### R-81 — A refund is issued twice or for more than was paid (REQ-128)

**Status:** OPEN
**Opened:** 2026-11-26 (REQ-128, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-26

**The risk:** A double tap, a retried request, a replayed webhook or two staff acting together could create more than one refund for an order, or a partial refund larger than the unrefunded balance. This is a direct financial loss.

**Mitigations planned in REQ-128:**

1. Every refund is a `Refund` ledger row written before the Paystack call; one active full refund per order is enforced by a unique partial index (AC1, AC2).
2. Amount is capped at paid minus processed and pending refunds, checked atomically (AC1).
3. The cancel and the refund request are one conditional update, so a second request is a no-op (AC2).
4. Webhook events use the existing raw-body signature check and de-duplication row (AC1).
5. Unit tests for double submit, over-cap and replay.

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.8.25, A.8.28; SOC 2 CC7.1, PI1.2, CC6.1.

**Cross-links:** [REQ-128 implementation plan](plans/REQ-128/implementation-plan.md); ADR-015; REQ-PAY-011 to REQ-PAY-014.

---

### R-82 — Someone cancels another customer's paid order by WhatsApp (REQ-128)

**Status:** OPEN
**Opened:** 2026-11-26 (REQ-128, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-26

**The risk:** Cancel by chat acts on a message, not a signed-in session. A forged or mistaken sender, or a supplied order number, could cancel or refund an order that is not the sender's.

**Mitigations planned in REQ-128:**

1. Orders are looked up from the sender's own number only; a supplied order number is matched against that list and never used to find another customer's order (AC2, AC5).
2. The sender number must equal the order's customer phone (decision D1); the refund can only go back to the original payment.
3. Replies reveal nothing about orders that are not the sender's (negative test).
4. Inbound webhook signature check is unchanged (REQ-WA-009).

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.5.15, A.8.25; SOC 2 CC6.1, CC6.3; GDPR Art. 32.

**Cross-links:** [REQ-128 implementation plan](plans/REQ-128/implementation-plan.md); ADR-015; REQ-PAY-011 to REQ-PAY-014.

---

### R-83 — Paystack refunds are unavailable or fail, so a cancelled customer is not repaid (REQ-128)

**Status:** OPEN
**Opened:** 2026-11-26 (REQ-128, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-26

**The risk:** Refunds may not be enabled on the Paystack account, may be rejected, or may stay pending. The customer has cancelled and expects their money back.

**Mitigations planned in REQ-128:**

1. The `Refund` row stays `pending` or `failed` and the order stays `paid` (not `refunded`) until Paystack confirms (ADR-015) (AC1).
2. A failed or rejected refund raises a staff notification and shows on the refunds report (AC1, AC6).
3. Operator confirms refunds are enabled on the UAT and production Paystack accounts before UAT (decision D3).
4. The customer message says the refund is being processed and never "refunded" until `refund.processed` (AC5).

**Residual likelihood × impact:** medium × medium

**Framework cross-references:** ISO 27001 A.5.30, A.8.25; SOC 2 A1.2, PI1.2.

**Cross-links:** [REQ-128 implementation plan](plans/REQ-128/implementation-plan.md); ADR-015; REQ-PAY-011 to REQ-PAY-014.

---

### R-84 — Unapproved or staff-misused refunds, or refund actions with no trail (REQ-128)

**Status:** OPEN
**Opened:** 2026-11-26 (REQ-128, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-26

**The risk:** A staff user without manager authority could refund, or a manager could refund without a reason or record. The customer path could be abused to reach staff-only partial refunds.

**Mitigations planned in REQ-128:**

1. Server-side role checks (`manager`, `admin`, `super-admin`) on every refund and approval action; customers can only trigger the automatic full refund of their own order (AC4).
2. A reason is required and every request, approval, rejection, processing and failure is audit-logged with the actor (AC6).
3. The refunds report shows totals by approver (AC6).
4. Negative tests for `csr`, kitchen and customer sessions (AC4).

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.5.3, A.8.15; SOC 2 CC6.1, CC8.1.

**Cross-links:** [REQ-128 implementation plan](plans/REQ-128/implementation-plan.md); ADR-015; REQ-PAY-011 to REQ-PAY-014.

---

### R-85 — Spam or abuse of the public booking form floods staff and WhatsApp (REQ-129)

**Status:** OPEN
**Opened:** 2026-11-27 (REQ-129, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-27

**The risk:** `/book` is a public entry point that creates records, raises staff alerts and sends a WhatsApp message for each booking. A script or one customer repeating submissions could bury real enquiries and cost message fees.

**Mitigations planned in REQ-129:**

1. The submit action needs a verified customer session, so every booking comes from a WhatsApp-verified phone (AC1).
2. At most 5 bookings per phone per business day, counted in the database so it survives restarts and several instances (AC1).
3. Length caps on every free-text field and guests limited to 1–500 (AC1).
4. Staff alerts are de-duplicated per booking (AC5).
5. Unit tests for the sixth booking and for oversize input; an e2e test of the refusal (AC1).

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.8.25, A.8.6; SOC 2 CC6.1, A1.1.

**Cross-links:** [REQ-129 implementation plan](plans/REQ-129/implementation-plan.md); REQ-BOOK-001, REQ-BOOK-003.

---

### R-86 — One customer reads another customer's booking or personal data (REQ-129)

**Status:** OPEN
**Opened:** 2026-11-27 (REQ-129, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-27

**The risk:** A booking holds a name, phone, event details and staff replies. A guessable id on `/profile/bookings/{id}` or a missing role check on the dashboard could expose it to a customer or to staff who should not see it.

**Mitigations planned in REQ-129:**

1. Customer reads are queries scoped to the signed-in owner; any other id returns not found with no detail (AC6).
2. The phone on a booking comes from the verified session, never from the form (AC1).
3. `/dashboard/bookings` layout and every staff action check `csr`, `manager`, `admin` or `super-admin` on the server (AC4).
4. Negative tests: another customer's id, a kitchen-only session and a customer session on the dashboard (AC4, AC6).
5. Every status change, assignment and reply is audit-logged with the actor (AC4).

**Residual likelihood × impact:** low × medium

**Framework cross-references:** ISO 27001 A.5.15, A.8.3, A.8.15; SOC 2 CC6.1, CC6.3; GDPR Art. 25, Art. 32.

**Cross-links:** [REQ-129 implementation plan](plans/REQ-129/implementation-plan.md); REQ-BOOK-001, REQ-BOOK-003, REQ-BOOK-004.

---

### R-87 — A booking is saved but staff never see it, or the customer is never answered (REQ-129)

**Status:** OPEN
**Opened:** 2026-11-27 (REQ-129, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-27

**The risk:** Booking is an enquiry that promises "we'll get back to you shortly". If the staff alert fails, or the confirmation template is not yet approved by Meta, the customer waits for a reply nobody knows is due.

**Mitigations planned in REQ-129:**

1. The Bookings list is the source of truth; the staff alert is best-effort and never fails the submission, and the list is sorted by date with status New highlighted (AC4, AC5).
2. A message whose template is not approved is logged `held_template_pending` so staff can tell "waiting for Meta" from "broken" (AC2).
3. The customer sees the booking's status under My bookings, and the confirmation screen shows the booking number (AC2, AC6).
4. Alert escalation by WhatsApp for unacknowledged booking alerts already exists (REQ-122) (AC5).
5. Operator checks both templates are APPROVED per environment before release (D6).

**Residual likelihood × impact:** medium × low

**Framework cross-references:** ISO 27001 A.5.30, A.8.16; SOC 2 A1.2, CC7.2.

**Cross-links:** [REQ-129 implementation plan](plans/REQ-129/implementation-plan.md); REQ-BOOK-002, REQ-BOOK-003, REQ-WA-020.

---

### R-88 — Deletion or export is incomplete or over-broad (REQ-131)

**Status:** OPEN
**Opened:** 2026-11-30 (REQ-131, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-30

**The risk:** Approved deletion leaves a customer's personal data behind (messages, tickets, bookings, guest contact details on orders), or removes accounting records that must be kept, or, because rows are also matched by verified phone, touches another customer's data. The export has the mirror-image fault: it omits data or includes someone else's.

**Mitigations planned in REQ-131:**

1. One shared definition of a customer's data (`lib/customer-data-scope.ts`) used by both export and deletion, so they cannot drift (AC1, ADR-016).
2. Matching uses only the verified phone and id of the user concerned; cross-user negative tests for export and deletion (AC1).
3. Financial records are anonymised, not deleted; the user record is deleted last; the action is idempotent and audit-logged with counts, no personal data (AC1).
4. Deletion stays a per-request super-admin action (existing).

**Residual likelihood × impact:** low × high (draft; operator signs off)

**Framework cross-references:** GDPR Art. 5(1)(e), 15, 17, 32; ISO 27001 A.5.34, A.8.10; SOC 2 C1.2, P4.3.

**Cross-links:** [REQ-131 implementation plan](plans/REQ-131/implementation-plan.md); ADR-016; REQ-PRIVACY-004, REQ-PRIVACY-005.

---

### R-89 — The retention job purges the wrong rows, or silently stops running (REQ-131)

**Status:** OPEN
**Opened:** 2026-11-30 (REQ-131, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-30

**The risk:** The 12-month purge clears content it should keep, or never runs so message content is kept past the stated period. A purge cannot be undone.

**Mitigations planned in REQ-131:**

1. Content only is cleared; rows, statuses, template keys and timestamps stay (AC2, ADR-016).
2. Idempotent, batched, selected on the indexed date field; boundary tests at 11 and 13 months (AC2).
3. Off by default behind `ENABLE_RETENTION_PURGE` until the operator turns it on after UAT (AC2).
4. The run logs counts, and the messaging-health page shows the last run (AC3).

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** GDPR Art. 5(1)(e), 25; ISO 27001 A.8.10, A.8.13; SOC 2 C1.2.

**Cross-links:** [REQ-131 implementation plan](plans/REQ-131/implementation-plan.md); ADR-016; REQ-PRIVACY-006.

---

### R-90 — A failing token or rejected template goes unnoticed, or alerts are ignored as noise (REQ-131)

**Status:** OPEN
**Opened:** 2026-11-30 (REQ-131, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-30

**The risk:** An expired token, a rising failure rate or a rejected or paused template stops customer messages and nobody learns of it until customers complain. The opposite fault, a stream of duplicate or false alerts, trains staff to ignore them.

**Mitigations planned in REQ-131:**

1. Token expiry (7 days) and validity, failure rate (over 10% with at least 10 sends in an hour) and template-status events each raise one Incident and one admin alert per breach (AC4).
2. Alerts de-duplicated per condition; the check never blocks the webhook or scheduler (AC4).
3. The health page shows the same conditions and Meta status on demand (AC3); the runbook says what to do for each (AC6).
4. The token expiry check needs `WHATSAPP_APP_ID`; without it the page says expiry is unknown (D5, operator action).

**Residual likelihood × impact:** medium × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.5.30, A.8.16; SOC 2 A1.2, CC7.2.

**Cross-links:** [REQ-131 implementation plan](plans/REQ-131/implementation-plan.md); REQ-WA-021, REQ-WA-022.

---

### R-91 — The health page or alerts expose message content or secrets (REQ-131)

**Status:** OPEN
**Opened:** 2026-11-30 (REQ-131, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-30

**The risk:** The messaging-health page, an alert or a log line shows a customer's message text, a phone number beyond what staff need, or the Meta access token or app secret.

**Mitigations planned in REQ-131:**

1. The page and alerts show counts and template names only, never bodies or parameters (AC3, AC4).
2. The token and app secret are read from the environment and never logged or returned; the page shows only "valid", "expires in N days" or "unknown" (AC3).
3. The page and its actions are admin and super-admin only, with negative tests for other roles (AC3).
4. The template-status webhook keeps the existing HMAC signature check (AC4).

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.5.15, A.8.12, A.8.24; SOC 2 CC6.1, C1.1; GDPR Art. 32.

**Cross-links:** [REQ-131 implementation plan](plans/REQ-131/implementation-plan.md); REQ-WA-021, REQ-WA-022.

---

### R-92 — A routine action rewrites the payment record of a refunded order (REQ-132)

**Status:** OPEN
**Opened:** 2026-11-30 (REQ-132, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-30

**The risk:** "Complete Order" marked any order that was not `paid` as a new cash payment, including partially refunded ones. It overwrote the payment status, method, Paystack reference, paid time and business date, so the order and the refund ledger disagreed and the sale was re-booked on the completion day. Orders already completed after a refund in production carry this damage.

**Mitigations planned in REQ-132:**

1. The cash mark applies only to `pending` and `failed` orders; every refunded, written-off, mismatched, cancelled or paid order keeps its payment fields (AC1 to AC4, unit and e2e tests for each status).
2. A read-only script lists orders that read `paid` with a cash reference although the refund ledger shows a processed refund, so existing damage can be found (AC5).
3. Repair of existing rows is an operator action guided by the script's ledger totals (D3).

**Residual likelihood × impact:** low × high (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25, A.5.37; SOC 2 CC8.1, PI1.2 (processing integrity); GDPR Art. 5(1)(d).

**Cross-links:** [REQ-132 implementation plan](plans/REQ-132/implementation-plan.md); REQ-ORDMGT-017, ADR-015, R-81 to R-83 (REQ-128 refund risks).

---

### R-93 — Older menu items missing show and happy hour prices break saves and switches (REQ-133)

**Status:** OPEN
**Opened:** 2026-11-30 (REQ-133, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2026-12-30

**The risk:** Menu items created before `showPrice` and `happyHourPrice` existed have neither stored. Any save that validates the whole item fails, so an admin could not mark items unavailable (Fearless, Chi Orange and Canned Maltina on production) and customers kept seeing items that were out of stock.

**Mitigations planned in REQ-133:**

1. The availability switch changes only `isAvailable` (AC1).
2. The item edit form stores the two prices, defaulted to the item's price, and never overwrites a stored one (AC2, AC3).
3. A backfill script, dry run by default and operator-run, repairs existing items (AC4).

**Residual likelihood × impact:** low × low (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC8.1, PI1.2.

**Cross-links:** [REQ-133 implementation plan](plans/REQ-133/implementation-plan.md); REQ-MENUMGT-012.

---

### R-94 — A signed-in customer session reaches public API routes that need staff scopes (REQ-136)

**Status:** OPEN
**Opened:** 2026-12-01 (REQ-136, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-01

**The risk:** `authenticateRequest` accepted any signed-in session on any scope, so a customer could call routes such as `PATCH /api/public/settings`.

**Mitigations planned in REQ-136:**

1. A session holds only the scopes of its role (same table as API keys); unknown roles hold none (AC1, AC2).
2. Customer sessions keep their own scopes (AC3).
3. Unit tests for each write scope and an e2e that a customer gets 403.

**Residual likelihood × impact:** low × high (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.5.15, A.8.3; SOC 2 CC6.1, CC6.3.

**Cross-links:** [REQ-136 implementation plan](plans/REQ-136/implementation-plan.md); REQ-API-008.

---

### R-95 — The sign-in rate limit can be dodged by a client-set header, or locks out shared addresses (REQ-137)

**Status:** OPEN
**Opened:** 2026-12-01 (REQ-137, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-01

**The risk:** The limiter keyed on `x-real-ip` or the first `x-forwarded-for` entry, both set by the client, at 5 a minute per address.

**Mitigations planned in REQ-137:**

1. Key on the last `x-forwarded-for` entry the proxy appends; ignore `x-real-ip` (AC1).
2. Allow 30 a minute per address (AC2); per-phone PIN limits are unchanged.
3. Operator sets `TRUSTED_PROXY_HOPS` if more than one proxy appends.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.5, A.8.20; SOC 2 CC6.1, CC6.6.

**Cross-links:** [REQ-137 implementation plan](plans/REQ-137/implementation-plan.md); REQ-SEC-004.

---

### R-96 — Staff personal data shown as a customer's on the order detail (REQ-138)

**Status:** OPEN
**Opened:** 2026-12-01 (REQ-138, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-01

**The risk:** Order detail read the customer from the linked user, which for staff-rung orders is the staff member's account, showing their name, email and phone.

**Mitigations planned in REQ-138:**

1. One helper decides who the customer is and ignores staff accounts (AC1, AC2).
2. Table label or Guest is shown when no customer is known.

**Residual likelihood × impact:** low × low (draft; operator signs off)

**Framework cross-references:** GDPR Art. 5(1)(c), Art. 25; ISO 27001 A.5.34; SOC 2 P4.1.

**Cross-links:** [REQ-138 implementation plan](plans/REQ-138/implementation-plan.md); REQ-ORDMGT-021.

---

### R-97 — A partial payment is recorded for the wrong amount, or the same item is paid twice (REQ-139)

**Status:** OPEN
**Opened:** 2026-12-06 (REQ-139, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-06

**The risk:** Partial payments now cover chosen items. If the amount can differ from the chosen items, or two staff (or a double submit) allocate the same item, revenue is misstated and the tab or order can be over- or under-collected.

**Mitigations planned in REQ-139:**

1. The server recomputes the amount from stored order lines and rejects any mismatch; the client total is display only (AC3, AC4).
2. Allocation is an atomic conditional update on lines still unpaid, so an item cannot be allocated twice (AC1, AC6).
3. Admin-only role check on the new actions; audit-log entry lists the items paid.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC6.1, CC8.1.

**Cross-links:** [REQ-139 implementation plan](plans/REQ-139/implementation-plan.md); ADR-017; REQ-PAY-015, REQ-PAY-016, REQ-PAY-017.

---

### R-98 — The Daily Report counts an item twice, or in no bucket, and no longer reconciles to Total Revenue (REQ-139)

**Status:** OPEN
**Opened:** 2026-12-06 (REQ-139, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-06

**The risk:** The report gains new buckets (unpaid, paid-for-earlier-sale, unallocated). A line that lands in two buckets, or none, misstates revenue and profit that the owner uses to pay the kitchen and judge the day.

**Mitigations planned in REQ-139:**

1. One classification function puts each order line in exactly one bucket (AC8, AC10).
2. Reconciliation tests against the 30 Oct 2026 data and the headline Total Revenue (AC14).
3. Unallocated legacy payments get their own line so totals still reconcile (AC11).
4. Date-range and export reuse the same function (AC12).

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 PI1.2 (processing integrity).

**Cross-links:** [REQ-139 implementation plan](plans/REQ-139/implementation-plan.md); ADR-017; REQ-REPORT-008, REQ-REPORT-009.

---

### R-99 — Rounding or the half/quarter cost correction changes historical figures unexpectedly (REQ-139)

**Status:** OPEN
**Opened:** 2026-12-06 (REQ-139, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-06

**The risk:** Splitting a service fee across items can lose or add kobo. Correcting half/quarter cost changes reported cost and profit for past days, which may surprise the owner or break comparisons.

**Mitigations planned in REQ-139:**

1. Integer-kobo, largest-remainder split so item amounts sum exactly to the order total (AC3).
2. Cost correction is applied at report time (no data rewrite) by default; any backfill is dry-run first (AC13).
3. Release notes and the UAT pack call out that past half/quarter cost figures change.

**Residual likelihood × impact:** low × low (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 PI1.2.

**Cross-links:** [REQ-139 implementation plan](plans/REQ-139/implementation-plan.md); REQ-ORDER-009.

---

### R-100 — Model middleware or query behaviour regresses after the Mongoose 9 upgrade (REQ-140)

**Status:** OPEN
**Opened:** 2026-12-14 (REQ-140, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-14

**The risk:** Mongoose 9 removes `next()` from middleware and tightens query typing. A hook migrated wrongly could silently drop a rule (tip needs a payment method, order status history seeding, inventory status derivation, tab tip total) or change what a query returns.

**Mitigations planned in REQ-140:**

1. Each of the five hooks is migrated to return/throw without `next()`, with a unit test asserting the previous outcome, including the tip-invariant validation error (AC2).
2. Every `tsc` break is fixed type-side first; any behaviour-affecting change is called out in the PR.
3. Full unit suite, lint, `tsc`, and the smoke/critical E2E tiers on the PR and release PR (AC3).
4. Rollback is a plain revert; no schema or data change.

**Occurred 2026-12-14:** the critical E2E tier on release PR #1185 caught one instance: Mongoose 9 rejects a pipeline-array `findOneAndUpdate` without `updatePipeline: true` (`OrderService.markOrderPaid`, so the Paystack webhook returned 500). Fixed in the follow-up fix PR for #1183; a scan found no other pipeline updates. Mocked unit tests cannot see this class of break, so the E2E tier is the control.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25, A.8.28; SOC 2 CC8.1.

**Cross-links:** [REQ-140 implementation plan](plans/REQ-140/implementation-plan.md); issue #1183.

---

### R-101 — Critical mongodb driver advisory GHSA-qmhq-mh7j-xr7c while the dependency stays on 6.20 (REQ-140)

**Status:** OPEN (to be MITIGATED when REQ-140 merges)
**Opened:** 2026-12-14 (REQ-140, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-14

**The risk:** The installed `mongodb` 6.20.0 is in the affected range of a critical and a high advisory. The Dependency Audit gate fails on every PR until it is upgraded; the fix needs `mongodb >= 7.8`, which `mongoose@8` cannot use.

**Mitigations planned in REQ-140:** upgrade to `mongoose@^9.13.4` (`mongodb` 7.9.1); `npm audit --audit-level=high` clean (AC1). No risk acceptance is used.

**Residual likelihood × impact:** low × low after the upgrade (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.8, A.8.25; SOC 2 CC7.1.

**Cross-links:** [REQ-140 implementation plan](plans/REQ-140/implementation-plan.md); issue #1183.

---

### R-102 — An admin switches the sign-in PIN off and locks customers out (REQ-142)

**Status:** OPEN (to be MITIGATED when REQ-142 merges)
**Opened:** 2026-12-19 (REQ-142, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-19

**The risk:** Sign-in is WhatsApp-only. Once the Sign-in PIN switch exists, an admin can switch it off by mistake or leave it off, and no customer can sign in. Before this REQ the PIN was locked on so this could not happen.

**Mitigations planned in REQ-142:** Confirmation dialog that repeats "customers cannot sign in" (AC6); the master switch never suppresses the PIN (AC8); sign-in shows an explicit unavailable notice for a switched-off PIN, without an outage Incident (AC6); every change is audit-logged by the existing settings history; a settings read failure still sends the PIN.

**Residual likelihood × impact:** medium × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.5, A.8.25; SOC 2 CC6.1, CC8.1.

**Cross-links:** [REQ-142 implementation plan](plans/REQ-142/implementation-plan.md); [ADR-018](../docs/ADR/ADR-018-whatsapp-locked-messages-become-switchable.md); issue #1176.

---

### R-103 — A paid customer gets no cancellation or refund message when its switch is off (REQ-142)

**Status:** OPEN (to be MITIGATED when REQ-142 merges)
**Opened:** 2026-12-19 (REQ-142, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-19

**The risk:** Order cancelled and Refund processed were always sent (ADR-015). With switches, an admin can silence them and a customer whose order was cancelled or refunded gets no WhatsApp confirmation and may not know their money is coming back.

**Mitigations planned in REQ-142:** Both entries are high-impact in the catalogue, so switching off asks for a confirmation that repeats the consequence (AC5, AC7); a suppressed send is logged as `suppressed_admin_disabled` and countable on the messaging health page; the cancellation and refund are still recorded on the order and the order page.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.5.34; GDPR Art. 5(1)(a) (fair, transparent processing); SOC 2 CC2.3.

**Cross-links:** [REQ-142 implementation plan](plans/REQ-142/implementation-plan.md); [ADR-018](../docs/ADR/ADR-018-whatsapp-locked-messages-become-switchable.md); issue #1176.

---

### R-104 — Staff alert-number verification codes are suppressed with the Sign-in PIN switch (REQ-142)

**Status:** OPEN (to be MITIGATED when REQ-142 merges)
**Opened:** 2026-12-19 (REQ-142, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-19

**The risk:** Staff verify their alert number with a code sent on the `verification_pin` template. When the PIN switch is off, those codes are suppressed too, so a staff member cannot verify a number, and the failure message tells them to check the number, not that the switch is off.

**Mitigations planned in REQ-142:** Documented in the plan and ADR-018; the staff screen keeps its existing failure message. A follow-up to make the message name the switch is noted, not part of this REQ.

**Residual likelihood × impact:** low × low (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.1.

**Cross-links:** [REQ-142 implementation plan](plans/REQ-142/implementation-plan.md); [ADR-018](../docs/ADR/ADR-018-whatsapp-locked-messages-become-switchable.md); issue #1176.

---

### R-105 — A staff alert is cleared, or never raised, while its order still needs staff (REQ-143)

**Status:** OPEN (to be MITIGATED when REQ-143 merges)
**Opened:** 2026-12-22 (REQ-143, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-22

**The risk:** Alerts now clear when an order is processed and are not raised for an order already past `pending`/`confirmed`. If that logic acknowledges the wrong alert, runs after a status change that did not save, or the backstop misreads an order, staff stop being told about an order nobody has started, and WhatsApp escalation is also cancelled for it (see R-63).

**Mitigations planned in REQ-143:** Acknowledge only after the status change is saved and never on a rejected transition (AC11); the backstop touches only `type: order`, `refModel: Order` alerts whose order exists and is past `pending`/`confirmed`, and leaves a missing order alone (AC12); the raise guard skips only when a status is present and past `pending`/`confirmed` (AC10); `acknowledgeForOrder` never throws and never fails a status change; unit tests for every branch; e2e cases for processed, rejected and cancelled routes.

**Residual likelihood × impact:** low × high (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.2, CC7.3.

**Cross-links:** [REQ-143 implementation plan](plans/REQ-143/implementation-plan.md); [ADR-019](../docs/ADR/ADR-019-staff-alert-ring-until-acknowledged-and-clear-on-process.md); issue #1216. Related: R-63 (REQ-122).

---

### R-106 — The alert sound does not ring in a frozen or discarded tab, or when the browser blocks audio (REQ-143)

**Status:** OPEN (to be MITIGATED when REQ-143 merges)
**Opened:** 2026-12-22 (REQ-143, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-22

**The risk:** The ring must work in a hidden tab, but a browser can freeze or discard a tab (memory-saver modes), a closed browser cannot ring, and audio plays only after the user has interacted with the page. Staff who leave the dashboard in that state still miss an alert (the same business risk as R-63).

**Mitigations planned in REQ-143:** Repeats come from the audio element's `ended` event, not timers (hidden tabs throttle timers); background polling plus the socket signal reach hidden tabs (AC5); a visible "Alert sound off — click to enable" control and a passive indicator when audio is blocked (AC6); the tab title shows `🔔` and the count; the limits are stated in the settings help text and the UAT briefing; WhatsApp escalation remains the backstop; a real-browser hidden-tab step is in the UAT pack because Playwright cannot throttle background tabs.

**Residual likelihood × impact:** medium × medium (accepted limit: frozen or closed tabs) (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.2.

**Cross-links:** [REQ-143 implementation plan](plans/REQ-143/implementation-plan.md); [ADR-019](../docs/ADR/ADR-019-staff-alert-ring-until-acknowledged-and-clear-on-process.md); issue #1216. Related: R-63 (REQ-122).

---

### R-107 — An order-status route does not clear the alert at once, so the sound keeps ringing for up to a minute (REQ-143)

**Status:** OPEN (to be MITIGATED when REQ-143 merges)
**Opened:** 2026-12-22 (REQ-143, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-22

**The risk:** Order status changes in about 15 places with no single chokepoint. Staff actions (Kitchen Display, orders page, batch, cancel dialog) clear the alert immediately, but customer cancel, the expiry job, payment failure, tab and refund flows do not; a new route added later may also miss the hook. The alert then rings, and shows in the bell, until the next escalation run.

**Mitigations planned in REQ-143:** The escalation backstop acknowledges alerts for processed orders at the start of every run (within one minute) and before any WhatsApp is sent (AC12); the hook list is recorded in the plan (F9) and ADR-019; an e2e case covers the backstop route. A single chokepoint was considered and rejected for this REQ (ADR-019, alternative 2).

**Residual likelihood × impact:** medium × low (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.2.

**Cross-links:** [REQ-143 implementation plan](plans/REQ-143/implementation-plan.md); [ADR-019](../docs/ADR/ADR-019-staff-alert-ring-until-acknowledged-and-clear-on-process.md); issue #1216. Related: R-63 (REQ-122).

---

### R-108 — The maximum ring time is set so alerts are effectively muted (REQ-143)

**Status:** OPEN (to be MITIGATED when REQ-143 merges)
**Opened:** 2026-12-22 (REQ-143, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-22

**The risk:** An admin can set a short maximum ring time, so the sound stops before anyone notices, or can change it without a record of why.

**Mitigations planned in REQ-143:** Admin and super-admin only; integer 0 to 120 validated server-side with no silent clamping; default 0 (ring until acknowledged); every change keeps history (value, user, time); the alert stays unacknowledged, visible in the bell and subject to WhatsApp escalation after the sound stops (AC8).

**Residual likelihood × impact:** low × low (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC6.1, CC8.1.

**Cross-links:** [REQ-143 implementation plan](plans/REQ-143/implementation-plan.md); [ADR-019](../docs/ADR/ADR-019-staff-alert-ring-until-acknowledged-and-clear-on-process.md); issue #1216.

---

### R-109 — Item states and the order status disagree (REQ-144)

**Status:** OPEN (to be MITIGATED when REQ-144 merges)
**Opened:** 2026-12-22 (REQ-144, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-22

**The risk:** Item state is new data beside `Order.status`. If they diverge (an item behind a ready order, an order `ready` with an item not started, an event that blanks the status), the kitchen sees contradictory information and may release the wrong food.

**Mitigations planned in REQ-144:** Effective item status is derived on read and is never behind the order (rules 1 to 2, ADR-020); the order status changes only through `updateOrderStatusAction`, only forward, through the existing transition table (rule 4); the derivation is one pure function with truth-table tests; every update event carries the order status; the new field has no schema default; legacy orders use the order state.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.1.

**Cross-links:** [REQ-144 implementation plan](plans/REQ-144/implementation-plan.md); [ADR-020](../docs/ADR/ADR-020-per-item-kitchen-status-with-derived-order-status.md); issue #1215.

---

### R-110 — A stale or wrong item index changes the wrong item (REQ-144)

**Status:** OPEN (to be MITIGATED when REQ-144 merges)
**Opened:** 2026-12-22 (REQ-144, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-22

**The risk:** Items have no id and are addressed by array index. If another user edits the order or advances items between the card loading and the action, the index can point at a different item.

**Mitigations planned in REQ-144:** The client sends the index and `menuItemId`; the server validates range and id, and the write is conditional on the order status read, the item count and each sent item's `menuItemId`, so any change in between makes it fail with "This order changed, refresh and try again" and nothing is written (AC10); forward-only transitions; edit-order carry-over keeps kitchen state with its item (AC11).

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.1.

**Cross-links:** [REQ-144 implementation plan](plans/REQ-144/implementation-plan.md); [ADR-020](../docs/ADR/ADR-020-per-item-kitchen-status-with-derived-order-status.md); issue #1215. Related: ADR-017 (item identity by index).

---

### R-111 — A customer receives repeated or premature order status messages from item processing (REQ-144)

**Status:** OPEN (to be MITIGATED when REQ-144 merges)
**Opened:** 2026-12-22 (REQ-144, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-22

**The risk:** Item actions could call the customer notifier once per item, or tell a customer "ready" before the whole order is ready.

**Mitigations planned in REQ-144:** Item actions never notify; only the derived order-level change, made through `updateOrderStatusAction`, calls the notifier, which claims each status once per order (AC2, AC3); completion stays order-level; an e2e case counts the customer messages for a three-item order.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.5.34; GDPR Art. 5(1)(a); SOC 2 CC2.3.

**Cross-links:** [REQ-144 implementation plan](plans/REQ-144/implementation-plan.md); [ADR-020](../docs/ADR/ADR-020-per-item-kitchen-status-with-derived-order-status.md); issue #1215.

---

### R-112 — A staff order is recorded as a paid sit-in order without its table, or in the wrong place (REQ-146)

**Status:** OPEN (to be MITIGATED when REQ-146 merges)
**Opened:** 2026-12-23 (REQ-146, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-23

**The risk:** The new "Sit-in & Pay Now" option records a payment at once. If the table is missing, blank or wrong, or the order is added to a tab as well as paid, the kitchen and floor staff cannot find the customer and the money may be counted twice (paid order plus tab).

**Mitigations planned in REQ-146:** The server, not only the screen, requires a trimmed table of 1 to 40 characters when `sitInPayNow` is sent, and rejects the request if it also carries a tab or has no payment method (rule 3); the order reuses the existing paid path (`completeOrderPaymentManually`) and is never passed to `addOrderToTab`; unit tests for each rejection; an e2e case checks the order is paid with no tab.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25, A.8.26; SOC 2 CC7.1, PI1.2.

**Cross-links:** [REQ-146 implementation plan](plans/REQ-146/implementation-plan.md); SRS REQ-ORDMGT-022; issue #1236.

---

### R-113 — Existing staff order flows change when the sit-in option is added (REQ-146)

**Status:** OPEN (to be MITIGATED when REQ-146 merges)
**Opened:** 2026-12-23 (REQ-146, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-23

**The risk:** The create-order screen and action are shared by Dine-in (tab), Dine-in without a tab, Pickup, Delivery and Pay Now. A change to validation or to the payload could start rejecting, or mis-recording, one of these existing flows (for example the dine-in order with no open tab, which has no table today).

**Mitigations planned in REQ-146:** The table check applies only when the new flag is sent (D6), so the payload of every existing mode is unchanged (rule 9); unit tests cover dine-in without a tab and without the flag; the existing express specs are re-run (regression sweep).

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.32; SOC 2 CC8.1.

**Cross-links:** [REQ-146 implementation plan](plans/REQ-146/implementation-plan.md); SRS REQ-ORDMGT-009, REQ-ORDMGT-022; issue #1236.

---

### R-114 — Responsive layout changes break flows or hide content (REQ-147)

**Status:** OPEN (to be MITIGATED when REQ-147 merges)
**Opened:** 2026-12-23 (REQ-147, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-23

**The risk:** About 40 layout files change in one release. A changed element, label or test id can break the customer add-to-cart and checkout path, or a staff flow, and the `overflow-x-hidden` safety net on the dashboard could hide content that still does not fit, so staff cannot reach a button.

**Mitigations planned in REQ-147:** Class-only changes on existing elements, no duplicated elements with test ids, and a "do not break" list of test ids and accessible names (plan F9, rules 3 to 5); a Playwright overflow check that measures the content inside `<main>` at 375, 768 and 1280px; a responsive spec over `/menu` and eight dashboard pages; the full regression project run once before the release PR; one commit per Part so a part can be reverted alone.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25, A.8.32; SOC 2 CC8.1.

**Cross-links:** [REQ-147 implementation plan](plans/REQ-147/implementation-plan.md); [ADR-021](../docs/ADR/ADR-021-responsive-layout-mobile-drawer-and-overflow-rules.md); SRS REQ-DASH-011, REQ-MENU-009; issue #1237.

---

### R-115 — The mobile navigation drawer shows links the user's role should not see (REQ-147)

**Status:** OPEN (to be MITIGATED when REQ-147 merges)
**Opened:** 2026-12-23 (REQ-147, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-23

**The risk:** The new drawer renders the dashboard navigation a second way. If it built its own list, it could show a role links that the desktop sidebar hides (for example finance pages to kitchen staff).

**Mitigations planned in REQ-147:** The drawer renders the same `DashboardNavContent` with the list from the existing `filterNavItems(userRoles, permissions)`; no second list exists; page access is still enforced on the server by each page's guard; the existing `dashboard-nav` unit tests keep covering `filterNavItems`.

**Residual likelihood × impact:** low × low (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.5.15, A.8.3; SOC 2 CC6.1.

**Cross-links:** [REQ-147 implementation plan](plans/REQ-147/implementation-plan.md); [ADR-021](../docs/ADR/ADR-021-responsive-layout-mobile-drawer-and-overflow-rules.md); SRS REQ-DASH-011; issue #1237.

---

### R-116 — Customers no longer receive preparing, ready or out-for-delivery messages (REQ-148)

**Status:** OPEN (to be MITIGATED when REQ-148 merges)
**Opened:** 2026-12-24 (REQ-148, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-24

**The risk:** Customers are told once, when the order is completed. A customer waiting for a pickup or a delivery gets no "ready" or "out for delivery" message, and an order that is never completed on the Kitchen Display sends nothing at all, so the customer may not know it is ready.

**Mitigations planned in REQ-148:** A single completed message with a tracking link (decision D5, operator); the customer tracking page still shows live status; the "confirmed" message is unchanged; unit tests pin the message set (preparing, ready and out-for-delivery send nothing); the Kitchen Display keeps ready orders on screen until staff complete them.

**Residual likelihood × impact:** medium × low (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25; SOC 2 CC7.1.

**Cross-links:** [REQ-148 implementation plan](plans/REQ-148/implementation-plan.md); [ADR-022](../docs/ADR/ADR-022-kitchen-display-is-the-only-order-processing-path.md); issue #1246.

---

### R-117 — The Orders page can no longer advance or correct a stuck order (REQ-148)

**Status:** OPEN (to be MITIGATED when REQ-148 merges)
**Opened:** 2026-12-24 (REQ-148, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-24

**The risk:** With every processing control and the direct action path closed outside the Kitchen Display, an order that cannot be finished there (no Kitchen Display access, an order missing from the kitchen filter, a legacy status) is stuck, and another path (`PATCH /api/public/orders/[orderId]`, an API-key integration route) still changes status without the item rules.

**Mitigations planned in REQ-148:** Cancel stays on the Orders page; the Kitchen Display lists every active status including `out-for-delivery` and `delivered`; legacy orders can be finished (AC10); the public API route is left unchanged on purpose and recorded here for the operator to decide later; the unused `app/actions/order/order-actions.ts` status action is removed.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.3, A.8.25; SOC 2 CC6.1, CC8.1.

**Cross-links:** [REQ-148 implementation plan](plans/REQ-148/implementation-plan.md); [ADR-022](../docs/ADR/ADR-022-kitchen-display-is-the-only-order-processing-path.md); issue #1246.

---

### R-118 — Items or orders end in the wrong state through the new Completed step or the legacy path (REQ-148)

**Status:** OPEN (to be MITIGATED when REQ-148 merges)
**Opened:** 2026-12-24 (REQ-148, plan Stage 1)
**Owner:** WGB maintainer
**Review due:** 2027-01-24

**The risk:** A new item status, a same-status selection rule and an order that completes from its last item can leave an order Completed with items not done, stuck Ready, or a legacy order unable to finish; completion also triggers inventory deduction and the cash mark once.

**Mitigations planned in REQ-148:** The rules live in pure, unit-tested helpers (`lib/order-item-status.ts`); the server rejects mixed-status and step-skipping requests; completion goes through the existing single status change (inventory deducted once, REQ-066); legacy and delivered cases have their own tests (AC10); the existing conditional write guards stale cards.

**Residual likelihood × impact:** low × medium (draft; operator signs off)

**Framework cross-references:** ISO 27001 A.8.25, A.8.26; SOC 2 PI1.2.

**Cross-links:** [REQ-148 implementation plan](plans/REQ-148/implementation-plan.md); [ADR-022](../docs/ADR/ADR-022-kitchen-display-is-the-only-order-processing-path.md); issue #1246.

---
