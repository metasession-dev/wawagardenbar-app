---
req: REQ-140
generated_by: e2e-test-engineer
generated_at: 2026-12-14T12:33:41Z
e2e_required: false
spec_path: null
---

# E2E scope decision — REQ-140

## Outcome

**E2E not required.** No new or changed spec is warranted: the change is a dependency upgrade (mongoose 8 to 9, mongodb 6 to 7) with behaviour-preserving typing and middleware edits. The acceptance criteria are audit, data-layer and build-quality assertions with no new user-visible journey.

## Detail

- **`e2e_required`:** false
- **Rationale:** the only UI-facing file in the diff is `app/dashboard/bookings/[bookingId]/page.tsx`, where a server-side `UserModel.find` filter gained an `as any` type cast. No markup, label, selector, route or data-testid changed, so no existing spec needs updating and none is obsolete.
- **Spec path(s):** null
- **ACs covered:** AC1 by the CI Dependency Audit gate; AC2 by `__tests__/models/mongoose9-hooks-req140.test.ts` (mutation-checked) plus a real-MongoDB smoke run (mongoose 9.13.4, driver 7.9.1) on a disposable container; AC3 by `tsc`, eslint and the full unit suite.
- **Regression net:** the smoke and critical tiers run on the PR and the release PR; `e2e/critical/booking-dashboard.spec.ts` and `e2e/critical/booking-customer.spec.ts` exercise the one touched page.
- **UI regression sweep (sdlc-implementer Phase 2 step 5c):** user-visible strings, test ids and routes changed: none, so there is nothing to search `e2e/` for. The `regression` tier was not run locally; CI runs it per the project's release gate (`release_gate_tier: critical`).

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

- [x] The verdict matches the actual scope of this REQ's diff.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-14
