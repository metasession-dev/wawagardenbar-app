# Release Ticket: REQ-135 — Express Pickup orders save the pickup time; admin toasts are shown (#1072, #1043)

**Status:** RELEASED
**Date:** 2026-12-01
**Requirement ID:** REQ-135
**Risk Level:** MEDIUM
**Issue:** [#1072](https://github.com/metasession-dev/wawagardenbar-app/issues/1072), [#1043](https://github.com/metasession-dev/wawagardenbar-app/issues/1043)
**Implementation branch:** `fix/1072-express-pickup-time-and-admin-toasts` (declared bundle with REQ-131, whose release ticket is the core of the bundle)
**Absorbed predecessor releases:** None

## Summary

Details, acceptance criteria and risks: `compliance/plans/REQ-135/implementation-plan.md`.

Stage 3 evidence is in `compliance/evidence/REQ-135/`; the UAT pack for the whole bundle is on REQ-131.

## Sign-off (dual-actor)

To be completed at Stage 3.

## Bundled Changes

- **Core tracked release:** `REQ-131`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-131.json`
- **Absorbed predecessor releases:** None
- **Co-tracked bundle members:** REQ-132, REQ-133, REQ-134, REQ-135, REQ-136, REQ-137, REQ-138
- **Absorbed non-release work:** housekeeping commits since `origin/main`
- **Why bundled here:** the operator asked on 2026-12-01 that these fixes ship in the REQ-131 release; REQ-131 had not been submitted for UAT review.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131.
- **Reviewer impact:** approval covers the core and all of its co-tracked members.
- **Security / risk impact:** see `compliance/evidence/REQ-135/security-summary.md` and the plan (no register entry; `@risk-deferred`).
- **Reference:** commit range `origin/main..HEAD`
**Release PR:** #1161
**Released with bundle:** REQ-131 (closed out 2026-12-08)
