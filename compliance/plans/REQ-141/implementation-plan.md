---
title: 'Implementation plan — REQ-141'
requirement_id: 'REQ-141'
risk_class: 'LOW'
change_type: 'fix'
authored_by: 'sdlc-implementer (agent) for operator'
authored_at: '2026-12-15'
---

# Implementation plan — REQ-141

Issue: #1135 · Express Create Order fails for Delivery orders (address fields not mapped to the order model). Bundled with housekeeping issue #1166 (test-only, no REQ, separate commit).

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (sections 1, 9), ISO 27001 A.8.25 (section 5), GDPR Art. 25 (section 6), EU AI Act Art. 11 (section 7).

## 1. Goal + acceptance criteria

- **Goal:** A csr or admin can create an Express Delivery order; the flat delivery form input is mapped to the order model's nested `deliveryDetails` shape.

| AC  | Description (Given/When/Then)                                                                                                                                                                                                                    | SRS item it traces to     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| AC1 | **Given** a csr/admin on Express Create Order with one item, **When** they choose Delivery, enter street, city, state, country, name and phone and press Create Order, **Then** the order is created with `deliveryDetails.address.*` populated. | REQ-ORDMGT-009 (existing) |
| AC2 | **Given** the delivery form has instructions and/or a landmark, **When** the order is created, **Then** they are stored in `deliveryDetails.deliveryInstructions` (landmark appended as `Landmark: …`) and `postalCode` is kept when given.      | REQ-ORDMGT-009 (existing) |
| AC3 | **Given** a Pickup, Dine-in or Pay Now Express order, **When** it is created, **Then** behaviour is unchanged.                                                                                                                                   | REQ-ORDMGT-009 (existing) |

### SRS items proposed/touched

| AC  | SRS item                  | Status    | Notes                                                                          |
| --- | ------------------------- | --------- | ------------------------------------------------------------------------------ |
| AC1 | REQ-ORDMGT-009 (existing) | unchanged | Covers the delivery customer info; this REQ makes the implementation match it. |
| AC2 | REQ-ORDMGT-009 (existing) | unchanged | Same item.                                                                     |
| AC3 | REQ-ORDMGT-009 (existing) | unchanged | Same item.                                                                     |

No new SRS stubs, no stale items.

## 2. Scope

- **In scope:** `app/actions/admin/express-actions.ts` (new `toDeliveryDetails` mapper); `__tests__/actions/admin/express-create-order-req084.test.ts`; an order-model validation test; an E2E spec for Express Delivery.
- **Out of scope:** adding a landmark field to the order model; the order model itself; Pickup, Dine-in and Pay Now flows.
- **Bundled housekeeping (#1166, no REQ):** `__tests__/workflows/feature-e2e-evidence-contract.test.ts` skips with a reason when `.github/workflows/feature-e2e.yml` is not installed. Committed as `test:` in the same PR.

## 3. Architecture decisions

- **No ADR needed** — bug fix touching one file in `app/` plus tests; no new dependency, service or pattern.

## 4. E2E test coverage

`e2e-test-engineer` added `e2e/orders/express-delivery-order-req141.spec.ts` (regression tier: Should-level edge flow; SRS lists REQ-ORDMGT-009 as regression). It runs at feature-PR time via `--grep REQ-141`.

## 5. Threat model + security considerations

| Threat                                            | Likelihood | Impact | Mitigation                                                                                  |
| ------------------------------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------- |
| Free-text address/instructions stored unsanitised | Low        | Low    | Same fields and model validators as the customer checkout path; no new surface or endpoint. |

**Secrets / credentials:** none. **Dependencies introduced:** none. RBAC unchanged (existing csr/admin guard).

### Risk register entries

No register entry: LOW risk, below `stage_1_min_risk_class` (MEDIUM). `@risk-deferred: LOW × LOW, address mapping only.`

## 6. Data protection (GDPR Art. 25)

The delivery address and phone already collected by this form are now actually stored on the order, as the customer checkout already does. Lawful basis: performance of the delivery contract. Retention: unchanged (order retention). No new data category.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A — no AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the merge commit. No schema or data change.
- **Notification path:** operator via the release thread.

## 9. Verification

- **Unit tests:** mapper output asserted against the model shape; a real Mongoose `validateSync` check of the mapped object.
- **E2E coverage:** see section 4.
- **Manual smoke after deploy:** csr creates an Express Delivery order with Cash.
- **Monitoring:** error logs for `deliveryDetails` validation failures.

## 10. Sign-off

- **Plan approved by operator:** LOW risk, no checkpoint; user directed `continue 1135` on 2026-12-15.
