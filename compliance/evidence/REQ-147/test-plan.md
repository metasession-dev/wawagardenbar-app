---
title: 'Test plan — REQ-147'
requirement_id: 'REQ-147'
risk_class: 'MEDIUM'
---

# Test plan — REQ-147

| Test file                                          | Type   | ACs                                          |
| -------------------------------------------------- | ------ | -------------------------------------------- |
| `__tests__/lib/menu-navigation.test.ts`            | unit   | AC1, AC2, AC5                                |
| `__tests__/components/dashboard-nav.test.ts`       | unit   | AC9, AC12                                    |
| `e2e/critical/responsive-layout-menu.spec.ts`      | e2e    | AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8, AC12 |
| `e2e/critical/responsive-layout-dashboard.spec.ts` | e2e    | AC9, AC10, AC11, AC12                        |
| `e2e/helpers/no-horizontal-overflow.ts`            | helper | AC10 (measures `<main>` content width)       |
