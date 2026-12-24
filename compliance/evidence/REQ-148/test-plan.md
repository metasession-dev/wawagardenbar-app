---
title: 'Test plan — REQ-148'
requirement_id: 'REQ-148'
risk_class: 'MEDIUM'
---

# Test plan — REQ-148

| Test file                                                        | Type | ACs                                |
| ---------------------------------------------------------------- | ---- | ---------------------------------- |
| `__tests__/lib/order-item-status.test.ts`                        | unit | AC3, AC4, AC5, AC6, AC10           |
| `__tests__/actions/kitchen/order-item-actions.test.ts`           | unit | AC3, AC4, AC6                      |
| `__tests__/actions/kitchen/order-status-actions.test.ts`         | unit | AC8, AC10                          |
| `__tests__/actions/order-status-processing-guard-req148.test.ts` | unit | AC2                                |
| `__tests__/services/order-status-notifier.test.ts`               | unit | AC7                                |
| `__tests__/lib/order-status-transitions.test.ts`                 | unit | AC8                                |
| `__tests__/components/kitchen-order-card.test.ts`                | unit | AC5                                |
| `__tests__/models/order-model-kitchen-status.test.ts`            | unit | AC6                                |
| `e2e/critical/kitchen-only-processing.spec.ts`                   | e2e  | AC1, AC9, AC11                     |
| `e2e/critical/kitchen-item-completion.spec.ts`                   | e2e  | AC3, AC4, AC5, AC6, AC7, AC8, AC10 |
