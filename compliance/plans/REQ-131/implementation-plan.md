---
title: 'Implementation plan — REQ-131'
requirement_id: 'REQ-131'
risk_class: 'HIGH'
change_type: 'feature'
authored_by: 'sdlc-implementer (Claude Sonnet 5.5)'
authored_at: '2026-11-30'
---

# Implementation plan — REQ-131

Issue: [#976](https://github.com/metasession-dev/wawagardenbar-app/issues/976) — WA-14 WhatsApp compliance, retention and messaging health, tracker #953. The close-out of the WhatsApp programme. Single REQ (not bundled); [#990](https://github.com/metasession-dev/wawagardenbar-app/issues/990) (daily report, unrelated area) is a separate unit that starts after this one merges.

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (§1, §9), ISO 27001 A.8.25 (§5), GDPR Art. 25 (§6), EU AI Act Art. 11 (§7).

## 1. Goal + acceptance criteria

- **Goal:** Data export and deletion cover everything the WhatsApp programme now stores; old message content is purged on a schedule; admins can see how WhatsApp sending is going and are alerted to a failing token, failing sends or a rejected template; WhatsApp is an admin notification channel; operators have a runbook; RoPA and DPIA describe the WhatsApp-only identity and booking data.

### What the code does today (verified)

- **Export:** `GET /api/user/export` (REQ-065) returns the signed-in user's profile, orders, points, tabs, rewards, support tickets, notification log, incoming messages and Instagram credits, keyed on `session.userId`. It does **not** include bookings or refunds, and it keys incoming messages on `userId` only (a message from the customer's phone with no `userId` is missed).
- **Deletion:** `approveDeletionRequestAction` (`app/dashboard/settings/data-requests/actions.ts`, super-admin) calls `User.findByIdAndDelete` and nothing else. Orders, tabs, points, tickets, bookings, refunds, notification logs, incoming messages and a staff member's verified alert number (`User.alertPhone`) are left behind, still pointing at a user that no longer exists. Order guest fields (`guestName`, `guestPhone`, `guestEmail`) are never cleared.
- **Retention:** none. `IncomingMessage.body` and `NotificationLog` (including `templateParams`) are kept forever. The in-process scheduler (`lib/scheduled-jobs.ts`, single instance, jobs must be idempotent) already runs daily and per-minute jobs, including the daily admin incident digest (REQ-088).
- **Messaging health:** `NotificationLog` has status (`queued`, `sent`, `delivered`, `read`, `failed`) and `templateKey` with indexes on `attemptedAt`; delivery statuses reach it through the WhatsApp webhook (`WhatsAppService.handleWebhook`). There is no page, no template-status handling (the webhook ignores `message_template_status_update`), no Meta template-list call and no token check. `IncidentEventService.recordIncident` and `StaffNotificationService.raise` exist (staff alert types today: order, support, booking, event, refund). The `staff_alert` template exists.
- **Admin channel:** the notification settings form offers email and SMS only; the WhatsApp switches (REQ-125) are a separate per-notification catalogue; the daily incident digest already goes through `NotificationService.send` with a WhatsApp parameter.
- **Docs:** `compliance/governance/ropa.md` and `dpia.md` are starter templates with `REPLACE` markers; there is no WhatsApp runbook under `docs/operations/`.

### Decisions for approval

