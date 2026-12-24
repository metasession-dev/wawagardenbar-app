---
req: REQ-148
generated_by: adr-author
generated_at: 2026-12-24T14:00:00Z
---

# Architecture decision — REQ-148

## Outcome

**Produced ADR-022:** The Kitchen Display is the only order-processing path (`docs/ADR/ADR-022-kitchen-display-is-the-only-order-processing-path.md`), status Accepted at sign-off 2026-12-24. The client-callable status action now refuses processing statuses unless it runs inside a server-set `AsyncLocalStorage` marker that only the Kitchen Display actions open; a client-supplied "source" argument was rejected because it can be forged.

## Operator sign-off

I have reviewed the ADR-worthiness verdict above and confirm:

- [x] The verdict (ADR or no-ADR) matches the actual scope of this REQ.
- [x] If ADR: the file is edited from stub to canonical prose and status is Accepted.
- [~] If no-ADR: the rationale is specific enough that an auditor reading this in 12 months would agree.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-24

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-24; recorded by the agent from the operator's explicit reply ("approved")._
