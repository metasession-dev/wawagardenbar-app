---
execution_mode: agent_executed
executed_by: Claude Code (claude-sonnet-5-5)
tested_sha: c482855974de25a6c7f351d5bf4542959cfe596c
---

<!--
  UAT execution record for REQ-143. Satisfies ISO/IEC/IEEE 29119-3 test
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

# UAT Execution Record — REQ-143: Staff alert sound rings until acknowledged, and kitchen item processing (bundle with REQ-144)

## Header

| Item                       | Value                                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release                    | REQ-143 (core), bundled with REQ-144                                                                                                                                      |
| Execution mode             | agent_executed (uat.mode: auto), human review to follow                                                                                                                   |
| Build under test (git SHA) | c482855974de25a6c7f351d5bf4542959cfe596c (the `develop` image deployed to UAT after PR #1218; application code is that of PR #1217, fd94e1c1; PR #1218 is documents only) |
| Environment / URL          | UAT, https://wawagardenbar-uat.ostendo.io/                                                                                                                                |
| Executed by                | Claude Code, model claude-sonnet-5-5 (the agent)                                                                                                                          |
| Reviewed by                | Pending: the human reviewer on the portal                                                                                                                                 |
| Started                    | 2026-12-22 16:25 UTC                                                                                                                                                      |
| Finished                   | 2026-12-22 17:45 UTC                                                                                                                                                      |

**Independence declaration** (required when `approval.mode` is `dual_actor`). For a manual run the tester signs; for an agent-executed run the human reviewer signs:
I did not write, review or approve the change under test. Name: REPLACE &nbsp; Date: REPLACE

## Operator preparation (initial each before the run starts)

| Item                                                                                                                      | Done | Initials |
| ------------------------------------------------------------------------------------------------------------------------- | ---- | -------- |
| Migrations applied to the environment                                                                                     | [ ]  |          |
| Test accounts: set up by the agent (pre-run setup S1 to S8 in the procedure); listed under Actions taken by the agent     | [ ]  |          |
| Test data loaded                                                                                                          | [ ]  |          |
| The operator is available to relay the WhatsApp messages that arrive on the customer phone (sign-in PIN, status messages) | [ ]  |          |

## Actions taken by the agent (agent-executed runs only; write "None" or "n/a" otherwise)

Every action the agent performed beyond the procedure's steps (a login, creating a record the step needed, clearing a cookie), with the account used. Settings changes and data loads are operator actions: the agent does not perform them, it lists them as preconditions above.

| When | Action | Account |
| ---- | ------ | ------- |
|      |        |         |

## Results

Evidence files are stored under `compliance/evidence/REQ-143/uat/` and named in the procedure (`REQ-143-AC<n>-<slug>.png`). Where a screenshot is not practical, store the page text as a `.txt` file there and name it here.

| Step | Actual result | PASS / FAIL / BLOCKED | Evidence file | Defect |
| ---- | ------------- | --------------------- | ------------- | ------ |
| 1    |               |                       |               |        |
| 2    |               |                       |               |        |

## Deviations

Anything done differently from the procedure, and why. Write "None" if there were none.

- **D1: realtime stop and clear took 23 s to 55 s, not "a few seconds".** Steps 5, 17, 25, 29. Browser B (step 5) went quiet 23 s after the acknowledge in browser A; the second kitchen display (step 25) showed the item status after 28 s; the actor's own bell cleared 24 s (csr) and, in two earlier runs with the kitchen account, 24 s and 55 s (step 17), and 24 s and 54 s (step 29) after the press. A browser on UAT opened no websocket in the one run where this was watched (step 5), so on UAT these updates arrive through the 30 s poll and not a push. The behaviour is correct and every stop happened without any action in the other browser; only the speed differs from the procedure's wording. The reviewer should decide whether "within a few seconds" is a requirement or the wording of the procedure. The 55 s and 54 s readings are longer than one 30 s poll; they were the kitchen account runs affected by D5.
- **D2: the hidden tab (step 7) was not truly hidden.** The agent's browser is headless and kept `document.visibilityState` at "visible" with a second tab in front. The result shows the ring starting on a tab that is not the focused one, from the poll. Accepted limit 2 in the briefing (no real frozen or discarded tab). The browser-level behaviour is covered by e2e `staff-alert-ring.spec.ts`.
- **D3: steps 12 and 15 were run twice.** The first run checked for the "Alert sound settings saved" message without waiting for it, so it reported FAIL (an error in the agent's script). The value had saved; the time-out in step 14 only occurred because it had. The re-run waited for the message and passed. Both runs are in the actions table.
- **D4: step 18 (cancel from the Orders page).** A paid order has no Cancel button on its detail page ("Cannot Delete (Live Order)"), and an unpaid order raises no alert, so "one paid order alert ringing, open the order and cancel it" cannot be done as written. The cancel was done with the Orders page batch "Cancel Selected" on a paid order, and the alert cleared. The route the e2e spec uses (cancel dialog on an unpaid order) is not reachable from the UAT data. The reviewer should confirm the batch route is acceptable evidence for AC11 cancel.
- **D5: the UAT kitchen test account has no email address, which breaks audit logging on the Kitchen Display.** The first run of steps 17 and 20 to 29 used the kitchen account. Every item action beyond the first, and the order-level Start Preparing, showed a red toast ("Failed to update the items" or "Failed to update order status"). The UAT application log shows `Error updating order item kitchen status: ValidationError: AuditLog validation failed: userEmail: Path userEmail is required` (3 times) and the same for the order status (13 times). The change itself is saved before the audit entry is written, but the page does not refresh and its follow-up work is skipped. The csr and admin test accounts have emails and do not fail. Steps 17 and 20 to 29 were re-run with the csr account on the Kitchen Display (and the admin account on the Orders page in step 28) and all passed. The admin role cannot edit staff, so the agent could not give the kitchen account an email. See defect DEF-1.
- **D6: payment was confirmed by a signed webhook, not on the Paystack page.** The Paystack hosted checkout page sits behind a Cloudflare bot check ("Performing security verification") that the agent's browser cannot pass. For each order the agent found the matching pending test transaction through the Paystack test API and sent a signed `charge.success` event to the UAT webhook URL, the same path Paystack uses; the app answered 200 and marked the order paid. The checkout, the Paystack redirect and the webhook handler ran for real; the card entry did not. This is the method of the existing e2e helper `payViaPaystackWebhook`. WhatsApp confirmations arrived on the customer phone for each order.
- **D7: the Orders page in step 28 was used by the admin account, not csr** (script change made with D5). The page is the same for both roles.
- **D8: steps 8 and 9 used the kitchen account in a fresh browser context, not csr in a private window.** A new context has no earlier clicks, which is the point of the step.
- **D9: the pre-run setup was recorded, not changed.** S3, S4 and S6 were already at the required values. The operator preparation boxes in the table above are the operator's to initial and are left unticked.
- **Not done by design (accepted limit 8):** no staff alert number was set up (S7), so steps 30 to 32 cannot show a `staff_alert` message. Step 30 (baseline) and step 31 (one processed, one left) were performed; step 32 is BLOCKED.
- **No phone-side cross-check.** The operator relayed only the sign-in PINs and one pair of messages for order WG2612220001; the customer message count (steps 33 and 34) rests on the Messaging counts alone (accepted limit 4).

## Defect log

| Defect | Step | Severity (blocker / major / minor) | Description | Reference |
| ------ | ---- | ---------------------------------- | ----------- | --------- |
|        |      |                                    |             |           |

## Summary

| Passed | Failed | Blocked | Total steps |
| ------ | ------ | ------- | ----------- |
|        |        |         |             |

**AC coverage**

| AC  | Steps | Result |
| --- | ----- | ------ |
|     |       |        |

**Recommendation:** [ ] Approve &nbsp; [ ] Approve with noted defects &nbsp; [ ] Reject

**Reviewer decision** (agent-executed runs): [ ] The agent's results are accepted &nbsp; [ ] A manual re-run is required (the release waits; the re-run gets its own record with `execution_mode: manual`)

## Sign-off

| Role                                                        | Name | Date |
| ----------------------------------------------------------- | ---- | ---- |
| Tester (manual run) or agent executor                       |      |      |
| Reviewer (agent-executed run; write "n/a" for a manual run) |      |      |
| Operator                                                    |      |      |
