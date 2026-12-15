---
req: REQ-140
generated_by: adr-author
generated_at: 2026-12-14T12:35:10Z
---

# Architecture decision — REQ-140

## Outcome

**No ADR needed** — upgrade of the existing ORM (mongoose 8 to 9) on the same MongoDB datastore; the hook change is forced by upstream, so no design choice is made.

## Detail

- **Rationale:** same package, same datastore, same patterns; dropping `next()` from five hooks is mandated by Mongoose 9 and keeps each hook's behaviour.
- **Signals examined:** new runtime dependency (no); new external service or database tier (no); schema change (no); HIGH or CRITICAL risk (no, MEDIUM); pattern change spanning more than 3 files (borderline: five hooks, mechanical and upstream-driven); file-path signal `services/` and `models/` touched (type-level and hook edits only). The verdict was flagged as ambiguous at Stage 1 and the operator may override it.

## Operator sign-off

I have reviewed the evidence above and confirm it matches this REQ.

- [x] Reviewed and confirmed.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-14
