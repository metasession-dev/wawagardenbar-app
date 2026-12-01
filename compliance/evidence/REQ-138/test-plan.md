---
title: 'Test plan — REQ-138'
requirement_id: 'REQ-138'
---

# Test plan — REQ-138

| Layer          | Test                                                            | Covers                                        |
| -------------- | --------------------------------------------------------------- | --------------------------------------------- |
| Unit           | `__tests__/lib/order-customer.test.ts`                          | AC1, AC2                                      |
| E2E (critical) | `e2e/critical/api-scopes-rate-limit-and-order-customer.spec.ts` | AC1 (table label shown, staff details absent) |
| Sweep          | API, auth, checkout and order specs                             | no regression                                 |
