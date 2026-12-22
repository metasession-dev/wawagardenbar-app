# Test Execution Summary — REQ-144

**Date:** 2026-12-22
**Implementation branch:** `feat/bundle-staff-alert-ring-item-processing` (merged by PR #1217, merge commit `fd94e1c1`)
**Risk class:** MEDIUM
**Issue:** #1215

CI as of: 51066780715/1 @ fd94e1c1 (develop CI Pipeline success; Compliance Evidence Upload success), 2026-12-22. The feature e2e jobs did not run on PR #1217 or on the `develop` push, so CI has not run the new e2e specs; the release PR critical-tier gate is where they run in CI.

## Test design

**Layers planned:** unit, type-check, lint, e2e (UI, real app and database), UAT.

**Layers covered:** unit ✓ (see `test-plan.md`: `order-item-status`, `order-item-actions`, `kitchen-order-card`); type-check ✓; lint ✓; e2e ✓ locally, not yet in CI (below); UAT pending (UAT pack on REQ-143).

**Tiers:** all new e2e specs are in the `critical` tier (`e2e/critical/`) and run on the release PR gate.

**Exemptions:**

- **E2E in CI:** the feature e2e job did not run on PR #1217 or on the `develop` push. The specs ran locally (below). The release PR critical-tier run is the first CI run.
- **Visual regression (`NOT_NEEDED`):** none configured; no visual baseline was added for the Orders page.

**E2E specs for this REQ:**

- `e2e/critical/kitchen-item-processing.spec.ts`, `kitchen-item-processing-realtime.spec.ts` and `kitchen-item-processing-legacy.spec.ts` (11 tests across the three, AC1 to AC8 and AC10)
- `e2e/critical/staff-alert-clear-on-process.spec.ts` (REQ-144 AC9: starting the first item clears the alert)

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-12-22 and wrote the specs; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1 and again at Stage 3.

## Test executions

<!-- generated-by: render-test-executions.sh journey-at 2026-12-22T14:08:32Z -->

| Source Release | SDLC Stage       | Execution | Suite        | Outcome | Workflow / Run                                                                                                              | Related Evidence | Incident / Remediation | Date                |
| -------------- | ---------------- | --------- | ------------ | ------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------------- | ------------------- |
| REQ-143        | 2 implement_test | #1        | quality_gate | passed  | [Quality Gates](https://github.com/metasession-dev/wawagardenbar-app/actions/runs/51066780715) (run 51066780715, attempt 1) | None             | None                   | 2026-12-22 13:19:12 |

**Final assessment:** Stage-scoped execution numbering is authoritative from first-class portal test execution records.

This REQ is co-tracked in the bundle; the portal holds one release (REQ-143), so its executions are recorded there and are shown here.

## Gate results

| Gate                           | Result  | Details                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit               | PASS    | First CI run on PR #1217 failed on `GHSA-2m3w-6mh6-8j3w` (`papaparse@5.5.3`, a dependency this REQ did not touch). Fixed by bumping `papaparse` to 5.7.1 in commit `94b1783a`; the second run passed and `npm audit` reports no high or critical findings                                                                                                                              |
| TypeScript                     | PASS    | `npx tsc --noEmit`: 0 errors                                                                                                                                                                                                                                                                                                                                                           |
| ESLint                         | PASS    | `npm run lint`: 0 errors (warnings only, pre-existing)                                                                                                                                                                                                                                                                                                                                 |
| Unit + integration             | PASS    | `npx vitest run` on merged `develop`: 296 files passed, 2 skipped; 2915 tests passed, 6 skipped                                                                                                                                                                                                                                                                                        |
| E2E (local, isolated database) | PASS    | New specs: ring 9/9, action 1/1, clear-on-process 8/8, sound settings 4/4, kitchen item processing 11/11. Existing specs rerun: `staff-notifications` 8/8 (after updating its tab-title assertion), `staff-alert-rules`, `kitchen-paid-gate` 3/3, `kitchen-serving-check` 5/5, `staff-multi-role` 9/9, `whatsapp-notification-settings` 6/6, `tab-order-no-false-cash-mark-req108` 1/1 |
| E2E (CI)                       | NOT RUN | The feature e2e job did not run on PR #1217 or on `develop`; it runs on the release PR                                                                                                                                                                                                                                                                                                 |
| SAST (semgrep)                 | PASS    | CI Quality Gates green on PR #1217 (semgrep is not installed locally)                                                                                                                                                                                                                                                                                                                  |

## UI regression sweep

Strings searched in `e2e/`: `Start Preparing`, `Mark Ready`, `Complete Order`, `new-order.mp3`, `audio`, `staff-bell`, the tab-title pattern, and the kitchen card labels. The new labels ("Start selected (n)", "Ready selected (n)", "Not started") do not contain any of the old strings, so no kitchen spec needed a change. One hit changed: `staff-notifications.spec.ts` asserted the tab title starts with a count; it now also accepts the 🔔 prefix shown while the bell rings. The nine specs named in the issue, plus `staff-notifications`, `paystack-payment-lifecycle`, `kitchen-paid-gate` and `kitchen-serving-check`, were run one at a time; results are in the table above and below.

## E2E failures & triage

| Spec / check                                                               | Source                            | Classification | Evidence                                          | Disposition | Reference                                                 |
| -------------------------------------------------------------------------- | --------------------------------- | -------------- | ------------------------------------------------- | ----------- | --------------------------------------------------------- |
| Quality Gates, Dependency Audit (GHSA-2m3w-6mh6-8j3w in `papaparse@5.5.3`) | CI run on PR #1217, first attempt | app defect     | `npm audit` before and after; second CI run green | Fix         | PR #1217 (commit `94b1783a`, `papaparse` bumped to 5.7.1) |

This is a dependency advisory, not an e2e spec; it is listed because it was the one failed CI execution on the integration PR. No e2e check attributable to this REQ failed. Five checks did not give a valid local result because the throwaway database lacked data they need (an environment gap, not a result about the code). Nothing was changed for them in this REQ, and the release PR critical-tier run settles them:

- `whatsapp-order-tracking`: the local database had no WhatsApp configuration, so the signed tracking link and token assertions could not hold before reaching this REQ's code.
- `admin-order-inventory-delta.sale-point`, `admin-order-inventory-delta.over-sell` and `inventory-deduction-checkout`: each stopped with "No inventory row found for menu item" because the empty database had no seeded inventory.
- `paystack-payment-lifecycle` was not rerun locally.

I have not shown that these pass or fail on `develop` without this change.

**Not covered by any test:** REQ-144 AC11 (edit-order carry-over) is covered by unit tests only, and the number of customer status messages is proved through the order `statusHistory` rather than by capturing the messages.

## Final assessment

REQ-144: unit tests pass on the merged code and the new e2e specs pass locally; CI has not yet run the e2e specs, and UAT has not run. The assessment stays open until the release PR critical-tier run and UAT are recorded.

## Bundled Release Context

- **Core tracked release:** `REQ-143`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** housekeeping commits since `origin/main` (listed in `compliance/pending-releases/BUNDLED-CHANGES-REQ-143.md`)
- **Why bundled here:** REQ-143 (#1216, staff alert sound) and REQ-144 (#1215, per-item kitchen processing) were declared as one bundle at planning time (`Bundles: #1215, #1216`). They ship through one integration PR (#1217) and one UAT. REQ-144 depends on REQ-143's acknowledge-on-process hook, and both edit `app/actions/admin/order-management-actions.ts` in different functions.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-143.
- **Reviewer impact:** approval covers both REQs.
- **Security / risk impact:** see `security-summary.md` and `risk-assessment.md` in each REQ directory, and register entries R-105 to R-111.
- **Reference:** commit range `origin/main..HEAD`; integration PR #1217 (merge commit `fd94e1c1`)
