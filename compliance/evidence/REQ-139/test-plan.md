# Test plan — REQ-139

Test files are finalised in Phase 2 and reconciled with the files actually written (step 4b).

| Test (planned path)                                         | Type | ACs                             |
| ----------------------------------------------------------- | ---- | ------------------------------- |
| tests/unit/lib/portion-cost.test.ts                         | unit | AC13                            |
| tests/unit/lib/payment-allocation.test.ts                   | unit | AC3, AC4, AC5, AC6              |
| tests/unit/services/tab-partial-payment-items.test.ts       | unit | AC1, AC4, AC5, AC6              |
| tests/unit/services/order-partial-payment-items.test.ts     | unit | AC2, AC4, AC6                   |
| tests/unit/services/financial-report-classification.test.ts | unit | AC7, AC8, AC9, AC10, AC11, AC14 |
| tests/unit/services/financial-report-range-parity.test.ts   | unit | AC12                            |
| e2e/admin/partial-payment-items.spec.ts                     | e2e  | AC1, AC2, AC4                   |
| e2e/admin/daily-report-unpaid-and-prior-days.spec.ts        | e2e  | AC7, AC8, AC9, AC11             |
