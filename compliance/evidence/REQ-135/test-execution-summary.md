# Test Execution Summary — REQ-135

**Date:** 2026-11-30
**Implementation branch:** `fix/1072-express-pickup-time-and-admin-toasts`
**Risk class:** MEDIUM

CI as of: not yet run (the branch has not been pushed; CI registers the release on the first push to `develop` and runs the gates on the integration PR).

## Test design

**Layers planned:** unit, UI end-to-end, type-check, lint, dependency gate, build.

**Layers covered:** unit ✓ (`buildExpressPickupDetails`, the express action saves `preferredPickupTime` and rejects a bad time, the toast wrapper); UI E2E ✓ (`express-pickup-and-admin-toast.spec.ts`, critical tier).

**Tiers:** the spec is in `e2e/critical/` (creating orders is a headline staff flow; the toast case deletes a throwaway API key it created).

**Exemptions:**

- **Visual regression (`NOT_NEEDED`):** none configured.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-11-30 and the specs were authored under it; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1 and Stage 3.

## Gate results

| Gate               | Result | Details                                                                                                                                                                                     |
| ------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit   | PASS   | `npm audit --omit=dev --audit-level=high`: no high or critical findings (`package.json` and the lock file are unchanged)                                                                    |
| TypeScript         | PASS   | `npx tsc --noEmit`: 0 errors                                                                                                                                                                |
| ESLint             | PASS   | `npm run lint`: 0 errors (pre-existing warnings only)                                                                                                                                       |
| Unit + integration | PASS   | Full suite on the branch: 2676 passed, 4 skipped (276 files passed, 1 skipped)                                                                                                              |
| Production build   | PASS   | `npm run build` compiled and generated all pages (the Next.js build prints a security-vulnerability notice and stops on its first run; the retry completes); CI Quality Gates runs it again |
| SAST (semgrep)     | CI     | `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                                                                                      |

## UI regression sweep

Express, menu and checkout-separation specs run together: `express-tip-capture`, `express-order-report`, `csr-order-tab-parity-req109`, `req-084-checkout-separation`, `menu-customization-picker`, `menu-category-cascade`: 51 passed, 3 skipped, 1 failed. The failure (`menu-category-cascade` express-order search) fails identically on plain `develop` (checked) and is on the pre-existing list in #957. The existing unit test `express-create-order-req084` AC4 pinned the wrong key (its model was mocked); it now asserts `preferredPickupTime`.

## Test executions

No first-class test execution records exist yet: the release is registered by CI at the first push to `develop`. This table is regenerated at close-out.

### Local executions (Stage 2, isolated stack: `mongo:7`, dev server on port 3119, `ENABLE_WHATSAPP_NOTIFICATIONS=false`)

| Source  | SDLC stage       | Execution | Kind                            | Outcome | Run                                                                                       |
| ------- | ---------------- | --------- | ------------------------------- | ------- | ----------------------------------------------------------------------------------------- |
| REQ-135 | 2 implement/test | #1        | unit                            | passed  | Local Vitest, full suite (see gates)                                                      |
| REQ-135 | 2 implement/test | #2        | e2e (new spec, on the old code) | failed  | AC1 (order rejected, no redirect) and AC3 (no toast) fail on the old code, as they should |
| REQ-135 | 2 implement/test | #3        | e2e (new spec, on the fix)      | passed  | 5 passed (2 cases plus setup)                                                             |
| REQ-135 | 2 implement/test | #4        | e2e (sweep)                     | passed  | 51 passed, 1 failure that also fails on `develop`                                         |
| REQ-135 | 2 implement/test | #5        | build                           | passed  | `npm run build` succeeded on the retry                                                    |

## E2E failures & triage

| Spec / check                                 | Source          | Classification            | Evidence                                                                                                               | Disposition                                    | Reference |
| -------------------------------------------- | --------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | --------- |
| `menu-category-cascade` express-order search | local e2e sweep | app defect (pre-existing) | Fails identically on plain `develop` at the commit before this branch; the area is not in the diff                     | Deferral: tracked as pre-existing E2E failures | #957      |
| First AC1 run read the database too early    | new spec        | test bug                  | The URL wait matched the express page itself, so the order was not saved yet; one throwaway order was left and removed | Fix: wait for the exact orders list URL        | PR #1124  |

**Final assessment:** AC1 and AC3 are proved by a passing critical e2e spec that fails on the old code; AC2 by unit tests. After the runs no test rows remained.

## Change-request iteration 1 (2026-12-01)

The operator's pre-release review and a full regression run (see `compliance/evidence/REQ-131/test-execution-summary.md`, change-request section) led to PR #1130. For this REQ: test-only: `express-pickup-and-admin-toast` (first-match toast assertion) passes, 3 repeats; the REQ-125 `saved()` helper passes, 3 repeats. Full unit suite 2724 passed, 4 skipped.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-135 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and the risk register in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
