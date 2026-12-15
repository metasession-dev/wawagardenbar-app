---
req: REQ-141
generated_by: e2e-test-engineer
generated_at: 2026-12-15T06:30:00Z
e2e_required: true
spec_path: e2e/orders/express-delivery-order-req141.spec.ts
---

# E2E scope decision — REQ-141

## Outcome

**E2E required — covered.** One spec drives the Express Create Order Delivery flow as an admin and asserts the order is saved (redirect to Orders, no model-validation toast).

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered below. The unit tests mock the order service, which is why the defect escaped (#1135); only an end-to-end run reaches the real model validation.
- **Spec path(s):** `e2e/orders/express-delivery-order-req141.spec.ts` (regression tier)
- **ACs covered:** AC1 (AC2 is covered by unit tests against the real order model; AC3 by the existing unit tests)

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

- [x] The verdict matches the actual scope of this REQ.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-15
