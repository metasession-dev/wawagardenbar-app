---
req: REQ-141
generated_by: adr-author
generated_at: 2026-12-15T06:53:07Z
---

# Architecture decision — REQ-141

## Outcome

**No ADR needed** — bug fix touching one `app/` file (a mapper in `express-actions.ts`) plus tests; no new dependency, service, schema or pattern.

## Detail

- **Rationale:** the action now maps its flat input to the existing order model shape; the model is unchanged.
- **Signals examined:** new runtime dependency (no); new external service or database tier (no); schema change (no, the model already had the nested shape); HIGH or CRITICAL risk (no, LOW); pattern change spanning more than 3 files (no, one file); file-path signal (`app/actions/` is not in the configured list).

## Operator sign-off

I have reviewed the ADR-worthiness verdict above and confirm:

- [x] The verdict (ADR or no-ADR) matches the actual scope of this REQ.
- [~] If ADR: the file at `docs/ADR/ADR-NNN-<slug>.md` is edited from stub to canonical prose and status is Accepted.
- [x] If no-ADR: the rationale is specific enough that an auditor reading this in 12 months would agree.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-15
