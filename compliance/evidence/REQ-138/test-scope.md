---
title: 'Test scope — REQ-138'
requirement_id: 'REQ-138'
risk_class: 'HIGH'
---

# Test scope — REQ-138

Extracted from `compliance/plans/REQ-138/implementation-plan.md` §1.

| AC  | Summary                                                                                                                  | SRS-ID         | Verification |
| --- | ------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------ |
| AC1 | Given an order rung up by staff with no guest name, When an admin opens its detail page, Then Customer Information shows | REQ-ORDMGT-021 | unit + e2e   |
| AC2 | Given an order placed by a real customer account, When the detail is opened, Then the customer's own name, email and pho | REQ-ORDMGT-021 | unit         |
