---
title: 'Test scope — REQ-145'
requirement_id: 'REQ-145'
risk_class: 'LOW'
---

# Test scope — REQ-145

Extracted from `compliance/plans/REQ-145/implementation-plan.md` §1.

| AC  | Summary                                                      | SRS-ID                    | Verification | Technique                |
| --- | ------------------------------------------------------------ | ------------------------- | ------------ | ------------------------ |
| AC1 | Cards ordered oldest first whatever the status               | REQ-KITCHEN-001 (updated) | unit + e2e   | equivalence partitioning |
| AC2 | A new order appears last                                     | REQ-KITCHEN-001 (updated) | unit + e2e   | state transition         |
| AC3 | Equal createdAt keeps a stable order (tie on id)             | REQ-KITCHEN-001 (updated) | unit         | boundary values          |
| AC4 | A status change does not move the card; status stays visible | REQ-KITCHEN-001 (updated) | e2e          | state transition         |
