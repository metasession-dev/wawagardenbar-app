---
req: REQ-144
generated_by: adr-author
generated_at: 2026-12-22T14:04:52Z
---

# Architecture decision — REQ-144

## Outcome

**Produced ADR-020:** Per-item kitchen status, with the order status derived from it (`docs/ADR/ADR-020-per-item-kitchen-status-with-derived-order-status.md`)

## Detail

- **ADR file:** `docs/ADR/ADR-020-per-item-kitchen-status-with-derived-order-status.md`
- **Status:** Accepted (operator-confirmed at Stage 3 sign-off, 2026-12-22).
- **Summary:** An optional `kitchenStatus` on each order item, with no schema default, is read through a two-mode effective-status rule; the order status follows the items only through `updateOrderStatusAction`.
- **Affected files:** `models/order-model.ts`, `interfaces/order.interface.ts`, `lib/order-item-status.ts`, `app/actions/kitchen/order-item-actions.ts`, `components/features/kitchen/kitchen-order-card.tsx`, `app/actions/admin/order-edit-actions.ts` (schema-level data model change).
- **Cross-references:** SRS REQ-KITCHEN-012, REQ-KITCHEN-001, REQ-ORDMGT-003; risk register entries for REQ-144 (see `risk-assessment.md`).

## Operator sign-off

I have reviewed the ADR-worthiness verdict above and confirm:

- [x] The verdict (ADR or no-ADR) matches the actual scope of this REQ.
- [x] If ADR: the file at `docs/ADR/ADR-020-per-item-kitchen-status-with-derived-order-status.md` is edited from stub to canonical prose and status is Accepted.
- [~] If no-ADR: the rationale is specific enough that an auditor reading this in 12 months would agree.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-22

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-22; recorded by the agent from the operator's explicit reply._
