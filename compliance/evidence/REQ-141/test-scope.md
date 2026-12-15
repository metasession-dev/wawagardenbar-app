---
title: 'Test scope — REQ-141'
requirement_id: 'REQ-141'
risk_class: 'LOW'
---

# Test scope — REQ-141

Extracted from `compliance/plans/REQ-141/implementation-plan.md` §1.

| AC  | Summary                                                              | SRS-ID         | Verification    |
| --- | -------------------------------------------------------------------- | -------------- | --------------- |
| AC1 | Express Delivery order is created with `deliveryDetails.address.*`   | REQ-ORDMGT-009 | unit + e2e      |
| AC2 | Instructions, landmark and postal code are stored in the model shape | REQ-ORDMGT-009 | unit            |
| AC3 | Pickup, Dine-in and Pay Now Express orders are unchanged             | REQ-ORDMGT-009 | unit (existing) |
