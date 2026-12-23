---
title: 'Implementation plan — REQ-143'
requirement_id: 'REQ-143'
risk_class: 'MEDIUM'
change_type: 'feat'
authored_by: 'sdlc-implementer (agent), operator-directed'
authored_at: '2026-12-22'
---

# Implementation plan — REQ-143

Staff alert sound: one source (the dashboard bell), rings until acknowledged (also in a hidden tab), silence control and a maximum ring time setting, alerts presented as an action for staff, and alerts cleared once the order has been processed. Issue #1216.

**Bundle:** core REQ of the declared bundle REQ-143 (#1216) + REQ-144 (#1215). REQ-143 is implemented and committed first; REQ-144 builds on its acknowledge-on-process hook.

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (sections 1, 4, 9), ISO 27001 A.8.25 (section 5), GDPR Art. 25 (section 6), EU AI Act Art. 11 (section 7).

## 0. Decisions and grounding

Operator decisions (2026-12-22, this session):

- D1. One set of notifications for every alert type. Only the dashboard bell makes sound. The Kitchen Display keeps its visual flash and loses its own sound.
- D2. The sound keeps ringing until the alert is acknowledged, and it must work when the dashboard tab is hidden or the window is minimised.
- D3. A silence control, and a maximum ring time held in Settings.
- D4. The alert must read as something staff have to act on, not as "a customer order was made".
- D5. Alerts for customer orders are raised only after payment (already true). An alert is not needed once the order has been processed.

Facts from the code that this plan depends on (checked 2026-12-22 on `develop` at 000d6431):

- F1. `components/features/admin/staff-notification-bell.tsx` plays `/sounds/new-order.mp3` once per alert that is new to this tab (`known` ref). On first load `known` is `null`, so alerts that are already waiting when the page loads never make a sound. The clip is 7.8 s long.
- F2. `components/features/kitchen/kitchen-order-grid.tsx` renders an `<audio src="/sounds/new-order.mp3">` and plays it once on `kitchen:new-order` (`playNewOrderSound`). It also flashes the card for 3 s.
- F3. The bell is mounted once, in `app/dashboard/layout.tsx`, so it is present on `/dashboard/kitchen-display` too.
- F4. `hooks/use-staff-notifications.ts` uses React Query with `refetchInterval: 30_000` and no `refetchIntervalInBackground`. React Query therefore **stops polling while the tab is hidden**. The socket signal `staff-notification` calls `invalidateQueries`, which still refetches a mounted query in a hidden tab.
- F5. `STAFF_ALERT_LABELS` (`lib/staff-alerts/staff-alert-rules.ts`) is also the first body parameter of the approved WhatsApp template `staff_alert` (`staffAlertParams` in `lib/whatsapp-template-params.ts`, used by `StaffNotificationService.sendAlert`). It is asserted in `__tests__/jobs/staff-alert-escalation.test.ts` (`bodyParams: ['New order', …]`). **It must not change.**
- F6. The stored `title` is written at raise time (`New order <ref>`; support tickets may carry a custom title, REQ-126). Tests assert it (`__tests__/services/staff-notification-service.test.ts`), and `e2e/critical/staff-notifications.spec.ts` filters the bell list by `/New order/`. **The stored title must not change.**
- F7. `acknowledge`, `acknowledgeAll` and `acknowledgeByRef` are limited by `viewerFilter` (role or named user), and none of them emits a socket signal, so other devices only notice at their next poll.
- F8. Nothing acknowledges an order alert when the order is processed. `updateOrderStatusAction`, `batchUpdateOrdersAction` and `cancelOrderAction` never touch staff notifications. Escalation (`runEscalation`, run every minute from `lib/scheduled-jobs.ts`) sends WhatsApp after 5 and 10 minutes for any unacknowledged alert.
- F9. Order status is changed in many places: `updateOrderStatusAction` (Kitchen Display buttons, orders page buttons, and the non-cancel branch of `batchUpdateOrdersAction`), the cancel branch of `batchUpdateOrdersAction` (sets `cancelled` directly), `cancelOrderAction`, `OrderService.completeOrder`, and several cancellation routes outside staff actions (`app/actions/order/order-actions.ts`, `app/actions/payment/payment-actions.ts`, `app/actions/communication/communication-actions.ts`, both payment webhooks, `services/order-service.ts`, `services/tab-service.ts`, `services/refund-service.ts`, `lib/scheduled-jobs.ts`). There is no single chokepoint.
- F10. `raiseForPaidOrder` is called from `OrderService.markOrderPaid` (which moves status to `confirmed` only from `pending`) and from the Monnify webhook. It raises without checking the order's status. The operator confirmed on 2026-12-22 that the Monnify integration is obsolete, so no change is made there; the guard simply applies to whatever order document reaches `raiseForPaidOrder`.
- F11. The staff alert rules are read and saved by `getStaffAlertRulesAction` / `updateStaffAlertRulesAction` (admin, super-admin), stored in SystemSettings key `staff-alert-rules` with `changeHistory`, and edited in `components/features/admin/staff-alert-rules-form.tsx` on `/dashboard/settings` (admin, super-admin). `mergeStaffAlertRules` expects one entry per alert type, so a non-type key must not be added to that document.

## 1. Goal + acceptance criteria

- **Goal:** Staff hear one alert sound, from the dashboard bell, that keeps ringing until the alert is acknowledged (also in a hidden tab), can silence it or have it stop after a configured time, see the alert as an action to take, and the alert clears itself once the order is processed.

| AC   | Description (Given / When / Then)                                                                                                                                                                                                                                                                                                                                                                                                                                         | SRS item                   | Technique                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------ |
| AC1  | **Given** a kitchen or csr user on `/dashboard/kitchen-display` with sound enabled, **When** a customer order is paid, **Then** the bell rings and lists the alert, and the new order card flashes with no sound from the Kitchen Display grid.                                                                                                                                                                                                                           | REQ-DASH-004 (changed)     | risk-based               |
| AC2  | **Given** an unacknowledged alert with sound enabled, **When** more than one clip length (7.8 s) passes, **Then** the sound is still repeating; **When** the user acknowledges the last unacknowledged alert (Acknowledge, Acknowledge all, or opening its link), **Then** the sound stops within one clip; several alerts produce one ring, not overlapping sounds.                                                                                                      | REQ-DASH-009 (new)         | state transition         |
| AC3  | **Given** an alert is acknowledged on another device, **When** this device receives the `staff-notification` signal, **Then** its ring stops without waiting for the poll.                                                                                                                                                                                                                                                                                                | REQ-DASH-009 (new)         | state transition         |
| AC4  | **Given** a dashboard page loads while an unacknowledged alert is waiting, **When** sound is enabled, **Then** it rings (alerts waiting at page load are not silent, unlike today).                                                                                                                                                                                                                                                                                       | REQ-DASH-009 (new)         | error guessing           |
| AC5  | **Given** the dashboard tab is hidden or the window minimised and sound has been enabled in that tab, **When** a new alert is raised, **Then** the sound starts (within the time the socket signal or the background poll takes) and keeps repeating until acknowledged, silenced or timed out.                                                                                                                                                                           | REQ-DASH-009 (new)         | error guessing           |
| AC6  | **Given** the browser has blocked audio (no interaction with the page yet), **When** an alert is waiting, **Then** the top bar shows a visible "Alert sound off — click to enable" control; **When** the user clicks it (or interacts with the page), **Then** the waiting alert starts ringing and the control disappears.                                                                                                                                               | REQ-DASH-009 (new)         | decision table           |
| AC7  | **Given** the bell is ringing, **When** the user presses Silence (visible next to the bell while ringing, without opening the list), **Then** the sound stops in this tab, the alerts stay unacknowledged and the count is unchanged; **When** a newer alert arrives, **Then** it rings again.                                                                                                                                                                            | REQ-DASH-009 (new)         | state transition         |
| AC8  | **Given** an admin opens `/dashboard/settings`, **When** they set "Maximum ring time" (whole minutes, 0 to 120, 0 meaning ring until acknowledged; default 0), **Then** the value is saved with change history, invalid values are rejected with a message, and a ring that has lasted that long in a tab stops by itself while the alerts stay unacknowledged; a newer alert starts a new ring. Non-admins cannot read or save the setting through the settings actions. | REQ-SETTINGS-009 (new)     | boundary values          |
| AC9  | **Given** any alert type, **When** the user opens the bell list (or the needs-attention panel), **Then** each unacknowledged alert shows an "Action needed" badge, a one-line action (for a paid order: "Start preparing this paid order") and the existing title as secondary text, with highlighted styling.                                                                                                                                                            | REQ-DASH-004 (changed)     | equivalence partitioning |
| AC10 | **Given** a customer-origin order whose status is not `pending` or `confirmed` at the moment payment is recorded, **When** the payment is processed, **Then** no staff alert is raised; a paid `pending`/`confirmed` customer order raises one as today; a staff-created order raises none.                                                                                                                                                                               | REQ-DASH-003 (changed)     | decision table           |
| AC11 | **Given** an order with an unacknowledged order alert, **When** staff move it to `preparing`, `ready`, `completed` or `cancelled` from the Kitchen Display, the orders page, a batch action or the cancel dialog, **Then** the alert is acknowledged at once (also when the acting user's role is not a recipient role), every device stops ringing, and no further WhatsApp escalation is sent.                                                                          | REQ-DASH-010 (new)         | state transition         |
| AC12 | **Given** an order with an unacknowledged order alert is moved past `pending`/`confirmed` by any other route (customer cancel, expiry job, payment failure, tab or refund flows), **When** the next escalation run happens (within one minute), **Then** the alert is acknowledged as `system:order-processed` before any WhatsApp is sent for it.                                                                                                                        | REQ-DASH-010 (new)         | error guessing           |
| AC13 | **Given** the orders page, **When** staff process an order there, **Then** its UI and whole-order behaviour are unchanged apart from the alert clearing (AC11).                                                                                                                                                                                                                                                                                                           | REQ-ORDMGT-001 (unchanged) | risk-based               |
| AC14 | **Given** a staff account with no email address (an email is optional for staff), **When** that user starts an order from the Kitchen Display (order-level or item-level) or from the Orders page, or batch-changes, cancels or notes an order, **Then** the change completes with no error message, the page refreshes, and the audit entry records a non-empty identity (email, then name, then phone, then `user:<id>`).                                               |

## 2. Scope

- **In scope:**
  - `components/features/admin/staff-notification-bell.tsx`: use the ring controller; remove the one-shot `new Audio(...).play()`; add the Silence button and the sound-off control; render the action badge and line; keep the `(n)` tab-title prefix and add a `🔔` prefix while ringing (static text, no blinking: timers are throttled in hidden tabs).
  - New `lib/staff-alerts/alert-ring.ts`: pure ring state (no DOM), unit-tested.
  - New `hooks/use-alert-ring.ts`: owns one `HTMLAudioElement`, applies the pure state, handles unlock and `ended` events.
  - `hooks/use-staff-notifications.ts`: `refetchIntervalInBackground: true`; expose `maxRingMinutes` from the list response.
  - `components/features/kitchen/kitchen-order-grid.tsx`: remove the `<audio>` element, `audioRef` and `playNewOrderSound` only. Keep the flash and everything else.
  - `lib/staff-alerts/staff-alert-rules.ts`: add `STAFF_ALERT_ACTIONS` (in-app action lines per type) and the sound-settings defaults and validation. `STAFF_ALERT_LABELS` unchanged.
  - `services/staff-notification-service.ts`: `toView` adds `action`; raise guard in `raiseForPaidOrder`; new `acknowledgeForOrder(orderId, actor)`; socket signal after every acknowledge; escalation backstop; `getSoundSettings` and `updateSoundSettings`.
  - `app/actions/staff-notifications/staff-notification-actions.ts`: `listMyNotificationsAction` returns `maxRingMinutes`; new `getAlertSoundSettingsAction` and `updateAlertSoundSettingsAction` (admin, super-admin).
  - `app/actions/admin/order-management-actions.ts`: call `acknowledgeForOrder` in `updateOrderStatusAction`, in the cancel branch of `batchUpdateOrdersAction`, and in `cancelOrderAction`, after the save succeeds.
  - New `components/features/admin/alert-sound-settings-form.tsx`, rendered on `app/dashboard/settings/page.tsx` next to `StaffAlertRulesForm`.
- **Out of scope:**
  - Changing `STAFF_ALERT_LABELS`, stored alert titles, the `staff_alert` WhatsApp template, recipient rules or escalation timings.
  - Browser (OS) notifications via the Notification API, and push through a service worker. A frozen, discarded or closed tab cannot ring (stated in the settings help text and the UAT briefing).
  - Electing one ringing tab when the same browser has several dashboard tabs open: each tab rings; acknowledging stops all of them.
  - Any change to the Monnify webhook. The operator confirmed it is obsolete (F10); no follow-up issue.
  - Per-item kitchen work (REQ-144) and the orders page UI.

### Surface inventory

| Surface                                           | URL / file                                                    | Status                                                        |
| ------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------- |
| Dashboard bell, sound, silence, sound-off control | `staff-notification-bell.tsx` (in `app/dashboard/layout.tsx`) | In scope                                                      |
| Needs-attention panel                             | `components/features/admin/needs-attention-panel.tsx`         | In scope (shows the action badge and line from the same view) |
| Kitchen Display grid                              | `/dashboard/kitchen-display`, `kitchen-order-grid.tsx`        | In scope (sound removed, flash kept)                          |
| Settings: maximum ring time                       | `/dashboard/settings`, new `alert-sound-settings-form.tsx`    | In scope                                                      |
| Orders page and order detail                      | `/dashboard/orders`, `order-card.tsx`, `AcknowledgeOnOpen`    | Already works; unchanged UI                                   |
| WhatsApp staff escalation                         | `StaffNotificationService.runEscalation`                      | In scope (backstop only; template unchanged)                  |
| Customer WhatsApp order status                    | `services/order-status-notifier.ts`                           | Already works; unchanged                                      |

### SRS items proposed/touched

| AC         | SRS item                  | Status    | Notes                                                                                            |
| ---------- | ------------------------- | --------- | ------------------------------------------------------------------------------------------------ |
| AC1, AC9   | REQ-DASH-004 (existing)   | updated   | Sound only from the bell; action badge and line; the Kitchen Display has no sound                |
| AC2–AC7    | REQ-DASH-009 (new)        | added     | Ring until acknowledged, cross-device stop, rings at load, hidden tab, autoplay control, silence |
| AC8        | REQ-SETTINGS-009 (new)    | added     | Maximum ring time setting                                                                        |
| AC10       | REQ-DASH-003 (existing)   | updated   | No alert for an order already past `pending`/`confirmed`                                         |
| AC11, AC12 | REQ-DASH-010 (new)        | added     | Alert cleared when the order is processed; escalation backstop                                   |
| AC13       | REQ-ORDMGT-001 (existing) | unchanged | Trace only                                                                                       |
| AC14       | REQ-AUDIT-001 (existing)  | updated   | Audit entries carry a non-empty identity for staff with no email (amendment 2026-12-23)          |

SRS updated in this cycle (`docs/SRS.md`, summary table and heading blocks, drafted by the agent for operator review at the Stage 3 sign-off). IDs checked against `docs/SRS.md`: REQ-DASH-006 to 008 and REQ-SETTINGS-001 to 008 already exist, so the next free IDs are REQ-DASH-009, REQ-DASH-010 and REQ-SETTINGS-009. Unrelated drift found: REQ-ORDMGT-011, 012, 015 and 016 appear in only one of the summary table and the headings (not fixed here).

## 3. Architecture decisions

- **ADR-019 — Staff alert sound rings until acknowledged, and an order's alert clears when the order is processed** — Proposed by `adr-author`. Draft at `docs/ADR/ADR-019-staff-alert-ring-until-acknowledged-and-clear-on-process.md`. Operator flips status to _Accepted_ at plan approval.

## 4. E2E test coverage

**Required E2E scope:** the numbered scenario list in issue #1216 ("E2E test scope (must be implemented and run as part of UAT)") is the minimum `e2e-test-engineer` must implement for REQ-143. Each scenario is tagged `[REQ-143][ACn]` and runs on the feature PR and again against the UAT environment (`uat.mode: auto`) before UAT approval. The "manual real-browser" steps go into the human UAT pack.

Delegated to `e2e-test-engineer` in Phase 2. Expected coverage: AC1 (no grid audio element, bell rings), AC2 and AC7 (ring state through an exposed `data-ring-state` attribute on the bell, since headless browsers do not let a test hear audio), AC8 (settings form), AC9 (badge and action line), AC11 (process an order on the Kitchen Display and on the orders page; the alert disappears for another logged-in role). AC5 (hidden tab) cannot be proved in Playwright, which does not throttle background tabs. It is covered by unit tests of the ring controller and a real-browser step in the human UAT pack.

**Regression sweep (Phase 2 step 5c):**

- `e2e/critical/staff-notifications.spec.ts` filters by `/New order/` (still valid, the title is unchanged).
- `e2e/critical/paystack-payment-lifecycle.spec.ts` listens to `kitchen:new-order` (unchanged).
- Search `e2e/` for `new-order.mp3`, `audio` and `staff-bell` again after the change.

## 5. Threat model + security considerations

| Threat                                                 | Likelihood | Impact | Mitigation                                                                                                                                                                                        |
| ------------------------------------------------------ | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A user acknowledges alerts they cannot see             | Low        | Medium | Client acknowledge actions stay role-scoped (`viewerFilter`). `acknowledgeForOrder` is never exposed as a client action; only server code calls it, after an authorised status change             |
| An alert is cleared although the status change failed  | Low        | Medium | Call `acknowledgeForOrder` only after `order.save()` succeeded, and never inside the `canTransition` failure path                                                                                 |
| The escalation backstop clears a live alert            | Low        | High   | Backstop acknowledges only `type: 'order'`, `refModel: 'Order'` alerts whose order exists and has a status outside `pending`/`confirmed`. A missing order is left alone, and the result is logged |
| The maximum ring time is set to mute alerts            | Low        | Medium | Admin and super-admin only; integer 0 to 120; change history with user and time; alerts stay unacknowledged and escalation still runs                                                             |
| Socket signal storm from acknowledgements              | Low        | Low    | The signal carries only an id and a type (R-66). One signal per acknowledge call, not per alert                                                                                                   |
| The acknowledge hook throws and breaks an order action | Low        | High   | `acknowledgeForOrder` never throws (try/catch and log, like `raise`)                                                                                                                              |

**Secrets / credentials:** none. **Dependencies introduced:** none (HTMLAudioElement is built into the browser).

### Risk register entries

Entries in `compliance/risk-register.md` (the repository uses `R-NNN` ids):

- **R-105 — A staff alert is cleared, or never raised, while its order still needs staff** — Status: OPEN. Opened by `risk-register-keeper` (residual low × high, draft). Operator edits the canonical row and signs off the residual rating before plan approval.
- **R-106 — The alert sound does not ring in a frozen or discarded tab, or when the browser blocks audio** — Status: OPEN (accepted limit). Opened by `risk-register-keeper` (residual medium × medium, draft). Operator edits the canonical row and signs off the residual rating before plan approval.
- **R-107 — An order-status route does not clear the alert at once** — Status: OPEN. Opened by `risk-register-keeper` (residual medium × low, draft). Operator edits the canonical row and signs off the residual rating before plan approval.
- **R-108 — The maximum ring time is set so alerts are effectively muted** — Status: OPEN. Opened by `risk-register-keeper` (residual low × low, draft). Operator edits the canonical row and signs off the residual rating before plan approval.

## 6. Data protection (GDPR Art. 25)

N/A — no new personal data. `acknowledgedBy` already exists and holds a staff user id, or the literal `system:order-processed`. The new SystemSettings document holds one integer. ROPA: N/A. DPIA: not required.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A — this REQ does not introduce or change AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the REQ-143 commit.
- **Data implications of rollback:** alerts auto-acknowledged while it was live stay acknowledged, which is harmless. Older code ignores the `staff-alert-sound` SystemSettings document. No migration.
- **Notification path if rollback during a release:** operator, immediately, on the release PR.

## 9. Verification

- **Unit tests (new or extended):**
  - `__tests__/lib/alert-ring.test.ts` (new): pure state.
  - `__tests__/hooks/use-alert-ring.test.tsx` (new): audio element with a mocked `HTMLMediaElement.play`, `ended` loop, a rejected `play()` gives `blocked`, unmount pauses.
  - `__tests__/services/staff-notification-service.test.ts`: raise guard, `acknowledgeForOrder`, the signal on acknowledge, `toView.action`, sound settings get and update with validation and history.
  - `__tests__/jobs/staff-alert-escalation.test.ts`: backstop acknowledges processed orders and sends nothing for them; the `bodyParams` assertion stays `'New order'`.
  - `__tests__/services/order-service.payment-alert.test.ts`: no alert for an order already preparing.
  - `__tests__/actions/staff-notification-actions.test.ts`: the settings actions reject non-admins; the list returns `maxRingMinutes`.
  - A test for `updateOrderStatusAction`, the batch cancel branch and `cancelOrderAction` calling `acknowledgeForOrder` only on success.
- **E2E coverage:** see section 4.
- **Manual smoke after deploy:** in a real Chrome, enable sound, hide the dashboard tab for more than 5 minutes, pay a test order, confirm it rings, then start the order from the Kitchen Display on another device and confirm the ring stops.
- **Monitoring / alerting:** WhatsApp `staff_alert` sends for orders already being prepared should fall to zero (NotificationLog).

## 10. Implementation notes (follow exactly)

1. **Do not change `STAFF_ALERT_LABELS` or the stored `title`** (F5, F6). The action wording is a separate in-app map, `STAFF_ALERT_ACTIONS: Record<StaffAlertType, string>`:
   - order: "Start preparing this paid order"
   - booking: "Confirm or decline this booking request"
   - event: "Reply to this event request"
   - support: "Reply to the customer"
   - refund: "Approve or reject this refund"
   - system: "Check this system problem"

   `toView` adds `action: STAFF_ALERT_ACTIONS[d.type]`, and `StaffNotificationView` gains `action: string`.

2. **Ring state is pure** (`lib/staff-alerts/alert-ring.ts`). It takes `{ unacknowledged: {id, createdAt}[], firstSeen: Map<id, ms>, silencedThroughId: string | null, maxRingMinutes: number, now: number, audio: 'unknown' | 'allowed' | 'blocked' }` and returns `'idle' | 'ringing' | 'silenced' | 'timed-out' | 'blocked'`:
   - `idle` when there are no unacknowledged alerts.
   - The ring episode belongs to the newest alert by `createdAt`. Its start is the client time when this tab first saw that alert id (`firstSeen`). Use client time only, never `createdAt` from the server, so clock skew cannot stop or extend a ring.
   - `silenced` while `silencedThroughId` is the id of that newest alert, or of a newer one.
   - `timed-out` when `maxRingMinutes > 0` and `now - start >= maxRingMinutes * 60_000`.
   - `blocked` when the state would be ringing but audio is `blocked`.
   - Otherwise `ringing`.
3. **One audio element per tab** (`hooks/use-alert-ring.ts`). Create a single `new Audio('/sounds/new-order.mp3')` once, with `loop = false`. While the state is `ringing`, call `play()`. On every `ended` event, re-evaluate the state with `Date.now()` and `play()` again if it is still `ringing`. Do not use `setInterval` or `setTimeout` to repeat or to time out: hidden tabs throttle timers to as little as once a minute, but `ended` events from a playing element are not throttled. When the state leaves `ringing`, call `pause()` and set `currentTime = 0`. Never create a second element, which is what prevents overlapping sounds.
4. **Autoplay.** If `play()` rejects with `NotAllowedError`, set audio to `blocked`. Add one `pointerdown` and one `keydown` listener on `document` (`{ once: true }`). On either, call `play()` again: success sets `allowed`. The sound-off control in the top bar calls the same retry. Show the control only when the state is `blocked`.
5. **Hidden tab detection.** Set `refetchIntervalInBackground: true` on the bell's query (F4). Keep the socket signal as the fast path. Do not add `visibilitychange` timers.
6. **Silence.** Store `silencedThroughId` in component state and `sessionStorage` (key `staff-alert-silenced-through`), so a reload of the same tab keeps it. Silence never calls an acknowledge action.
7. **Alerts waiting at page load ring** (AC4). Seed `firstSeen` with the load time for every alert in the first response. The old `known` ref still decides the toast, so a toast shows only for alerts that are new to this tab; keep that behaviour.
8. **Kitchen grid:** delete `audioRef`, the `<audio>` element and `playNewOrderSound`, and the call inside `onNewOrder`. Leave `setFlashingOrder` and the 3 s timeout.
9. **`acknowledgeForOrder(orderId: string, actor: string): Promise<number>`** in `StaffNotificationService`:
   - Filter `{ type: 'order', refModel: 'Order', refId: orderId, acknowledgedAt: null }`, with no `viewerFilter`.
   - Set `acknowledgedAt: now, acknowledgedBy: actor`.
   - If it modified any rows, emit one `staff-notification` signal (reuse `emitPoke` with the order id and type `order`).
   - It never throws.
10. **Signal after client acknowledges** (AC3). `acknowledge`, `acknowledgeAll` and `acknowledgeByRef` emit one `staff-notification` signal when they modified at least one row.
11. **Hooks in `order-management-actions.ts`.** Each call is placed after the successful `order.save()` and inside the existing try, `await`ed, with `actor = session.userId`:

- `updateOrderStatusAction`: when `newStatus` is not `pending` or `confirmed`. This also covers the non-cancel branch of `batchUpdateOrdersAction`, which calls this action.
- The cancel branch of `batchUpdateOrdersAction`: after each order's save.
- `cancelOrderAction`: after the save.

Do not edit `getOrdersAction`: REQ-144 changes its item serialiser in its own commit (bundle note below). 12. **Escalation backstop.** At the start of `runEscalation`:

- Load the unacknowledged `type: 'order'` alerts (same batch limit).
- Read their orders' `status` with one `find({ _id: { $in } })`.
- For each order that exists and whose status is not `pending` or `confirmed`, call `acknowledgeForOrder(orderId, 'system:order-processed')`.
- Then run the existing loop. The existing claim (`acknowledgedAt: null`) already skips the rows just acknowledged.

13. **Raise guard.** In `raiseForPaidOrder`, return without raising when `order.status` is defined and is not `pending` or `confirmed`. Add `status?: string` to its parameter type. Both callers already pass the order document.
14. **Sound settings** live in SystemSettings key `staff-alert-sound`, value `{ maxRingMinutes: number }`, read and written like `getRules` and `updateRules`, with `changeHistory` and the reason "Alert sound settings updated".

- Validation is an integer from 0 to 120; anything else is rejected (do not clamp silently).
- The default when absent is 0 (ring until acknowledged, per D2).
- `listMyNotificationsAction` returns `maxRingMinutes` with the list, so every staff role can read it without a settings permission.

15. **Settings form.** A small card on `/dashboard/settings`: number input, help text stating the hidden-tab and closed-browser limits, Save button, toast on success or error, matching `StaffAlertRulesForm`.

## Amendment 2026-12-23: AC14 (staff without an email)

Found by the agent-executed UAT of this bundle: the UAT kitchen test account has no email, and every order status or item action by it saved the change and then failed with "Failed to update ..." because `AuditLogService.createLog` requires a non-empty `userEmail` and the actions passed `session.email || ''`. The pattern pre-dates this REQ (REQ-143 and REQ-144 did not change it) but the new item action copied it. The operator chose to fix it in this release, which amends REQ-143's scope (scope-expansion option (b)); Stage 3 evidence is recompiled.

- `lib/audit-identity.ts` `auditIdentity(source)`: email, then name, then phone, then `user:<id>`, never empty.
- `AuditLogService.createLog` never stores an empty identity (the shared fallback), so no caller can break the log again.
- The order status, batch, cancel and note actions in `order-management-actions.ts` and the item action in `order-item-actions.ts` pass `auditIdentity(session)`.
- Tests: unit (`audit-identity`, `audit-log-service.no-email`, `order-item-actions`, `order-management-actions`) and e2e `staff-no-email-processing.spec.ts`. UAT re-run with the real kitchen test account.
- Other call sites that pass `session.email || ''` (profile, incidents, tabs) are not changed here; they are protected by the shared service fallback.

## Bundle note: file overlap with REQ-144

The bundle was declared with REQ-143 owning `order-management-actions.ts` and `kitchen-order-grid.tsx`. One overlap remains: REQ-144 must add `kitchenStatus` to the item serialiser in `getOrdersAction`, which is in `order-management-actions.ts`. The overlap is at function level: REQ-143 edits `updateOrderStatusAction`, `batchUpdateOrdersAction` and `cancelOrderAction`, and REQ-144 edits one mapping in `getOrdersAction`. Each REQ's change stays in its own commit, so either can be reverted alone. Recorded for the operator's bundle decision. The SDLC bundle rule rejects overlapping files, so the operator either accepts this documented overlap or splits the bundle.

## 11. Sign-off

- **Plan reviewer (eng):** pending — operator
- **Plan reviewer (security / DPO):** N/A
- **Plan approved by operator:** pending
