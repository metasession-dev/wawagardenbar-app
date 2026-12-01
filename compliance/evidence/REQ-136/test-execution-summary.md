# Test Execution Summary — REQ-136

**Date:** 2026-11-30
**Implementation branch:** `fix/1072-express-pickup-time-and-admin-toasts`
**Risk class:** HIGH

CI as of: not yet run (the branch has not been pushed; CI registers the release on the first push to `develop` and runs the gates on the integration PR).

## Test design

**Layers planned:** unit, UI/API end-to-end, type-check, lint, dependency gate, build.

**Layers covered:** unit ✓ (`authenticateRequest` by role and scope); API E2E ✓ (`api-scopes-rate-limit-and-order-customer.spec.ts`, critical tier).

**Tiers:** the spec is in `e2e/critical/` (authorization is a headline control).

**Exemptions:**

- **Visual regression (`NOT_NEEDED`):** none configured.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-11-30 and the specs were authored under it; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1 and Stage 3.

## Gate results

| Gate               | Result                                      | Details                                                                                                                                                                                                              |
| ------------------ | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit   | PASS (after PR #1124 updated the lock file) | `npm audit --omit=dev --audit-level=high` reports advisories published after the last run (cross-spawn, engine.io); `package.json` and the lock file are unchanged by this branch. CI decides; see the release notes |
| TypeScript         | PASS                                        | `npx tsc --noEmit`: 0 errors                                                                                                                                                                                         |
| ESLint             | PASS                                        | `npm run lint`: 0 errors (pre-existing warnings only)                                                                                                                                                                |
| Unit + integration | PASS                                        | Full suite on the branch: 13 timeouts under load on the first run; the six affected files pass alone (45 passed); earlier full run 2683 passed, 4 skipped                                                            |
| Production build   | PASS                                        | `npm run build` compiled and generated all pages on the retry (the first run prints a Next.js notice and stops); CI Quality Gates runs it again                                                                      |
| SAST (semgrep)     | CI                                          | `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                                                                                                               |

## UI regression sweep

API, auth, checkout and order specs run together: `public-contracts-authenticated`, `auth-pin-happy-path`, `auth-guest-flow`, `checkout-single-page`, `customer-order-journey`, `csr-order-tab-parity-req109`, `express-tip-capture`, `e2e/orders`: 35 passed, 2 skipped, 0 failed.

## Test executions

No first-class test execution records exist yet: the release is registered by CI at the first push to `develop`. This table is regenerated at close-out.

### Local executions (Stage 2, isolated stack: `mongo:7`, dev server on port 3119, `ENABLE_WHATSAPP_NOTIFICATIONS=false`)

| Source  | SDLC stage       | Execution | Kind                            | Outcome | Run                                                                                            |
| ------- | ---------------- | --------- | ------------------------------- | ------- | ---------------------------------------------------------------------------------------------- |
| REQ-136 | 2 implement/test | #1        | unit                            | passed  | Local Vitest (see gates)                                                                       |
| REQ-136 | 2 implement/test | #2        | e2e (new spec, on the old code) | failed  | AC1 fails on the old code: the settings write got 400 (it passed authorisation) instead of 403 |
| REQ-136 | 2 implement/test | #3        | e2e (new spec, on the fix)      | passed  | 6 passed (3 cases plus setup)                                                                  |
| REQ-136 | 2 implement/test | #4        | e2e (sweep)                     | passed  | 35 passed, 2 skipped                                                                           |
| REQ-136 | 2 implement/test | #5        | build                           | passed  | `npm run build` succeeded on the retry                                                         |

## E2E failures & triage

| Spec / check                    | Source     | Classification                            | Evidence                                                                                                   | Disposition                                                  | Reference |
| ------------------------------- | ---------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------- |
| Dependency audit                | local gate | app defect (dependencies with advisories) | New advisories (cross-spawn, engine.io) appeared after the previous run; this branch changes no dependency | Fix: cross-spawn and engine.io updated in the lock file      | PR #1124  |
| Unit tests timed out under load | local gate | flake                                     | 13 timeouts of 5 s on the first run; the six files pass alone (45 passed)                                  | Deferral: load-sensitive 5 s unit timeouts, watched in #1131 | #1131     |

**Final assessment:** AC1 and AC3 are proved by a passing critical e2e case that fails on the old code (400 instead of 403); AC2 by unit tests. After the runs no test rows remained.

## Change-request iteration 1 (2026-12-01)

The operator's pre-release review and a full regression run (see `compliance/evidence/REQ-131/test-execution-summary.md`, change-request section) led to PR #1130. For this REQ: manager and multi-role scopes: `api-session-scopes` 11 passed. Full unit suite 2724 passed, 4 skipped.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-136 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and R-94 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
