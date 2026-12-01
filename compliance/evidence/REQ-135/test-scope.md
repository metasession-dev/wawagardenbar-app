---
title: 'Test scope — REQ-135'
requirement_id: 'REQ-135'
risk_class: 'MEDIUM'
---

# Test scope — REQ-135

Extracted from `compliance/plans/REQ-135/implementation-plan.md` §1.

| AC  | Summary                                                      | SRS-ID         | Verification |
| --- | ------------------------------------------------------------ | -------------- | ------------ |
| AC1 | Express Pickup order is created with the chosen pickup time  | REQ-ORDMGT-009 | unit + e2e   |
| AC2 | An unparseable pickup time is rejected, nothing is saved     | REQ-ORDMGT-009 | unit         |
| AC3 | Admin success and error messages are shown as visible toasts | REQ-DASH-008   | unit + e2e   |
