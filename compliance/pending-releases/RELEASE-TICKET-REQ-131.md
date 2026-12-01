# Release Ticket: REQ-131 — WhatsApp compliance, retention and messaging health (WA-14)

**Status:** CHANGES REQUESTED — ITERATION 1
**Date:** 2026-11-30
**Requirement ID:** REQ-131
**Risk Level:** HIGH
**Issue:** [#976](https://github.com/metasession-dev/wawagardenbar-app/issues/976) (sub-issue of tracker [#953](https://github.com/metasession-dev/wawagardenbar-app/issues/953))
**Implementation branch:** `feat/REQ-131-whatsapp-compliance-health`
**Absorbed predecessor releases:** None

## Summary

Data export and deletion cover the WhatsApp programme's data (ADR-016); message and notification content older than 12 months is cleared by a daily job (off until the operator enables it); an admin messaging-health page and alerts for a failing token, a high failure rate or a rejected template; WhatsApp as an admin notification channel; a WhatsApp runbook; draft RoPA and DPIA.

Details, acceptance criteria and risks: `compliance/plans/REQ-131/implementation-plan.md`.

Stage 3 evidence is in `compliance/evidence/REQ-131/`.

## Sign-off (dual-actor)

To be completed at Stage 3.

## Bundled Changes

- **Core tracked release:** `REQ-131`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-131.json`
- **Absorbed predecessor releases:** None
- **Co-tracked bundle members:** REQ-132, REQ-133, REQ-134, REQ-135, REQ-136, REQ-137, REQ-138
- **Absorbed non-release work:** None
- **Why bundled here:** REQ-132 (#1118) was found in the REQ-131 UAT and the operator asked on 2026-11-30 that it ship in this release; REQ-131 had not been submitted for UAT review.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131.
- **Reviewer impact:** approval covers all three REQs; the bundle runs at HIGH.
- **Security / risk impact:** see `compliance/evidence/REQ-131/security-summary.md`, R-88 to R-91, R-92 (REQ-132) and R-93 (REQ-133); REQ-134 opens no register entry.
- **Reference:** commit range `origin/main..HEAD`
