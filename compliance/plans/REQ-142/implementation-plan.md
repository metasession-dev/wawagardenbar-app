---
title: 'Implementation plan — REQ-142'
requirement_id: 'REQ-142'
risk_class: 'HIGH'
change_type: 'fix'
authored_by: 'sdlc-implementer (agent) for operator'
authored_at: '2026-12-19'
---

# Implementation plan — REQ-142

Issue: #1176 · WhatsApp: remediate pending/rejected templates after production number re-registration (code parts only, plus one operator-requested addition: admin switches for the sign-in PIN, order cancelled and refund processed messages). Items 1, 2, 7, 8 and 9 of the issue are operational and stay open on #1176.

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (sections 1, 9), ISO 27001 A.8.25 (section 5), GDPR Art. 25 (section 6), EU AI Act Art. 11 (section 7).

## 1. Goal + acceptance criteria

- **Goal:** The repository's WhatsApp layer matches what Meta accepted after the production number re-registration, a Meta 133010 failure is named as such, and an admin can switch off the three messages that are locked on today.

| AC  | Description (Given/When/Then)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Technique                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| AC1 | **Given** an inbound WhatsApp interactive button reply, **When** its payload id is `chat_with_staff`, **Then** the inbound router treats it as a chat-with-staff request whatever the button's title text is (emoji or none), and a title without the payload id does not trigger it.                                                                                                                                                                                                                                                                                                                                                 | equivalence partitioning (id match / title only / neither) |
| AC2 | **Given** the order-status notifier, **When** it sends an order status message, **Then** it uses `order_status_update_v2` only: the v1 send at `lib/whatsapp.ts` is removed, the v1 JSON definition and its catalogue and category entries are retired, and no code path sends `order_status_update`.                                                                                                                                                                                                                                                                                                                                 | decision table (caller x template)                         |
| AC3 | **Given** Meta rejects a send with error 133010 (account not registered), **When** the sign-in PIN send fails, **Then** the send result carries a distinct error code, the sign-in action treats it as service-unavailable, and the recorded incident names the cause.                                                                                                                                                                                                                                                                                                                                                                | error guessing + boundary (133010 vs 131xxx vs unknown)    |
| AC4 | **Given** the template definitions in `docs/whatsapp-templates/*.json` and `docs/whatsapp-templates.md`, **When** the contract test runs, **Then** the emoji-free headers and button labels submitted to Meta for `bank_transfer_details`, `payment_confirmation` and `reward_expiring_soon` match the definitions, `welcome_new_user` and `welcome_back` carry no emoji in headers or button labels (they stay unsubmitted; submitting is an operator step on Meta), their `/book` link matches the shipped route, the docs no longer say they are held until `/book` ships (it shipped in REQ-129), and the contract test is green. | equivalence partitioning                                   |
| AC5 | **Given** an admin on the WhatsApp settings page, **When** they view the message switches, **Then** Sign-in PIN, Order cancelled and Refund processed each have a switch with purpose, why-it-matters and if-switched-off text like the other messages, and none is listed as locked.                                                                                                                                                                                                                                                                                                                                                 | state transition (locked -> switchable)                    |
| AC6 | **Given** the Sign-in PIN switch is off, **When** a customer requests a PIN, **Then** no PIN is sent, the customer sees that sign-in by WhatsApp is unavailable and to contact staff, and no outage incident is raised (it is a deliberate setting). Switching it off first shows a confirmation that repeats "customers cannot sign in".                                                                                                                                                                                                                                                                                             | state transition + decision table                          |
| AC7 | **Given** the Order cancelled or Refund processed switch is off, **When** a cancellation or refund message would be sent, **Then** it is suppressed and logged as `suppressed_admin_disabled` like any other switched-off message; with the switch on it is sent as before.                                                                                                                                                                                                                                                                                                                                                           | state transition                                           |
| AC8 | **Given** the master switch is off, **When** a PIN is requested and the Sign-in PIN switch is on, **Then** the PIN is still sent (the master switch never silently locks customers out); every other catalogued message is suppressed as today.                                                                                                                                                                                                                                                                                                                                                                                       | decision table (master x PIN switch)                       |

