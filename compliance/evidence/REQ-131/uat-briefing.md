# UAT Briefing — REQ-131: WhatsApp compliance, retention and messaging health (WA-14)

**Release:** REQ-131
**Risk:** HIGH
**Prepared:** 2026-11-30
**Build under test:** `1474fb1a7721e22f893ee1a5335ae6195f0fc4d3` (develop after PR #1124)

## 1. Background

Wawa Garden Bar customers sign in with a PIN sent on WhatsApp, and the bar keeps their messages, bookings, support tickets, refunds and notification records. This release makes the data-protection side complete. A customer can download everything held about them, including bookings, refunds and messages. When a super-admin approves a deletion request, the customer's messages, tickets, bookings and logs are removed and their orders are kept for accounting with the person removed. Admins get a Messaging health page showing how WhatsApp sending is going, and a new switch to also receive incident messages on WhatsApp.

## 2. What changed, and what did not

**Changed:**

- Settings has a "Messaging health" card (admin and super-admin) opening a page with sends by template for 7 and 30 days, messages held for template approval, free-form replies that missed the 24-hour window, the Meta status of each template and whether the access token is valid.
- Settings, Notifications has an "Admin WhatsApp" switch, off by default.
- The data export now includes bookings, refunds, and messages and tickets matched by the customer's verified phone.
- Approving a deletion request now removes the customer's messages, tickets, bookings, logs, rewards and points, and anonymises their orders, payments, tabs and refunds.
- REQ-134: checkout keeps the order type a customer has picked, the cookie banner no longer covers the Pay button on a phone, and the free-delivery message shows the threshold set in Settings (UAT's delivery fees and threshold are now set: 1,500 base, 500 reduced, 50,000 free-delivery threshold).
- REQ-135: Express Create Order now creates Pickup orders with the pickup time you enter (before, every Pickup order was refused), and the success and error messages on admin pages such as API Keys, Change Password and location settings now appear on screen (before, ten admin screens showed no message).
- REQ-136: a signed-in customer can no longer call staff-only public API routes such as settings writes (not visible on screen).
- REQ-137: the sign-in rate limit counts each real address separately and allows 30 requests a minute (before: 5, and a client could change the header it was counted by).
- REQ-138: an order rung up by staff no longer shows the staff member's name, email and phone as the customer; it shows the table label or Guest.
- REQ-133: a menu item that has no stored show or happy hour price (many older items, for example Fearless) can now be switched Unavailable and back, and its edit form saves; before, both did nothing and failed.
- REQ-132: completing an order that was partially refunded no longer rewrites its payment record as a cash payment (covered by automated tests; UAT cannot create such an order on demand).
- Behind the scenes (not visible in UAT): a daily job clears message content older than 12 months (off until the operator turns it on), and alerts are raised for a failing token, a high failure rate or a rejected template.

**Did not change (do not report as defects):**

- Ordering, payment, bookings, refunds and the support queue behave as before.
- The retention job is off in UAT; the alerts need real Meta events and are checked by automated tests, not by hand.
- The runbook and the draft RoPA and DPIA are documents for the operator, not screens.

## 3. Scope

| In scope                                                                                                     | Out of scope                                                                |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| The Messaging health page and its access rules, the Admin WhatsApp switch, the customer export, the deletion | Retention run, Meta-triggered alerts, the runbook, the RoPA and DPIA drafts |

**Known limits:** the deletion step permanently removes the UAT customer account used in it; it is recreated at the next PIN sign-in. On UAT the template list is read from the UAT WhatsApp account, so statuses reflect that account only.

## 4. Environment

| Item             | Value                                                              |
| ---------------- | ------------------------------------------------------------------ |
| URL              | https://wawagardenbar-uat.ostendo.io                               |
| Environment name | UAT                                                                |
| Browser / device | Chrome, desktop, plus one phone for WhatsApp                       |
| Data state       | UAT test menu and test accounts; the customer has earlier bookings |

## 5. Accounts and prerequisites

| Role        | Account                                                     | What it can do                                               | How credentials are delivered                |
| ----------- | ----------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------- |
| Customer    | A UAT customer phone number that receives WhatsApp messages | Sign in, download their data, request deletion               | Out of band, from the operator (PIN relayed) |
| Super-admin | A UAT super-admin account                                   | Open Messaging health, change the switch, approve a deletion | Out of band, from the operator               |
| csr         | A UAT staff account with only the csr role                  | Cannot open Messaging health                                 | Out of band, from the operator               |

**Prerequisites the operator completes first** (initial each in the execution record): the build under test is deployed to UAT; the accounts above exist; the customer account has at least one booking from earlier UAT.

## 6. Tester rules

- Follow `uat-test-procedure.md` step by step. Do not improvise unless a step says to.
- Record what actually happened, not what you expected. A step that does not behave exactly as written is a FAIL.
- Take the screenshot named in the step. Use the file name given.
- If a step marked "stop if fails" fails, stop and tell the operator.
- Do not change data outside the accounts listed above, and put the Admin WhatsApp switch back to off.
- The tester must not be the person who wrote the change (see the independence declaration in the execution record).

## 7. Entry and exit criteria

**Entry (all true before starting):** the build under test is deployed to the environment above; the operator preparation checklist in the execution record is initialled; the tester has the accounts above.

**Exit:** every step has a recorded result; every FAIL or BLOCKED has a defect entry; the recommendation and the signatures in the execution record are filled in.

## 8. Glossary

| Term             | Meaning                                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| Held message     | A WhatsApp message waiting because Meta has not approved its template for this environment                 |
| Window miss      | A free-form reply that failed because the customer had not written in the last 24 hours                    |
| Anonymised order | An order kept for accounting with the customer's name, phone, email, delivery street and user link removed |
| Admin WhatsApp   | A notification setting that also sends incident messages to admins' verified WhatsApp alert numbers        |
