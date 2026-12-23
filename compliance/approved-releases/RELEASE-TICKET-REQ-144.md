# Release Ticket: REQ-144 — Process individual items on the Kitchen Display (bundle with REQ-143)

**Status:** RELEASED
**Date:** 2026-12-22
**Requirement ID:** REQ-144
**Risk Level:** MEDIUM
**Issue:** [#1215](https://github.com/metasession-dev/wawagardenbar-app/issues/1215) (co-tracked; core is [#1216](https://github.com/metasession-dev/wawagardenbar-app/issues/1216), REQ-143)
**Implementation branch:** `feat/bundle-staff-alert-ring-item-processing` (declared bundle; REQ-144 is co-tracked with core REQ-143)
**Absorbed predecessor releases:** None

## Summary

Details, acceptance criteria and risks: `compliance/plans/REQ-143/implementation-plan.md` (staff alert sound, ADR-019) and `compliance/plans/REQ-144/implementation-plan.md` (per-item kitchen processing, ADR-020).

Stage 3 evidence is in `compliance/evidence/REQ-144/`; the UAT pack for the whole bundle is on REQ-143 (`compliance/evidence/REQ-143/uat-*.md`).

## Sign-off (dual-actor)

To be completed at Stage 3.

## Bundled Changes

- **Core tracked release:** `REQ-143`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-143.json` (this REQ is a co-tracked member)
- **Absorbed predecessor releases:** None
- **Co-tracked bundle members:** REQ-144
- **Absorbed non-release work:** housekeeping commits since `origin/main`
- **Why bundled here:** REQ-143 and REQ-144 were declared as one bundle at planning time (`Bundles: #1215, #1216`) and ship through one integration PR and one UAT. REQ-144 depends on REQ-143's acknowledge-on-process hook (starting the first item clears the staff alert).
- **Why bundled here (detail):** both edit `app/actions/admin/order-management-actions.ts`, in different functions: REQ-143 edits `updateOrderStatusAction`, `batchUpdateOrdersAction` and `cancelOrderAction`; REQ-144 edits one item mapping in `getOrdersAction`. Accepted by the operator, 2026-12-22. Each REQ's change is its own commit, so either can be reverted alone. REQ-143 and REQ-144 are both MEDIUM, so the bundle runs at MEDIUM.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-143.
- **Reviewer impact:** approval covers both REQs.
- **Security / risk impact:** see `compliance/evidence/REQ-143/security-summary.md`, `compliance/evidence/REQ-144/security-summary.md` and R-105 to R-111.
- **Reference:** commit range `origin/main..HEAD`

## Verification

- Integration PR #1217 merged to `develop` (merge commit `fd94e1c1`); `CI Pipeline`, `Compliance Evidence Upload` and `Deploy UAT (k3s)` succeeded.
- Unit suite on merged `develop`: 2915 passed, 6 skipped; `tsc` and eslint clean; dependency audit and semgrep green in CI after the `papaparse` bump.
- New e2e specs passed locally against a disposable database; CI has not yet run them (the feature e2e job did not run on PR #1217 or on `develop`). They run on the release PR critical-tier gate.
- Not run anywhere yet: `whatsapp-order-tracking`, the inventory delta specs and `inventory-deduction-checkout` (they need data the local database lacked).
- Details: `compliance/evidence/REQ-144/test-execution-summary.md`.
**Release PR:** #1219
**Released with bundle:** REQ-143 (closed out 2026-12-23)
