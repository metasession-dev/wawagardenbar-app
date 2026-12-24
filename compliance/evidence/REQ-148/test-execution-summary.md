# Test Execution Summary — REQ-148

**Date:** 2026-12-24
**Implementation branch:** `feat/REQ-148-kitchen-only-processing`
**Risk class:** MEDIUM
**Issue:** #1246

CI as of: not yet run for this branch. REQ-148 is a co-tracked member of the REQ-145 bundle; its executions are recorded on the core release once its PR has run CI.

## Test design

**Layers planned:** unit, type-check, lint, build, e2e (UI, real app and database), UAT.

**Layers covered:** unit ✓; type-check ✓; lint ✓; build ✓; e2e ✓ locally, not yet in CI; UAT pending (UAT pack on REQ-145).

**Tiers:** the new e2e specs are in the `critical` tier (`e2e/critical/`).

**Exemptions:**

- **E2E in CI:** not yet run; the PR and the release PR critical-tier run are the first CI runs.
- **AC2 e2e (`NOT_NEEDED`):** the server refusal of a progress status outside the Kitchen Display has no UI to drive; it is covered by `__tests__/actions/order-status-processing-guard-req148.test.ts`.
- **Visual regression (`NOT_NEEDED`):** none configured; no baseline added.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-12-24 and wrote and updated the specs; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1 and again at Stage 3.

**Unit tests:** `__tests__/lib/order-item-status.test.ts`, `__tests__/actions/kitchen/order-item-actions.test.ts`, `__tests__/actions/kitchen/order-status-actions.test.ts`, `__tests__/actions/order-status-processing-guard-req148.test.ts`, `__tests__/services/order-status-notifier.test.ts`, `__tests__/lib/order-status-transitions.test.ts`, `__tests__/components/kitchen-order-card.test.ts`, `__tests__/models/order-model-kitchen-status.test.ts`.

**E2E specs:** `e2e/critical/kitchen-only-processing.spec.ts` 3/3 (AC1, AC9, AC11) and `e2e/critical/kitchen-item-completion.spec.ts` 4/4 (AC3 to AC8, AC10), run locally on a disposable database. The local run found one real defect, fixed in commit `9f3af0fb`: the order schema's item `kitchenStatus` enum did not include `completed`, so completing the last item saved the item but failed the order save. The unit tests mock the model, so a schema test now guards it.

**Existing specs updated (none deleted):** `admin-order-inventory-delta.kitchen-display`, `admin-order-inventory-delta.orders-page`, `admin-order-inventory-delta.sale-point`, `admin-order-inventory-delta.over-sell`, `tab-order-no-false-cash-mark-req108`, `inventory-deduction-checkout` (via `e2e/invariants/helpers.ts`), `complete-order-keeps-refund-status`, `kitchen-item-processing` (AC6 and AC8 rewritten), `kitchen-item-processing-realtime`, `staff-alert-clear-on-process`, `staff-no-email-processing`, `staff-multi-role`, `whatsapp-order-tracking`, `whatsapp-notification-settings`, `order-status-revert-ui`. They now take the Kitchen Display item steps through the helper `e2e/helpers/kitchen-steps.ts`.

**Retirement candidate (operator to confirm):** `e2e/admin-order-inventory-delta.orders-page.spec.ts` now drives the Kitchen Display, so it duplicates `admin-order-inventory-delta.kitchen-display.spec.ts`. It is kept, not deleted.

## Test executions

None recorded yet for this REQ. The portal holds one release (REQ-145); executions are recorded there once the REQ-148 PR has run CI.

## Gate results

| Gate                           | Result          | Details                                                                                                                                               |
| ------------------------------ | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                     | PASS            | `npx tsc --noEmit`: 0 errors                                                                                                                          |
| ESLint                         | PASS            | `npm run lint`: 0 errors (warnings only, pre-existing)                                                                                                |
| Unit + integration             | PASS            | `npx vitest run` on the branch: 305 files; 3016 tests passed, 6 skipped (one unrelated spec timed out under machine load in one run and passed alone) |
| Build                          | PASS            | `npm run build` succeeds                                                                                                                              |
| Dependency audit               | PASS            | `npm audit --audit-level=high`: no high or critical findings (1 low, 18 moderate, pre-existing)                                                       |
| E2E (local, isolated database) | PASS            | New and updated specs pass; see the sweep below                                                                                                       |
| E2E (CI)                       | NOT RUN         | The first CI run is this branch's PR and then the release PR critical-tier gate                                                                       |
| SAST (semgrep)                 | NOT RUN LOCALLY | semgrep is not installed on this host; the CI Quality Gates job runs it                                                                               |

## UI regression sweep

The whole `regression` project was run locally on the branch (728 tests, isolated Mongo, not overlapping CI): 707 passed, 10 skipped, 7 failed, 4 did not run. The 7 failures were rerun on their own.

## E2E failures & triage

| Spec / check                                      | Source      | Classification | Evidence                                                                                                                                                       | Disposition      | Reference                                                   |
| ------------------------------------------------- | ----------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------------- |
| `kitchen-item-processing-legacy` AC7              | local sweep | flake          | Passes on an isolated rerun with no change; failed once with 3 workers while the display held many leftover orders                                             | Fix: none needed | none                                                        |
| `data-export-whatsapp-data` AC2                   | local sweep | flake          | Passes on an isolated rerun; the spec does not touch order processing                                                                                          | Fix: none needed | none                                                        |
| `menu-availability-missing-prices` AC1            | local sweep | flake          | Passes on an isolated rerun; also failed once and passed in the REQ-147 sweep                                                                                  | Fix: none needed | none                                                        |
| `staff-alert-number` AC4                          | local sweep | flake          | Passes on an isolated rerun                                                                                                                                    | Fix: none needed | none                                                        |
| `units-of-measurement` AC2                        | local sweep | flake          | Passes on an isolated rerun                                                                                                                                    | Fix: none needed | none                                                        |
| `webhook-signature-rejection` (paystack, monnify) | local       | seed-data gap  | Returns 500 instead of 401 on the isolated stack, which has no payment-provider webhook secrets; the files and the code they cover are not touched by this REQ | Deferral         | to be confirmed against the CI run, where the secrets exist |
| `webhook-idempotency-replay` (monnify)            | local       | seed-data gap  | Same cause as the line above                                                                                                                                   | Deferral         | to be confirmed against the CI run                          |

## Final assessment

REQ-148: unit tests pass and the new and updated e2e specs pass locally; CI has not yet run the e2e specs and UAT has not run. The assessment stays open until the PR CI, the release PR critical-tier run and UAT are recorded.

## Bundled Release Context

- **Core tracked release:** `REQ-145`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** housekeeping commits since `origin/main` (listed in `compliance/pending-releases/BUNDLED-CHANGES-REQ-145.md`)
- **Why bundled here:** REQ-145 (#1235, Kitchen Display oldest first), REQ-146 (#1236, Sit-in & Pay Now), REQ-147 (#1237, responsive /menu and dashboard) and REQ-148 (#1246, the Kitchen Display is the only order-processing path) ship as one bundle. REQ-148 joined on 2026-12-24 at the operator's request ("i want these changes to ride along with #1242"). They ship through one release PR (#1242) and one UAT.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-145.
- **Reviewer impact:** approval covers all four REQs.
- **Security / risk impact:** see `security-summary.md` and `risk-assessment.md` in each REQ directory, and register entries R-112 to R-118.
- **Reference:** commit range `origin/main..HEAD`; branch `feat/REQ-148-kitchen-only-processing`
