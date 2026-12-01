---
title: 'Test plan — REQ-137'
requirement_id: 'REQ-137'
---

# Test plan — REQ-137

| Layer          | Test                                                            | Covers                                                   |
| -------------- | --------------------------------------------------------------- | -------------------------------------------------------- |
| Unit           | `__tests__/lib/client-ip.test.ts`                               | AC1 (last entry, spoof ignored, hops), AC2 (30 then 429) |
| E2E (critical) | `e2e/critical/api-scopes-rate-limit-and-order-customer.spec.ts` | AC1, AC2 (31st call 429 with a spoofed x-real-ip)        |
| Sweep          | API, auth, checkout and order specs                             | no regression                                            |
