# Test Execution Summary — REQ-134

**Date:** 2026-11-30
**Implementation branch:** `fix/1076-checkout-order-type-banner-cookie`
**Risk class:** MEDIUM

CI as of: not yet run (the branch has not been pushed; CI registers the release on the first push to `develop` and runs the gates on the integration PR).

## Test design

**Layers planned:** unit, UI end-to-end, type-check, lint, dependency gate, build.

**Layers covered:** unit ✓ (`calculateCartTotals` returns the configured threshold); UI E2E ✓ (`checkout-choice-and-banner.spec.ts`, `checkout-free-delivery-threshold.spec.ts`, critical tier).

**Tiers:** both specs are in `e2e/critical/` (the customer checkout is a headline flow). The threshold spec rewrites shop settings, so it is registered in `AGGREGATE_SPECS` and runs alone.

**Exemptions:**

- **Visual regression (`NOT_NEEDED`):** none configured.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-11-30 and the specs were authored under it; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1 and Stage 3.

## Gate results

| Gate               | Result | Details                                                                                                                                                                                     |
| ------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit   | PASS   | `npm audit --omit=dev --audit-level=high`: no high or critical findings (11 moderate, none from this branch: `package.json` and the lock file are unchanged)                                |
| TypeScript         | PASS   | `npx tsc --noEmit`: 0 errors                                                                                                                                                                |
| ESLint             | PASS   | `npm run lint`: 0 errors (pre-existing warnings only)                                                                                                                                       |
| Unit + integration | PASS   | Full suite on the branch: 2666 passed, 4 skipped                                                                                                                                            |
| Production build   | PASS   | `npm run build` compiled and generated all pages (the Next.js build prints a security-vulnerability notice and stops on its first run; the retry completes); CI Quality Gates runs it again |
| SAST (semgrep)     | CI     | `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                                                                                      |

## UI regression sweep

Checkout and customer-order specs run together: `checkout-single-page`, `checkout-payment-init-failure`, `checkout-closed-hours`, `customer-order-journey`, `customer-ordering-options-ui`: 25 passed, 0 failed. The shared `injectCart` helper gained an optional argument (default unchanged).

## Test executions

No first-class test execution records exist yet: the release is registered by CI at the first push to `develop`. This table is regenerated at close-out.

### Local executions (Stage 2, isolated stack: `mongo:7`, dev server on port 3119, `ENABLE_WHATSAPP_NOTIFICATIONS=false`)

| Source  | SDLC stage       | Execution | Kind                             | Outcome | Run                                                                     |
| ------- | ---------------- | --------- | -------------------------------- | ------- | ----------------------------------------------------------------------- |
| REQ-134 | 2 implement/test | #1        | unit                             | passed  | Local Vitest, full suite (see gates)                                    |
| REQ-134 | 2 implement/test | #2        | e2e (new specs, on the old code) | failed  | AC1, AC2 and AC3 (below threshold) fail on the old code, as they should |
| REQ-134 | 2 implement/test | #3        | e2e (new specs, on the fix)      | passed  | 4 passed                                                                |
| REQ-134 | 2 implement/test | #4        | e2e (sweep)                      | passed  | 25 passed                                                               |
| REQ-134 | 2 implement/test | #5        | build                            | passed  | `npm run build` succeeded                                               |

## E2E failures & triage

| Spec / check                     | Source      | Classification       | Evidence                                                                                                     | Disposition                                              | Reference |
| -------------------------------- | ----------- | -------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | --------- |
| Worktree would not switch commit | local stack | test bug (run setup) | Untracked spec files copied into the local worktree blocked the checkout, so the first run used the old code | Fix: cleaned the worktree and moved it to the fix commit | PR #1122  |

**Final assessment:** every acceptance criterion is proved by passing critical e2e tests and, for AC3, a unit test; the new cases fail on the old code. After the runs the shop settings were back to their original values and no test rows remained.

## Change-request iteration 1 (2026-12-01)

The operator's pre-release review and a full regression run (see `compliance/evidence/REQ-131/test-execution-summary.md`, change-request section) led to PR #1130. For this REQ: free-delivery message follows the fee charged: unit `free-delivery-message` (4), `cart-totals-free-delivery-threshold`; e2e `checkout-free-delivery-threshold` 5 passed (3 new reduced-fee scenarios fail on the previous order summary); `checkout-single-page` passes after the rewording. Full unit suite 2724 passed, 4 skipped.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-134 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and the risk register in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
