# Release Ticket: REQ-134 — Checkout keeps the customer's order type, the cookie banner never hides Pay, the free-delivery message uses settings (#1076, #1044, #1052)

**Status:** RELEASED
**Date:** 2026-11-30
**Requirement ID:** REQ-134
**Risk Level:** MEDIUM
**Issue:** [#1076](https://github.com/metasession-dev/wawagardenbar-app/issues/1076), [#1044](https://github.com/metasession-dev/wawagardenbar-app/issues/1044), [#1052](https://github.com/metasession-dev/wawagardenbar-app/issues/1052) (display part)
**Implementation branch:** `fix/1076-checkout-order-type-banner-cookie` (declared bundle with REQ-131, whose release ticket is the core of the bundle)
**Absorbed predecessor releases:** None

## Summary

Details, acceptance criteria and risks: `compliance/plans/REQ-134/implementation-plan.md`.

Stage 3 evidence is in `compliance/evidence/REQ-134/`; the UAT pack for the whole bundle is on REQ-131.

## Sign-off (dual-actor)

To be completed at Stage 3.

## Bundled Changes

- **Core tracked release:** `REQ-131`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-131.json`
- **Absorbed predecessor releases:** None
- **Co-tracked bundle members:** REQ-132, REQ-133, REQ-134, REQ-135, REQ-136, REQ-137, REQ-138
- **Absorbed non-release work:** housekeeping commits since `origin/main`
- **Why bundled here:** the operator asked on 2026-11-30 that this fix ship in the REQ-131 release; REQ-131 had not been submitted for UAT review.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131.
- **Reviewer impact:** approval covers all three REQs.
- **Security / risk impact:** see `compliance/evidence/REQ-134/security-summary.md` and the plan (no register entry; `@risk-deferred`).
- **Reference:** commit range `origin/main..HEAD`
**Release PR:** #1161
**Released with bundle:** REQ-131 (closed out 2026-12-08)