| #   | Decision                                                                                                                                                                                                        | Recommendation                                                                                                                                                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Deletion rule per collection.** Customer content is removed; records that carry money or are needed for accounting are anonymised, not removed.                                                               | Delete: `IncomingMessage`, `NotificationLog`, `SupportTicket`, `Booking`, `Reward`, `PointsTransaction`, and the user's own alert number. Anonymise (clear user reference and guest name, phone, email): `Order`, `Payment`, `Tab`, `Refund`. The user record itself is deleted last. |
| D2  | **Match by phone as well as by user id.** Inbound messages and tickets can exist without a `userId` (a customer who texted before signing up).                                                                  | Yes: select by `userId` or by the user's verified phone, one shared helper used by both export and deletion so they cannot drift.                                                                                                                                                     |
| D3  | **Retention keeps counts.** The issue says purge content older than 12 months and keep counts and metadata.                                                                                                     | A daily job clears `IncomingMessage.body` and `NotificationLog.templateParams` older than 12 months and stamps `contentPurgedAt`; rows, statuses and template keys stay, so the health page history survives.                                                                         |
| D4  | **Template status source.** Current template status per environment is read from the Meta Graph API using the configured account (`WHATSAPP_BUSINESS_ACCOUNT_ID`); each environment shows its own account only. | Yes; cached for a few minutes; a Meta error shows "unavailable", never a stale green.                                                                                                                                                                                                 |
| D5  | **Token expiry check.** Meta's `debug_token` needs an app access token (app id and secret). `WHATSAPP_APP_SECRET` exists; `WHATSAPP_APP_ID` does not.                                                           | Add an optional `WHATSAPP_APP_ID`. With it: warn at 7 days to expiry or when invalid. Without it: only validity is checked (a cheap authenticated read) and the page says expiry is unknown. **Operator action:** set the variable on UAT and production.                             |
| D6  | **Failure-rate alert.** More than 10% failed over one hour.                                                                                                                                                     | Only when at least 10 sends were attempted in that hour (avoids 1 of 2); one alert per breach window, not one per minute.                                                                                                                                                             |
| D7  | **Alert routing.** Incident plus a `staff_alert` to admins for token, failure-rate and template-status events.                                                                                                  | New staff alert type `messaging_health`, in-app and WhatsApp for `admin` and `super-admin`, de-duplicated per condition; reuses the `staff_alert` template (no new template).                                                                                                         |
| D8  | **WhatsApp admin channel (AC5).** Admins choose whether the daily incident summary and incident alerts are also sent to their verified WhatsApp alert number.                                                   | A setting in Notification settings (`adminWhatsapp`), off by default, honoured by the daily digest and the new alerts.                                                                                                                                                                |
| D9  | **RoPA and DPIA (AC7)** are authored with the `governance-doc-author` skill from the verified data map in this plan; the operator reviews and signs.                                                            | Yes. The agent drafts; the operator owns the wording and the sign-off.                                                                                                                                                                                                                |
| D10 | **Production dependency.** Nothing here needs a new Meta template, but the live alerts and the template-status webhook field need the production app subscribed to `message_template_status_update`.            | Operator action on the Meta app (UAT and production); recorded in the runbook.                                                                                                                                                                                                        |

### Acceptance criteria

