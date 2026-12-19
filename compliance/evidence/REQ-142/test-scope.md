---
title: 'Test scope — REQ-142'
requirement_id: 'REQ-142'
risk_class: 'HIGH'
---

# Test scope — REQ-142

Extracted from `compliance/plans/REQ-142/implementation-plan.md` §1.

| AC  | Summary                                                                                                                                | SRS-ID                       | Verification    | Technique                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | --------------- | --------------------------------- |
| AC1 | Inbound button routed by payload id, not title                                                                                         | REQ-WA-010                   | unit            | equivalence partitioning          |
| AC2 | `order_status_update` v1 retired; v2 only                                                                                              | REQ-WA-016                   | unit            | decision table                    |
| AC3 | Meta 133010 has a distinct error code and names the cause in the incident                                                              | REQ-WA-022                   | unit            | error guessing + boundary         |
| AC4 | Template JSON and docs match what Meta accepted (incl. emoji-free welcome templates, `/book` link, no stale hold); contract test green | REQ-WA-020                   | unit (contract) | equivalence partitioning          |
| AC5 | PIN, cancelled, refund have switches and are not locked                                                                                | REQ-WA-016, REQ-SETTINGS-007 | unit + e2e      | state transition                  |
| AC6 | PIN switch off: no send, unavailable message, no incident; lock-out confirmation                                                       | REQ-WA-016                   | unit + e2e      | state transition + decision table |
| AC7 | Cancelled/refund switched off are suppressed and logged                                                                                | REQ-WA-016, REQ-WA-019       | unit            | state transition                  |
| AC8 | Master switch off never suppresses the PIN                                                                                             | REQ-WA-016                   | unit            | decision table                    |
