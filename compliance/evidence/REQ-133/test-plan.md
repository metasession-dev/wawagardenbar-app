---
title: 'Test plan — REQ-133'
requirement_id: 'REQ-133'
risk_class: 'MEDIUM'
---

# Test plan — REQ-133

Extracted from `compliance/plans/REQ-133/implementation-plan.md` §1. File paths are reconciled with the files actually written in Phase 2 (step 4b).

| Test file                                                          | Type | ACs           |
| ------------------------------------------------------------------ | ---- | ------------- |
| `__tests__/lib/menu-price-defaults.test.ts`                        | unit | AC2, AC3, AC4 |
| `__tests__/actions/admin/menu-actions.availability-toggle.test.ts` | unit | AC1, AC2, AC3 |
| `e2e/critical/menu-availability-missing-prices.spec.ts`            | e2e  | AC1, AC2, AC3 |
