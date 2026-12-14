---
title: 'Test plan — REQ-140'
requirement_id: 'REQ-140'
---

# Test plan — REQ-140

| Layer                 | Test                                                     | Covers                                                        |
| --------------------- | -------------------------------------------------------- | ------------------------------------------------------------- |
| Unit                  | `__tests__/models/mongoose9-hooks-req140.test.ts`        | AC2 (inventory, user, tab and order hooks, REQ-035 tip error) |
| CI gate               | Quality Gates: Dependency Audit                          | AC1                                                           |
| CI gate               | `npx tsc --noEmit`, eslint, `npm test`                   | AC3                                                           |
| Smoke (manual, local) | Real MongoDB 7 container, mongoose 9.13.4 + driver 7.9.1 | AC2 (create, save hook, find, update, aggregate)              |
| E2E                   | none new (`@e2e-deferred`, see `e2e-scope-decision.md`)  | existing smoke and critical tiers are the regression net      |
