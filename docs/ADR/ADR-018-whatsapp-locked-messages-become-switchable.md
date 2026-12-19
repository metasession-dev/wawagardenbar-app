---
adr_id: 'ADR-018'
status: 'Accepted'
date: '2026-12-19'
authored_by: 'adr-author (Claude) for operator'
related_reqs: ['REQ-142']
supersedes: []
superseded_by: null
---

# ADR-018: The sign-in PIN, order cancelled and refund processed WhatsApp messages become admin-switchable

## Status

**Accepted** (2026-12-19, operator approved the plan that references it). Amends the "locked templates" rule of ADR-014 and the "money and cancellation messages are always sent" rule of ADR-015. Neither ADR is otherwise superseded.

## Context

ADR-014 (REQ-125) put `verification_pin` on a locked list: the send gate returns before it reads settings, so the PIN can never be switched off, and the master switch cannot stop it, because sign-in is WhatsApp-only and switching it off would lock every customer out. ADR-015 (REQ-128) added `order_cancelled` and `refund_processed` to the same list so a paid customer is never left without confirmation. The operator now needs to switch all three off from the settings UI like every other WhatsApp message, for example while a sender number is being re-registered or its templates are under Meta review (#1176). Related SRS items: REQ-WA-016, REQ-SETTINGS-007, REQ-WA-019, new REQ-AUTHC-008.

## Decision

Remove the three templates from `LOCKED_WHATSAPP_TEMPLATES` and give each a catalogue entry with a switch, a purpose, a why-it-matters and an if-switched-off text. The gate keeps one exemption in code: the master switch never suppresses the sign-in PIN, only its own switch does, so a master-off cannot lock customers out by accident. Switching the PIN off is a high-impact change: the settings UI asks for a confirmation that repeats "customers cannot sign in", the change is audit-logged like any other, and the sign-in action shows the existing "unavailable" notice for a switched-off PIN without raising an outage Incident (it is a deliberate setting, not a failure). A settings read failure still fails open, so the PIN is sent. Order cancelled and refund processed follow the ordinary rules (master switch applies, suppressed sends are logged as `suppressed_admin_disabled`), and the confirmation dialog applies to them as high-impact entries.

## Consequences

- **Good:** one consistent model: every WhatsApp message has a switch; operators can silence a sender during an incident; the gate stays the single enforcement point (ADR-014).
- **Bad:** an admin can now lock customers out of sign-in, or leave a paid customer without a cancellation or refund message, by switching these off; staff alert-number verification codes use the same template and are suppressed with it; the master-switch exemption for the PIN is a special case in the gate.
- **Neutral / tradeoffs:** no schema change: a missing key still means ON, so the default behaviour is unchanged until an admin acts; reverting returns the three messages to always-on.

## Alternatives considered

- **Alternative 1: Keep them locked and add an environment kill switch** - ruled out: the request is a settings-UI control the operator can use without a deploy, and the environment variable route has no audit trail.
- **Alternative 2: Make the PIN switchable only when another sign-in method exists** - ruled out for now: there is no second sign-in method (WhatsApp-only), so the switch could never be used; the operator chose a lock-out warning instead.
- **Alternative 3: Let the master switch also suppress the PIN** - ruled out: a master-off during an incident would silently lock every customer out; the PIN should only go off by an explicit, confirmed choice.

## Cross-references

- Implementation plan: `compliance/plans/REQ-142/implementation-plan.md`
- SRS items: REQ-WA-016, REQ-SETTINGS-007, REQ-WA-019, REQ-WA-001, REQ-AUTHC-007, new REQ-AUTHC-008
- Risk register: RISK entries to be allocated by `risk-register-keeper` (customer lock-out, missing refund notice)
- Supersedes / superseded-by: amends ADR-014 (locked list) and ADR-015 (always-sent money messages); neither is superseded as a whole
