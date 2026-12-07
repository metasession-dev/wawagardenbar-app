# Test Execution Summary — REQ-139

**Date:** 2026-12-06
**Implementation branch:** `feat/REQ-139-partial-payment-items-unpaid-report`
**Risk class:** HIGH

CI as of: not yet run (the branch has not been pushed; CI runs the gates on the integration PR).

## Test design

**Layers planned:** unit, UI end-to-end, type-check, lint, dependency gate.

**Layers covered:** unit ✓ (allocation, portion cost, classification, tab and order partial payments, report buckets, export rows); UI E2E ✓ (`e2e/critical/partial-payment-item-selection.spec.ts` AC1–AC6, `e2e/critical/daily-report-unpaid-and-prior-days.spec.ts` AC7–AC11); updated existing specs `daily-report-payments` and `partial-payments`.

**Tiers:** both new specs are in `e2e/critical/` (Must-priority payment and report accuracy).

**Exemptions:**

- **AC12 e2e (`NOT_NEEDED` — a file download has no UI surface to assert; export rows covered by `report-export.item-buckets.test.ts`).**
- **AC13 e2e (`NOT_NEEDED` — stored cost value; unit tests).**
- **AC14 e2e (`NOT_NEEDED` — production data; checked manually in UAT).**
- **Visual regression (`NOT_NEEDED`):** none configured.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-12-06 and the specs were authored under it; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1 and Stage 3.

## Gate results

| Gate               | Result | Details                                                                                                                                                             |
| ------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit   | PASS   | `npm audit --omit=dev`: 0 high, 0 critical (10 moderate in dev tooling); no dependency changed                                                                      |
| TypeScript         | PASS   | `npx tsc --noEmit`: 0 errors                                                                                                                                        |
| ESLint             | PASS   | `npm run lint`: 0 errors (pre-existing warnings only)                                                                                                               |
| Unit + integration | PASS   | Full suite: 2776 passed, 4 skipped; 1 file cannot load (`feature-e2e-evidence-contract.test.ts` reads `.github/workflows/feature-e2e.yml`, absent on `develop` too) |
| Production build   | CI     | CI Quality Gates runs `npm run build`                                                                                                                               |
| SAST (semgrep)     | CI     | `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                                                              |

## Test executions

No first-class test execution records exist yet: the release is registered by CI at the first push. This table is regenerated at close-out.

### Local executions (Stage 2, isolated stack: `mongo:7` on port 27139, dev server on port 3139, 1 worker, no CI E2E job running)

| Source  | SDLC stage       | Execution | Kind                                 | Outcome | Run                                                                                                                                                                       |
| ------- | ---------------- | --------- | ------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REQ-139 | 2 implement/test | #1        | unit (full suite)                    | passed  | 2776 passed, 4 skipped                                                                                                                                                    |
| REQ-139 | 2 implement/test | #2        | e2e (new specs, first run)           | failed  | AC2: submit button below the viewport in the order pay dialog (defect, fixed)                                                                                             |
| REQ-139 | 2 implement/test | #3        | e2e (new specs, after fix)           | passed  | 14 passed (plus 3 auth setup)                                                                                                                                             |
| REQ-139 | 2 implement/test | #4        | e2e (neighbouring and updated specs) | passed  | 23 passed: partial-payments, daily-report-payments, close-tab-tip-capture, by-main-category-report, tab-payment-no-status-reset, delete-tab-payment-revert, write-off-tab |

The full regression pack was not run locally; CI runs it.

## E2E failures & triage

| Spec / check                         | Source     | Classification                                  | Evidence                                                                                                | Disposition                                                        | Reference |
| ------------------------------------ | ---------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------- |
| AC2 order partial payment (new spec) | local      | app defect (dialog could not scroll)            | Playwright log: "element is outside of the viewport"; the order dialog had no max height or scroll      | Fix: `max-h-[90vh] overflow-y-auto` on the order pay dialog        | #1158     |
| Critical project aggregate chain     | local      | test bug (local run missing `SESSION_PASSWORD`) | `customer-order-validation` failed with "SESSION_PASSWORD env var is required"; later specs did not run | Fix: ran the specs under the `regression` project with the env set | #1158     |
| `feature-e2e-evidence-contract` unit | local gate | test bug (pre-existing, workflow file absent)   | `ENOENT .github/workflows/feature-e2e.yml`; the file is absent on `origin/develop` too                  | Deferral: not caused by this REQ                                   | #1166     |

**Final assessment:** AC1–AC11 are proved by passing critical e2e cases; AC12 by the export-rows unit test and the shared classifier; AC13 by unit tests; AC14 is a manual UAT step. After the runs no test rows remained (specs delete what they seed).

## Defect D1 found in UAT and fixed (2026-12-06)

- **Found by:** agent-executed UAT step 14 (AC14) on UAT, build `0e724793`. The 30 Oct 2026 Daily Report listed legacy partial-payment rows of tabs that were already closed and paid under "Unallocated payments", although those tabs' orders were already in the category revenue lines. Lines accounted for ₦278,800 against a Total Revenue of ₦148,400.
- **Why the earlier tests missed it:** the reconciliation unit test and the E2E fixtures only modelled open tabs.
- **Fix:** `services/report-item-bucket-service.ts` skips a tab's payment rows when any of its orders is already attributed to the period as paid.
- **Tests added:** `__tests__/services/financial-report-service.item-buckets.test.ts`, describe "closed tabs with legacy payments (D1)" (2 tests; both failed before the fix, pass after).
- **Still to do:** re-run UAT steps 9 to 14 on the fixed build and update `uat-execution-record.md`.

## Defect D1b found in UAT re-run and fixed (2026-12-07)

- **Found by:** the same UAT step 14 re-run on the build with the D1 fix. The 30 Oct report still listed ₦93,200 of legacy payments (tab TAB-Sarah 30-552819) under "Unallocated payments" while the headline Total Revenue did not include them (difference −₦101,200).
- **Cause:** the headline counted all of a tab's partial payments on the tab's business date, which `closeTab` overwrites with the closing day; the unallocated section counted each row on its own payment day.
- **Decision (operator, 2026-12-07):** the report shows money on the day it was received, under the business-day cutoff; the stored cutoff changes over time, so each new payment row carries its own stamped `businessDate`; older rows fall back to their time through the current cutoff (closing rows keep the closing date).
- **Fix:** new `lib/partial-payment-day.ts`; `businessDate` stamped on tab and order partial-payment rows (`tab-service`, `order-service`, schemas); `aggregatePartialPayments` counts per row; `loadItemBuckets` lists unallocated rows by payment day and, for tabs settled in the period, adds a "Received on earlier days" deduction (new `receivedEarlier`, shown on screen and in the exports); reconciliation subtracts it.
- **Behaviour change:** past daily reports containing tabs paid over several days move money between days. Totals across the whole period are unchanged.
- **Tests:** `__tests__/lib/partial-payment-day.test.ts`, `payment-day attribution` in `financial-report-service.item-buckets.test.ts`, export test; two existing tab-service tests updated (derive-date call counts now include the row stamp).
- **Not covered:** per-line pay days of legacy lines still use today's cutoff; a one-off backfill of stamps on old rows is a possible follow-up.
