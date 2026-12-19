# Release Ticket: REQ-142 — WhatsApp remediation and switches for sign-in PIN, order cancelled and refund processed (#1176)

**Status:** IN PROGRESS
**Date:** 2026-12-19
**Requirement ID:** REQ-142
**Risk Level:** HIGH
**Issue:** [#1176](https://github.com/metasession-dev/wawagardenbar-app/issues/1176)
**Implementation branch:** `fix/1176-whatsapp-remediation`
**Absorbed predecessor releases:** None

## Summary

Code parts of #1176: the welcome button is routed by payload id, not the emoji title; `order_status_update` v1 is retired; Meta error 133010 gets its own error code; template JSON and docs match what Meta accepted. Also makes the sign-in PIN, order cancelled and refund processed messages switchable in Settings (ADR-018, reverses the locked-templates rule of ADR-014/ADR-015); the master switch never suppresses the PIN, and switching the PIN off asks for a lock-out confirmation. Details, acceptance criteria and risks (R-102 to R-104): `compliance/plans/REQ-142/implementation-plan.md`.

Template approval, a real PIN send, display name, webhook routing and the runbook (items 1, 2, 7, 8, 9) stay open on #1176.

Stage 3 evidence is in `compliance/evidence/REQ-142/`.

## Verification

- Full unit suite, `tsc` and eslint green.
- E2E settings spec updated; results come from the CI feature E2E job.

## Sign-off (dual-actor)

To be completed at Stage 3.
