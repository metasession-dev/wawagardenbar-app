---
execution_mode: agent_executed
executed_by: Claude Code (Claude Sonnet 5.5, claude-sonnet-5-5) via the sdlc-implementer skill
tested_sha: 0e7247932f6de05e9777fafec07d855c9885ea5b
---

<!--
  UAT execution record for REQ-139. Satisfies ISO/IEC/IEEE 29119-3 test
  execution log, test incident report, test completion report and sign-off.
  The agent copies this file with the header filled; whoever executes
  uat-test-procedure.md completes it; it is committed before the release
  PR is merged. Uploaded as evidence type test_report.

  The front matter above is read by the portal and by CI. Keep it the first
  bytes of the file and keep the keys exactly:
    execution_mode: manual (a tester ran the steps by hand) or agent_executed
                    (the agent ran them under uat.mode: auto, a human reviewed)
    executed_by:    the tester's name, or the agent and its version
    tested_sha:     the git SHA of the build under test
  Write the mode of the run that actually happened, not the value of
  uat.mode. Fill in every placeholder when UAT starts.
-->

# UAT Execution Record — REQ-139: Item-level partial payments and Daily Report unpaid / prior-day sections

## Header

| Item                       | Value                                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release                    | REQ-139                                                                                                                                                       |
| Execution mode             | agent-executed with human review                                                                                                                              |
| Build under test (git SHA) | 0e7247932f6de05e9777fafec07d855c9885ea5b (UAT deploy of 2026-12-06 22:26 UTC; later commits on develop are compliance documents and the UAT seed script only) |
| Environment / URL          | UAT, https://wawagardenbar-uat.ostendo.io/                                                                                                                    |
| Executed by                | Claude Code (Claude Sonnet 5.5, claude-sonnet-5-5), sdlc-implementer skill                                                                                    |
| Reviewed by                | REPLACE (human reviewer, to complete)                                                                                                                         |
| Started                    | 2026-12-06 23:10 UTC (final complete run; earlier runs in Deviations)                                                                                         |
| Finished                   | 2026-12-06 23:20 UTC                                                                                                                                          |

**Independence declaration** (required when `approval.mode` is `dual_actor`). For a manual run the tester signs; for an agent-executed run the human reviewer signs:
I did not write, review or approve the change under test. Name: REPLACE &nbsp; Date: REPLACE

## Operator preparation (initial each before the run starts)

| Item                                            | Done | Initials |
| ----------------------------------------------- | ---- | -------- |
| Migrations applied to the environment           | [ ]  |          |
| Test accounts created as listed in the briefing | [ ]  |          |
| Test data loaded                                | [ ]  |          |

## Actions taken by the agent (agent-executed runs only; write "None" or "n/a" otherwise)

Every action the agent performed beyond the procedure's steps (a login, creating a record the step needed, clearing a cookie), with the account used. Settings changes and data loads are operator actions: the agent does not perform them, it lists them as preconditions above.

| When (UTC)   | Action                                                                                                                                                                                                                                  | Account                                               |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 23:10        | Ran `./scripts/seed-uat-req139.sh`: opened `kubectl port-forward svc/shared-mongo -n apps`, removed and re-created the `UAT139-` fixtures in database `wawagardenbar_uat` (7 orders, 5 tabs). Authorised by the operator in the session | the app's own UAT database user from `.env.uat.local` |
| 23:10 onward | Signed in to the UAT admin page before each test (browser, Playwright)                                                                                                                                                                  | `UAT_TEST_ADMIN_*` from `.env.uat.local`              |
| 23:10        | Steps 1 to 5: created tab Table 7084 ("UAT REQ-139 tab") with one order of three items (Desperados, Heineken, Tiger); recorded a ₦1,500 cash partial payment (step 4); ticked the remaining items without paying (step 5)               | same                                                  |
| 23:1x        | Step 6: recorded a cash partial payment (receipt UAT139-REF) on seeded order `UAT139-SOLO`                                                                                                                                              | same                                                  |
| 23:1x        | Step 13: downloaded the Excel and CSV exports of today's report                                                                                                                                                                         | same                                                  |

## Results

Evidence files are stored under `compliance/evidence/REQ-139/uat/` and named in the procedure (`REQ-139-AC<n>-<slug>.png`). Where a screenshot is not practical, store the page text as a `.txt` file there and name it here.

