---
title: 'Test plan — REQ-131'
requirement_id: 'REQ-131'
risk_class: 'HIGH'
---

# Test plan — REQ-131

Extracted from `compliance/plans/REQ-131/implementation-plan.md` §1. File paths are reconciled with the files actually written in Phase 2 (step 4b).

| Test file                                             | Type | ACs      |
| ----------------------------------------------------- | ---- | -------- |
| `__tests__/lib/customer-data-scope.test.ts`           | unit | AC1      |
| `__tests__/services/data-deletion-service.test.ts`    | unit | AC1      |
| `__tests__/api/user-export.test.ts`                   | unit | AC1      |
| `__tests__/services/messaging-retention.test.ts`      | unit | AC2      |
| `__tests__/services/messaging-health-service.test.ts` | unit | AC3, AC4 |
| `__tests__/services/whatsapp-template-status.test.ts` | unit | AC4      |
| `__tests__/lib/staff-alert-rules.test.ts`             | unit | AC4      |
| `__tests__/services/admin-whatsapp-channel.test.ts`   | unit | AC5      |
| `e2e/critical/data-export-whatsapp-data.spec.ts`      | e2e  | AC1, AC2 |
| `e2e/critical/messaging-health.spec.ts`               | e2e  | AC3      |
| `e2e/critical/whatsapp-template-status.spec.ts`       | e2e  | AC4, AC5 |