### SRS items proposed/touched

| AC            | SRS item                                                          | Status                | Notes                                                                                                                                                         |
| ------------- | ----------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC1           | REQ-WA-005 (existing; chat-with-staff routing also in REQ-WA-013) | match + minor drift   | Behaviour text says the `chat_with_staff` quick reply; code matches the emoji title. Fix is code, then one sentence in REQ-WA-005: routed by payload id.      |
| AC2           | REQ-WA-002 (existing)                                             | stale - update needed | Source line lists `order_status_update`; v1 is retired, v2 only.                                                                                              |
| AC3           | REQ-AUTHC-007 (existing), REQ-WA-022 (touched)                    | match + drift         | Add Meta 133010 (account not registered) to the unavailable codes, with a distinct error code named in the incident.                                          |
| AC4           | REQ-WA-002, REQ-WA-004 (existing)                                 | unchanged             | Template definitions and the contract test already trace here; no behaviour change.                                                                           |
| AC5           | REQ-SETTINGS-007 (existing)                                       | stale - update needed | "The sign-in PIN is shown locked" and the first Given change: three messages become switchable.                                                               |
| AC5, AC7, AC8 | REQ-WA-016 (existing)                                             | stale - update needed | "The sign-in PIN is always sent and is never gated" and the master-switch Given change: the PIN has its own switch and is exempt from the master switch only. |
| AC7           | REQ-WA-019 (existing)                                             | stale - update needed | `order_cancelled` / `refund_processed` become switchable; add a Given for a switched-off message.                                                             |
| AC6           | REQ-AUTHC-008 (new - proposed)                                    | stub                  | Sign-in PIN switched off by an admin: no PIN is sent, the customer sees that sign-in by WhatsApp is unavailable, no outage incident.                          |
| AC8           | REQ-WA-001 (existing)                                             | unchanged             | PIN still sent when the master switch is off; trace-only.                                                                                                     |

**Proposed stub, REQ-AUTHC-008 - Sign-in PIN switched off by an admin - Must - regression** (to be edited into canonical Given/When/Then in `docs/SRS.md` by the operator before Phase 2):

- **Given** the Sign-in PIN switch is off, **When** a customer asks for a PIN, **Then** no PIN is sent, the customer sees that sign-in by WhatsApp is unavailable and to contact staff, and no Incident is raised.
- **Given** an admin switches the Sign-in PIN off, **Then** a confirmation repeating "customers cannot sign in" is required and the change is audit-logged.

SRS table/heading drift: none found for REQ-WA, REQ-AUTHC or REQ-SETTINGS. Gap status: `GAPS_FOUND` at Stage 1 (4 stale items, 1 stub); advisory at Stage 1 (`block_on_stage_1` false). The operator edits REQ-AUTHC-008 and the stale items into `docs/SRS.md` as part of plan approval.

## 2. Scope

- **In scope:** `services/whatsapp-inbound-service.ts` (button routing); `lib/whatsapp.ts` (retire v1 send, 133010 code); `lib/whatsapp-notification-catalogue.ts`, `lib/whatsapp-send-gate.ts`, `lib/notification-templates.ts`, `lib/whatsapp-template-params.ts` (catalogue, gate, v1 retirement); `app/actions/auth/send-whatsapp-pin.ts` (unavailable handling); `components/features/admin/whatsapp-notification-switches.tsx` (locked-section text, PIN confirmation); `docs/whatsapp-templates/*.json`, `docs/whatsapp-templates.md`; their unit tests; the existing e2e settings spec.
- **Out of scope:** submitting `welcome_new_user` / `welcome_back` to Meta (submission is an operator step on Meta; the `/book` hold no longer applies); template approval, a real PIN send, display-name approval, webhook routing review and the runbook (issue items 1, 2, 7, 8, 9: operational). Staff-number verification codes also use the PIN template and follow the same switch (noted as a risk below), with no change of its own.

## 3. Architecture decisions