| Step | Actual result                                                                                                                                                                                                                                                                                                                              | PASS / FAIL / BLOCKED | Evidence file                                                                          | Defect |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- | -------------------------------------------------------------------------------------- | ------ |
| 1    | 3 item checkboxes, all unticked=true, total shown ₦0                                                                                                                                                                                                                                                                                       | PASS                  | REQ-139-AC1-uat-items-unticked.png                                                     | none   |
| 2    | total after first ₦1500, after first+second ₦3500, after unticking first ₦2000 (second alone)                                                                                                                                                                                                                                              | PASS                  | REQ-139-AC3-uat-total-computed.png                                                     | none   |
| 3    | message: Partial payment selected: tick every menu item this payment is for.                                                                                                                                                                                                                                                               | PASS                  | REQ-139-AC4-uat-no-item-error.png                                                      | none   |
| 4    | "Partial Payment Recorded" shown; reopened dialog shows 1 item "Already paid"; its checkbox disabled=true                                                                                                                                                                                                                                  | PASS                  | REQ-139-AC6-uat-already-paid.png                                                       | none   |
| 5    | "This settles the whole tab" shown after ticking both remaining items; dialog switched to paying in full                                                                                                                                                                                                                                   | PASS                  | REQ-139-AC5-uat-settle-all.png                                                         | none   |
| 6    | order UAT139-SOLO: "Partial Payment Recorded" shown; first item "Already paid" and disabled=true; second item can be ticked=true                                                                                                                                                                                                           | PASS                  | REQ-139-AC2-uat-order-partial.png                                                      | none   |
| 7    | "Unpaid menu items" group shown under Total Revenue: Unpaid menu items (not included in Total Revenue)- Unmapped historical data (food) unpaid₦5,000.00- Drinks unpaid₦26,500.00Total unpaid₦31,500.00                                                                                                                                     | PASS                  | REQ-139-AC7-uat-unpaid-pnl.png                                                         | none   |
| 8    | unpaid list shown; 30 order/tab links in it; first row: OrderTabItemQuantityAmountCategory                                                                                                                                                                                                                                                 | PASS                  | REQ-139-AC11-uat-unpaid-list.png                                                       | none   |
| 9    | prior-days: 2 linked line(s), no item names=true, sub-total ₦4,200.00 marked as included in Total Revenue. Text: Revenue from partial payments for sales on other days- Tab UAT139-TAB-PRIOR-YDAY₦3,000.00- Tab UAT139-TAB-MIXED₦1,200.00Sub-total (included in Total Revenue)₦4,200.00                                                    | PASS                  | REQ-139-AC8-uat-prior-days-line.png                                                    | none   |
| 10   | Revenue from prior days (grouped by category): grand total ₦4200 equals the Overview sub-total ₦4200. Text: Revenue from prior daysDrinks₦4,200.00ItemPriceQuantityTotalUAT139 Stout₦1,500.002₦3,000.00UAT139 Lager₦1,200.001₦1,200.00Total revenue from prior days₦4,200.00                                                               | PASS                  | REQ-139-AC9-uat-prior-days-revenue.png                                                 | none   |
| 11   | tab UAT139-TAB-MIXED: earlier-day Lager in prior days and not Gin=true; Gin (sold today) appears once as ordinary revenue=true; Lager appears once=true; Rice (unpaid) in the unpaid list=true                                                                                                                                             | PASS                  | REQ-139-AC10-uat-mixed-tab.png                                                         | none   |
| 12   | Unallocated payments: 1 linked line(s); text: Unallocated payments (taken before items were recorded)- Tab UAT139-TAB-LEGACY₦1,200.00Sub-total (included in Total Revenue)₦1,200.00                                                                                                                                                        | PASS                  | REQ-139-AC11-uat-unallocated.png                                                       | none   |
| 13   | Excel and CSV downloaded; CSV contains the unpaid list=true, the prior-day lines=true, the unallocated payment=true                                                                                                                                                                                                                        | PASS                  | REQ-139-AC12-uat-export.png, REQ-139-AC12-uat-export.csv, REQ-139-AC12-uat-export.xlsx | none   |
| 14   | Seeded stand-ins show correctly (OCT30-A under Unallocated payments ₦8,000, its 26 lines and the ₦500 drink of OCT30-B in the unpaid list). But the figures do not reconcile to the headline: Total Revenue ₦148,400.00 while the lines above account for ₦278,800.00, and the page says the -₦130,400.00 difference is service fees, tax, | FAIL                  | REQ-139-AC14-uat-30oct.png, REQ-139-AC14-uat-30oct-unpaid-list.png                     | none   |

## Deviations

Anything done differently from the procedure, and why. Write "None" if there were none.

