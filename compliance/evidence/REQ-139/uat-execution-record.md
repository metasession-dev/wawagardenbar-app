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

| Item                       | Value                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Release                    | REQ-139                                                                                                                               |
| Execution mode             | agent-executed with human review                                                                                                      |
| Build under test (git SHA) | 0e7247932f6de05e9777fafec07d855c9885ea5b (UAT deploy of 2026-12-06 22:26 UTC; later commits on develop are compliance documents only) |
| Environment / URL          | UAT, https://wawagardenbar-uat.ostendo.io/                                                                                            |
| Executed by                | Claude Code (Claude Sonnet 5.5, claude-sonnet-5-5), sdlc-implementer skill                                                            |
| Reviewed by                | REPLACE (human reviewer, to complete)                                                                                                 |
| Started                    | 2026-12-06 22:44 UTC                                                                                                                  |
| Finished                   | 2026-12-06 23:05 UTC                                                                                                                  |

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

| When (UTC)   | Action                                                                                                                                                                                                                                               | Account                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 22:44 onward | Signed in to the UAT admin page before each test (browser, Playwright)                                                                                                                                                                               | `UAT_TEST_ADMIN_*` from `.env.uat.local`, as directed by the operator |
| 22:44        | First run: created a tab (Table 7797, customer "UAT REQ-139 tab") with one order of three items and recorded a ₦1,500 cash partial payment on it; a script timing error then made steps 1, 4 and 5 read FAIL (see Deviations)                        | same                                                                  |
| 22:5x        | Second run: created tab Table 7861 (customer "UAT REQ-139 tab") with one order of three items (Desperados, Heineken, Tiger); recorded a ₦1,500 cash partial payment for Desperados (step 4); ticked the remaining two items (step 5) and did not pay | same                                                                  |
| 22:5x        | Step 6: created a two-item pickup order through Admin Express, customer "UAT REQ-139 pickup", phone 08000000139, order WG2612060004. Express created it already paid in cash                                                                         | same                                                                  |
| 22:5x        | Step 13: downloaded the Excel and CSV exports of today's report                                                                                                                                                                                      | same                                                                  |

## Results

Evidence files are stored under `compliance/evidence/REQ-139/uat/` and named in the procedure (`REQ-139-AC<n>-<slug>.png`). Where a screenshot is not practical, store the page text as a `.txt` file there and name it here.

| Step | Actual result                                                                                                                                                                                                             | PASS / FAIL / BLOCKED   | Evidence file                                                                          | Defect |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------- | ------ |
| 1    | 3 item checkboxes, all unticked; payment total shows ₦0                                                                                                                                                                   | PASS                    | REQ-139-AC1-uat-items-unticked.png                                                     | none   |
| 2    | Total showed ₦1,500 after the first item, ₦3,500 after the second, ₦2,000 after unticking the first (the second alone)                                                                                                    | PASS                    | REQ-139-AC3-uat-total-computed.png                                                     | none   |
| 3    | Red message 'Partial payment selected: tick every menu item this payment is for.' shown; no payment recorded                                                                                                              | PASS                    | REQ-139-AC4-uat-no-item-error.png                                                      | none   |
| 4    | 'Partial Payment Recorded' appeared; on reopening, Desperados shows 'Already paid' and its checkbox is disabled                                                                                                           | PASS                    | REQ-139-AC6-uat-already-paid.png                                                       | none   |
| 5    | Ticking both remaining items showed 'This settles the whole tab' and the dialog switched to paying in full (not submitted)                                                                                                | PASS                    | REQ-139-AC5-uat-settle-all.png                                                         | none   |
| 6    | Not run. Express created the order already paid (Payment confirmed manually by admin, cash), so there is no Process Payment action; the admin UI cannot create an unpaid standalone order; other orders are out of bounds | BLOCKED                 | none                                                                                   | none   |
| 7    | 'Unpaid menu items (not included in Total Revenue)' group lists 'Drinks unpaid ₦6,600.00', total unpaid ₦6,600.00, separate from the category revenue lines                                                               | PASS                    | REQ-139-AC7-uat-unpaid-pnl.png                                                         | none   |
| 8    | Revenue tab shows the unpaid list with 8 order/tab links; columns Order, Tab, Item, Quantity, Amount, Category                                                                                                            | PASS                    | REQ-139-AC11-uat-unpaid-list.png                                                       | none   |
| 9    | Not run. Today's report has no part-paid order sold on an earlier day; the operator arranges one                                                                                                                          | BLOCKED                 | REQ-139-AC8-uat-prior-days-line.png (report with no prior-day line)                    | none   |
| 10   | Not run. Same precondition as step 9                                                                                                                                                                                      | BLOCKED                 | none                                                                                   | none   |
| 11   | Not run. UAT has no tab with items sold on two different days; the operator arranges one                                                                                                                                  | BLOCKED                 | none                                                                                   | none   |
| 12   | Not run. UAT has no payment taken before this release on today's report                                                                                                                                                   | BLOCKED                 | none                                                                                   | none   |
| 13   | Excel and CSV downloaded; the CSV contains the 'Unpaid menu items' list with Order and Tab in their own columns. The prior-day and unallocated parts could not be checked because the report had none                     | PASS (unpaid list only) | REQ-139-AC12-uat-export.png, REQ-139-AC12-uat-export.csv, REQ-139-AC12-uat-export.xlsx | none   |
| 14   | Report period set to 30 Oct 2026; tab WGB06682196 is not on the report, so the production data this step needs is not in UAT                                                                                              | BLOCKED                 | REQ-139-AC14-uat-30oct.png                                                             | none   |

