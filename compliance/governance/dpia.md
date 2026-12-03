---
title: 'Data Protection Impact Assessment (DPIA)'
processing_activity: 'WhatsApp-only customer identity, bookings and messaging (WhatsApp programme, REQ-131)'
controller: 'REPLACE — legal name of the controller'
last_reviewed_at: 'REPLACE — YYYY-MM-DD'
review_cadence_days: 365
risk_level: 'medium'
---

> ⚠️ **DRAFT FOR OPERATOR REVIEW (REQ-131, #976).** Drafted from the application's data map
> (`compliance/plans/REQ-131/implementation-plan.md` §6, ADR-016) and the risk register entries R-85 to R-91.
> The controller, the DPO opinion, the "Acceptable?" decisions, the sign-off table, the review date and the
> review log are the operator's to complete. The likelihood and severity figures are the agent's draft
> assessment, not a decision. Upload through the portal Upload form (type `dpia`).

# Data Protection Impact Assessment

**Framework coverage:** `GDPR.Art-35` (Data protection impact assessment)

**Evidence type:** `dpia` · **Cadence:** refresh every 365 days, or whenever the processing materially changes.

> A DPIA is **mandatory** for processing likely to result in high risk to data subjects: large-scale special-category data, systematic monitoring, automated decision-making with legal effect, etc. See Art. 35(3) and your supervisory authority's "blacklist" guidance.
>
> **Screening result (draft):** none of the Art. 35(3) triggers applies on the facts below (no special-category data collected, no large-scale monitoring, no automated decision with legal effect). This assessment is made as good practice because the WhatsApp programme moved customer identity to a phone number and added bookings and message records. The operator confirms the screening.

## 1. Description of the processing

- **Activity name:** WhatsApp-only customer identity, bookings and messaging.
- **Nature, scope, context, purposes:** Customers of a single bar and restaurant sign in with a one-time PIN sent to their phone number on WhatsApp (no email address or password is required). The phone number is therefore the customer's identity. Through that identity the bar processes orders and payments, tabs, loyalty points and rewards, table and event bookings (name, phone, event details and free-text requests), support tickets and replies, refunds, a log of each WhatsApp message sent (template name, variables, delivery status) and the text of messages customers send back. Staff members verify a separate alert number to receive operational alerts. Scale: one venue; customers are local patrons and online ordering customers. The purposes are to serve orders and bookings, answer customers, keep the service secure and meet accounting duties.
- **Data flow diagram or reference:** Browser or WhatsApp to the web application to MongoDB; messages to and from Meta (WhatsApp Cloud API) by signed webhook; card payments handled by Paystack; see `docs/ADR/ADR-008`, `ADR-011`, `ADR-014`, `ADR-015`, `ADR-016` and the data map in the REQ-131 plan §6.
- **Cross-reference to ROPA:** `compliance/governance/ropa.md` activities 1 to 7.

## 2. Necessity and proportionality

- **Lawful basis (Art. 6):** Contract for orders, bookings and support (steps at the customer's request); legal obligation for accounting records and for answering access and erasure requests; legitimate interest for security and service messages; consent for marketing-category messages (the existing consent preferences gate those sends).
- **Special-category basis (Art. 9), if applicable:** Not applicable: no special-category data is collected. Free-text fields (booking requests, support text, inbound messages) could contain such detail if a customer chooses to write it; the 12-month content clearing and the role-gated access limit the exposure.
- **Less-intrusive alternatives considered:** Email and password accounts were replaced by the WhatsApp PIN because customers already use WhatsApp and it removes stored passwords. A fixed retention period for bookings and tickets was considered and is left to the operator (not automated today).
- **Data minimisation:** No email is required; the PIN is stored only as a keyed hash; the messaging-health page shows counts and template names, never message text; card numbers never reach the application; a guest order keeps only what delivery needs.
- **Retention justification:** Message and notification content is needed only to run the conversation and investigate delivery problems, so it is cleared after 12 months while counts and statuses stay for service monitoring; financial records are kept for accounting with the person removed when deletion is approved; unverified sign-up accounts are deleted after 24 hours. REPLACE — operator to confirm the accounting retention period and whether bookings and tickets also need a fixed period.
- **Data subject rights — how exercised:** Access and portability: the signed-in customer downloads their data from their profile (all collections above, including bookings, refunds and messages matched by their verified phone). Erasure: a deletion request is approved by a super-admin, which removes messages, tickets, bookings, logs, rewards and points and anonymises orders, payments, tabs and refunds (ADR-016). Rectification: the customer edits their profile; staff correct records on request. Objection to marketing: the stored message preferences and a reply of "stop".

## 3. Risks to rights and freedoms

Likelihood and severity use 1 (low) to 3 (high); inherent risk is the product. The figures are the agent's draft and match the risk register entries named.

| #   | Risk                                                                                                                 | Likelihood (1–3) | Severity (1–3) | Inherent risk | Existing controls                                                                                                                                                                                                               | Residual risk | Acceptable? |
| --- | -------------------------------------------------------------------------------------------------------------------- | ---------------- | -------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------- |
| 1   | A sign-in PIN is sent to a number the customer does not control, or a number is recycled, giving someone else access | 2                | 2              | 4             | PIN is short-lived and attempt-limited, stored as a keyed hash; the account holds no card data; sessions are signed; no email recovery path to abuse                                                                            | 2 (low)       | REPLACE Y/N |
| 2   | One customer reads another customer's booking, order or messages (R-86)                                              | 1                | 3              | 3             | Phone taken from the verified session, owner-only reads, role-gated dashboard and actions, audit log                                                                                                                            | 1 (low)       | REPLACE Y/N |
| 3   | Deletion leaves personal data behind, or export or deletion reaches another customer's data (R-88)                   | 2                | 3              | 6             | One shared customer-data scope for export and deletion, verified-phone matching only (every stored form of that number), free text cleared from kept records, user record deleted last, cross-user negative tests, audit counts | 3 (low)       | REPLACE Y/N |
| 4   | Message content is kept longer than needed, or the retention job removes the wrong rows or never runs (R-89)         | 2                | 2              | 4             | Daily 12-month content clearing that keeps rows, idempotent and batched, off until the operator enables it, last-run status on the health page                                                                                  | 2 (low)       | REPLACE Y/N |
| 5   | Free-text fields hold sensitive details a customer volunteers (health, religion, children)                           | 2                | 2              | 4             | Staff access by role, no use of the text for profiling or marketing, content cleared after 12 months, deletion on request                                                                                                       | 2 (low)       | REPLACE Y/N |
| 6   | Admin views or alerts expose message text, a phone number or the Meta token (R-91)                                   | 1                | 2              | 2             | Health page and alerts show counts and names only; secrets only in environment variables and never logged; admin-only with negative tests                                                                                       | 1 (low)       | REPLACE Y/N |
| 7   | Meta (processor) or a transfer outside the UK/EEA exposes message data                                               | 1                | 2              | 2             | Only the minimum needed for each message is sent; signed webhooks; Meta's data-processing terms apply                                                                                                                           | 1 (low)       | REPLACE Y/N |
| 8   | A staff alert number is added without the staff member's control, or alerts leak order details                       | 1                | 1              | 1             | Alert number verified by a WhatsApp PIN, consent recorded, alert text carries a label and reference only                                                                                                                        | 1 (low)       | REPLACE Y/N |

## 4. Measures to address the risks

- **Technical measures:** PIN stored only as a keyed hash with request and attempt limits; signed sessions; signed webhooks with the app secret; role-based access with an audit log of staff actions; owner-scoped reads; one shared customer-data scope for export and deletion; anonymisation of money records on deletion; 12-month content clearing; counts-only admin views; secrets only in environment variables.
- **Organisational measures:** Deletion approved by a super-admin only; the WhatsApp runbook (`docs/operations/RUNBOOK-WHATSAPP.md`) covers token rotation, template rejection and outages; the risk register entries R-85 to R-91 are owned by the operator and reviewed monthly; REPLACE — staff data-protection training and any contract terms with Meta and Paystack the operator relies on.
- **Residual high risk?** No residual high risk is identified in the draft table (the highest residual figure is 3 of 9). REPLACE — operator to confirm; if any row is judged high, the supervisory authority must be consulted before processing continues (Art. 36).

## 5. Consultation

- **DPO opinion:** REPLACE — name, date, conclusion
- **Data subjects / representatives consulted:** REPLACE — describe or document why not
- **Supervisory authority prior consultation:** REPLACE — required only when residual high risk remains

## 6. Sign-off

| Role           | Name    | Date    | Decision                                    |
| -------------- | ------- | ------- | ------------------------------------------- |
| Controller     | REPLACE | REPLACE | REPLACE — approved / rejected / conditional |
| DPO            | REPLACE | REPLACE | REPLACE                                     |
| Technical lead | REPLACE | REPLACE | REPLACE                                     |

## Sources

- [EDPB DPIA guidelines (WP248 rev.01)](https://edpb.europa.eu/our-work-tools/our-documents/guidelines/)
- [ICO DPIA template](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/accountability-and-governance/data-protection-impact-assessments-dpias/)
- [CNIL PIA software](https://www.cnil.fr/en/open-source-pia-software-helps-carry-out-data-protection-impact-assessment)

## Review log

| Date                 | Reviewer | Changes                                     |
| -------------------- | -------- | ------------------------------------------- |
| REPLACE — YYYY-MM-DD | REPLACE  | Initial DPIA authored from starter template |
