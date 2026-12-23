---
title: 'Test scope — REQ-146'
requirement_id: 'REQ-146'
risk_class: 'MEDIUM'
---

# Test scope — REQ-146

Extracted from `compliance/plans/REQ-146/implementation-plan.md` §1.

| AC  | Summary                                                                         | SRS-ID                     | Verification | Technique                |
| --- | ------------------------------------------------------------------------------- | -------------------------- | ------------ | ------------------------ |
| AC1 | Sit-in & Pay Now option shown beside the four existing types                    | REQ-ORDMGT-022 (new)       | e2e          | equivalence partitioning |
| AC2 | Required free-text table input and payment section; create disabled while blank | REQ-ORDMGT-022 (new)       | e2e          | boundary values          |
| AC3 | Saved as paid dine-in with the trimmed table and no tab                         | REQ-ORDMGT-022 (new)       | unit + e2e   | state transition         |
| AC4 | Server rejects a blank, missing or over-40-character table                      | REQ-ORDMGT-022 (new)       | unit         | boundary values          |
| AC5 | 12, A4, Patio 3 and Bar stool by window accepted as entered                     | REQ-ORDMGT-022 (new)       | unit + e2e   | equivalence partitioning |
| AC6 | Serving header: Table 12 for a digit start, Patio 3 as written                  | REQ-KITCHEN-010 (updated)  | unit + e2e   | decision table           |
| AC7 | Long table wraps inside the card                                                | REQ-KITCHEN-010 (updated)  | e2e          | boundary values          |
| AC8 | Existing order types behave as before                                           | REQ-ORDMGT-009 (unchanged) | unit + e2e   | risk-based               |
| AC9 | Works while dine-in is disabled in Settings (customer-only toggles)             | REQ-ORDMGT-022 (new)       | unit         | decision table           |
