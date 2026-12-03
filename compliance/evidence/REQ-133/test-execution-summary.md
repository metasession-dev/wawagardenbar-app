# Test Execution Summary — REQ-133

**Date:** 2026-11-30
**Implementation branch:** `fix/1118-complete-order-keeps-refund-status (shared with REQ-132)`
**Risk class:** MEDIUM

CI as of: not yet run (the branch has not been pushed; CI registers the release on the first push to `develop` and runs the gates on the integration PR).

## Test design

**Layers planned:** unit, UI end-to-end, type-check, lint, dependency gate, build.

**Layers covered:** unit ✓ (the price-default helper, the availability switch including the old-item case, role refusal, invalid id and unknown item); UI E2E ✓ (`menu-availability-missing-prices.spec.ts`, critical tier).

**Tiers:** the new spec is in `e2e/critical/` (it proves a headline admin flow: marking an item out of stock).

**Exemptions:**

- **AC4:** an operator script with a dry-run default; its planner is the unit-tested helper, and the script needs a database, so the operator runs it.
- **The edit form action** is exercised end to end by the e2e spec rather than a unit test (the action has many dependencies).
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

The menu, express-order and nearby specs were run together: `menu-category-cascade`, `menu-customization-inventory`, `menu-customization-picker`, `admin/menu-edit-all`, `admin/menu-item-delete`, `admin/menu-item-duplicate`, `admin/menu-print`, `admin/menu-price-window-display`, `express-order-portion-pricing-req097`, `cost-snapshot`, `dashboard-support-link`, `kitchen-paid-gate`: 38 passed, 3 skipped, 2 failed. The two failures (`menu-edit-all` AC8 "toggling availability saves immediately", and the express-order search case in `menu-category-cascade`) fail identically on plain `develop` (checked), so they are not caused by this change; `menu-edit-all` is on the pre-existing list in #957.

## Test executions

No first-class test execution records exist yet: the release is registered by CI at the first push to `develop`. This table is regenerated at close-out.

### Local executions (Stage 2, isolated stack: `mongo:7`, dev server on port 3119, `ENABLE_WHATSAPP_NOTIFICATIONS=false`)

| Source  | SDLC stage       | Execution | Kind                       | Outcome | Run                                                                                                                                              |
| ------- | ---------------- | --------- | -------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| REQ-133 | 2 implement/test | #1        | unit                       | passed  | Local Vitest, full suite: 2663 passed, 4 skipped                                                                                                 |
| REQ-133 | 2 implement/test | #2        | e2e (new spec, first runs) | failed  | one seed gap, one stale local build and one wrong assumption about the form (see triage); the new spec also failed on the old code, as it should |
| REQ-133 | 2 implement/test | #3        | e2e (new spec)             | passed  | 3 passed                                                                                                                                         |
| REQ-133 | 2 implement/test | #4        | e2e (sweep)                | failed  | 38 passed, 2 failed; both fail the same way on plain `develop`                                                                                   |
| REQ-133 | 2 implement/test | #5        | build                      | passed  | `npm run build` succeeded                                                                                                                        |

## E2E failures & triage

| Spec / check                                                               | Source          | Classification            | Evidence                                                                                                                   | Disposition                                            | Reference |
| -------------------------------------------------------------------------- | --------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------- |
| `/dashboard/menu` crashed on the seeded item                               | local e2e       | test bug                  | The seeded item had no `tags` or `images` arrays (real items always do)                                                    | Fix: the seed adds both                                | #1119     |
| Switch did nothing in the first runs                                       | local e2e       | test bug (run setup)      | The local dev server was still on the previous commit, so it ran the old action (which proves the spec catches the bug)    | Fix: the worktree was moved to the fix commit          | #1119     |
| Edit form redirect                                                         | local e2e       | test bug                  | The spec expected a redirect to the list after Save; the form stays on the item and shows "Menu item updated successfully" | Fix: the spec asserts the saved prices and the message | #1119     |
| `admin/menu-edit-all` AC8 and `menu-category-cascade` express-order search | local e2e sweep | app defect (pre-existing) | Both fail identically on plain `develop` at the commit before this branch; neither area is in the diff                     | Deferral: tracked as pre-existing E2E failures         | #957      |

**Final assessment:** every acceptance criterion with behaviour (AC1 to AC3) is proved by passing unit and critical e2e tests (exemptions above); AC4 is operator tooling with a unit-tested planner. After the runs the database held no leftover rows from the new spec.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-133 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and R-93 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
