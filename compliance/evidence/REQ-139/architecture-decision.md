---
req: REQ-139
generated_by: adr-author
generated_at: 2026-12-06T10:07:19Z
---

# Architecture decision — REQ-139

## Outcome

**Produced ADR-017:** Item-level payment allocation and report classification (`docs/ADR/ADR-017-item-level-payment-allocation-and-report-classification.md`).

## Detail

- **ADR file:** `docs/ADR/ADR-017-item-level-payment-allocation-and-report-classification.md`
- **Status:** Accepted
- **Summary:** each partial payment stores the order lines it covers and each line stores its paid state; money is split in integer kobo; allocation is an atomic conditional update; the report puts every line in exactly one of sold-and-paid, sold-unpaid or paid-for-earlier-sale.
- **Affected files:** `models/tab-model.ts`, `models/order-model.ts`, `lib/payment-allocation.ts`, `services/tab-service.ts`, `services/order-service.ts`, `services/financial-report-service.ts`, `services/report-item-bucket-service.ts`, `lib/report-item-buckets.ts`.
- **Cross-references:** REQ-PAY-015/016/017, REQ-REPORT-008/009, REQ-ORDER-009; R-97, R-98, R-99.

## Operator sign-off

I have reviewed the ADR-worthiness verdict above and confirm:

- [x] The verdict (ADR or no-ADR) matches the actual scope of this REQ.
- [x] If ADR: the file at `docs/ADR/ADR-017-item-level-payment-allocation-and-report-classification.md` is edited from stub to canonical prose and status is Accepted.
- [~] If no-ADR: the rationale is specific enough that an auditor reading this in 12 months would agree.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-06

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-06; recorded by the agent from the operator's explicit reply._
