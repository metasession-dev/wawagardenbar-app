---
req: REQ-132
generated_by: requirements-aligner
generated_at: 2026-11-30T20:00:00Z
---

# SRS alignment — REQ-132

All SRS items are written in `docs/SRS.md` (Stage 1). Gap status: **CLEAN** (AC5 carries `@srs-deferred`).

## ACs traced

| AC  | SRS item                          | Action this cycle                                                                                              |
| --- | --------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| AC1 | REQ-ORDMGT-017                    | updated (refunded, partially refunded, written-off, mismatched and cancelled orders keep their payment record) |
| AC2 | REQ-ORDMGT-017                    | unchanged behaviour, now stated (pending and failed are marked cash)                                           |
| AC3 | REQ-ORDMGT-017                    | unchanged (paid and tab orders)                                                                                |
| AC4 | REQ-ORDMGT-017                    | updated (the original business date is kept)                                                                   |
| AC5 | `@srs-deferred`: operator tooling | read-only script, no product behaviour                                                                         |

## Operator sign-off

I have reviewed the AC-to-SRS-item traces above and confirm:

- [x] Each AC has a defensible SRS item.
- [x] New SRS items have been edited from stubs to canonical Given/When/Then prose.
- [x] Stale items have been brought current.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-11-30

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-11-30; recorded by the agent from the operator's explicit reply._
