# Test Execution Summary — REQ-131

**Date:** 2026-11-30
**Implementation branch:** `feat/REQ-131-whatsapp-compliance-health`
**Risk class:** HIGH

CI as of: not yet run (the branch has not been pushed; CI registers the release on the first push to `develop` and runs the gates on the integration PR).

## Test design

**Layers planned:** unit, UI or transport-layer end-to-end, type-check, lint, dependency gate, build.

**Layers covered:** unit ✓ (customer-data scope, deletion service, export, retention service, messaging-health rules and service, template-status webhook handling, token and template-list calls, admin WhatsApp send, scheduled jobs); UI E2E ✓ (`messaging-health.spec.ts`, the deletion screen and the Settings switch in `data-export-whatsapp-data.spec.ts` and `whatsapp-template-status.spec.ts`, critical tier); transport-layer E2E ✓ (the export API, the retention run, the signed template-status webhook).

**Tiers:** all three new spec files are in `e2e/critical/` (Must-priority SRS items that break a headline flow if they regress).

**Exemptions:**

- **AC6 and AC7** are documents (runbook; RoPA and DPIA drafts) reviewed by the operator; there is nothing to execute.
- **Meta calls** (template list, token check) are unit-tested with a mocked `fetch`; the e2e stack has no business account, so the page is proved to load with template status "unavailable" and the live read is checked on UAT.
- **WhatsApp sends** are off in the e2e stack (`ENABLE_WHATSAPP_NOTIFICATIONS=false`); the admin send is unit-tested and the alerts are proved by the Incident and staff alert rows.
- **Visual regression (`NOT_NEEDED`):** none configured.
- **UI regression sweep** was a targeted sweep (below), not the full `regression` project; the CI release-PR run is the authority on the rest.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-11-30 and the specs were authored under it; `requirements-aligner`, `adr-author` and `risk-register-keeper` were invoked at Stage 1, and `governance-doc-author` for the RoPA and DPIA drafts.

## Gate results

| Gate               | Result | Details                                                                                                                                                                                     |
| ------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit   | PASS   | `npm audit --omit=dev --audit-level=high`: no high or critical findings (11 moderate, none from this REQ: `package.json` and the lock file unchanged)                                       |
| TypeScript         | PASS   | `npx tsc --noEmit`: 0 errors                                                                                                                                                                |
| ESLint             | PASS   | `npm run lint`: 0 errors; 1009 pre-existing warnings                                                                                                                                        |
| Unit + integration | PASS   | Full suite: 2625 passed, 4 skipped (269 files passed, 1 skipped). One earlier run had a single timing failure while the production build ran at the same time; it passed on rerun           |
| Production build   | PASS   | `npm run build` compiled and generated all pages (the Next.js build prints a security-vulnerability notice and stops on its first run; the retry completes); CI Quality Gates runs it again |
| SAST (semgrep)     | CI     | `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                                                                                      |

## UI regression sweep

Search over all of `e2e/` for the surfaces changed (Settings page and its Notifications tab, the data-requests screen, the incident labels, the export route). The specs that touch them were run together: `whatsapp-notification-settings`, `incidents-expansion`, `staff-multi-role`, `staff-alert-rules`, `staff-notifications`, `refund-flow`, `booking-dashboard`, `requirements-verification`, `user-deletion-recreation` and the `settings` folder: 203 passed, 1 skipped, 0 failed. No existing label, selector or route was changed (a switch, a card, three incident labels and an incident kind were added).

## Test executions

No first-class test execution records exist yet: the release is registered by CI at the first push to `develop`. This table is regenerated at close-out.

### Local executions (Stage 2, isolated stack: `mongo:7`, dev server on port 3119, `ENABLE_WHATSAPP_NOTIFICATIONS=false`)

| Source  | SDLC stage       | Execution | Kind                       | Outcome | Run                                                                                   |
| ------- | ---------------- | --------- | -------------------------- | ------- | ------------------------------------------------------------------------------------- |
| REQ-131 | 2 implement/test | #1        | unit                       | passed  | Local Vitest, full suite: 2625 passed, 4 skipped                                      |
| REQ-131 | 2 implement/test | #2        | e2e (new specs, first run) | failed  | 12 of 15 passed; three test and helper defects, all fixed (see triage)                |
| REQ-131 | 2 implement/test | #3        | e2e (new specs)            | passed  | 15 passed (export, deletion, retention, health page, template alerts, Admin WhatsApp) |
| REQ-131 | 2 implement/test | #4        | e2e (UI regression sweep)  | passed  | 203 passed, 1 skipped                                                                 |
| REQ-131 | 2 implement/test | #5        | build                      | passed  | `npm run build` succeeded                                                             |

## E2E failures & triage

| Spec / check                                          | Source    | Classification | Evidence                                                                                                 | Disposition                                                                         | Reference |
| ----------------------------------------------------- | --------- | -------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------- |
| Deletion spec: other customer's rows reported missing | local e2e | test bug       | The booking seed returns its id as a string; the count helper searched for an ObjectId, so counts were 0 | Fix: the helper converts string ids; the earlier "0 left" assertions were re-proved | #976      |
| Retention spec: "Cannot use import statement"         | local e2e | test bug       | The Playwright loader cannot import the application's service code                                       | Fix: the spec runs the service through a child `tsx` process                        | #976      |
| Admin WhatsApp spec: save toast not found             | local e2e | test bug       | The server action ran (saved), the toast text was not a stable assertion                                 | Fix: the spec asserts the saved setting and the audit entry instead of the toast    | #976      |

**Final assessment:** every acceptance criterion with behaviour (AC1 to AC5) is proved by passing unit and critical e2e tests (exemptions above); AC6 and AC7 are documents for the operator. After the run the database held no leftover rows from the new specs.

## Defects found by the work and fixed in this REQ

- The existing scheduler tests assumed seven intervals and one 15-minute-free list; they now expect the two new jobs (retention daily, messaging health every 10 minutes).
- The REQ-065 export test assumed nine collections keyed on `userId`; it now covers bookings and refunds (refunds are selected by the customer's orders).

## Bundled Release Context

- **Core tracked release:** `REQ-131` (this REQ is the core)
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** REQ-133 (#1119, MEDIUM, menu items that cannot be switched unavailable) and REQ-132 (#1118, HIGH) are fixes the operator asked to ship in this release; REQ-132 is a fix found during the REQ-131 UAT (completing a partially refunded order overwrote its payment record). The operator asked on 2026-11-30 that it ship in this release; REQ-131 had not been submitted for UAT review, so the bundle is declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for REQ-132.
- **Reviewer impact:** approval covers REQ-131 and its co-tracked members REQ-132 and REQ-133 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md`, R-88 to R-91 and, for the members, R-92 and R-93 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
