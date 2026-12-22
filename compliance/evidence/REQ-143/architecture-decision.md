---
req: REQ-143
generated_by: adr-author
generated_at: 2026-12-22T14:04:52Z
---

# Architecture decision — REQ-143

## Outcome

**Produced ADR-019:** Staff alert sound rings until acknowledged, and an order's alert clears when the order is processed (`docs/ADR/ADR-019-staff-alert-ring-until-acknowledged-and-clear-on-process.md`)

## Detail

- **ADR file:** `docs/ADR/ADR-019-staff-alert-ring-until-acknowledged-and-clear-on-process.md`
- **Status:** Accepted (operator-confirmed at Stage 3 sign-off, 2026-12-22).
- **Summary:** The bell is the only sound source and repeats from the audio `ended` event until every alert is acknowledged, silenced or timed out; an order's alert is acknowledged when the order is processed, with an escalation-job backstop for other status routes.
- **Affected files:** `services/staff-notification-service.ts`, `lib/staff-alerts/alert-ring.ts`, `lib/staff-alerts/alert-ring-controller.ts`, `hooks/use-alert-ring.ts`, `components/features/admin/staff-notification-bell.tsx`, `app/actions/admin/order-management-actions.ts` (pattern change spanning more than 3 files; extends ADR-011).
- **Cross-references:** SRS REQ-DASH-003, REQ-DASH-004, REQ-DASH-009, REQ-DASH-010, REQ-SETTINGS-009; risk register entries for REQ-143 (see `risk-assessment.md`); extends ADR-011.

## Operator sign-off

I have reviewed the ADR-worthiness verdict above and confirm:

- [x] The verdict (ADR or no-ADR) matches the actual scope of this REQ.
- [x] If ADR: the file at `docs/ADR/ADR-019-staff-alert-ring-until-acknowledged-and-clear-on-process.md` is edited from stub to canonical prose and status is Accepted.
- [~] If no-ADR: the rationale is specific enough that an auditor reading this in 12 months would agree.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-22

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-22; recorded by the agent from the operator's explicit reply._
