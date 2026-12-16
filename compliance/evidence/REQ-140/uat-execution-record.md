---
execution_mode: agent_executed
executed_by: Claude Code (claude-sonnet-5-5), Playwright-driven
tested_sha: 4ec6805b
---

<!--
  UAT execution record for REQ-140. Satisfies ISO/IEC/IEEE 29119-3 test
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

# UAT Execution Record — REQ-140: Mongoose 9 / MongoDB driver 7 upgrade

## Header

| Item                       | Value                                                                            |
| -------------------------- | -------------------------------------------------------------------------------- |
| Release                    | REQ-140                                                                          |
| Execution mode             | agent-executed with human review (`uat.mode: auto`), set when the run happens    |
| Build under test (git SHA) | 4ec6805b (develop head; UAT pod started 15:21 UTC, after #1184 and #1182 merged) |
| Environment / URL          | UAT, https://wawagardenbar-uat.ostendo.io/                                       |
| Executed by                | Claude Code (claude-sonnet-5-5), Playwright-driven                               |
| Reviewed by                | Ade Thompson                                                                     |
| Started                    | 2026-12-14 15:41 UTC                                                             |
| Finished                   | 2026-12-14 16:00 UTC                                                             |

**Independence declaration** (required when `approval.mode` is `dual_actor`). For a manual run the tester signs; for an agent-executed run the human reviewer signs:
I did not write, review or approve the change under test. Name: Ade Thompson &nbsp; Date: 14/12/2026

## Operator preparation (initial each before the run starts)

| Item                                            | Done | Initials |
| ----------------------------------------------- | ---- | -------- |
| Migrations applied to the environment           | [ ]  |          |
| Test accounts created as listed in the briefing | [ ]  |          |
| Test data loaded                                | [ ]  |          |

## Actions taken by the agent (agent-executed runs only; write "None" or "n/a" otherwise)

Every action the agent performed beyond the procedure's steps (a login, creating a record the step needed, clearing a cookie), with the account used. Settings changes and data loads are operator actions: the agent does not perform them, it lists them as preconditions above.

| When  | Action                                                                                                                     | Account                            |
| ----- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 15:41 | Signed in to UAT (staff login page)                                                                                        | uat-test-csr (UAT*TEST_CSR*\*)     |
| 15:46 | Created tab, table UAT140, customer "UAT REQ-140", and added one order (Heineken, Tiger) to it so step 4 had an unpaid tab | uat-test-csr                       |
| 15:55 | Signed in as admin for step 5 (CSR has no Inventory access)                                                                | uat-test-admin (UAT*TEST_ADMIN*\*) |
| 15:57 | Restored 33 Beer stock from 20 back to its original 13 after step 5                                                        | uat-test-admin                     |

## Results

Evidence files are stored under `compliance/evidence/REQ-140/uat/` and named in the procedure (`REQ-140-AC<n>-<slug>.png`). Where a screenshot is not practical, store the page text as a `.txt` file there and name it here.

| Step | Actual result                                                                                                                                                                                                                                        | PASS / FAIL / BLOCKED | Evidence file                                                               | Defect                |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------- | --------------------- |
| 1    | Signed in; Orders Dashboard loaded with the order queue listed and no error                                                                                                                                                                          | PASS                  | REQ-140-AC2-orders-list.png                                                 |                       |
| 2    | Pickup order WG2612140001 created (Heineken, customer UAT REQ-140), page returned to Orders; detail shows Tip ₦200 via cash and timeline pending then confirmed                                                                                      | PASS                  | REQ-140-AC2-express-tip-order.png                                           |                       |
| 3    | The tip method select has no empty choice (Cash, Card / POS, Transfer only; defaults to Cash), so the state in the step cannot be produced through the form. The procedure makes the step conditional ("if the form allows it"). Not run to a result | BLOCKED               | REQ-140-AC2-tip-needs-method.png                                            | none (see Deviations) |
| 4    | Partial payment ₦2,000 with tip 100 recorded; second payment ₦1,300 with tip 50 recorded as the closing payment. Tab Summary shows Tip: ₦150                                                                                                         | PASS                  | REQ-140-AC2-tab-tip-total.png                                               |                       |
| 5    | 33 Beer set to 0 showed OUT OF STOCK; set to 20 (min 15) showed IN STOCK                                                                                                                                                                             | PASS                  | REQ-140-AC2-inventory-status.png, REQ-140-AC2-inventory-status-in-stock.png |                       |

## Deviations

Anything done differently from the procedure, and why. Write "None" if there were none.

1. **Step 3:** the form cannot leave the tip method empty, so the "tip without a method" state is unreachable from the UI and the step was not executed to a result. The invariant (tip needs a method) is covered by the unit tests in `__tests__/models/mongoose9-hooks-req140.test.ts`. The reviewer decides whether this is acceptable.
2. **Step 4:** the dialog refuses a partial payment that would settle the whole tab ("use Pay in full to close the tab"), so the second payment (₦1,300, tip 50) was recorded through "Full Payment, Close Tab". Both payments are stored as rows with their own tip; the tab shows Tip ₦150 as expected.
3. **Step 5 account:** the CSR role has no Inventory access; the step ran as the admin test account ("CSR/admin" in the procedure). The item was restored to its original stock level afterwards.
4. **Build under test:** the UAT environment does not expose a git SHA. 4ec6805b is inferred: the pod started at about 15:21 UTC, after the merges of #1184 (14:32) and #1182 (14:52).
5. **Operator preparation:** not initialled by the operator in this record; the operator stated in chat that UAT deploys on merge to develop and that the credentials are in `.env.uat.local`.

## Defect log

| Defect | Step | Severity (blocker / major / minor) | Description                                                           | Reference |
| ------ | ---- | ---------------------------------- | --------------------------------------------------------------------- | --------- |
| none   |      |                                    | No defects found. Step 3 BLOCKED is a form constraint, not a failure. |           |

## Summary

| Passed | Failed | Blocked | Total steps |
| ------ | ------ | ------- | ----------- |
| 4      | 0      | 1       | 5           |

**AC coverage**

| AC  | Steps                                    | Result                                     |
| --- | ---------------------------------------- | ------------------------------------------ |
| AC1 | not human-testable (CI dependency audit) | covered by CI, see procedure               |
| AC2 | 1, 2, 3, 4, 5                            | 4 PASS, 1 BLOCKED (step 3, see Deviations) |
| AC3 | not human-testable (CI build and tests)  | covered by CI, see procedure               |

**Agent recommendation:** approve (no defects; step 3 not reachable through the form). **Recommendation:** [x] Approve &nbsp; [ ] Approve with noted defects &nbsp; [ ] Reject

**Reviewer decision** (agent-executed runs): [ ] The agent's results are accepted &nbsp; [ ] A manual re-run is required (the release waits; the re-run gets its own record with `execution_mode: manual`)

## Sign-off

| Role                                                        | Name                            | Date       |
| ----------------------------------------------------------- | ------------------------------- | ---------- |
| Tester (manual run) or agent executor                       | Claude Code (claude-sonnet-5-5) | 2026-12-14 |
| Reviewer (agent-executed run; write "n/a" for a manual run) | Ade Thompson                    | 2026-12-14 |
| Operator                                                    | dev@metasession                 | 2026-12-14 |
