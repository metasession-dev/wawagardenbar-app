---
title: 'Test scope — REQ-136'
requirement_id: 'REQ-136'
risk_class: 'HIGH'
---

# Test scope — REQ-136

Extracted from `compliance/plans/REQ-136/implementation-plan.md` §1.

| AC  | Summary                                                                                                                                                         | SRS-ID      | Verification |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------ |
| AC1 | Given a signed-in customer session, When it calls a route that needs `settings:write`, `menu:write`, `inventory:write`,                                         | REQ-API-008 | unit + e2e   |
| AC2 | Given a staff session, When it calls a route, Then it is allowed exactly the union of its roles' scopes (manager: csr scopes plus inventory and analytics read) | REQ-API-008 | unit         |
| AC3 | Given a customer session, When it calls a route whose scopes its role holds (menu or order read), Then it still works.                                          | REQ-API-008 | unit + e2e   |
