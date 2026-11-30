# Runbook: WhatsApp messaging

**Document ID:** RUNBOOK-WHATSAPP · **Requirement:** REQ-131 (WA-14, #976) · **Audience:** the operator and admins

This runbook says what to do when WhatsApp sending goes wrong, and how the
data-protection jobs behave. Start with the **Messaging health** page
(`/dashboard/settings/messaging`, admin and super-admin): it shows sends by
template for 7 and 30 days, messages held for template approval, free-form
replies that missed the 24-hour window, the Meta status of each template and
whether the access token is valid. It shows counts and template names only,
never message text.

## What raises an alert on its own

An Incident (`/dashboard/incidents`) and a **System alert** in the staff bell
(admin and super-admin) are raised once per problem for:

| Condition                                                          | Incident kind              |
| ------------------------------------------------------------------ | -------------------------- |
| Access token invalid, or expiring within 7 days (needs the app id) | `whatsapp_token_problem`   |
| More than 10% of at least 10 sends failed in the last hour         | `whatsapp_failure_rate`    |
| A template becomes **REJECTED** or **PAUSED** at Meta              | `whatsapp_template_status` |

The checks run every 10 minutes on the server; the template event arrives from
Meta's webhook at once. A repeat of the same problem does not alert again until
it has cleared. If **Settings → Notifications → Admin WhatsApp** is on, admins
with a verified alert number also get the alert on WhatsApp (the `staff_alert`
template); the daily incident summary goes the same way.

Messages that are **held** (the template is not approved for that environment
yet), **switched off** by an admin, or sent to a number **not on WhatsApp** are
not counted as failures, so they do not trigger the failure-rate alert.

## A template was rejected or paused

1. Open the alert or the health page, find the template and Meta's reason.
2. Find the template in **Meta Business Manager → WhatsApp Manager → Message
   templates** for the affected account (UAT and production are separate).
3. Fix it using the guidance in `docs/whatsapp-templates.md` ("Rejection
   recovery"): wrong category, vague wording, promotional wording in a UTILITY
   template, sample values that are not realistic. The source of truth is
   `docs/whatsapp-templates/<name>.json`; change it there and in the doc, then
   resubmit the same name.
4. Until it is APPROVED again, messages for that template are logged
   `held_template_pending` (the order, booking or refund itself still saves and
   staff see it). The health page lists them under **Held**.
5. When Meta approves it the status on the health page changes; no deploy is
   needed.

A **PAUSED** template is Meta limiting a template for poor customer feedback.
Do not resubmit it as is; review the wording and who it is sent to, then wait
for Meta to reinstate it or submit a corrected version.

## The access token expired, was rotated or is invalid

1. Create or rotate the system-user token in **Meta Business Settings → System
   users**, with the WhatsApp permissions the app already uses. A permanent
   system-user token does not expire.
2. Set `WHATSAPP_ACCESS_TOKEN` in the environment (Railway for production, the
   UAT service for UAT) and restart the service.
3. Confirm on the health page that the token reads **Valid**; the alert clears
   on the next 10-minute check.
4. To see the expiry date and be warned 7 days ahead, also set
   `WHATSAPP_APP_ID` (with the existing `WHATSAPP_APP_SECRET`). Without it the
   page can say only whether the token is valid, and shows "expiry unknown".

Never paste a token into a ticket, chat or this repository.

## Meta is down, or messages are failing for everyone

Signs: the failure-rate alert, many red counts on the health page, customers
saying they got no PIN or no confirmation.

- Orders, bookings and refunds still save; their WhatsApp messages fail and are
  logged, so staff must tell the customer another way (the order and booking
  lists show what is waiting).
- **Sign-in needs WhatsApp** (the PIN), so customers cannot sign in or check out
  until it is back. Check Meta's status page and the Business Manager for the
  account. If it will last, tell customers on the website and by phone that
  ordering by phone or at the bar still works.
- There is no in-app pause switch. The WhatsApp message switches (Settings →
  Notifications) can stop non-essential messages while you investigate; the
  sign-in PIN switch is locked on.
- Production logs: `railway logs --service wawagardenbar-app`. Meta error
  `131042` means a missing payment method on the sending account; `131026`
  means the number is not on WhatsApp (not counted as a failure).
- When Meta recovers, failed messages are not re-sent automatically; staff
  contact the customers who missed a confirmation.

## The phone number's quality rating dropped

1. Check **WhatsApp Manager → Phone numbers** for the rating (Green, Yellow,
   Red) and the messaging limit.
2. A drop usually follows customers blocking or reporting messages. Look at
   which template the health page shows with the most failures or the most
   recent change, and stop sending anything promotional or unexpected.
3. Keep to UTILITY messages the customer asked for. Do not appeal or add
   numbers until the rating recovers; Meta restores the limit over days.

## Submitting a template to both accounts

1. Write or change `docs/whatsapp-templates/<name>.json` and
   `docs/whatsapp-templates.md`; the contract test
   (`__tests__/lib/whatsapp-template-contract.test.ts`) must pass.
2. Submit the **same name and body** to **both** accounts: UAT (WGB DEV app, URL
   buttons use `https://wawagardenbar-uat.ostendo.io`) and production (WGB app,
   URL buttons use `https://app.wawagardenbar.com`, never the apex domain).
   UAT can be submitted with the WhatsApp tools; production is submitted by the
   operator in Business Manager.
3. Record each copy's status in the release evidence.
4. A feature that needs the template is switched on per environment only when
   that environment's copy is **APPROVED**; until then the message is held.

## Data export, deletion and retention

- **Export:** a signed-in customer downloads their data from their profile
  (`/api/user/export`): profile, orders, tabs, points, rewards, bookings,
  refunds, support tickets, notification logs and inbound messages (including
  messages sent from their verified number before they signed up).
- **Deletion:** a customer asks (`/data-deletion`); a **super-admin** approves
  in **Settings → Data Management**. Messages, tickets, bookings, logs, rewards
  and points are deleted; orders, payments, tabs and refunds are kept for
  accounting with the user reference and guest name, phone and email cleared
  (ADR-016). It cannot be undone. The audit log records counts only.
- **Retention:** message and notification **content** older than 12 months is
  cleared daily (rows, statuses, template names and counts stay). The job runs
  only where `ENABLE_RETENTION_PURGE=true`; it is off by default. Turn it on in
  an environment only after the operator has checked the UAT run. The health
  page shows whether it is on and what it last cleared.

## Settings that control this

| Variable                                 | Purpose                                                                    |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| `WHATSAPP_ACCESS_TOKEN`                  | Meta access token (secret)                                                 |
| `WHATSAPP_APP_ID`, `WHATSAPP_APP_SECRET` | Meta app; the id enables the token-expiry check, the secret signs webhooks |
| `WHATSAPP_BUSINESS_ACCOUNT_ID`           | The account whose template status the health page reads                    |
| `ENABLE_WHATSAPP_NOTIFICATIONS`          | Master switch for sending; the health checks run only when it is `true`    |
| `ENABLE_RETENTION_PURGE`                 | Turns on the 12-month content purge (default off)                          |

The Meta app must be subscribed to the `message_template_status_update`
webhook field on each account for the rejected-template alert to arrive.
