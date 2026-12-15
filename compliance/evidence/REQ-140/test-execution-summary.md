# Test Execution Summary — REQ-140

**Date:** 2026-12-14
**Implementation branch:** `fix/mongoose-9-audit-remediation`
**Risk class:** MEDIUM

CI as of: not yet run on this branch (the branch has not been pushed; CI runs the gates on the integration PR and registers the release on the first push to `develop`).

## Test design

**Layers planned:** unit, type-check, lint, dependency gate, real-database smoke.

**Layers covered:** unit ✓ (`__tests__/models/mongoose9-hooks-req140.test.ts`, mutation-checked); real-DB smoke ✓ (disposable `mongo:7`, mongoose 9.13.4, driver 7.9.1); UI E2E `NOT_NEEDED` (no new spec warranted).

**Tiers:** no new spec; the existing smoke and critical tiers are the regression net.

**Exemptions:**

- **UI E2E (`NOT_NEEDED`):** the only UI-facing file in the diff gets a server-side type cast; no markup, label, selector or route changed. See `e2e-scope-decision.md`.
- **Visual regression (`NOT_NEEDED`):** none configured.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-12-14 and recorded the scope decision; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1 and Stage 3.

## Gate results

| Gate                | Result | Details                                                                                                                                                               |
| ------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit    | PASS   | `npm audit --audit-level=high` exits 0 with mongoose 9.13.4 (mongodb 7.9.1). Before: GHSA-qmhq-mh7j-xr7c (critical) and GHSA-77w5-j825-v4qm (high)                    |
| TypeScript          | PASS   | `npx tsc --noEmit`: 0 errors (73 Mongoose 9 typing errors fixed)                                                                                                      |
| ESLint              | PASS   | `npx eslint` on changed files: 0 errors (pre-existing warnings only)                                                                                                  |
| Unit + integration  | PASS   | `npm test`: 2785 passed, 4 skipped on the clean run. Two other runs had 1 to 8 load-related 5 s timeouts in different files; each file passes alone (see triage)      |
| Real-database smoke | PASS   | Disposable `mongo:7`, mongoose 9.13.4: inventory status hook, user name hook, update with `$set`, aggregate, `find` with a cast filter, and the REQ-035 tip rejection |
| Production build    | CI     | `npm run build` runs in CI Quality Gates                                                                                                                              |
| SAST (semgrep)      | CI     | `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                                                                |

## UI regression sweep

Not applicable for strings: no user-visible label, test id or route changed, so there was nothing to search `e2e/` for. `e2e/critical/booking-dashboard.spec.ts` and `booking-customer.spec.ts` cover the one touched page and run in the smoke and critical tiers. The `regression` tier was not run locally; CI runs it according to `release_gate_tier: critical`.

## Test executions

No first-class test execution records exist yet: the release is registered by CI at the first push to `develop`. This table is regenerated at close-out.

### Local executions (Stage 2)

| Source  | SDLC stage       | Execution | Kind        | Outcome | Run                                                                      |
| ------- | ---------------- | --------- | ----------- | ------- | ------------------------------------------------------------------------ |
| REQ-140 | 2 implement/test | #1        | unit (full) | passed  | `npm test`, 2785 passed, 4 skipped                                       |
| REQ-140 | 2 implement/test | #2        | unit (new)  | passed  | 8 passed; 2 fail when the order tip throw or inventory status is mutated |
| REQ-140 | 2 implement/test | #3        | smoke (DB)  | passed  | disposable `mongo:7` container, script output reviewed                   |

## E2E failures & triage

| Spec / check                                                                                                                     | Source                                              | Classification                  | Evidence                                                                                                                                                                                                                                               | Disposition                                                                                                                                                                 | Reference |
| -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Unit tests timed out under load                                                                                                  | local gate                                          | flake                           | Two full runs showed 1 to 8 five-second timeouts in varying files (scheduled-jobs, order-service, whatsapp-inbound); each passes alone; a third full run was clean                                                                                     | Deferral: load-sensitive 5 s unit timeouts, watched in #1131 (same pattern as REQ-138)                                                                                      | #1131     |
| `feature-e2e-evidence-contract` unit                                                                                             | local gate                                          | app defect (test)               | The test reads a workflow file that is absent on `develop`; fails on a clean `develop` checkout                                                                                                                                                        | Fix in its own change                                                                                                                                                       | #1166     |
| `[REQ-120]` customer journey, dine-in: paid-by-Paystack-webhook returned 500 (`e2e/critical/customer-order-journey.spec.ts:154`) | release PR #1185, `E2E Regression Suite` (critical) | app defect (REQ-140 regression) | Also failed in scheduled run 49357855145. `markOrderPaid` uses a pipeline-array `findOneAndUpdate`; Mongoose 9 throws `Cannot pass an array to query updates unless the updatePipeline option is set`; reproduced on MongoDB 7, fixed and re-run clean | Fixed by #1190 (merged), green re-run on `1de8465e` (run 49426442230): `updatePipeline: true` on that call (the only pipeline update in the codebase), unit assertion added | #1183     |
| `critical/paystack-payment-lifecycle.spec.ts`: signed Paystack `charge.success` webhook returned 500                             | scheduled full regression, run 49357855145          | app defect (REQ-140 regression) | Same cause as the row above: `markOrderPaid` pipeline update rejected by Mongoose 9 without `updatePipeline: true`. Passed on the re-run on `1de8465e` (run 49426442230)                                                                               | Fixed by #1190 (merged); green re-run on the release PR head                                                                                                                | #1183     |
| `critical/staff-notifications.spec.ts`: signed Paystack `charge.success` webhook returned 500                                    | scheduled full regression, run 49357855145          | app defect (REQ-140 regression) | Same cause as the row above: `markOrderPaid` pipeline update rejected by Mongoose 9 without `updatePipeline: true`. Passed on the re-run on `1de8465e` (run 49426442230)                                                                               | Fixed by #1190 (merged); green re-run on the release PR head                                                                                                                | #1183     |

**Final assessment:** AC1 is proved by a clean Dependency Audit; AC2 by the new hook tests (mutation-checked) and the real-database smoke; AC3 by `tsc`, eslint and the unit suite. After the runs no test rows remained other than the rows triaged above. The mocked unit tests and the local smoke run did not cover pipeline updates; the critical E2E tier on the release PR caught the regression before release.

## Addendum — build gate (2026-12-14)

CI Build Check on PR #1184 failed: mongoose 9 has no browser bundle, and client components reached it through `lib/expense-inventory-link.ts` (runtime `Types.ObjectId`). Fixed by moving the two ObjectId-building helpers to the server-only `lib/expense-inventory-link-builders.ts`. Local `npm run build` now compiles; tsc clean; 87 expense-link tests pass.
