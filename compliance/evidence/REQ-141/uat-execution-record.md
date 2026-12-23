---
execution_mode: agent_executed
executed_by: Claude Code (claude-sonnet-5-5), sdlc-implementer 2.1.0
tested_sha: 940708ea096107a2967854374c75d7a7185d21b7
---

<!--
  UAT execution record for REQ-141. Satisfies ISO/IEC/IEEE 29119-3 test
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

# UAT Execution Record — REQ-141: Express delivery orders save

## Header

| Item                       | Value                                                           |
| -------------------------- | --------------------------------------------------------------- |
| Release                    | REQ-141                                                         |
| Execution mode             | agent-executed, pending human review                            |
| Build under test (git SHA) | 940708ea096107a2967854374c75d7a7185d21b7 (app code as 92299779) |
| Environment / URL          | UAT, https://wawagardenbar-uat.ostendo.io/                      |
| Executed by                | Claude Code (claude-sonnet-5-5), account UAT CSR                |
| Reviewed by                | Ade Thompson                                                    |
| Started                    | 2026-12-15                                                      |
| Finished                   | 2026-12-15                                                      |

**Independence declaration** (required when `approval.mode` is `dual_actor`). For a manual run the tester signs; for an agent-executed run the human reviewer signs:
I did not write, review or approve the change under test. Name: Ade Thompson &nbsp; Date: 2026/12/16

## Operator preparation (initial each before the run starts)

| Item                                            | Done | Initials |
| ----------------------------------------------- | ---- | -------- |
| Migrations applied to the environment           | [ ]  |          |
| Test accounts created as listed in the briefing | [ ]  |          |
| Test data loaded                                | [ ]  |          |

## Actions taken by the agent (agent-executed runs only; write "None" or "n/a" otherwise)

Every action the agent performed beyond the procedure's steps (a login, creating a record the step needed, clearing a cookie), with the account used. Settings changes and data loads are operator actions: the agent does not perform them, it lists them as preconditions above.

| When       | Action                                                                                                                                                                                                                 | Account |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 2026-12-15 | Signed in to UAT as the staff account, scripted with Playwright                                                                                                                                                        | UAT CSR |
| 2026-12-15 | Created UAT orders through the procedure's own steps (the script was run three times while fixing selectors, so UAT holds a few extra test delivery/pickup orders named "UAT Delivery", "UAT Blue Gate", "UAT Pickup") | UAT CSR |

## Results

Evidence files are stored under `compliance/evidence/REQ-XXX/uat/` and named in the procedure (`REQ-XXX-AC<n>-<slug>.png`). Where a screenshot is not practical, store the page text as a `.txt` file there and name it here.

| Step | Actual result                                                                                                          | PASS / FAIL / BLOCKED | Evidence file                                                            | Defect |
| ---- | ---------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------ | ------ |
| 1    | Express Create Order page loaded with the menu                                                                         | PASS                  | uat/REQ-141-AC1-express-page.png                                         |        |
| 2    | Delivery order (12 UAT Street, Lagos, Lagos, Cash) created, page returned to Orders, no "Order validation failed" text | PASS                  | uat/REQ-141-AC1-delivery-order-created.png                               |        |
| 3    | Order #WG2612150002 opened: Delivery Address "12 UAT Street, Lagos, Lagos, Nigeria", "Instructions: Blue gate"         | PASS                  | uat/REQ-141-AC2-delivery-details.png                                     |        |
| 4    | Pickup order (customer, phone, pickup time, Cash) created and page returned to Orders                                  | PASS                  | uat/REQ-141-AC3-pickup-order.png (form: uat/REQ-141-AC3-pickup-form.png) |        |

## Deviations

Anything done differently from the procedure, and why. Write "None" if there were none.

- Step 3 order was opened by its card link on the Orders list, not by clicking the name. The Pickup step also needed a pickup date-time, which the procedure did not name; the run used 2026-12-16 18:30.
- The country line "Nigeria" appears under the address because the form hard-codes it; the procedure's expected text omitted it.
- Steps ran as a script, not click by click by a person.

## Defect log

| Defect | Step | Severity (blocker / major / minor) | Description | Reference |
| ------ | ---- | ---------------------------------- | ----------- | --------- |
|        |      |                                    |             |           |

## Summary

| Passed | Failed | Blocked | Total steps |
| ------ | ------ | ------- | ----------- |
| 4      | 0      | 0       | 4           |

**AC coverage**

| AC  | Steps | Result |
| --- | ----- | ------ |
| AC1 | 1, 2  | PASS   |
| AC2 | 3     | PASS   |
| AC3 | 4     | PASS   |

**Recommendation:** [x] Approve &nbsp; [ ] Approve with noted defects &nbsp; [ ] Reject

**Reviewer decision** (agent-executed runs): [x] The agent's results are accepted &nbsp; [ ] A manual re-run is required (the release waits; the re-run gets its own record with `execution_mode: manual`)

## Sign-off

| Role                                                        | Name                            | Date       |
| ----------------------------------------------------------- | ------------------------------- | ---------- |
| Tester (manual run) or agent executor                       | Claude Code (claude-sonnet-5-5) | 2026-12-15 |
| Reviewer (agent-executed run; write "n/a" for a manual run) | Ade Thompson                    | 2026-12-16 |
| Operator                                                    | Metasession Dev                 | 2026-12-16 |
