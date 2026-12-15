# Release Ticket: REQ-133 — Menu items without show and happy hour prices can be switched and edited (#1119)

**Status:** RELEASED
**Date:** 2026-11-30
**Requirement ID:** REQ-133
**Risk Level:** MEDIUM
**Issue:** [#1119](https://github.com/metasession-dev/wawagardenbar-app/issues/1119) (found in production, reported by the operator)
**Implementation branch:** `fix/1118-complete-order-keeps-refund-status` (shared with REQ-132; declared bundle with REQ-131, whose release ticket is the core of the bundle)
**Absorbed predecessor releases:** None

## Summary

Details, acceptance criteria and risks: `compliance/plans/REQ-133/implementation-plan.md`.

Stage 3 evidence is in `compliance/evidence/REQ-133/`; the UAT pack for the whole bundle is on REQ-131.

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
- **Security / risk impact:** see `compliance/evidence/REQ-133/security-summary.md` and R-93.
- **Reference:** commit range `origin/main..HEAD`
**Release PR:** #1161
**Released with bundle:** REQ-131 (closed out 2026-12-08)
