---
title: 'Test plan — REQ-132'
requirement_id: 'REQ-132'
risk_class: 'HIGH'
---

# Test plan — REQ-132

Extracted from `compliance/plans/REQ-132/implementation-plan.md` §1. File paths are reconciled with the files actually written in Phase 2 (step 4b).

| Test file                                                  | Type | ACs                |
| ---------------------------------------------------------- | ---- | ------------------ |
| `__tests__/lib/order-cash-mark.test.ts`                    | unit | AC1, AC2, AC3      |
| `__tests__/actions/admin/order-management-actions.test.ts` | unit | AC1, AC2, AC3, AC4 |
| `__tests__/lib/overwritten-refund-orders.test.ts`          | unit | AC5                |
| `e2e/critical/complete-order-keeps-refund-status.spec.ts`  | e2e  | AC1, AC2, AC4      |
