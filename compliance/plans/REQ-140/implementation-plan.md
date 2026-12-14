---
title: 'Implementation plan — REQ-140'
requirement_id: 'REQ-140'
risk_class: 'MEDIUM'
change_type: 'fix'
authored_by: 'sdlc-implementer (agent) for operator'
authored_at: '2026-12-14'
---

# Implementation plan — REQ-140

Issue: #1183 · Upgrade to mongoose 9 / mongodb 7 for critical mongodb advisories.

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (sections 1, 9), ISO 27001 A.8.25 (section 5), GDPR Art. 25 (section 6), EU AI Act Art. 11 (section 7).

## 1. Goal + acceptance criteria

- **Goal:** Clear the critical/high `mongodb` advisories that fail the Dependency Audit gate on every PR, by upgrading to `mongoose@^9.13.4`, with no change in application behaviour.

| AC  | Description (Given/When/Then)                                                                                                                                                                                                                                                                           | SRS item it traces to                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| AC1 | **Given** the repo at this change, **When** `npm audit --audit-level=high` runs (the CI Dependency Audit gate), **Then** it reports no HIGH/CRITICAL advisory and the gate is green.                                                                                                                    | @srs-deferred: dependency-hygiene change, no functional SRS item       |
| AC2 | **Given** staff create or edit inventory, orders, users and tabs in the dashboard, **When** a document is saved, **Then** stock status, order status history, tip invariant (an order with a tip but no tip payment method is rejected with the same error) and tab tip total behave exactly as before. | REQ-CHECKOUT-006, REQ-ORDMGT-020, REQ-TABMGT-002 (existing, unchanged) |
| AC3 | **Given** the codebase, **When** `npx tsc --noEmit`, lint and the full unit suite run, **Then** all pass.                                                                                                                                                                                               | @srs-deferred: build quality gate                                      |

### SRS items proposed/touched

| AC  | SRS item                                 | Status    | Notes                                                                      |
| --- | ---------------------------------------- | --------- | -------------------------------------------------------------------------- |
| AC1 | @srs-deferred: dependency-hygiene change | deferred  | Security dependency upgrade; no functional behaviour described by the SRS. |
| AC2 | REQ-CHECKOUT-006 (existing)              | unchanged | Independent tip; the order tip invariant hook is preserved.                |
| AC2 | REQ-ORDMGT-020 (existing)                | unchanged | Order status steps / statusHistory seeding hook is preserved.              |
| AC2 | REQ-TABMGT-002 (existing)                | unchanged | Tab tip recompute hook is preserved.                                       |
| AC3 | @srs-deferred: build quality gate        | deferred  | tsc/lint/unit suite; no SRS item.                                          |

No new SRS stubs and no stale items. Table/heading drift check: none found for the touched items.

## 2. Scope

- **In scope:** `package.json`, `package-lock.json`; `models/inventory-model.ts`, `models/order-model.ts`, `models/user-model.ts`, `models/tab-model.ts` (middleware without `next()`); type-only fixes in the files `tsc` reports (about 28, services/app routes/scripts); unit tests for the migrated hooks.
- **Out of scope:** query behaviour changes, schema changes, new features, dompurify/ws overrides.

Surface inventory: N/A — dependency upgrade with behaviour-preserving code changes; no new UI or API surface. Existing dashboard flows (inventory, orders, users, tabs) are exercised by the existing E2E regression tiers.

## 3. Architecture decisions

- **No ADR needed** — upgrade of the existing ORM (mongoose 8 to 9) on the same MongoDB datastore. Signals examined: new runtime dependency (no, same package), new external service/database tier (no), schema change (no), HIGH/CRITICAL risk (no, MEDIUM), pattern change spanning more than 3 files (borderline: dropping `next()` from 5 hooks is forced by upstream, so no design choice is made; the hooks keep their behaviour). Verdict flagged to the operator as ambiguous-but-no-ADR; the operator may override. Rationale is recorded in `architecture-decision.md` at Stage 3.

## 4. E2E test coverage

- **`@e2e-deferred:`** No UI-facing files are touched (models, services, route handlers and scripts only). Existing smoke/critical E2E tiers still run on the PR and release PR as the regression net for the data layer.

## 5. Threat model + security considerations

| Threat                                                                     | Likelihood | Impact | Mitigation                                                                    |
| -------------------------------------------------------------------------- | ---------- | ------ | ----------------------------------------------------------------------------- |
| Running with the vulnerable mongodb driver (GHSA-qmhq-mh7j-xr7c, critical) | Medium     | High   | Upgrade to mongodb 7.9.x via mongoose 9 (this REQ).                           |
| Hook migration silently drops a validation (tip invariant, status derive)  | Low        | Medium | Unit tests per hook assert the same outcomes, including the validation error. |
| Mongoose 9 changes query-filter sanitisation semantics                     | Low        | Medium | Type-driven review of every `tsc` break; full unit suite; E2E tiers.          |

**Secrets / credentials:** none touched. **Dependencies introduced:** `mongoose` 8.24.x to 9.13.4 (brings `mongodb` 6.20.0 to 7.9.1; Node >= 20.19, CI and dev use Node 22).

### Risk register entries

- **R-100** — Model middleware or query behaviour regresses after the Mongoose 9 upgrade. Status: OPEN. Operator signs off the residual rating.
- **R-101** — Critical mongodb driver advisory while the dependency stays on 6.20. Status: OPEN, MITIGATED when this REQ merges.

(The register uses the `R-NNN` ID format; entries in `compliance/risk-register.md`.)

## 6. Data protection (GDPR Art. 25)

N/A — this REQ does not change what personal data is processed. It upgrades the database driver only; no schema, field or retention change.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A — this REQ does not introduce or change AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the merge commit (restores mongoose 8 and the lockfile).
- **Data implications of rollback:** none; no schema or stored-data change. The driver's wire protocol is compatible with the existing MongoDB server.
- **Notification path:** operator via the release thread.

## 9. Verification

- **Unit + integration tests:** new hook tests for the four models; full suite green; `tsc` and eslint clean.
- **E2E coverage:** see section 4.
- **Manual smoke after deploy:** sign in, open Orders, create an order with a tip, open Inventory.
- **Monitoring / alerting:** production error logs after deploy for Mongoose validation or hook errors.

## 10. Sign-off

- **Plan approved by operator:** MEDIUM risk, approved by "proceed" in the session on 2026-12-14.
