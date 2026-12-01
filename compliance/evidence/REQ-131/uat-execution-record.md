---
execution_mode: agent_executed
executed_by: Claude Code (Claude Sonnet 5.5), driving the sdlc-implementer skill
tested_sha: 1474fb1a7721e22f893ee1a5335ae6195f0fc4d3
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

| Item                       | Value                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Release                    | REQ-131                                                                                                                        |
| Execution mode             | agent-executed (human review pending)                                                                                          |
| Build under test (git SHA) | `1474fb1a7721e22f893ee1a5335ae6195f0fc4d3` (develop after PR #1124; deployed to UAT by the Deploy UAT run of 2026-12-01 09:31) |
| Environment / URL          | UAT, https://wawagardenbar-uat.ostendo.io                                                                                      |
| Executed by                | Claude Code (Claude Sonnet 5.5), driving the sdlc-implementer skill                                                            |
| Reviewed by                | REPLACE (the human reviewer)                                                                                                   |
| Started                    | 2026-12-01 about 11:40 UTC                                                                                                     |
| Finished                   | 2026-12-01 about 12:30 UTC                                                                                                     |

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

| When       | Action                                                                                                                                                                                                                                                      | Account                       |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| 2026-12-01 | Steps 1 to 6 re-run on this build: signed in, opened Messaging health, switched Admin WhatsApp on and saved, then off and saved (UAT left as found); opened the Messaging health address as csr                                                             | UAT super-admin, UAT csr      |
| 2026-12-01 | Steps 10 to 12: marked Fearless and Canned Maltina Unavailable and back Available; saved Fearless's edit form (this stores its Show and Happy hour prices, the step's intended effect). Read the two items in the UAT database (read only) before and after | UAT super-admin               |
| 2026-12-01 | Step 15: created a csr Express Pickup order, WG2612010001 (UAT Pickup Customer, pickup 5 Dec 18:30). It stays in the UAT order queue as Confirmed                                                                                                           | UAT csr                       |
| 2026-12-01 | Step 16: created the API key "UAT toast check" (Customer Service role), revoked it, then deleted it. No key is left                                                                                                                                         | UAT super-admin               |
| 2026-12-01 | Step 17: created a csr Pay Now order at table UAT-Table-9 (WG2612010002), then used an existing admin-rung order (WGB03633506, table "Sarah 12") as the precondition order; read the order and the staff accounts in the UAT database (read only)           | UAT csr, UAT super-admin      |
| 2026-12-01 | Requested one sign-in PIN to the UAT customer phone; the operator relayed it; steps 13, 14, 7 and 8 used that one session                                                                                                                                   | UAT customer                  |
| 2026-12-01 | Step 14: raised the cart to 34 of one item (subtotal 51,000) in the cart drawer to pass the free-delivery threshold; no order was placed                                                                                                                    | UAT customer                  |
| 2026-12-01 | Steps 8 and 9: submitted the deletion request, approved it (Delete Data, Delete Account), then looked at Bookings and read the database (read only) to confirm the account, its links and its bookings are gone                                             | UAT customer, UAT super-admin |

## Results

Evidence files are stored under `compliance/evidence/REQ-131/uat/` and named in the procedure (`REQ-131-AC<n>-<slug>.png`). Where a screenshot is not practical, store the page text as a `.txt` file there and name it here.

