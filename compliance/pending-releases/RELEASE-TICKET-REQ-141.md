# Release Ticket: REQ-141 — Express Create Order fails for Delivery orders (#1135)

**Status:** IN PROGRESS
**Date:** 2026-12-15
**Requirement ID:** REQ-141
**Risk Level:** LOW
**Issue:** [#1135](https://github.com/metasession-dev/wawagardenbar-app/issues/1135)
**Implementation branch:** `fix/1135-express-delivery-address`
**Absorbed predecessor releases:** None

## Summary

`expressCreateOrderAction` passed the flat delivery form straight to the order service, so `deliveryDetails.address.*` was missing and Mongoose rejected every Express Delivery order. The action now maps the form to the model shape (`address` plus `deliveryInstructions`, landmark appended). Also bundles housekeeping #1166 (a test that skips when `feature-e2e.yml` is not installed; no REQ). Details, acceptance criteria and risks: `compliance/plans/REQ-141/implementation-plan.md`.

Stage 3 evidence is in `compliance/evidence/REQ-141/`.

## Verification

- Full unit suite, `tsc` and eslint green; the mapped object is validated against the real order model.
- New e2e spec `e2e/orders/express-delivery-order-req141.spec.ts` passed in the feature E2E job of PR #1193.
- No gate was cancelled or bypassed.

## Sign-off (dual-actor)

To be completed at Stage 3.
