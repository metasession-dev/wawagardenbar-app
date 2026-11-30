---
execution_mode: agent_executed
executed_by: Claude Code (Claude Sonnet 5.5), driving the sdlc-implementer skill
tested_sha: 08af1f762dbe96ea3cb2e6fdf04fb07e8fc3d046
---

<!--
  UAT execution record for REQ-131. Satisfies ISO/IEC/IEEE 29119-3 test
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

# UAT Execution Record — REQ-131: WhatsApp compliance, retention and messaging health (WA-14)

## Header

| Item                       | Value                                                            |
| -------------------------- | ---------------------------------------------------------------- |
| Release                    | REQ-131                                                          |
| Execution mode             | REPLACE (manual, or agent-executed with human review)            |
| Build under test (git SHA) | REPLACE                                                          |
| Environment / URL          | REPLACE                                                          |
| Executed by                | REPLACE (the tester, or the agent and its version)               |
| Reviewed by                | REPLACE (agent-executed runs only; write "n/a" for a manual run) |
| Started                    | REPLACE                                                          |
| Finished                   | REPLACE                                                          |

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

| When                       | Action                                                                                                                                                                | Account         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 2026-11-30 about 16:50     | Signed in to the dashboard (steps 1, 2, 4 to 6 and the checks around them)                                                                                            | UAT super-admin |
| 2026-11-30 about 16:55     | Signed in and opened the Messaging health address (step 3)                                                                                                            | UAT csr         |
| 2026-11-30 about 16:52     | Switched Admin WhatsApp on and saved (step 5), then off and saved (step 6); UAT was left as found                                                                     | UAT super-admin |
| 2026-11-30, three sign-ins | Requested a sign-in PIN to the UAT customer phone and signed in with the PIN the operator relayed; downloaded the export (contents not stored, see the evidence file) | UAT customer    |
| 2026-11-30 17:57           | Submitted the deletion request on the data deletion page (step 8); the form refused it                                                                                | UAT customer    |
| 2026-11-30                 | Read the dashboard order queue and the settings pages to look for the customer's active orders (read only)                                                            | UAT super-admin |

## Results

Evidence files are stored under `compliance/evidence/REQ-131/uat/` and named in the procedure (`REQ-131-AC<n>-<slug>.png`). Where a screenshot is not practical, store the page text as a `.txt` file there and name it here.

| Step | Actual result                                                                                                                                                                                                                                                                                                                                                                                                              | PASS / FAIL / BLOCKED | Evidence file                    | Defect         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------------- | -------------- |
| 1    | Settings has a "View Messaging Health" card; it opened `/dashboard/settings/messaging` showing the access token, the 7-day and 30-day tables, held messages, window misses, template status and retention                                                                                                                                                                                                                  | PASS                  | REQ-131-AC3-messaging-health.png |                |
| 2    | The template table is read from Meta for the UAT account ("Read from Meta for this environment's WhatsApp account"): for example booking_received, booking_update, order_cancelled, refund_processed, order_status_update_v2, staff_alert and verification_pin are APPROVED. The token line reads "Valid (expiry unknown: set WHATSAPP_APP_ID to see it)". No message text, no token and no rejected templates on the page | PASS                  | REQ-131-AC3-template-status.png  |                |
| 3    | The csr was sent to `/dashboard/forbidden`; the Messaging health page did not render                                                                                                                                                                                                                                                                                                                                       | PASS                  | REQ-131-AC3-csr-refused.png      |                |
| 4    | The Admin WhatsApp switch was off                                                                                                                                                                                                                                                                                                                                                                                          | PASS                  | REQ-131-AC5-switch-off.png       |                |
| 5    | After switching it on, saving and reloading, the switch was still on                                                                                                                                                                                                                                                                                                                                                       | PASS                  | REQ-131-AC5-switch-on-saved.png  |                |
| 6    | After switching it off, saving and reloading, the switch was off (UAT left as found)                                                                                                                                                                                                                                                                                                                                       | PASS                  | REQ-131-AC5-switch-restored.png  |                |
| 7    | The signed-in customer's download held profile, orders (12), points, tabs, rewards, support tickets (3), notification log (47), incoming messages (12), Instagram credits, bookings (5: BK-0001 to BK-0005) and refunds (4); the user id matched the profile, every booking belonged to the customer, and no PIN or session secret was in the profile. The file contents are not stored because they hold personal data    | PASS                  | REQ-131-AC1-export.txt           |                |
| 8    | The deletion form refused the request with "You have active orders. Please wait for them to be completed before requesting data deletion." No request was created, so nothing could be approved. The customer has an open tab or an order in a non-final state; the agent does not change a customer's orders                                                                                                              | BLOCKED               | REQ-131-AC1-deletion-refused.txt | See Deviations |
| 9    | Not run: it depends on step 8                                                                                                                                                                                                                                                                                                                                                                                              | BLOCKED               | none                             | See Deviations |

