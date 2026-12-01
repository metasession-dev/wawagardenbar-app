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

| Gate               | Result | Details                                                                                                                                                                                                |
| ------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dependency audit   | PASS   | `npm audit --omit=dev --audit-level=high`: no high or critical findings. After the Next.js bump to 16.4.6 (change request 1) `next` no longer appears: 10 moderate findings remain, none from this REQ |
| TypeScript         | PASS   | `npx tsc --noEmit`: 0 errors                                                                                                                                                                           |
| ESLint             | PASS   | `npm run lint`: 0 errors; 1009 pre-existing warnings                                                                                                                                                   |
| Unit + integration | PASS   | Full suite: 2724 passed, 4 skipped (281 files passed, 1 skipped; iteration 1). One earlier run had a single timing failure while the production build ran at the same time; it passed on rerun         |
| Production build   | PASS   | `npm run build` compiled and generated all pages (the Next.js build prints a security-vulnerability notice and stops on its first run; the retry completes); CI Quality Gates runs it again            |
| SAST (semgrep)     | CI     | `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                                                                                                 |

## UI regression sweep

Search over all of `e2e/` for the surfaces changed (Settings page and its Notifications tab, the data-requests screen, the incident labels, the export route). The specs that touch them were run together: `whatsapp-notification-settings`, `incidents-expansion`, `staff-multi-role`, `staff-alert-rules`, `staff-notifications`, `refund-flow`, `booking-dashboard`, `requirements-verification`, `user-deletion-recreation` and the `settings` folder: 203 passed, 1 skipped, 0 failed. No existing label, selector or route was changed (a switch, a card, three incident labels and an incident kind were added).

## Test executions

No first-class test execution records exist yet: the release is registered by CI at the first push to `develop`. This table is regenerated at close-out.

### Local executions (Stage 2, isolated stack: `mongo:7`, dev server on port 3119, `ENABLE_WHATSAPP_NOTIFICATIONS=false`)

| Source  | SDLC stage       | Execution | Kind                        | Outcome | Run                                                                                                                                                                                                     |
| ------- | ---------------- | --------- | --------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REQ-131 | 2 implement/test | #1        | unit                        | passed  | Local Vitest, full suite: 2625 passed, 4 skipped                                                                                                                                                        |
| REQ-131 | 2 implement/test | #2        | e2e (new specs, first run)  | failed  | 12 of 15 passed; three test and helper defects, all fixed (see triage)                                                                                                                                  |
| REQ-131 | 2 implement/test | #3        | e2e (new specs)             | passed  | 15 passed (export, deletion, retention, health page, template alerts, Admin WhatsApp)                                                                                                                   |
| REQ-131 | 2 implement/test | #4        | e2e (UI regression sweep)   | passed  | 203 passed, 1 skipped                                                                                                                                                                                   |
| REQ-131 | 2 implement/test | #5        | build                       | passed  | `npm run build` succeeded                                                                                                                                                                               |
| REQ-131 | 2 implement/test | #6        | unit (change request 1)     | passed  | Local Vitest, full suite: 2724 passed, 4 skipped (282 files)                                                                                                                                            |
| REQ-131 | 2 implement/test | #7        | e2e (full regression)       | failed  | 673 passed, 70 failed, 13 skipped; triaged below (47 Next.js dev overlay, rest listed)                                                                                                                  |
| REQ-131 | 2 implement/test | #8        | e2e (isolation re-run)      | failed  | The 28 failing files alone: 63 of 70 still fail, so not load noise; causes found below                                                                                                                  |
| REQ-131 | 2 implement/test | #9        | e2e (fixes, focused)        | passed  | 27 passed across checkout-free-delivery-threshold, checkout-single-page, express-pickup-and-admin-toast, whatsapp-notification-settings, kitchen-serving-check; two of them repeated 3 times, 24 passed |
| REQ-131 | 2 implement/test | #10       | e2e (Next 16.4.6, 28 files) | failed  | 319 passed, 8 failed, 3 skipped (the 70 earlier failures: 61 pass); 10 failures tracked in #1131                                                                                                        |

## E2E failures & triage

| Spec / check                                          | Source    | Classification | Evidence                                                                                                 | Disposition                                                                         | Reference |
| ----------------------------------------------------- | --------- | -------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------- |
| Deletion spec: other customer's rows reported missing | local e2e | test bug       | The booking seed returns its id as a string; the count helper searched for an ObjectId, so counts were 0 | Fix: the helper converts string ids; the earlier "0 left" assertions were re-proved | #976      |
| Retention spec: "Cannot use import statement"         | local e2e | test bug       | The Playwright loader cannot import the application's service code                                       | Fix: the spec runs the service through a child `tsx` process                        | #976      |
| Admin WhatsApp spec: save toast not found             | local e2e | test bug       | The server action ran (saved), the toast text was not a stable assertion                                 | Fix: the spec asserts the saved setting and the audit entry instead of the toast    | #976      |

### Change-request iteration 1 (2026-12-01): full regression run on the isolated stack

Full `regression` project (799 tests, 2 workers, `next dev`), then the failing files alone, then the same file on the unmodified `develop` code (`kitchen/inventory-crud`: 19 of 20 fail there too), then the failing files again after the Next.js 16.4.6 bump (61 of the 70 pass; 8 still fail; 2 others failed that had been skipped before). The 10 remaining failures are tracked in #1131.

| Spec / check                                                                                                                                                                                                                  | Source                                            | Classification                                                                                                                                                                                                                  | Evidence                                                                                                                                                                                                             | Disposition                                              | Reference |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------- |
| 47 tests using a bare `[role="dialog"]` (`kitchen/inventory-crud` 19, `pending-expenses` 11, `finance/cash-tags-and-edit` 8 and others)                                                                                       | local run 1, isolation, fresh dev server          | app defect: Next.js 16.4.2 (a dependency with advisories) shows a "Security Insight" overlay with a second `[role="dialog"]` in dev mode                                                                                        | Identical on unmodified `develop`; a restarted server still failed 38 of 53; turning off the dev indicator did not help; after the bump to 16.4.6 the three worst files pass 46 of 50 and 61 of the 70 failures pass | Fix: update `next` to 16.4.6                             | PR #BUMP  |
| `kitchen-serving-check` REQ-124 AC4                                                                                                                                                                                           | local run 1 and `develop` CI run 46640356265      | app defect (REQ-138 table-label fallback read as a name: "Table 5 · 5")                                                                                                                                                         | Fails on `develop` and on the branch, passes after the fix                                                                                                                                                           | Fix: `servingNameOf` treats a null serving name as final | PR #1130  |
| `checkout-single-page` REQ-121 AC3                                                                                                                                                                                            | local run 1                                       | app defect in this branch (reduced-fee wording matched `getByText('Delivery Fee')`)                                                                                                                                             | Strict-mode violation names the second element                                                                                                                                                                       | Fix: wording is now "Reduced fee applied"                | PR #1130  |
| `express-pickup-and-admin-toast` REQ-135 AC3                                                                                                                                                                                  | local run 1                                       | test bug (text rendered by the toast and the screen-reader announcer)                                                                                                                                                           | Strict-mode violation, 2 elements                                                                                                                                                                                    | Fix: first match                                         | PR #1130  |
| `whatsapp-notification-settings` REQ-125 (2 on `develop` CI, 1 local)                                                                                                                                                         | `develop` CI run 46640356265, local               | test bug (waits on Radix's transient `role=status` announcer)                                                                                                                                                                   | Toast visible in the failure screenshot; the announcer is removed after about a second                                                                                                                               | Fix: assert the visible toast; 3 repeats passed          | PR #1130  |
| 6 tests: `menu-edit-all` AC7, `menu-print` AC1, `dashboard-revenue`, `express-order-report` (cash), `staff-notifications` AC2, `requirements-verification` (checkout cart totals)                                             | local run 1                                       | flake                                                                                                                                                                                                                           | Passed when re-run alone                                                                                                                                                                                             | Deferral: tracked and watched in #1131                   | #1131     |
| 10 tests: `admin-order-inventory-delta` AC8 and AC9, `staff-notifications` AC2, `cash-tags-and-edit` AC9 and AC6, `inventory-crud` AC7, `inventory-tabs`, `smoke/security`, `menu-edit-all` AC8, `express-order-report` (POS) | local run 1, isolation and the Next 16.4.6 re-run | seed data gap (shared state between specs) for most; one test bug (`menu-edit-all` AC8 reloads before the save, fails identically on `main`'s `menu-actions.ts`); `smoke/security` depends on the local stack's cookie settings | Not touched by this REQ's code; each listed with its error in #1131                                                                                                                                                  | Deferral: classified and fixed under #1131               | #1131     |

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
