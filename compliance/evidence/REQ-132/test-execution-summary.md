# Test Execution Summary — REQ-132

**Date:** 2026-11-30
**Implementation branch:** `fix/1118-complete-order-keeps-refund-status (shared with REQ-133)`
**Risk class:** HIGH

CI as of: not yet run (the branch has not been pushed; CI registers the release on the first push to `develop` and runs the gates on the integration PR).

## Test design

**Layers planned:** unit, UI end-to-end, type-check, lint, dependency gate, build.

**Layers covered:** unit ✓ (the cash-mark rule for every payment status, the completion action for each protected status and the unchanged cases, the overwritten-order matcher); UI E2E ✓ (`complete-order-keeps-refund-status.spec.ts`, critical tier).

**Tiers:** the new spec is in `e2e/critical/` (a Must-priority SRS item on payment data).

**Exemptions:**

- **AC3:** covered by unit tests and the existing `tab-order-no-false-cash-mark-req108.spec.ts`.
- **AC5:** a read-only operator script; its matcher is unit-tested and the script itself needs a database, so it is run by the operator.
- **Visual regression (`NOT_NEEDED`):** none configured.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-11-30 and the specs were authored under it; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1 and Stage 3.

## Gate results

| Gate               | Result | Details                                                                                                                                                                                     |
| ------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit   | PASS   | `npm audit --omit=dev --audit-level=high`: no high or critical findings (11 moderate, none from this branch: `package.json` and the lock file are unchanged)                                |
| TypeScript         | PASS   | `npx tsc --noEmit`: 0 errors                                                                                                                                                                |
| ESLint             | PASS   | `npm run lint`: 0 errors (pre-existing warnings only)                                                                                                                                       |
| Unit + integration | PASS   | Full suite on the branch: 2663 passed, 4 skipped (273 files passed, 1 skipped)                                                                                                              |
| Production build   | PASS   | `npm run build` compiled and generated all pages (the Next.js build prints a security-vulnerability notice and stops on its first run; the retry completes); CI Quality Gates runs it again |
| SAST (semgrep)     | CI     | `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                                                                                      |

## UI regression sweep

Search over all of `e2e/` for completion and refund surfaces; run together: `tab-order-no-false-cash-mark-req108`, `tab-payment-no-status-reset`, `delete-order`, `kitchen-paid-gate`, `kitchen-serving-check`, `refund-flow`, `partial-payments`, `staff-multi-role`, `admin-order-inventory-delta` (orders page and kitchen display), `close-tab-tip-capture`, `write-off-tab`: 49 passed, 0 failed. No selector, label or route was changed.

## Test executions

No first-class test execution records exist yet: the release is registered by CI at the first push to `develop`. This table is regenerated at close-out.

### Local executions (Stage 2, isolated stack: `mongo:7`, dev server on port 3119, `ENABLE_WHATSAPP_NOTIFICATIONS=false`)

| Source  | SDLC stage       | Execution | Kind                       | Outcome | Run                                                 |
| ------- | ---------------- | --------- | -------------------------- | ------- | --------------------------------------------------- |
| REQ-132 | 2 implement/test | #1        | unit                       | passed  | Local Vitest, full suite: 2663 passed, 4 skipped    |
| REQ-132 | 2 implement/test | #2        | e2e (new spec, first runs) | failed  | three test and seed defects, all fixed (see triage) |
| REQ-132 | 2 implement/test | #3        | e2e (new spec)             | passed  | 4 passed                                            |
| REQ-132 | 2 implement/test | #4        | e2e (sweep)                | passed  | 49 passed                                           |
| REQ-132 | 2 implement/test | #5        | build                      | passed  | `npm run build` succeeded                           |

## E2E failures & triage

| Spec / check                    | Source    | Classification | Evidence                                                                                                                 | Disposition                                                  | Reference |
| ------------------------------- | --------- | -------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | --------- |
| Seeded order would not complete | local e2e | test bug       | The seeded order lacked the required `estimatedWaitTime`, so saving it failed validation                                 | Fix: the seed adds the field                                 | #1118     |
| On-screen "Completed" check     | local e2e | test bug       | The page shows the kitchen status and payment status as separate texts; the first assertion looked for one combined text | Fix: the spec asserts the two texts as the page renders them | #1118     |

**Final assessment:** every acceptance criterion with behaviour (AC1 to AC4) is proved by passing unit and critical e2e tests (exemptions above); AC5 is operator tooling with a unit-tested matcher. After the runs the database held no leftover rows from the new spec. The new action tests fail on the old code (5 failed, 18 passed) and pass with the fix.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-132 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and R-92 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
