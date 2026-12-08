# Release Ticket: REQ-132 — Completing a partially refunded order keeps its payment record (#1118)

**Status:** RELEASED
**Date:** 2026-11-30
**Requirement ID:** REQ-132
**Risk Level:** HIGH
**Issue:** [#1118](https://github.com/metasession-dev/wawagardenbar-app/issues/1118) (found in UAT of REQ-131)
**Implementation branch:** `fix/1118-complete-order-keeps-refund-status` (declared bundle with REQ-131, whose release ticket is the core of the bundle)
**Absorbed predecessor releases:** None

## Summary

Details, acceptance criteria and risks: `compliance/plans/REQ-132/implementation-plan.md`.

Stage 3 evidence is in `compliance/evidence/REQ-132/`; the UAT pack for the whole bundle is on REQ-131.

## Sign-off (dual-actor)

To be completed at Stage 3.

## Bundled Changes

- **Core tracked release:** `REQ-131`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-131.json`
- **Absorbed predecessor releases:** None
- **Co-tracked bundle members:** REQ-132, REQ-133, REQ-134, REQ-135, REQ-136, REQ-137, REQ-138
- **Absorbed non-release work:** housekeeping commits since `origin/main`
- **Why bundled here:** the operator asked on 2026-11-30 that this fix ship in the REQ-131 release ("we can't release this bug"); it was found while running the REQ-131 UAT and REQ-131 had not been submitted for UAT review.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131.
- **Reviewer impact:** approval covers all three REQs.
- **Security / risk impact:** see `compliance/evidence/REQ-132/security-summary.md` and R-92.
- **Reference:** commit range `origin/main..HEAD`
**Release PR:** #1161
**Released with bundle:** REQ-131 (closed out 2026-12-08)
