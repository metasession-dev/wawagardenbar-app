---
title: 'Test plan — REQ-131'
requirement_id: 'REQ-131'
risk_class: 'HIGH'
---

# Test plan — REQ-131

Extracted from `compliance/plans/REQ-131/implementation-plan.md` §1. File paths are reconciled with the files actually written in Phase 2 (step 4b).

| Test file                                                                      | Type | ACs           |
| ------------------------------------------------------------------------------ | ---- | ------------- |
| `__tests__/lib/customer-data-scope.test.ts`                                    | unit | AC1           |
| `__tests__/services/data-deletion-service.test.ts`                             | unit | AC1           |
| `__tests__/api/user-export-whatsapp-data.test.ts`                              | unit | AC1           |
| `__tests__/api/user-export.test.ts` (REQ-065, updated)                         | unit | AC1           |
| `__tests__/services/messaging-retention-service.test.ts`                       | unit | AC2           |
| `__tests__/lib/messaging-health.test.ts`                                       | unit | AC3, AC4      |
| `__tests__/services/messaging-health-service.test.ts`                          | unit | AC3, AC4      |
| `__tests__/services/whatsapp-template-status.test.ts`                          | unit | AC3, AC4      |
| `__tests__/services/admin-whatsapp-channel.test.ts`                            | unit | AC5           |
| `__tests__/jobs/retention-and-health-jobs.test.ts`                             | unit | AC2, AC4, AC5 |
| `__tests__/lib/roles-filter.test.ts` (iteration 1)                             | unit | AC5           |
| `__tests__/lib/scheduled-jobs.incident-summary.test.ts` (iteration 1, updated) | unit | AC5           |
| `e2e/critical/data-export-whatsapp-data.spec.ts`                               | e2e  | AC1, AC2      |
| `e2e/critical/messaging-health.spec.ts`                                        | e2e  | AC3           |
| `e2e/critical/whatsapp-template-status.spec.ts`                                | e2e  | AC4, AC5      |

AC6 (runbook) and AC7 (RoPA and DPIA) are documents reviewed by the operator, not tested.
