---
title: 'Test scope — REQ-148'
requirement_id: 'REQ-148'
risk_class: 'MEDIUM'
---

# Test scope — REQ-148

Extracted from `compliance/plans/REQ-148/implementation-plan.md` §1.

| AC   | Summary                                                                                   | SRS-ID                      | Verification | Technique                |
| ---- | ----------------------------------------------------------------------------------------- | --------------------------- | ------------ | ------------------------ |
| AC1  | Orders page and order detail offer no processing control; Cancel and details remain       | REQ-ORDMGT-023 (new)        | e2e          | decision table           |
| AC2  | Server refuses progress statuses outside the Kitchen Display (action, batch)              | REQ-ORDMGT-023 (new)        | unit + e2e   | state transition         |
| AC3  | Item steps Start → Ready → Complete on selected items only; order is Preparing            | REQ-KITCHEN-012 (updated)   | unit + e2e   | state transition         |
| AC4  | Only same-status items can be selected; server refuses mixed or skipped steps             | REQ-KITCHEN-012 (updated)   | unit + e2e   | decision table           |
| AC5  | No order-level buttons on the kitchen card; Select all rule                               | REQ-KITCHEN-012 (updated)   | unit + e2e   | equivalence partitioning |
| AC6  | Order Ready when all Ready/Completed; Completed with the last item; leaves the display    | REQ-KITCHEN-013 (new)       | unit + e2e   | state transition         |
| AC7  | One customer message, at completion                                                       | REQ-ORDER-007 (updated)     | unit + e2e   | decision table           |
| AC8  | Out for delivery: optional, delivery only, no message, items unchanged; Delivered dropped | REQ-ORDMGT-020 (updated)    | unit + e2e   | state transition         |
| AC9  | Creation order kept until Completed; new order last                                       | REQ-KITCHEN-001 (updated)   | e2e          | risk-based               |
| AC10 | Legacy orders (preparing, ready, delivered) can be finished                               | REQ-KITCHEN-013 (new)       | unit + e2e   | equivalence partitioning |
| AC11 | Table label shows on both screens through the whole flow                                  | REQ-KITCHEN-010 (unchanged) | e2e          | risk-based               |
