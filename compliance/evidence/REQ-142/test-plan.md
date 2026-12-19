---
title: 'Test plan — REQ-142'
requirement_id: 'REQ-142'
risk_class: 'HIGH'
---

# Test plan — REQ-142

| Test file                                                      | Type            | ACs           |
| -------------------------------------------------------------- | --------------- | ------------- |
| `__tests__/services/whatsapp-inbound-service.routing.test.ts`         | unit            | AC1           |
| `__tests__/lib/whatsapp-order-status-v1-retired.test.ts` (new) | unit            | AC2           |
| `__tests__/lib/whatsapp-error-mapping.test.ts`                  | unit            | AC3           |
| `__tests__/lib/whatsapp-template-contract.test.ts`             | unit (contract) | AC4           |
| `__tests__/lib/whatsapp-notification-catalogue.test.ts`        | unit            | AC5, AC8      |
| `__tests__/lib/whatsapp-send-gate.test.ts`                     | unit            | AC6, AC7, AC8 |
| `e2e/critical/whatsapp-notification-settings.spec.ts`          | e2e             | AC5, AC6      |
