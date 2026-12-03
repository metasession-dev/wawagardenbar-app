---
title: 'Test plan — REQ-136'
requirement_id: 'REQ-136'
---

# Test plan — REQ-136

| Layer          | Test                                                            | Covers                                                                                                      |
| -------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Unit           | `__tests__/lib/api-session-scopes.test.ts`                      | AC1 (customer refused on each write scope), AC2 (staff by role; manager; union of roles — iteration 1), AC3 |
| E2E (critical) | `e2e/critical/api-scopes-rate-limit-and-order-customer.spec.ts` | AC1, AC3 (customer 403 on settings write, 200 on menu)                                                      |
| Sweep          | API, auth, checkout and order specs                             | no regression                                                                                               |
