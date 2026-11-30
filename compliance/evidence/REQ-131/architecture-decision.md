---
req: REQ-131
generated_by: adr-author
generated_at: 2026-11-30T15:50:00Z
---

# Architecture decision — REQ-131

## Outcome

**Produced ADR-016:** Customer data deletion, anonymisation and retention (`docs/ADR/ADR-016-customer-data-deletion-anonymisation-and-retention.md`)

## Detail

- **ADR file:** `docs/ADR/ADR-016-customer-data-deletion-anonymisation-and-retention.md`
- **Status:** Accepted (the operator approved the plan that references it on 2026-11-30)
- **Summary:** One shared definition of a customer's data serves both export and deletion; deletion removes content and anonymises money records and deletes the user last; retention clears message content after 12 months and keeps the rows.
- **Affected files:** `lib/customer-data-scope.ts`, `services/data-deletion-service.ts`, `services/messaging-retention-service.ts`, `app/api/user/export/route.ts`, `lib/scheduled-jobs.ts`, and the `contentPurgedAt` field on two models. Signals: risk class HIGH, pattern change across more than three files, schema-level addition.
- **Cross-references:** SRS REQ-PRIVACY-002, REQ-PRIVACY-004, REQ-PRIVACY-005, REQ-PRIVACY-006; risks R-88, R-89.

## Operator sign-off

I have reviewed the ADR-worthiness verdict above and confirm:

- [x] The verdict (ADR or no-ADR) matches the actual scope of this REQ.
- [x] If ADR: the file at `docs/ADR/ADR-016-customer-data-deletion-anonymisation-and-retention.md` is edited from stub to canonical prose and status is Accepted.
- [~] If no-ADR: the rationale is specific enough that an auditor reading this in 12 months would agree.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-11-30

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-11-30; recorded by the agent from the operator's explicit reply._