1. **Earlier runs, superseded by this one.** (a) A first run had script errors on steps 1, 4 and 5 (the driver counted checkboxes before the dialog loaded, used a visibility check that does not wait, and toggled one checkbox twice); the screenshots showed the application behaving correctly. (b) A second run passed steps 1 to 5, 7, 8 and 13 but recorded steps 6, 9, 10, 11, 12 and 14 as BLOCKED because the fixtures did not exist (see the operator's decision below). (c) A first attempt at this final sequence failed twice with no step recorded, and an identical re-run passed; the cause was not determined. Tabs from the earlier runs (Tables 7797, 7861) and a paid pickup order (WG2612060004) remain in UAT.
2. **Fixtures added.** The operator authorised the agent in the session to build and run `scripts/seed-uat-req139.sh`, which seeds `UAT139-` records into the UAT database (REQ-139, 2026-12-06). Steps 6, 9, 10, 11, 12 and 14 use those records. The procedure and briefing were updated accordingly (Preparation section; credentials by variable name).
3. **Step 14 uses stand-ins.** Production tabs `WGB06682196` and `WGB36010092` are not in UAT and nothing is copied from production. The seed creates `UAT139-TAB-OCT30-A` (26 lines, two payments with no allocation, ₦8,000) and `UAT139-TAB-OCT30-B` (one unpaid ₦500 drink) dated 30 Oct 2026. The expected result in the procedure was reworded to match. UAT also holds its own 30 Oct tabs, which appear on the same report.
4. **Step 5:** the remaining items were ticked and the dialog switch observed; the full payment was not submitted.
5. **Operator preparation table not initialled.** The preparation items (migrations, accounts, data) are covered instead by the operator's instruction to use the credentials in `.env.uat.local` and to run the seed. No account was created and no application setting was changed.
6. **Credentials.** The login in `.env.local` was rejected by UAT; `.env.uat.local` works.
7. **Data left in UAT:** the `UAT139-` fixtures (re-created by each seed run, partly consumed by steps 4 to 6), tab Table 7084, and the items listed in (1).

## Defect log

| Defect | Step | Severity (blocker / major / minor) | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Reference               |
| ------ | ---- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| D1     | 14   | major                              | On the 30 Oct 2026 report the category revenue lines already add up to the headline Total Revenue (₦148,400.00), yet the Unallocated payments group (sub-total ₦130,400.00, "included in Total Revenue") lists legacy partial-payment rows of tabs that are already closed and paid, whose orders are already in those category lines. The P&L lines then account for ₦278,800.00, and the note under the unpaid group blames the -₦130,400.00 difference on service fees, tax, discounts or rounding. The report for today shows the same pattern (headline ₦14,000.00, lines ₦21,400.00). Cause: `services/report-item-bucket-service.ts` (unallocated loop) does not skip payment rows of tabs whose orders are already attributed to the period; the unit test for reconciliation only used an open-tab fixture. Contradicts AC14 (figures reconcile to the headline). Screenshots: REQ-139-AC14-uat-30oct.png, REQ-139-AC8-uat-prior-days-line.png | to be filed as an issue |

## Summary

| Passed | Failed | Blocked | Total steps |
| ------ | ------ | ------- | ----------- |
| 13     | 1      | 0       | 14          |

**AC coverage**

| AC   | Steps | Result                                                                   |
| ---- | ----- | ------------------------------------------------------------------------ |
| AC1  | 1     | PASS                                                                     |
| AC2  | 6     | PASS                                                                     |
| AC3  | 2     | PASS                                                                     |
| AC4  | 3     | PASS                                                                     |
| AC5  | 5     | PASS                                                                     |
| AC6  | 4     | PASS                                                                     |
| AC7  | 7     | PASS                                                                     |
| AC8  | 9     | PASS                                                                     |
| AC9  | 10    | PASS                                                                     |
| AC10 | 11    | PASS                                                                     |
| AC11 | 8, 12 | PASS                                                                     |
| AC12 | 13    | PASS                                                                     |
| AC13 | none  | not testable by a person; unit test `__tests__/lib/portion-cost.test.ts` |
| AC14 | 14    | FAIL (defect D1; synthetic stand-in tabs, see Deviations 3)              |

**Recommendation (agent):** do not approve yet. Thirteen of fourteen steps passed. Step 14 (AC14) FAILED: the Daily Report does not reconcile to Total Revenue when closed tabs carry legacy payments (defect D1, major). Do not approve until D1 is fixed or the reviewer accepts it as a known limit. Step 14 used synthetic stand-in tabs because the production tabs are not in UAT; steps 1 to 5 were first run with a faulty script and re-run once (Deviations 1).

[ ] Approve &nbsp; [ ] Approve with noted defects &nbsp; [ ] Reject (reviewer to tick)

**Reviewer decision** (agent-executed runs): [ ] The agent's results are accepted &nbsp; [ ] A manual re-run is required (the release waits; the re-run gets its own record with `execution_mode: manual`)

## Sign-off

| Role                                                        | Name                                            | Date       |
| ----------------------------------------------------------- | ----------------------------------------------- | ---------- |
| Tester (manual run) or agent executor                       | Claude Code (Claude Sonnet 5.5), agent executor | 2026-12-06 |
| Reviewer (agent-executed run; write "n/a" for a manual run) |                                                 |            |
| Operator                                                    |                                                 |            |