- **ADR-018 — The sign-in PIN, order cancelled and refund processed WhatsApp messages become admin-switchable** — Proposed by `adr-author` skill. Draft at `docs/ADR/ADR-018-whatsapp-locked-messages-become-switchable.md`. It amends the locked-templates rule of ADR-014 and ADR-015. Operator edits + flips status to _Accepted_ before plan APPROVAL.

## 4. E2E test coverage

`e2e/critical/whatsapp-notification-settings.spec.ts` (critical tier, authored through `e2e-test-engineer`):

- Updated REQ-125 tests: no locked section any more; the master switch disables every switch except Sign-in PIN (AC5, AC8).
- New `[REQ-142][AC5][AC6]` test: switching off Sign-in PIN, Order cancelled or Refund processed asks first, the PIN dialog says customers cannot sign in, and keeping it on changes nothing.

Covered by unit tests, not e2e: the PIN-off sign-in notice with no incident, 133010 mapping, inbound routing by payload, v1 retirement (the gate and sends are off in the e2e environment).

## 5. Threat model + security considerations

| Threat                                                                                          | Likelihood | Impact | Mitigation                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| An admin switches the PIN off by mistake and locks every customer out                           | Medium     | High   | Confirmation dialog repeating the lock-out; the master switch never affects the PIN (AC8); sign-in shows an explicit unavailable message; the change is audited in settings history. |
| Switching off Order cancelled / Refund processed leaves a paid customer unaware of a refund     | Medium     | Medium | `ifOff` text states the consequence; confirmation for high-impact entries; the suppression is logged so it is countable.                                                             |
| Settings read fails and the gate decides wrongly for the PIN                                    | Low        | High   | Fail open stays: a read failure sends the PIN.                                                                                                                                       |
| Inbound routing on a button id lets an attacker forge a payload                                 | Low        | Low    | The webhook signature is already validated; the id only opens a support request, the same as the title did.                                                                          |
| Staff alert-number verification codes (same template) are suppressed when the PIN switch is off | Medium     | Low    | Documented; the staff screen shows the existing failure message.                                                                                                                     |

**Secrets / credentials:** none. **Dependencies introduced:** none. RBAC unchanged (existing admin-only settings action).

### Risk register entries

This REQ opens the following entries in `compliance/risk-register.md`:

- **R-102 — An admin switches the sign-in PIN off and locks customers out** — Status: OPEN. Opened by `risk-register-keeper`. Residual (draft): medium x medium. Operator edits the canonical row and signs off the residual rating before plan APPROVAL.
- **R-103 — A paid customer gets no cancellation or refund message when its switch is off** — Status: OPEN. Residual (draft): low x medium.
- **R-104 — Staff alert-number verification codes are suppressed with the Sign-in PIN switch** — Status: OPEN. Residual (draft): low x low.

(The project's register uses `R-NNN` identifiers, not `RISK-NNN`.)

## 6. Data protection (GDPR Art. 25)

No new personal data. Suppressed sends are logged in `NotificationLog` with the existing fields. Lawful basis and retention are unchanged.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A - no AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the merge commit. The switch state lives in system settings and is ignored for a locked template, so reverting returns the three messages to always-on. No schema or data migration.
- **Notification path:** operator via the release thread.

## 9. Verification

- **Unit tests:** catalogue and gate (PIN/cancel/refund switchable, master switch does not affect the PIN), 133010 mapping, button routing by id, v1 retirement (no sender of `order_status_update`), template contract test.
- **E2E coverage:** see section 4.
- **Manual smoke after deploy:** open Settings > WhatsApp, confirm the three messages show switches; leave them on; confirm sign-in PIN still arrives.
- **Monitoring:** `NotificationLog` rows with `suppressed_admin_disabled` for the three templates; the messaging health page.

## 10. Sign-off

- **Plan approved by operator:** approved in the Claude Code session on 2026-12-19 (HIGH risk checkpoint), including the extension of AC4 to the welcome templates. ADR-018 accepted with the plan. SRS edits drafted by the agent for review in the PR; risk ratings are signed off at Stage 3.
