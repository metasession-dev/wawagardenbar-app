---
title: 'Test scope — REQ-140'
requirement_id: 'REQ-140'
risk_class: 'MEDIUM'
---

# Test scope — REQ-140

Extracted from `compliance/plans/REQ-140/implementation-plan.md` §1.

| AC  | Summary                                                                                                                  | SRS-ID                                           | Verification         |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | -------------------- |
| AC1 | `npm audit --audit-level=high` reports no HIGH/CRITICAL advisory and the Dependency Audit gate is green                  | @srs-deferred: dependency-hygiene change         | CI gate              |
| AC2 | Saving inventory, orders, users and tabs behaves as before (status derivation, status history, tip invariant, tip total) | REQ-CHECKOUT-006, REQ-ORDMGT-020, REQ-TABMGT-002 | unit + real-DB smoke |
| AC3 | `tsc`, lint and the full unit suite pass                                                                                 | @srs-deferred: build quality gate                | CI gate              |