| AC  | Description (Given / When / Then)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | SRS-ID                                | Verification          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------- |
| AC1 | **Given** a customer with messages, tickets, bookings, refunds and notification logs, **When** they export, **Then** all appear (matched by user id and verified phone, never another user's); **When** a deletion request is approved, **Then** messages, tickets, bookings, notification logs, rewards, points and any alert number are removed and orders, payments, tabs and refunds are kept with the user reference, guest contact details and free text (notes, review, table label, bank account name and number, refund reason) cleared; phone matching covers every stored form of the number, and a customer with a verified phone is told on WhatsApp before the account is erased. | REQ-PRIVACY-004, REQ-PRIVACY-005      | unit + e2e            |
| AC2 | **Given** message and notification content older than 12 months, **When** the retention job runs, **Then** body and template parameters are cleared, `contentPurgedAt` is set and rows, statuses, template keys and counts are kept; newer rows are untouched; a second run changes nothing.                                                                                                                                                                                                                                                                                                                                                                                                    | REQ-PRIVACY-006                       | unit + e2e            |
| AC3 | **Given** an admin, **When** they open `/dashboard/settings/messaging`, **Then** they see sent, delivered, read and failed by template for 7 and 30 days, template rejections, 24-hour-window misses, held messages awaiting template approval and the current Meta status of each template; other roles cannot open it.                                                                                                                                                                                                                                                                                                                                                                        | REQ-WA-021                            | unit + e2e            |
| AC4 | **Given** the token is within 7 days of expiry or invalid, or failed sends exceed 10% in an hour, or a `message_template_status_update` says REJECTED or PAUSED, **Then** one Incident and one admin `staff_alert` are raised per condition (de-duplicated), and the alert never blocks the webhook or the scheduler. (Built as the existing `system` alert type; see Plan deviation.)                                                                                                                                                                                                                                                                                                          | REQ-WA-022, REQ-DASH-003 (touched)    | unit + e2e            |
| AC5 | **Given** an admin, **When** they enable WhatsApp in Notification settings, **Then** the daily incident summary (at most once in 20 hours, also across restarts) and incident alerts also go to their verified alert number, admins being found by their roles or legacy role; when off, they do not.                                                                                                                                                                                                                                                                                                                                                                                           | REQ-SETTINGS-008                      | unit + e2e            |
| AC6 | **Given** an operator, **Then** `docs/operations/RUNBOOK-WHATSAPP.md` covers a rejected template, an expired or rotated token, a Meta outage, a dropped quality rating and submitting a template to both accounts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `@srs-deferred` (documentation)       | doc review            |
| AC7 | **Given** the governance documents, **Then** the RoPA and DPIA describe WhatsApp-only identity and booking data (data map, purposes, lawful basis, retention of 12 months for message content, recipients).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `@srs-deferred` (governance document) | doc review + sign-off |

### SRS items proposed/touched

| AC  | SRS item                   | Status  | Notes                                                      |
| --- | -------------------------- | ------- | ---------------------------------------------------------- |
| AC1 | REQ-PRIVACY-004 (new)      | written | export covers bookings, refunds and phone-matched messages |
| AC1 | REQ-PRIVACY-005 (new)      | written | deletion removes or anonymises per collection              |
| AC2 | REQ-PRIVACY-006 (new)      | written | 12-month content purge                                     |
| AC3 | REQ-WA-021 (new)           | written | messaging health page                                      |
| AC4 | REQ-WA-022 (new)           | written | token, failure-rate and template-status alerts             |
| AC4 | REQ-DASH-003 (existing)    | touched | new alert type                                             |
| AC5 | REQ-SETTINGS-008 (new)     | written | WhatsApp admin channel                                     |
| AC1 | REQ-PRIVACY-002 (existing) | updated | deletion is no longer user-record-only                     |

Stories → tests (Meta mocked, `ENABLE_WHATSAPP_NOTIFICATIONS=false`): `e2e/critical/data-export-whatsapp-data.spec.ts` (US-A4.12, A4.13), `e2e/critical/messaging-health.spec.ts` (US-B4.3), `e2e/critical/whatsapp-template-status.spec.ts` (US-B4.4); retention, token and failure-rate logic are unit-tested (`__tests__/`), with a retention e2e that seeds old rows.

## 2. Scope

- **In scope:** a shared `lib/customer-data-scope.ts` (collections, matching by user id and verified phone) used by `app/api/user/export/route.ts` (add bookings, refunds, phone-matched messages and tickets) and by deletion (`services/data-deletion-service.ts`, called from `approveDeletionRequestAction`); `contentPurgedAt` on `IncomingMessage` and `NotificationLog` and a daily retention job in `lib/scheduled-jobs.ts`; `services/messaging-health-service.ts` (aggregates from `NotificationLog`, Meta template list and token check through new `WhatsAppService` methods); `app/dashboard/settings/messaging/*` (admin only) and a link from Settings; `message_template_status_update` handling in `WhatsAppService.handleWebhook`; a persisted template-status record; token and failure-rate checks run by the scheduler; staff alert type `messaging_health` (`lib/staff-alerts/staff-alert-rules.ts`) and two new `IncidentEvent` kinds; the `adminWhatsapp` setting in `notification-settings-form.tsx` and `system-settings-service.ts`, honoured by `runDailyIncidentSummaryJob`; `docs/operations/RUNBOOK-WHATSAPP.md`; RoPA and DPIA updates; `.env.example` (`WHATSAPP_APP_ID`).
- **Out of scope:** marketing broadcasts and rewards messaging (later programme); any new WhatsApp template; automatic deletion on request (deletion stays super-admin approved); purging financial records; changing the sign-in flow.

### Surface inventory

| Surface                                           | Process      | Role gate                                |
| ------------------------------------------------- | ------------ | ---------------------------------------- |
| `GET /api/user/export`                            | A (customer) | signed-in owner, rate-limited (existing) |
| Data-request approval action (deletion)           | B (staff)    | super-admin (existing)                   |
| Retention job, token and failure-rate checks      | server       | scheduler only, idempotent               |
| `/dashboard/settings/messaging`                   | B (staff)    | admin, super-admin                       |
| WhatsApp webhook `message_template_status_update` | server       | signed webhook (existing HMAC check)     |
| Notification settings (WhatsApp admin channel)    | B (staff)    | admin, super-admin (as today)            |

## 3. Architecture decisions

- **ADR-016 — Customer data deletion, anonymisation and retention** — Proposed by `adr-author`. Draft at `docs/ADR/ADR-016-customer-data-deletion-anonymisation-and-retention.md`. Signals: risk class HIGH (operator confirms), a pattern change across more than three files (export, deletion, retention, scheduler), a new field on two collections. The operator edits the draft and flips the status to _Accepted_ with the plan approval.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2: `e2e/critical/data-export-whatsapp-data.spec.ts`, `e2e/critical/messaging-health.spec.ts`, `e2e/critical/whatsapp-template-status.spec.ts` (webhook posted with `e2e/helpers/whatsapp-webhook.ts`). Seed data comes from `e2e-test-data`. UI regression sweep over `e2e/` for the Settings page changes. A negative test for each role gate (non-admin cannot open the health page) and for cross-user export.

## 5. Threat model + security considerations

| STRIDE                 | Threat                                                                                     | Mitigation                                                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spoofing               | A forged `message_template_status_update` webhook raises false alerts or hides a rejection | Existing HMAC signature check on the webhook; unsigned requests rejected before parsing                                                               |
| Tampering              | Phone-based matching deletes or exports another customer's data                            | Match only on the user's own verified phone and id from the session or the approved request; one shared helper; cross-user negative tests             |
| Repudiation            | A deletion or purge cannot be shown later                                                  | Audit log entry per deletion (counts per collection, actor, request id); retention job logs counts; no personal data in the log                       |
| Information disclosure | The health page or export leaks message content, PINs or another user's data               | Health page shows counts and template names only, never bodies; export strips secrets as today; admin-only gate and action checks                     |
| Denial of service      | Alert storms; a purge scanning huge collections; Meta API slow                             | De-duplicated alerts with a minimum volume; purge in batches on an indexed date field; Meta calls cached with a timeout, failure shown as unavailable |
| Elevation              | A non-admin reaches the page or approves a deletion                                        | `requireRole` in layout and action; negative tests                                                                                                    |
| Data loss              | Deletion or purge removes records that must be kept (accounting) or too much               | Financial records are anonymised, not deleted; purge clears content only and is idempotent; dry-run counts in tests; rollback below                   |

Secrets: the Meta access token and app secret stay in environment variables, never logged or shown; the health page shows only "valid", "expires in N days" or "unknown".

### Risk register entries

Entries in `compliance/risk-register.md` (the project register uses `R-NNN` ids). The operator signs off each residual rating at the Phase 3 sign-off exchange; the ratings below are drafts.

- **R-88 — Deletion or export is incomplete or over-broad** — OPEN, residual low × high. Shared customer-data scope (ADR-016), verified-phone matching only, anonymise not delete for financial records, idempotent and audit-logged.
- **R-89 — The retention job purges the wrong rows, or silently stops running** — OPEN, residual low × medium. Content-only clear, idempotent and batched, boundary tests, off by default behind `ENABLE_RETENTION_PURGE`, run counts logged.
- **R-90 — A failing token or rejected template goes unnoticed, or alerts are ignored as noise** — OPEN, residual medium × medium. Three alert conditions with de-duplication and a minimum volume, health page, runbook; token expiry needs `WHATSAPP_APP_ID`.
- **R-91 — The health page or alerts expose message content or secrets** — OPEN, residual low × medium. Counts and names only, secrets never logged, admin-only, signed webhook.

## 6. Data protection (GDPR Art. 25)

This REQ is itself a data-protection change. Purposes: honour access and erasure requests for the WhatsApp programme's data; limit retention of message content to 12 months; keep financial records for accounting with the person removed. Lawful basis for the retained anonymised financial records: legal obligation (accounting). Message content is processed on the basis of the customer's transactional-message consent and legitimate interest in service delivery; retention 12 months, then content is cleared and metadata (status, template key, time) kept. Admins see counts, not content. The RoPA and DPIA updates (AC7) record the data map, recipients (Meta as processor) and transfers.

## 7. AI / model considerations (EU AI Act Art. 11)

No AI in scope. AI assistance in authoring is disclosed in `ai-use-note.md`.

## 8. Rollback plan

Revert the PR. New fields (`contentPurgedAt`), the template-status record and the setting are additive and ignored by older code. **A purge or a deletion that already ran cannot be undone** (content cleared, users deleted), which is why the retention job ships behind an environment switch (`ENABLE_RETENTION_PURGE`, default off until the operator turns it on after UAT) and deletion stays a per-request super-admin action. Messages and incidents already raised stay.

## 9. Verification

`npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, the three new critical specs, the UI regression sweep; UAT on `https://wawagardenbar-uat.ostendo.io` (agent-executed per `uat.mode: auto`) including an export, a deletion of a test customer, a retention run against seeded old rows, the health page and a signed template-status webhook. Production: smoke after release, then the operator enables the purge and subscribes the template-status field.

## 10. Sign-off

Plan authored 2026-11-30. HIGH risk: operator approval of this plan is required before code is written (decisions D1 to D10).

## Plan deviation (Phase 2, 2026-11-30)

Implementation deviations only; the acceptance criteria are unchanged.

- **Alert type.** The plan proposed a new staff alert type `messaging_health`. The existing `system` type already targets admin and super-admin and links to `/dashboard/incidents`, so the alerts reuse it and no new type, label or rule was added. SRS REQ-WA-022 and REQ-DASH-003 say `system` accordingly.
- **Who changes Admin WhatsApp.** The notification settings action is super-admin only today (`requireSuperAdmin`). The switch follows it; the plan and SRS said admin and super-admin. REQ-SETTINGS-008 now says super-admin.
- **Who opens the health page.** The page needs the admin or super-admin role and, because it sits under Settings, the `settingsAndConfiguration` permission, which a new admin does not have by default. REQ-WA-021 notes this. Tested for both.
- **Check interval.** The token and failure-rate checks run every 10 minutes (the plan said 15) so the existing scheduler test that forbids a 15-minute interval when the inventory job is off still holds. The existing scheduler tests were updated for the two new jobs (retention daily, messaging health 10 minutes).
- **Export identity.** The export route keeps passing the session user id as a string (Mongoose casts it); the shared scope takes a converter so the deletion service can pass real ObjectIds.
- **Delivery street.** Deletion also blanks a delivery order's street and clears its second address line and delivery instructions (the plan named user reference and guest name, phone and email). City, state and country stay.
- **Tests.** The unit test files are listed in `compliance/evidence/REQ-131/test-plan.md`. `__tests__/lib/staff-alert-rules.test.ts` was not needed (no rule change); `__tests__/api/user-export.test.ts` (REQ-065) was updated for the two new collections. The retention e2e runs the service through a child `tsx` process because the Playwright loader cannot import application code.

## Change-request iteration 1 (2026-12-01)

**Trigger:** the operator's review of the bundle before release found defects and gaps; the operator approved every fix on 2026-12-01 (option (b), amend scope, for items 7 and 8).

| #   | Kind                | Change                                                                                                                                                                                                                                                        |
| --- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Defect              | Phone matching for export and deletion uses every stored form of the verified phone (`+234…`, `234…` as Meta stores a sender, `0…` as staff type it) through `phoneLookupVariants`. Before, an exact `+234…` match missed messages, tickets and guest orders. |
| 2   | Gap                 | Deletion also clears order and item notes, the review, the table label, the payment bank account name and number and the refund reason.                                                                                                                       |
| 3   | Defect              | `checkToken` treats Meta's OAuth error 190 (HTTP 400) as an invalid token, so an expired token raises the alert without `WHATSAPP_APP_ID`.                                                                                                                    |
| 6   | Defect              | Admin lookups for the WhatsApp copy and the daily summary match `roles` or, for accounts with no roles list, the legacy `role` (`holdsAnyRoleFilter`).                                                                                                        |
| 7   | Scope (amended AC5) | The admin WhatsApp summary is sent at most once in 20 hours (an atomic slot in `messaginghealthstates`), so a restart does not resend it.                                                                                                                     |
| 8   | Scope (amended AC1) | A customer with a verified phone gets a WhatsApp confirmation (`support_reply`, approved) before the account is erased. Nothing is logged against the user, whose log is deleted next.                                                                        |
| 9   | Defect              | Refunds are unlinked from the customer's tickets, and their reasons cleared, BEFORE tickets are deleted and orders unlinked, so a retry after a partial failure still finds them.                                                                             |
| doc | Doc                 | The stale "every 15 minutes" comment in `messaging-health-service.ts` now says 10.                                                                                                                                                                            |

**ACs amended:** AC1 (stored phone forms, more fields cleared, WhatsApp confirmation) and AC5 (once a day, legacy role). SRS REQ-PRIVACY-004, REQ-PRIVACY-005, REQ-WA-022 and REQ-SETTINGS-008 updated.

**Tests:** `__tests__/lib/customer-data-scope.test.ts`, `__tests__/services/data-deletion-service.test.ts`, `__tests__/services/whatsapp-template-status.test.ts`, `__tests__/jobs/retention-and-health-jobs.test.ts`, `__tests__/lib/scheduled-jobs.incident-summary.test.ts`, new `__tests__/lib/roles-filter.test.ts`. Each new case fails on the code before this iteration.

**UAT impact:** steps 8 and 9 (deletion) and the WhatsApp confirmation need a re-run; step 14 (REQ-134) changes wording. The UAT customer must sign in again (one PIN).