## Deviations

Anything done differently from the procedure, and why. Write "None" if there were none.

1. **Script errors in the first run.** In the first run, steps 1, 4 and 5 read FAIL because of defects in the agent's driver script (it counted checkboxes before the dialog had loaded, used a visibility check that does not wait, and toggled the same checkbox twice). The screenshots of that run showed the application behaving correctly. The script was fixed and steps 1 to 5 were re-run once on a new tab (Table 7861); the results above are from that re-run. The first run's data (tab Table 7797) remains in UAT.
2. **Step 5:** the remaining items were ticked and the dialog switch observed; the full payment was not submitted.
3. **Operator preparation not initialled.** The operator preparation table above is unchecked. Instead the operator told the agent in the session to use the credentials in `.env.uat.local` (the `UAT_TEST_ADMIN_*` account); the first attempt with the credentials in `.env.local` was rejected by UAT. No account was created and no setting or data was changed outside the UI actions listed above.
4. **Steps 6, 9, 10, 11, 12 and 14 were not executed** (BLOCKED, preconditions the operator arranges). Step 13 was run on today's report only.
5. **Data left behind in UAT:** two tabs ("UAT REQ-139 tab", Table 7797 and Table 7861) and one paid pickup order (WG2612060004).

## Defect log

| Defect | Step | Severity (blocker / major / minor) | Description                                                                                                                                                                            | Reference |
| ------ | ---- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| none   | n/a  | n/a                                | No application defect was observed. Observation, not a defect: the Admin Express pickup order is created already paid, so UAT cannot get an unpaid standalone order from the admin UI. | n/a       |

## Summary

| Passed             | Failed | Blocked | Total steps |
| ------------------ | ------ | ------- | ----------- |
| 8 (step 13 partly) | 0      | 6       | 14          |

**AC coverage**

| AC   | Steps | Result                                                                   |
| ---- | ----- | ------------------------------------------------------------------------ |
| AC1  | 1     | PASS                                                                     |
| AC2  | 6     | BLOCKED (covered by E2E test [REQ-139][AC2])                             |
| AC3  | 2     | PASS                                                                     |
| AC4  | 3     | PASS                                                                     |
| AC5  | 5     | PASS                                                                     |
| AC6  | 4     | PASS                                                                     |
| AC7  | 7     | PASS                                                                     |
| AC8  | 9     | BLOCKED                                                                  |
| AC9  | 10    | BLOCKED                                                                  |
| AC10 | 11    | BLOCKED                                                                  |
| AC11 | 8, 12 | 8 PASS (unpaid list); 12 BLOCKED (unallocated)                           |
| AC12 | 13    | PASS for the unpaid list; prior-day and unallocated rows not exercised   |
| AC13 | none  | not testable by a person; unit test `__tests__/lib/portion-cost.test.ts` |
| AC14 | 14    | BLOCKED                                                                  |

**Recommendation (agent):** do not treat this run alone as full UAT. Eight steps passed and none failed, but six steps (6, 9, 10, 11, 12, 14) are BLOCKED on data the operator has to arrange. Either arrange that data and have a person run those steps, or the reviewer accepts that those behaviours are covered by the passing E2E tests (see `compliance/evidence/REQ-139/test-execution-summary.md`).

[ ] Approve &nbsp; [ ] Approve with noted defects &nbsp; [ ] Reject (reviewer to tick)

**Reviewer decision** (agent-executed runs): [ ] The agent's results are accepted &nbsp; [ ] A manual re-run is required (the release waits; the re-run gets its own record with `execution_mode: manual`)

## Sign-off

| Role                                                        | Name                                            | Date       |
| ----------------------------------------------------------- | ----------------------------------------------- | ---------- |
| Tester (manual run) or agent executor                       | Claude Code (Claude Sonnet 5.5), agent executor | 2026-12-06 |
| Reviewer (agent-executed run; write "n/a" for a manual run) |                                                 |            |
| Operator                                                    |                                                 |            |
