# Test Execution Summary — REQ-147

**Date:** 2026-12-23
**Implementation branch:** `feat/bundle-kitchen-sitin-responsive`
**Risk class:** MEDIUM
**Issue:** #1237

CI as of: 51384171210/1 @ b2fdf220 (develop CI Pipeline success; Compliance Evidence Upload success), 2026-12-23. PR #1238 Quality Gates (including semgrep) passed. The feature e2e jobs were skipped on the PR, so CI has not yet run the new e2e specs; the release PR critical-tier gate is where they run in CI.

## Test design

**Layers planned:** unit, type-check, lint, build, e2e (UI, real app and database), UAT.

**Layers covered:** unit ✓; type-check ✓; lint ✓; build ✓; e2e ✓ locally, not yet in CI; UAT pending (UAT pack on REQ-145).

**Tiers:** the new e2e specs are in the `critical` tier (`e2e/critical/`).

**Exemptions:**

- **E2E in CI:** not yet run; the PR and the release PR critical-tier run are the first CI runs.
- **Visual regression (`NOT_NEEDED`):** none configured; no baseline added.
- **Screenshots (`evidenceShot`) not taken for:** REQ-146 AC1, AC5, AC8; REQ-147 AC1, AC5, AC10 (per page), AC12. These are asserted on DOM or URL state.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-12-23 and wrote the specs; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1 and again at Stage 3.

**Unit tests:** `__tests__/lib/menu-navigation.test.ts` (10 tests); the dashboard nav filter keeps its existing test `__tests__/components/dashboard-nav.test.ts` (13 tests)

**E2E specs:** e2e/critical/responsive-layout-menu.spec.ts, e2e/critical/responsive-layout-dashboard.spec.ts. Result: responsive-layout-menu 9/9 and responsive-layout-dashboard 43/43 (AC9 drawer at 375 and 768 and the sidebar at 1280; AC11 header fits at 375; AC10 13 dashboard pages at 3 widths with no sideways overflow). The overflow check found four real problems, fixed in the e2e commit: Kitchen Display header, order filter row, rewards rate buttons, units form scroller.

## Test executions

<!-- generated-by: render-test-executions.sh journey-at 2026-12-23T17:12:24Z -->

| Source Release | SDLC Stage       | Execution | Suite        | Outcome | Workflow / Run                                                                                                              | Related Evidence | Incident / Remediation | Date                |
| -------------- | ---------------- | --------- | ------------ | ------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------------- | ------------------- |
| REQ-145        | 2 implement_test | #1        | quality_gate | passed  | [Quality Gates](https://github.com/metasession-dev/wawagardenbar-app/actions/runs/51384171210) (run 51384171210, attempt 1) | None             | None                   | 2026-12-23 17:01:55 |

**Final assessment:** Stage-scoped execution numbering is authoritative from first-class portal test execution records.

This REQ is co-tracked in the bundle; the portal holds one release (REQ-145), so its executions are recorded there and are shown here.

## Gate results

| Gate                           | Result          | Details                                                                                         |
| ------------------------------ | --------------- | ----------------------------------------------------------------------------------------------- |
| TypeScript                     | PASS            | `npx tsc --noEmit`: 0 errors                                                                    |
| ESLint                         | PASS            | `npm run lint`: 0 errors (warnings only, pre-existing)                                          |
| Unit + integration             | PASS            | `npx vitest run` on the branch: 302 files passed, 2 skipped; 2974 tests passed, 6 skipped       |
| Build                          | PASS            | `npm run build` succeeds                                                                        |
| Dependency audit               | PASS            | `npm audit --audit-level=high`: no high or critical findings (1 low, 18 moderate, pre-existing) |
| E2E (local, isolated database) | PASS            | See "E2E specs" below                                                                           |
| E2E (CI)                       | NOT RUN         | Not yet run; the first CI run is this branch's PR and then the release PR critical-tier gate    |
| SAST (semgrep)                 | NOT RUN LOCALLY | semgrep is not installed on this host; the CI Quality Gates job runs it                         |

## UI regression sweep

318 related specs were run locally on the branch (all of `e2e/customer`, `menu-category-cascade`, `menu-customization-picker`, `requirements-verification`, `authenticated`, `csr-uat`, the kitchen, express, checkout, tab and customer-tab specs in `e2e/critical`, `order-status-revert-ui`, `staff-multi-role`, `booking-dashboard`): 310 passed, 3 skipped, 3 failed.

## E2E failures & triage

(One more spec, `menu-availability-missing-prices` AC1, failed once in the sweep and passed on an isolated rerun with no change; it is not listed as an open failure.)

| Spec / check                                                       | Source | Classification | Evidence                                                                                                                          | Disposition | Reference |
| ------------------------------------------------------------------ | ------ | -------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------- | --------- |
| `menu-category-cascade` express order (REQ-082): rows after search | local  | seed-data gap  | Fails the same way on `origin/develop` in a clean worktree against the same database; the component is not touched by this bundle | Deferral    | #1239     |
| `authenticated` Section 15 (Add Expense dialog)                    | local  | test bug       | A Next dev error overlay opens over the dialog after a websocket console error; fails the same way on `origin/develop`            | Deferral    | #1240     |

## Final assessment

REQ-147: unit tests pass and the new e2e specs pass locally; CI has not yet run the e2e specs and UAT has not run. The assessment stays open until the PR CI, the release PR critical-tier run and UAT are recorded.

## Bundled Release Context

- **Core tracked release:** `REQ-145`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** housekeeping commits since `origin/main` (listed in `compliance/pending-releases/BUNDLED-CHANGES-REQ-145.md`)
- **Why bundled here:** REQ-145 (#1235, Kitchen Display oldest first), REQ-146 (#1236, Sit-in & Pay Now) and REQ-147 (#1237, responsive /menu and dashboard) were declared as one bundle on 2026-12-23. They ship through one integration PR and one UAT. The only overlap found at planning (the payment-method grid on the express create-order page) was moved into REQ-146.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-145.
- **Reviewer impact:** approval covers all three REQs.
- **Security / risk impact:** see `security-summary.md` and `risk-assessment.md` in each REQ directory, and register entries R-112 to R-115.
- **Reference:** commit range `origin/main..HEAD`; branch `feat/bundle-kitchen-sitin-responsive`
