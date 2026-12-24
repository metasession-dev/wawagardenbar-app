# Release Ticket: REQ-145 — Kitchen Display oldest first; Sit-in & Pay Now; responsive menu and dashboard (bundle with REQ-146, REQ-147, REQ-148)

**Status:** IN PROGRESS
**Date:** 2026-12-23
**Requirement ID:** REQ-145
**Risk Level:** MEDIUM (bundle; REQ-145 alone is LOW)
**Issue:** [#1235](https://github.com/metasession-dev/wawagardenbar-app/issues/1235) (core); co-tracked: [#1236](https://github.com/metasession-dev/wawagardenbar-app/issues/1236), [#1237](https://github.com/metasession-dev/wawagardenbar-app/issues/1237)
**Implementation branch:** `feat/bundle-kitchen-sitin-responsive` (declared bundle, core REQ with REQ-146, REQ-147 and REQ-148)
**Absorbed predecessor releases:** None

## Summary

Details, acceptance criteria and risks: `compliance/plans/REQ-145/implementation-plan.md` (Kitchen Display oldest first), `compliance/plans/REQ-146/implementation-plan.md` (Sit-in & Pay Now, table label) and `compliance/plans/REQ-147/implementation-plan.md` (responsive menu and dashboard, ADR-021).

Stage 3 evidence is in `compliance/evidence/REQ-145/`, `compliance/evidence/REQ-146/` and `compliance/evidence/REQ-147/` and `compliance/evidence/REQ-148/` (the Kitchen Display becomes the only processing path, #1246, added on 2026-12-24 at the operator's request); the UAT pack for the whole bundle is on REQ-145.

## Sign-off (dual-actor)

To be completed at Stage 3.

## Bundled Changes

- **Core tracked release:** `REQ-145`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-145.json`
- **Absorbed predecessor releases:** None
- **Co-tracked bundle members:** REQ-146, REQ-147, REQ-148
- **Absorbed non-release work:** housekeeping commits since `origin/main`
- **Why bundled here:** the operator asked on 2026-12-23 for #1235, #1236 and #1237 to ship as one release, through one integration PR and one UAT.
- **Why bundled here (detail):** no two REQs edit the same file. The one overlap found at planning (the payment-method grid on `app/dashboard/orders/express/create-order/page.tsx`, listed in #1237) was moved into REQ-146, which reworks that card. Each REQ's change is its own commit (REQ-147 one per Part), so each can be reverted alone. Risk classes LOW, MEDIUM, MEDIUM, so the bundle runs at MEDIUM.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-145.
- **Reviewer impact:** approval covers all three REQs.
- **Security / risk impact:** see each REQ's `security-summary.md` and R-112 to R-115.
- **Reference:** commit range `origin/main..HEAD`

## Verification

To be completed at Stage 3.