## Deviations

1. **Steps 8 and 9 were not run.** The data deletion form refuses a customer with an active order or open tab (an existing safeguard), and the UAT customer has one. Clearing it means completing or cancelling that customer's orders or tab, which is an operator data action. The deletion removal and anonymisation rules (AC1) are covered by the unit tests (`data-deletion-service.test.ts`) and the critical e2e `data-export-whatsapp-data.spec.ts` (deletion approved by a super-admin, content removed, order kept anonymised, another customer untouched). The reviewer may accept that or require a manual re-run after the orders are cleared.
2. **Sign-in PINs.** Four sign-in attempts were needed for step 7 and the form check: a first wait timed out with no PIN, one PIN arrived after it expired, one after the script stopped waiting, and the last attempt worked. No data was changed by the failed attempts.
3. **The export was downloaded and read twice** (once by the file download, once through the signed-in session); the counts matched. Only the collection names, counts and booking numbers are stored as evidence, not the contents.
4. **Observation, not a defect of this change:** the template table lists templates the app expects but the UAT account does not have (`incident_summary`, `order_status_update`, `payment_confirmation`, `bank_transfer_details`, `reward_earned`, `reward_expiring_soon`, `welcome_new_user`, `welcome_back` show NOT_ON_ACCOUNT). The daily incident summary uses `incident_summary`, so its WhatsApp message cannot send on UAT.
5. **Token expiry is unknown on UAT** because `WHATSAPP_APP_ID` is not set there; this is the operator action recorded in the plan (D5).

## Defect log

| Defect | Step | Severity (blocker / major / minor) | Description    | Reference |
| ------ | ---- | ---------------------------------- | -------------- | --------- |
| None   |      |                                    | No step failed |           |

## Summary

| Passed | Failed | Blocked | Total steps |
| ------ | ------ | ------- | ----------- |
| 7      | 0      | 2       | 9           |

**AC coverage**

| AC                 | Steps   | Result                                                          |
| ------------------ | ------- | --------------------------------------------------------------- |
| AC1                | 7, 8, 9 | Export passed (step 7); deletion steps blocked (see Deviations) |
| AC3                | 1, 2, 3 | All passed                                                      |
| AC5                | 4, 5, 6 | All passed                                                      |
| AC2, AC4, AC6, AC7 | none    | Not testable by a human; see the procedure                      |

**Recommendation (agent):** [ ] Approve &nbsp; [x] Approve with noted defects &nbsp; [ ] Reject
(no step failed; steps 8 and 9 are blocked and covered by automated tests; the reviewer decides whether to require a manual re-run of them)

**Reviewer decision** (agent-executed runs): [ ] The agent's results are accepted &nbsp; [ ] A manual re-run is required (the release waits; the re-run gets its own record with `execution_mode: manual`)

## Sign-off

| Role                                                        | Name                            | Date       |
| ----------------------------------------------------------- | ------------------------------- | ---------- |
| Tester (manual run) or agent executor                       | Claude Code (Claude Sonnet 5.5) | 2026-11-30 |
| Reviewer (agent-executed run; write "n/a" for a manual run) |                                 |            |
| Operator                                                    |                                 |            |
