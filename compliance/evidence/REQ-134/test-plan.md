---
title: 'Test plan — REQ-134'
requirement_id: 'REQ-134'
---

# Test plan — REQ-134

| Layer          | Test                                                            | Covers                                                                                              |
| -------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Unit           | `__tests__/actions/cart-totals-free-delivery-threshold.test.ts` | AC3 (threshold returned from settings, 0 passes through, failure handled)                           |
| E2E (critical) | `e2e/critical/checkout-choice-and-banner.spec.ts`               | AC1 (delayed options, Pickup tap), AC2 (banner and Pay bar on a phone), AC3 (message from settings) |
| Sweep          | existing `checkout-*` and customer order journey specs          | no regression in checkout                                                                           |
