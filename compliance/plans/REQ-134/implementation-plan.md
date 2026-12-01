---
title: 'Implementation plan — REQ-134'
requirement_id: 'REQ-134'
risk_class: 'MEDIUM'
change_type: 'fix'
authored_by: 'sdlc-implementer (Claude Sonnet 5.5)'
authored_at: '2026-11-30'
---

# Implementation plan — REQ-134

Issues: [#1076](https://github.com/metasession-dev/wawagardenbar-app/issues/1076) (checkout preselection overwrites the customer's choice), [#1044](https://github.com/metasession-dev/wawagardenbar-app/issues/1044) (cookie banner can cover the Pay button) and the display part of [#1052](https://github.com/metasession-dev/wawagardenbar-app/issues/1052) (the free-delivery banner uses a fixed ₦2,000). Declared bundle with [#976](https://github.com/metasession-dev/wawagardenbar-app/issues/976) (REQ-131, the core): the operator asked on 2026-11-30 that these issues ship in the same release. The bundle runs at HIGH (REQ-132).

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (§1, §9), ISO 27001 A.8.25 (§5), GDPR Art. 25 (§6), EU AI Act Art. 11 (§7).

## 1. Goal + acceptance criteria

- **Goal:** Three customer-checkout faults are fixed: the order type a customer picked is never replaced by the preselection; the cookie banner never hides the Pay button; the free-delivery message shows the threshold set in settings.

### What the code does today (verified)

- `customer-checkout-form.tsx` runs the REQ-CHECKOUT-017 effect once, after `getOrderingOptionsAction()` resolves, and calls `form.setValue('orderType', ...)`. A tap on Pickup or Delivery before that returns is overwritten (#1076; seen in CI run 45175604150).
- The Pay bar is `fixed bottom-0 z-20` and the cookie banner `fixed bottom-0 z-50`, so on a phone the banner covers the Pay bar until it is dismissed (#1044).
- `order-summary.tsx` compares the subtotal with a literal `2000` for the "Free Delivery" badge and the "Add ₦N more" message, while the fee comes from `SettingsService.calculateDeliveryFee` (settings). They can disagree (#1052). UAT's stored delivery fee, reduced fee and threshold are all 0, so its ₦0 fee is a settings matter, not code.

### Decisions for approval

| #   | Decision                                               | Recommendation                                                                                                                    |
| --- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Preselection.**                                      | Skip the order-type preselection once the customer has picked a type (a ref set by the selector). The table prefill is unchanged. |
| D2  | **Banner.**                                            | The banner publishes its height as a CSS variable while shown; the Pay bar sits above it. No change when the banner is dismissed. |
| D3  | **Free-delivery message.**                             | `calculateCartTotals` returns the configured `freeDeliveryThreshold`; the badge and message use it. Fee rule unchanged.           |
| D4  | **UAT and production delivery settings.**              | Out of code: the operator sets real values (UAT reads 0, 0, 0). #1052 is commented, not closed by this change alone.              |
| D5  | **Bundle.** Same release, UAT and approval as REQ-131. | Yes (the operator's instruction).                                                                                                 |

### Acceptance criteria

| AC  | Description (Given / When / Then)                                                                                                                                                                                                                                                                                                  | SRS-ID           | Verification |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------ |
| AC1 | **Given** the ordering options are still loading, **When** the customer taps Pickup and the options then arrive, **Then** Pickup stays selected.                                                                                                                                                                                   | REQ-CHECKOUT-017 | e2e          |
| AC2 | **Given** a first visit with the cookie banner showing, **When** the customer opens checkout on a phone, **Then** the Pay button is fully visible above the banner, and sits at the bottom again once the banner is dismissed.                                                                                                     | REQ-CHECKOUT-020 | e2e          |
| AC3 | **Given** a delivery order below the configured threshold, **When** the summary is shown, **Then** the message states the amount still needed to reach the configured threshold, and above it shows "Free Delivery!" only when the reduced fee is 0 ("Reduced delivery fee applied" otherwise); a threshold of 0 shows no message. | REQ-CHECKOUT-021 | unit + e2e   |

### SRS items proposed/touched

| AC  | SRS item                    | Status  | Notes                                               |
| --- | --------------------------- | ------- | --------------------------------------------------- |
| AC1 | REQ-CHECKOUT-017 (existing) | touched | A customer's own choice is not replaced             |
| AC2 | REQ-CHECKOUT-020 (new)      | written | The cookie banner never hides the Pay button        |
| AC3 | REQ-CHECKOUT-021 (new)      | written | Free-delivery message uses the configured threshold |

Stories → tests: `e2e/critical/checkout-choice-and-banner.spec.ts`; unit test `__tests__/actions/cart-totals-free-delivery-threshold.test.ts`.

## 2. Scope

- **In scope:** the preselection effect and selector callback, the cookie banner height variable and Pay bar offset, `calculateCartTotals` and the summary banner, SRS items, tests.
- **Out of scope:** delivery fee values in settings (operator); the hard-coded pickup minimum of ₦1,000 in the summary (separate); any other fixed banners.

### Surface inventory

| Surface                            | Process      | Role gate                      |
| ---------------------------------- | ------------ | ------------------------------ |
| `/checkout` (customer)             | A (customer) | signed-in customer (unchanged) |
| Cookie banner (all customer pages) | A            | none                           |

## 3. Architecture decisions

- **No ADR needed** — three small UI fixes and one extra field in an existing action result; no new dependency, service, data tier or schema change.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2 (`e2e/critical/checkout-choice-and-banner.spec.ts`): a delayed ordering-options response with a Pickup tap, the banner and Pay bar on a phone viewport, and the threshold message from settings. Sweep over the checkout specs.

## 5. Threat model + security considerations

No new input, role or data. The only new value sent to the browser is the delivery threshold, which the customer already sees as a fee outcome. No new dependency or secret. No register entry needed: `@risk-deferred: three presentation fixes with no data, auth or payment-amount change (the fee rule is untouched)`.

## 6. Data protection (GDPR Art. 25)

No personal data is added or moved.

## 7. AI / model considerations (EU AI Act Art. 11)

No AI in scope. AI assistance in authoring is disclosed in `ai-use-note.md`.

## 8. Rollback plan

Revert the PR. No schema or data change.

## 9. Verification

`npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, the new critical spec, the checkout sweep; UAT as part of the REQ-131 bundle on `https://wawagardenbar-uat.ostendo.io` (agent-executed). Production smoke after release.

## 10. Sign-off

Plan authored 2026-11-30. MEDIUM risk: no plan checkpoint; the operator approved the bundle on 2026-11-30.

## Change-request iteration 1 (2026-12-01)

**Trigger:** UAT step 14 showed "Free Delivery!" next to a ₦500 delivery fee: above the threshold the REDUCED fee is charged, which UAT sets to 500. The operator approved the fix on 2026-12-01.

**Change:** `lib/free-delivery-message.ts` decides the message from the threshold and the reduced fee; `cart-actions.ts` returns `deliveryFeeReduced`; `order-summary.tsx` renders "Free Delivery!" only when the reduced fee is 0, "Reduced delivery fee applied" otherwise, "Add ₦N more for free delivery" or "…for a reduced delivery fee" below, and nothing when the threshold is 0.

**AC amended:** AC3. SRS REQ-CHECKOUT-021 updated.

**Tests:** new `__tests__/lib/free-delivery-message.test.ts`; `__tests__/actions/cart-totals-free-delivery-threshold.test.ts` updated; three scenarios added to `e2e/critical/checkout-free-delivery-threshold.spec.ts` (authored through `e2e-test-engineer`), which fail on the previous summary.

**UAT impact:** step 14 is re-run.
