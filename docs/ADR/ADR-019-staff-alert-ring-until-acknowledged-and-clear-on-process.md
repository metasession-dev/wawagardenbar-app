---
adr_id: 'ADR-019'
status: 'Proposed'
date: '2026-12-22'
authored_by: 'agent (adr-author) — operator to edit and accept'
related_reqs: ['REQ-143']
supersedes: []
superseded_by: null
---

# ADR-019: Staff alert sound rings until acknowledged, and an order's alert clears when the order is processed

## Status

**Proposed** (DRAFT — operator to flip to _Accepted_ at plan approval). Extends ADR-011; does not supersede it.

## Context

ADR-011 made staff alerts persistent and acknowledgeable, with a live socket signal and WhatsApp escalation. Three gaps remain (REQ-143, issue #1216, SRS REQ-DASH-004, REQ-DASH-009, REQ-DASH-010, REQ-SETTINGS-009):

1. Sound is a single play of a 7.8 s clip, from two separate places (the bell and the Kitchen Display grid), so an alert is easy to miss. Alerts already waiting when a page loads make no sound, and a hidden tab throttles timers and pauses the React Query poll.
2. Processing an order never acknowledges its alert. Order status changes in about 15 places with no single chokepoint, so escalation keeps sending WhatsApp for orders already being worked on.
3. The alert wording describes the event ("New order"), which is also the body parameter of the approved WhatsApp `staff_alert` template and is asserted in tests, so it cannot be reworded.

## Decision

1. **One sound source: the bell.** The Kitchen Display grid keeps its visual flash and loses its audio element. The bell owns one `HTMLAudioElement` per tab.
2. **Ring model.** A pure state function (`lib/staff-alerts/alert-ring.ts`) returns `idle | ringing | silenced | timed-out | blocked` from the unacknowledged alerts, the client time each alert was first seen, the silence marker, the maximum ring time and the audio permission. Repeats are driven by the audio element's `ended` event, never by `setInterval` or `setTimeout`, because hidden tabs throttle timers but not a playing element. The bell's query sets `refetchIntervalInBackground`, and the socket signal stays the fast path. Ring start and the maximum ring time use client time only, so server clock skew cannot affect them.
3. **Maximum ring time** is a separate SystemSettings document (`staff-alert-sound`, `{ maxRingMinutes }`, integer 0 to 120, default 0 = until acknowledged) with change history. It is not added to `staff-alert-rules`, whose merge function expects one entry per alert type. Every staff role receives the value with their notification list; only admin and super-admin can read or write it through the settings actions.
4. **Clear on process, two layers.**
   - _Immediate:_ `StaffNotificationService.acknowledgeForOrder(orderId, actor)` (server-only, not role-scoped, never throws, emits the socket signal) is called after a successful save in `updateOrderStatusAction` (non-`pending`/`confirmed` targets), in the cancel branch of `batchUpdateOrdersAction`, and in `cancelOrderAction`.
   - _Backstop:_ at the start of each escalation run, unacknowledged order alerts whose order exists and is past `pending`/`confirmed` are acknowledged as `system:order-processed` before anything is sent. This covers every route that is not a staff action.
   - _Raise guard:_ `raiseForPaidOrder` raises nothing for an order already past `pending`/`confirmed`.
5. **Acknowledge emits the signal.** `acknowledge`, `acknowledgeAll` and `acknowledgeByRef` emit one `staff-notification` signal when they changed at least one row, so other devices stop ringing at once.
6. **Presentation is additive.** `STAFF_ALERT_LABELS` and stored titles are unchanged. A separate `STAFF_ALERT_ACTIONS` map supplies the in-app action line, and the view carries an `action` field.

## Consequences

- **Good:** an alert cannot silently stop sounding; one sound, one place; escalation stops for work already under way; no new dependency; no schema migration; the WhatsApp template and its tests are untouched.
- **Bad:** the backstop adds a small order lookup to each minute's escalation run; a tab the browser freezes or discards cannot ring (stated in the settings help text); each open dashboard tab rings (no tab election); acknowledging from several routes means the hook must be kept in sync as new order-status routes are added.
- **Neutral / tradeoffs:** client-time ring start means a reload restarts the maximum-ring-time clock for alerts already waiting.

## Alternatives considered

- **Alternative 1: repeat the clip with `setInterval`.** Ruled out: hidden tabs throttle timers to as little as once a minute.
- **Alternative 2: a single status-change chokepoint (a Mongoose hook on `Order`).** Ruled out for this REQ: bulk `updateOne` and `findOneAndUpdate` paths (several of the 15 routes) bypass document hooks, and a hook would hide the side effect from the action code. The two-layer approach is explicit and covers bulk routes through the backstop. Revisit if the number of routes keeps growing.
- **Alternative 3: reword `STAFF_ALERT_LABELS` and the stored title.** Ruled out: the label is a parameter of an approved WhatsApp template and is asserted in unit and e2e tests.
- **Alternative 4: browser notifications or service-worker push for frozen or closed tabs.** Deferred: a larger permission and delivery surface; WhatsApp escalation remains the backstop.

## Cross-references

- Implementation plan: `compliance/plans/REQ-143/implementation-plan.md`
- SRS items: REQ-DASH-003, REQ-DASH-004, REQ-DASH-009, REQ-DASH-010, REQ-SETTINGS-009
- Risk register: entries opened by `risk-register-keeper` for REQ-143
- Related ADRs: ADR-011 (staff notifications; extended), ADR-014 (WhatsApp send gate)
- Supersedes / superseded-by: none
