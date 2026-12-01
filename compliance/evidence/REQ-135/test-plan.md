---
title: 'Test plan — REQ-135'
requirement_id: 'REQ-135'
---

# Test plan — REQ-135

| Layer          | Test                                                          | Covers                                                                                      |
| -------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Unit           | `__tests__/actions/express-pickup-details.test.ts`            | AC1 (preferredPickupTime saved as a Date), AC2 (invalid time)                               |
| Unit           | `__tests__/actions/admin/express-create-order-req084.test.ts` | AC1 (action passes `preferredPickupTime`), AC2 (unreadable time returns an error, no order) |
| Unit           | `__tests__/lib/admin-toast.test.ts`                           | AC3 (success, error, warning reach the mounted toast system)                                |
| E2E (critical) | `e2e/critical/express-pickup-and-admin-toast.spec.ts`         | AC1 (csr creates a Pickup order), AC3 (a toast is visible)                                  |
| Sweep          | existing express and admin settings specs                     | no regression in express ordering and admin pages                                           |
