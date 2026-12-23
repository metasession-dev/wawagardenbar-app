---
title: 'Test plan — REQ-143'
requirement_id: 'REQ-143'
risk_class: 'MEDIUM'
---

# Test plan — REQ-143

| Test file                                                       | Type             | ACs                               |
| --------------------------------------------------------------- | ---------------- | --------------------------------- |
| `__tests__/lib/alert-ring.test.ts`                              | unit             | AC2, AC7, AC8                     |
| `__tests__/lib/alert-ring-controller.test.ts`                   | unit             | AC2, AC4, AC5, AC6, AC7, AC8      |
| `__tests__/lib/staff-alert-sound-rules.test.ts`                 | unit             | AC8, AC9                          |
| `__tests__/services/staff-notification-order-processed.test.ts` | unit             | AC8, AC10, AC11, AC12             |
| `__tests__/services/staff-notification-service.test.ts`         | unit             | AC9                               |
| `__tests__/actions/staff-notification-actions.test.ts`          | unit             | AC8                               |
| `__tests__/actions/order-status-notify-call-site.test.ts`       | unit             | AC11                              |
| `e2e/critical/staff-alert-ring.spec.ts`                         | e2e              | AC1, AC2, AC3, AC4, AC5, AC6, AC7 |
| `e2e/critical/staff-alert-action.spec.ts`                       | e2e              | AC9                               |
| `e2e/critical/staff-alert-clear-on-process.spec.ts`             | e2e              | AC10, AC11, AC12, AC13            |
| `e2e/critical/staff-alert-sound-settings.spec.ts`               | e2e              | AC8                               |
| `e2e/critical/staff-notifications.spec.ts`                      | e2e (regression) | AC1, AC9                          |
| `e2e/critical/staff-no-email-processing.spec.ts`                | e2e              | AC14                              |
| `__tests__/lib/audit-identity.test.ts`                          | unit             | AC14                              |
| `__tests__/services/audit-log-service.no-email.test.ts`         | unit             | AC14                              |
| `__tests__/actions/kitchen/order-item-actions.test.ts`          | unit             | AC14 (and REQ-144)                |
| `__tests__/actions/admin/order-management-actions.test.ts`      | unit             | AC14                              |
