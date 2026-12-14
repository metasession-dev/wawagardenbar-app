# Release Ticket: REQ-140 — Upgrade to Mongoose 9 / MongoDB driver 7 for critical advisories (#1183)

**Status:** TESTED - PENDING SIGN-OFF
**Date:** 2026-12-14
**Requirement ID:** REQ-140
**Risk Level:** MEDIUM
**Issue:** [#1183](https://github.com/metasession-dev/wawagardenbar-app/issues/1183)
**Implementation branch:** `fix/mongoose-9-audit-remediation`
**Absorbed predecessor releases:** None

## Summary

Upgrades `mongoose` 8 to 9.13.4 (`mongodb` 6.20.0 to 7.9.1) to clear GHSA-qmhq-mh7j-xr7c (critical) and GHSA-77w5-j825-v4qm (high), which fail the Dependency Audit gate on every PR. Migrates five model hooks off `next()` and fixes the Mongoose 9 typing breaks. No behaviour change is intended. Details, acceptance criteria and risks: `compliance/plans/REQ-140/implementation-plan.md` (risks R-100, R-101).

Stage 3 evidence is in `compliance/evidence/REQ-140/`.

## UAT pack

Briefing, procedure and execution record are in `compliance/evidence/REQ-140/` (`uat-briefing.md`, `uat-test-procedure.md`, `uat-execution-record.md`). `uat.mode` is `auto`: the agent executes the procedure on UAT after the build is deployed and a human reviews the record.

## Verification

- Dependency audit clean; `tsc`, eslint, full unit suite green; real-database smoke on mongoose 9.13.4.
- No gate was cancelled or bypassed.

## Sign-off (dual-actor)

To be completed at Stage 3.
