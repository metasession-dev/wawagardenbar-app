---
title: 'Test plan — REQ-144'
requirement_id: 'REQ-144'
risk_class: 'MEDIUM'
---

# Test plan — REQ-144

| Test file                                               | Type | ACs                                |
| ------------------------------------------------------- | ---- | ---------------------------------- |
| `__tests__/lib/order-item-status.test.ts`               | unit | AC1, AC2, AC3, AC5, AC6, AC7, AC11 |
| `__tests__/actions/kitchen/order-item-actions.test.ts`  | unit | AC2, AC3, AC10                     |
| `__tests__/components/kitchen-order-card.test.ts`       | unit | AC1, AC5                           |
| `e2e/critical/kitchen-item-processing.spec.ts`          | e2e  | AC1, AC2, AC3, AC5, AC6, AC8       |
| `e2e/critical/kitchen-item-processing-realtime.spec.ts` | e2e  | AC4, AC10                          |
| `e2e/critical/kitchen-item-processing-legacy.spec.ts`   | e2e  | AC5, AC7                           |
| `e2e/critical/staff-alert-clear-on-process.spec.ts`     | e2e  | AC9                                |

AC11 (edit carry-over) is covered by unit tests only; no e2e drives the edit dialog.