| Step | Actual result                                                                                                                                                                                                                                                                                                                        | PASS / FAIL / BLOCKED | Evidence file                                                              | Defect |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- | -------------------------------------------------------------------------- | ------ |
| 1    | Settings has a "View Messaging Health" card; it opened `/dashboard/settings/messaging` showing the access token, the 7-day and 30-day tables, held messages, window misses, template status and retention                                                                                                                            | PASS                  | REQ-131-AC3-messaging-health.png                                           |        |
| 2    | Templates are read from Meta for the UAT account (for example booking_received, booking_update, order_cancelled, refund_processed, order_status_update_v2, staff_alert and verification_pin are APPROVED). Token line: "Valid (expiry unknown: set WHATSAPP_APP_ID to see it)". No message text or token on the page                 | PASS                  | REQ-131-AC3-template-status.png                                            |        |
| 3    | The csr was sent to `/dashboard/forbidden`; the page did not render                                                                                                                                                                                                                                                                  | PASS                  | REQ-131-AC3-csr-refused.png                                                |        |
| 4    | The Admin WhatsApp switch was off                                                                                                                                                                                                                                                                                                    | PASS                  | REQ-131-AC5-switch-off.png                                                 |        |
| 5    | After switching on, saving and reloading, the switch was still on                                                                                                                                                                                                                                                                    | PASS                  | REQ-131-AC5-switch-on-saved.png                                            |        |
| 6    | After switching off, saving and reloading, the switch was off (UAT left as found)                                                                                                                                                                                                                                                    | PASS                  | REQ-131-AC5-switch-restored.png                                            |        |
| 7    | The signed-in customer's download held profile, orders (12), support tickets (3), notification log (48), incoming messages (12), bookings (5: BK-0001 to BK-0005) and refunds (4); user id matched the profile, every booking belonged to the customer, no PIN or session secret in the profile. Contents not stored (personal data) | PASS                  | REQ-131-AC1-export.txt                                                     |        |
| 8    | The deletion request was accepted ("Request Submitted"); the super-admin approved it with Delete Data then Delete Account; the row reads Processed. Read-only database check: the customer account no longer exists and no order is linked to it; orders were kept anonymised                                                        | PASS                  | REQ-131-AC1-deletion-processed.txt                                         |        |
| 9    | The Bookings page lists none of BK-0001 to BK-0005; the database holds none of them                                                                                                                                                                                                                                                  | PASS                  | REQ-131-AC1-bookings-removed.txt                                           |        |
| 10   | Fearless (no stored show or happy hour price, confirmed in the database) was switched Unavailable (row read Unavailable) and back to Available with no error; only the flag changed                                                                                                                                                  | PASS                  | REQ-133-AC1-fearless-switched.png                                          |        |
| 11   | Save Changes on Fearless showed "Menu item updated successfully"; the database now stores showPrice 1000 and happyHourPrice 1000, equal to the price                                                                                                                                                                                 | PASS                  | REQ-133-AC2-fearless-saved.png                                             |        |
| 12   | Canned Maltina switched Unavailable and back Available; showPrice and happyHourPrice stayed 1000                                                                                                                                                                                                                                     | PASS                  | REQ-133-AC3-maltina-switched.png                                           |        |
| 13   | On a 390 by 700 window with no earlier cookie choice, the Pay button's bottom edge was at 543 and the cookie banner's top at 559, so Pay is fully visible above it; after "Got it" the Pay bar sat 16 px from the bottom                                                                                                             | PASS                  | REQ-134-AC2-pay-above-banner.png, REQ-134-AC2-pay-at-bottom.png            |        |
| 14   | Delivery with a 1,500 cart: "Add ₦48,500 more for free delivery" (threshold 50,000 less 1,500). With a 51,000 cart: "Free Delivery!"                                                                                                                                                                                                 | PASS                  | REQ-134-AC3-free-delivery-below.png, REQ-134-AC3-free-delivery-message.png |        |
| 15   | The csr's Pickup order WG2612010001 was created (database: pickup, preferredPickupTime 2026-12-05 18:30). The Orders list card shows "Pickup • 6:30 PM". (The order's detail page does not show a pickup time; the procedure's wording was corrected)                                                                                | PASS                  | REQ-135-AC1-pickup-order.png, REQ-135-AC1-pickup-form.png                  |        |
| 16   | After Revoke Key the toast "API key revoked" appeared and the row read Revoked; after Delete Key the toast "API key deleted" appeared and the key was gone                                                                                                                                                                           | PASS                  | REQ-135-AC3-api-key-toasts.png, REQ-135-AC3-api-key-revoked.png            |        |
| 17   | Order WGB03633506 (rung up by an admin, table "Sarah 12", linked to the admin's account) shows Customer Information with Name "Sarah 12", Email N/A, Phone N/A; none of the staff member's name, email, phone or username appears                                                                                                    | PASS                  | REQ-138-AC1-customer-information.png                                       |        |

## Deviations

1. **Step 17 precondition.** Express Dine-in on UAT requires selecting an existing open tab, which would change a real UAT tab. An existing order that staff rang up (WGB03633506, a dine-in order linked to an admin account) was used instead; it is the exact case the fix covers. A Pay Now order at a table (WG2612010002) was created first and shows the default guest name "Walk-in Customer", so it was not used as evidence.
2. **Step 15 wording.** The pickup time appears on the Orders list card, not on the order detail page. The procedure now says so.
3. **Steps 8 and 9 now ran.** The earlier block (an active order or open tab on the UAT customer) was gone. The deletion permanently removed the UAT customer; it is recreated at the next PIN sign-in.
4. **Extra orders left on UAT:** WG2612010001 (Pickup, Confirmed) and WG2612010002 (Pay Now, Confirmed). The operator may complete or cancel them.
5. **Observations, not defects of this change:**
   - Above the free-delivery threshold the page says "Free Delivery!" but the order shows a ₦500 delivery fee, because UAT's reduced delivery fee is 500 (`deliveryFeeReduced`). The operator decides whether the reduced fee should be 0 on production.
   - The order detail page badges a staff-rung order's customer as "Registered".
   - The template table lists templates the UAT account does not have (`incident_summary`, `order_status_update`, `payment_confirmation`, `bank_transfer_details`, `reward_earned`, `reward_expiring_soon`, `welcome_new_user`, `welcome_back` show NOT_ON_ACCOUNT).
   - Token expiry is unknown on UAT because `WHATSAPP_APP_ID` is not set (operator action D5).
6. **Sign-in PIN.** One PIN was used for the whole customer session.

## Defect log

| Defect | Step | Severity (blocker / major / minor) | Description    | Reference |
| ------ | ---- | ---------------------------------- | -------------- | --------- |
| None   |      |                                    | No step failed |           |

## Summary

| Passed | Failed | Blocked | Total steps |
| ------ | ------ | ------- | ----------- |
| 17     | 0      | 0       | 17          |

**AC coverage**

| AC                                                                                                | Steps      | Result                                     |
| ------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------ |
| AC1                                                                                               | 7, 8, 9    | All passed                                 |
| AC3                                                                                               | 1, 2, 3    | All passed                                 |
| AC5                                                                                               | 4, 5, 6    | All passed                                 |
| REQ-133 AC1 to AC3                                                                                | 10, 11, 12 | All passed                                 |
| REQ-134 AC2, AC3                                                                                  | 13, 14     | All passed                                 |
| REQ-135 AC1, AC3                                                                                  | 15, 16     | All passed                                 |
| REQ-138 AC1                                                                                       | 17         | Passed                                     |
| AC2, AC4, AC6, AC7, REQ-132, REQ-133 AC4, REQ-134 AC1, REQ-135 AC2, REQ-136, REQ-137, REQ-138 AC2 | none       | Not testable by a human; see the procedure |

**Recommendation (agent):** [x] Approve &nbsp; [ ] Approve with noted defects &nbsp; [ ] Reject
(all 17 steps passed; the observations above are not defects of this change)

**Reviewer decision** (agent-executed runs): [ ] The agent's results are accepted &nbsp; [ ] A manual re-run is required (the release waits; the re-run gets its own record with `execution_mode: manual`)

## Sign-off

| Role                                                        | Name                            | Date       |
| ----------------------------------------------------------- | ------------------------------- | ---------- |
| Tester (manual run) or agent executor                       | Claude Code (Claude Sonnet 5.5) | 2026-12-01 |
| Reviewer (agent-executed run; write "n/a" for a manual run) |                                 |            |
| Operator                                                    |                                 |            |
