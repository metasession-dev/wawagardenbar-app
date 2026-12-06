# Test plan — REQ-139

Reconciled with the files actually written (Phase 2 step 4b).

| Test                                                               | Type | ACs                  |
| ------------------------------------------------------------------ | ---- | -------------------- |
| `__tests__/lib/portion-cost.test.ts`                               | unit | AC13                 |
| `__tests__/lib/payment-allocation.test.ts`                         | unit | AC3, AC4, AC5, AC6   |
| `__tests__/lib/report-item-buckets.test.ts`                        | unit | AC7–AC11             |
| `__tests__/services/tab-partial-payment-items.test.ts`             | unit | AC1, AC4, AC5, AC6   |
| `__tests__/services/order-partial-payment-items.test.ts`           | unit | AC2, AC4, AC6        |
| `__tests__/services/financial-report-service.item-buckets.test.ts` | unit | AC7–AC11, AC14       |
| `__tests__/lib/report-export.item-buckets.test.ts`                 | unit | AC12                 |
| `e2e/critical/partial-payment-item-selection.spec.ts`              | e2e  | AC1–AC6              |
| `e2e/critical/daily-report-unpaid-and-prior-days.spec.ts`          | e2e  | AC7–AC11             |
| `e2e/critical/daily-report-payments.spec.ts` (updated)             | e2e  | regression (REQ-013) |
| `e2e/critical/partial-payments.spec.ts` (updated)                  | e2e  | regression (REQ-012) |

AC12 range-report parity: the range report shares `applyItemBuckets` with the daily report; export parity is covered by the export-rows unit test. AC14 (30 Oct production data) is verified manually in UAT.
