---
req: REQ-143
generated_by: e2e-test-engineer
generated_at: 2026-12-22T09:13:50Z
e2e_required: true
spec_path: e2e/critical/staff-alert-ring.spec.ts, e2e/critical/staff-alert-action.spec.ts, e2e/critical/staff-alert-clear-on-process.spec.ts, e2e/critical/staff-alert-sound-settings.spec.ts, e2e/critical/staff-no-email-processing.spec.ts
---

# E2E scope decision — REQ-143

## Outcome

**E2E required — covered, with the exceptions in the scenario table below.** Specs were written and run against the real app and a disposable database; see `test-plan.md` for the AC mapping.

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered below.
- **Spec path(s):** see the list above.
- **ACs covered:** every AC in `test-scope.md` except where `test-plan.md` says unit-only (REQ-144 AC11).

## Amendment 2026-12-23: AC14

`e2e/critical/staff-no-email-processing.spec.ts` (3 tests, critical tier) covers AC14: a kitchen user with no email presses the order-level Start Preparing on the Kitchen Display, a kitchen user starts and readies an item, and a csr user presses Start Preparing on the Orders page; each asserts no "Failed to update" message, the saved order or item status, and an audit entry whose identity is non-empty. It fails without the fix (3 of 3) and passes with it. The spec is not in `AGGREGATE_SPECS`: it changes no shop-wide setting and uses its own throwaway staff and orders.

## Scenario reconciliation against issue #1216

The issue's "E2E test scope" list is the minimum for this REQ. This table maps each numbered scenario to the test that covers it, or says what does not.

| #   | Spec and test                                                                   | Status         | Note                                                                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | staff-alert-ring: a paid order rings the bell on the kitchen display            | Covered        |                                                                                                                                                                                                                                                                      |
| 2   | staff-alert-ring: same test (repeat after 10 s, one audio element)              | Covered        |                                                                                                                                                                                                                                                                      |
| 3   | staff-alert-ring: two alerts at once                                            | Covered        |                                                                                                                                                                                                                                                                      |
| 4   | staff-alert-ring: acknowledging one keeps ringing, the second stops it          | Covered        |                                                                                                                                                                                                                                                                      |
| 5   | staff-alert-ring: Acknowledge all                                               | Covered        |                                                                                                                                                                                                                                                                      |
| 6   | staff-alert-ring: opening the alert link                                        | Covered        | Link click is aborted before navigation; the acknowledgement is asserted in the database                                                                                                                                                                             |
| 7   | staff-alert-ring: acknowledging in one session stops the other                  | Covered        |                                                                                                                                                                                                                                                                      |
| 8   | staff-alert-ring: an alert waiting before login rings at load                   | Covered        |                                                                                                                                                                                                                                                                      |
| 9   | staff-alert-ring: blocked audio shows the enable control                        | Covered        |                                                                                                                                                                                                                                                                      |
| 10  | staff-alert-ring: Silence, newer alert rings again                              | Covered        |                                                                                                                                                                                                                                                                      |
| 11  | staff-alert-ring: Silence then reload keeps the silence                         | Covered        | Same test as 10                                                                                                                                                                                                                                                      |
| 12  | staff-alert-ring: the tab title shows the bell and count                        | Covered        |                                                                                                                                                                                                                                                                      |
| 13  | staff-alert-ring: a hidden tab still reaches ringing                            | Partly covered | Hidden state is emulated; a real hidden or frozen browser tab is not tested                                                                                                                                                                                          |
| 14  | staff-alert-action: each alert type shows badge, action line and title          | Covered        | Types seeded: order, booking, support, refund, system                                                                                                                                                                                                                |
| 15  | staff-alert-clear-on-process: Start Preparing on the Kitchen Display            | Covered        |                                                                                                                                                                                                                                                                      |
| 16  | staff-alert-clear-on-process: csr from the orders page                          | Covered        |                                                                                                                                                                                                                                                                      |
| 17  | staff-alert-clear-on-process: admin cancels through the cancel dialog           | Covered        |                                                                                                                                                                                                                                                                      |
| 18  | staff-alert-clear-on-process: batch status change and batch cancel              | Covered        |                                                                                                                                                                                                                                                                      |
| 19  | staff-alert-clear-on-process: first item started per item (REQ-144 AC9)         | Covered        |                                                                                                                                                                                                                                                                      |
| 20  | staff-alert-clear-on-process: a rejected status change leaves the alert open    | Covered        |                                                                                                                                                                                                                                                                      |
| 21  | staff-alert-clear-on-process: the escalation job clears the alert               | Partly covered | The test asserts the alert is acknowledged by `system:order-processed`; it does not assert that no `staff_alert` WhatsApp is logged. UAT steps 30 to 32 would check the `staff_alert` sent count but are BLOCKED by design (no staff alert number; accepted limit 8) |
| 22  | staff-alert-clear-on-process: paying an order already preparing raises no alert | Covered        |                                                                                                                                                                                                                                                                      |
| 23  | staff-alert-sound-settings: admin saves and the value persists                  | Covered        | History entry assertion not separately verified here                                                                                                                                                                                                                 |
| 24  | staff-alert-sound-settings: 121, -1, 1.5 and empty rejected                     | Covered        |                                                                                                                                                                                                                                                                      |
| 25  | staff-alert-sound-settings: csr and kitchen cannot reach the form               | Partly covered | Page access is tested in e2e; the rejection of the save action for those roles is a unit test (`staff-notification-actions.test.ts`)                                                                                                                                 |
| 26  | staff-alert-sound-settings: 1 minute limit times out, newer alert rings again   | Covered        |                                                                                                                                                                                                                                                                      |

## Where each scenario runs

- **Local run (done):** every "Covered" and "Partly covered" row above passed against a disposable database on 2026-12-22.
- **CI (pending):** the release PR critical-tier gate runs these specs on an ephemeral, seeded database. This is the first CI run.
- **UAT environment (agent-executed, Phase 4):** the specs cannot run against the shared UAT environment: they seed and read data through a direct database connection (`withMongo`) and the project uses ephemeral data isolation. The agent-executed UAT therefore runs the browser procedure in `compliance/evidence/REQ-143/uat-test-procedure.md`, which exercises the same behaviour through the UI. The accepted limits are listed in `uat-briefing.md` section 9.

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-22

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-22; recorded by the agent from the operator's explicit reply._

_Re-approved after the 2026-12-23 AC14 amendment by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-23 ("i approve the changed evidence docs"); recorded by the agent from the operator's explicit reply._
