---
title: 'Records of Processing Activities (ROPA)'
controller: 'REPLACE — legal name of the controller'
controller_contact: 'REPLACE — DPO email or controller contact'
last_reviewed_at: 'REPLACE — YYYY-MM-DD'
review_cadence_days: 365
processing_activities: []
---

> ⚠️ **DRAFT FOR OPERATOR REVIEW (REQ-131, #976).** The processing activities below were drafted from the
> application's actual data map (`compliance/plans/REQ-131/implementation-plan.md` §6, ADR-016). The
> controller details, retention periods marked REPLACE, the review date and the review log are decisions or
> facts only the operator can supply. Edit, then upload through the portal Upload form (type `ropa`).

# Records of Processing Activities

**Framework coverage:** `GDPR.Art-30` (Records of processing activities)

**Evidence type:** `ropa` · **Cadence:** refresh every 365 days (portal flags as `expired` after)

## Controller

- **Legal name:** REPLACE
- **Address:** REPLACE
- **Contact / DPO:** REPLACE
- **Joint controllers / representatives:** REPLACE (or "none")

## Processing activities

Customers have no email-and-password account: they sign in with a one-time PIN sent to their phone number on
WhatsApp, so the phone number is their identity. All activities below involve customers unless stated.

### Activity 1: Customer sign-in by WhatsApp PIN

| Field                                              | Value                                                                                                                                                                                                                             |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Purpose(s) of processing**                       | Identify a customer and keep them signed in so they can order, track orders, book and see their history. Lawful basis: contract (steps at the customer's request) and legitimate interest (account security, PIN attempt limits). |
| **Categories of data subjects**                    | Customers                                                                                                                                                                                                                         |
| **Categories of personal data**                    | Phone number (verified), name, a keyed hash of the PIN with its expiry and attempt counts, the time the WhatsApp number was verified, session cookie                                                                              |
| **Special categories (Art. 9)**                    | None                                                                                                                                                                                                                              |
| **Recipients / categories of recipients**          | Meta Platforms (WhatsApp Cloud API) as processor, to deliver the PIN message; the bar's staff do not see PINs                                                                                                                     |
| **Third-country transfers**                        | Meta processes in line with its WhatsApp Business terms and data-transfer safeguards. REPLACE — confirm safeguard (SCCs / adequacy) against the current Meta terms                                                                |
| **Retention period**                               | Until the customer asks for deletion (see Activity 7). Accounts created by a PIN request that was never verified are deleted automatically after 24 hours                                                                         |
| **Technical and organisational security measures** | PIN stored only as a keyed hash, attempt and request limits, signed sessions, signed WhatsApp webhooks, role-gated dashboard (`Test_Policy.md`, ADR-008)                                                                          |

### Activity 2: Orders, payments, tabs, points and rewards

| Field                                              | Value                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Purpose(s) of processing**                       | Take, prepare, deliver and charge for orders; run tabs; award and redeem loyalty points and rewards; handle cancellations and refunds. Lawful basis: contract; legal obligation for the accounting records; consent for marketing-category messages (Activity 5).                                                                                                                                                                              |
| **Categories of data subjects**                    | Customers, including guest customers who order without an account                                                                                                                                                                                                                                                                                                                                                                              |
| **Categories of personal data**                    | Name, phone, delivery address and instructions, order contents and amounts, payment references (card details are held by Paystack, not by the bar), points balance and history, refund records                                                                                                                                                                                                                                                 |
| **Special categories (Art. 9)**                    | None                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Recipients / categories of recipients**          | Paystack (payment processor); staff by role (waiters, kitchen, csr, managers, admins)                                                                                                                                                                                                                                                                                                                                                          |
| **Third-country transfers**                        | Paystack per its terms. REPLACE — confirm safeguard                                                                                                                                                                                                                                                                                                                                                                                            |
| **Retention period**                               | Kept for accounting. REPLACE — the accounting retention period the operator applies. On an approved deletion the records are kept with the user reference, the guest name, phone and email, the delivery street and instructions, order and item notes, the review, the table label, the bank account name and number on payments and the refund reason removed (ADR-016); the customer is told on WhatsApp first when their phone is verified |
| **Technical and organisational security measures** | Role-based access, audit log of staff actions, payment confirmation checked against the amount, signed order-tracking links, refund ledger with idempotent processing (ADR-013, ADR-015)                                                                                                                                                                                                                                                       |

### Activity 3: Table and event bookings

| Field                                              | Value                                                                                                                                                                                        |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Purpose(s) of processing**                       | Receive and answer a customer's request to book a table or enquire about an event. Lawful basis: steps at the customer's request before a contract; legitimate interest for staff follow-up. |
| **Categories of data subjects**                    | Customers                                                                                                                                                                                    |
| **Categories of personal data**                    | Name, verified phone, date, time, number of guests, event purpose, free-text requests; staff-entered internal notes, replies and assignee                                                    |
| **Special categories (Art. 9)**                    | None collected; free-text requests could contain any detail a customer chooses to write (e.g. dietary needs)                                                                                 |
| **Recipients / categories of recipients**          | Staff in csr, manager, admin and super-admin roles; Meta (WhatsApp) for booking messages                                                                                                     |
| **Third-country transfers**                        | As Activity 1 (Meta)                                                                                                                                                                         |
| **Retention period**                               | Kept until the customer asks for deletion. REPLACE — whether bookings should also expire after a fixed period (not automated today)                                                          |
| **Technical and organisational security measures** | Phone taken from the verified session, owner-only reads for the customer, role-gated dashboard and actions, audit log of status changes, notes and replies (REQ-129, R-85 to R-87)           |

### Activity 4: Customer support tickets and replies

| Field                                              | Value                                                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Purpose(s) of processing**                       | Answer a customer's question or problem, including refund requests. Lawful basis: contract and legitimate interest (service quality). |
| **Categories of data subjects**                    | Customers                                                                                                                             |
| **Categories of personal data**                    | Phone, email if given, ticket subject and text, staff and customer replies, links to orders                                           |
| **Special categories (Art. 9)**                    | None collected                                                                                                                        |
| **Recipients / categories of recipients**          | Staff in the csr role and above; Meta (WhatsApp) for replies                                                                          |
| **Third-country transfers**                        | As Activity 1 (Meta)                                                                                                                  |
| **Retention period**                               | Kept until the customer asks for deletion, when the tickets are deleted. REPLACE — whether a fixed period should also apply           |
| **Technical and organisational security measures** | Role-gated dashboard, audit trail, WhatsApp 24-hour reply window respected (template used outside it)                                 |

### Activity 5: WhatsApp messages sent and received

| Field                                              | Value                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Purpose(s) of processing**                       | Send order, payment, booking, refund and sign-in messages; receive customers' replies; record each attempt and its delivery status. Lawful basis: contract and legitimate interest for service and security messages; consent for marketing-category messages, honoured through the stored preferences. |
| **Categories of data subjects**                    | Customers                                                                                                                                                                                                                                                                                               |
| **Categories of personal data**                    | Notification log (template name, variables sent, status, error code, time), inbound message text and the sender's phone, delivery and read statuses                                                                                                                                                     |
| **Special categories (Art. 9)**                    | None collected; inbound text is free text written by the customer                                                                                                                                                                                                                                       |
| **Recipients / categories of recipients**          | Meta Platforms (WhatsApp Cloud API) as processor; admins see only counts and template names on the messaging-health page, never message text                                                                                                                                                            |
| **Third-country transfers**                        | As Activity 1 (Meta)                                                                                                                                                                                                                                                                                    |
| **Retention period**                               | Message and notification content (inbound text and the variables sent) is cleared 12 months after the message by a daily job; the row, status, template name and time are kept so that counts and history remain (ADR-016). The job runs only where the operator has enabled it                         |
| **Technical and organisational security measures** | Signed webhooks, consent and send gates per message category, admin switches per message type, content cleared on schedule, health page shows counts only (ADR-014, R-89, R-91)                                                                                                                         |

### Activity 6: Staff alert numbers and alerts (staff, not customers)

| Field                                              | Value                                                                                                                                                                                                       |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Purpose(s) of processing**                       | Alert staff on shift to new orders, bookings, support messages and system problems by WhatsApp. Lawful basis: legitimate interest (running the service), with the staff member's consent to receive alerts. |
| **Categories of data subjects**                    | Staff (csr, kitchen, manager, admin, super-admin)                                                                                                                                                           |
| **Categories of personal data**                    | A verified alert phone number, consent time, on-shift flag, alert preferences                                                                                                                               |
| **Special categories (Art. 9)**                    | None                                                                                                                                                                                                        |
| **Recipients / categories of recipients**          | Meta (WhatsApp) to deliver alerts; no other recipients                                                                                                                                                      |
| **Third-country transfers**                        | As Activity 1 (Meta)                                                                                                                                                                                        |
| **Retention period**                               | While the staff member holds the role; removed with the user record                                                                                                                                         |
| **Technical and organisational security measures** | The number is verified by a WhatsApp PIN before it receives alerts; the number is excluded from customer routing; role-gated settings (ADR-011)                                                             |

### Activity 7: Data subject requests (export and deletion)

| Field                                              | Value                                                                                                                                                                                                                                                                               |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Purpose(s) of processing**                       | Let a customer download their data and ask for it to be erased. Lawful basis: legal obligation (Arts. 15 and 17).                                                                                                                                                                   |
| **Categories of data subjects**                    | Customers                                                                                                                                                                                                                                                                           |
| **Categories of personal data**                    | The export holds everything in Activities 1 to 5 for that customer; the request and its approval are recorded in the audit log                                                                                                                                                      |
| **Special categories (Art. 9)**                    | None                                                                                                                                                                                                                                                                                |
| **Recipients / categories of recipients**          | The customer (export, signed in, rate limited); super-admin (approves deletion)                                                                                                                                                                                                     |
| **Third-country transfers**                        | None                                                                                                                                                                                                                                                                                |
| **Retention period**                               | The audit entry for a deletion records counts per collection and no personal data                                                                                                                                                                                                   |
| **Technical and organisational security measures** | Export keyed to the signed-in user's id and verified phone only; deletion by super-admin approval, removes messages, tickets, bookings, logs, rewards and points and anonymises orders, payments, tabs and refunds, deleting the user record last (REQ-065, REQ-131, ADR-016, R-88) |

## Sources

- [ICO ROPA template (UK)](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/documentation/records-of-processing/)
- [EDPB Guidelines on Article 30](https://edpb.europa.eu/our-work-tools/our-documents/guidelines/)
- Your privacy policy + DPIA (`compliance/governance/dpia.md`) should describe the same activities.

## Review log

| Date                 | Reviewer | Changes                                     |
| -------------------- | -------- | ------------------------------------------- |
| REPLACE — YYYY-MM-DD | REPLACE  | Initial ROPA authored from starter template |
