---
req: REQ-142
generated_by: requirements-aligner
generated_at: 2026-12-19T12:00:00Z
---

# SRS alignment — REQ-142

Gap status: **CLEAN** after the SRS edits in this REQ (new REQ-AUTHC-008; REQ-WA-002, REQ-WA-005, REQ-WA-016, REQ-WA-019, REQ-SETTINGS-007 and REQ-AUTHC-007 updated in `docs/SRS.md`). Table/heading drift check for REQ-WA, REQ-AUTHC and REQ-SETTINGS: none found.

## ACs traced

| AC  | SRS item                     | Action this cycle                                  |
| --- | ---------------------------- | -------------------------------------------------- |
| AC1 | REQ-WA-005                   | updated (payload id routing)                       |
| AC2 | REQ-WA-002                   | updated (v1 retired, v2 only)                      |
| AC3 | REQ-AUTHC-007, REQ-WA-022    | updated (133010 maps to its own error code)        |
| AC4 | REQ-WA-002, REQ-WA-004       | unchanged (trace; definitions aligned)             |
| AC5 | REQ-SETTINGS-007, REQ-WA-016 | updated (three messages switchable, none locked)   |
| AC6 | REQ-AUTHC-008 (new)          | added (PIN off: notice, no incident, confirmation) |
| AC7 | REQ-WA-016, REQ-WA-019       | updated                                            |
| AC8 | REQ-WA-016, REQ-WA-001       | updated (master switch never suppresses the PIN)   |

## Operator sign-off

I have reviewed the AC-to-SRS-item traces above and confirm:

- [x] Each AC has a defensible SRS item.
- [x] New SRS items have been edited from stubs to canonical Given/When/Then prose.
- [x] Stale items have been brought current.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-19
