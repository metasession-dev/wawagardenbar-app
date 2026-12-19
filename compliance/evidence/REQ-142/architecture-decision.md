---
req: REQ-142
generated_by: adr-author
generated_at: 2026-12-19T12:00:00Z
---

# Architecture decision — REQ-142

## Outcome

**Produced ADR-018:** WhatsApp locked messages become switchable (`docs/ADR/ADR-018-whatsapp-locked-messages-become-switchable.md`)

## Detail

- **ADR file:** `docs/ADR/ADR-018-whatsapp-locked-messages-become-switchable.md`
- **Status:** Accepted (operator approved the plan that references it on 2026-12-19)
- **Summary:** the sign-in PIN, order cancelled and refund processed leave the locked list and get switches; the master switch never suppresses the PIN; switching the PIN off asks for a lock-out confirmation and sign-in shows the unavailable notice without an incident.
- **Affected files:** `lib/whatsapp-notification-catalogue.ts`, `lib/whatsapp-send-gate.ts`, `app/actions/auth/send-whatsapp-pin.ts`, `components/features/admin/whatsapp-notification-switches.tsx`. It amends the locked-template rule of ADR-014 and the always-sent rule of ADR-015.
- **Cross-references:** SRS REQ-WA-016, REQ-SETTINGS-007, REQ-AUTHC-008; risks R-102 to R-104.

## Operator sign-off

I have reviewed the ADR-worthiness verdict above and confirm:

- [x] The verdict (ADR or no-ADR) matches the actual scope of this REQ.
- [x] If ADR: the file at `docs/ADR/ADR-018-whatsapp-locked-messages-become-switchable.md` is edited from stub to canonical prose and status is Accepted.
- [~] If no-ADR: the rationale is specific enough that an auditor reading this in 12 months would agree.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-19
