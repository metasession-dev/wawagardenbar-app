---
title: 'Test scope — REQ-144'
requirement_id: 'REQ-144'
risk_class: 'MEDIUM'
---

# Test scope — REQ-144

Extracted from `compliance/plans/REQ-144/implementation-plan.md` §1.

| AC   | Summary                                                                             | SRS-ID                      | Verification | Technique                                                |
| ---- | ----------------------------------------------------------------------------------- | --------------------------- | ------------ | -------------------------------------------------------- |
| AC1  | Ticking items shows how many each item button applies to                            | REQ-KITCHEN-012             | unit + e2e   | equivalence partitioning                                 |
| AC2  | Start selected starts only those items; the order becomes preparing                 | REQ-KITCHEN-012             | unit + e2e   | state transition                                         |
| AC3  | Ready selected; the order becomes ready once every item is ready                    | REQ-KITCHEN-012             | unit + e2e   | state transition                                         |
| AC4  | Item status persists and shows on a second display                                  | REQ-KITCHEN-012             | unit + e2e   | risk-based                                               |
| AC5  | Order-level buttons behave as today and items follow the order                      | REQ-KITCHEN-001 (unchanged) | unit + e2e   | risk-based                                               |
| AC6  | Order-level Mark Ready makes every item Ready                                       | REQ-KITCHEN-012             | unit + e2e   | decision table                                           |
| AC7  | Orders from before the change render and process per item or whole                  | REQ-KITCHEN-012             | unit + e2e   | error guessing                                           |
| AC8  | Orders page unchanged; Kitchen Display shows every item at least at the order state | REQ-ORDMGT-001 (unchanged)  | unit + e2e   | risk-based                                               |
| AC9  | Starting the first item clears the staff alert                                      | REQ-DASH-010                | unit + e2e   | state transition                                         |
| AC10 | A stale item action is rejected and nothing changes                                 | REQ-KITCHEN-012             | unit + e2e   | error guessing                                           |
| AC11 | Editing items keeps the kitchen state of unchanged items                            | REQ-ORDMGT-003              | unit         | equivalence partitioning                                 |
| AC5  | Order-level buttons behave as today and items follow the order                      | unchanged                   | unit + e2e   | Trace only                                               |
| AC8  | Orders page unchanged; Kitchen Display shows every item at least at the order state | unchanged                   | unit + e2e   | Trace only                                               |
| AC9  | Starting the first item clears the staff alert                                      | trace                       | unit + e2e   | Cross-REQ trace                                          |
| AC11 | Editing items keeps the kitchen state of unchanged items                            | updated                     | unit         | Editing items keeps the kitchen state of unchanged items |
