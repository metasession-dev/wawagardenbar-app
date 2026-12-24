---
title: 'Test plan — REQ-145'
requirement_id: 'REQ-145'
risk_class: 'LOW'
---

# Test plan — REQ-145

| Test file                                           | Type | ACs           |
| --------------------------------------------------- | ---- | ------------- |
| `__tests__/lib/kitchen-order-sort.test.ts`          | unit | AC1, AC2, AC3 |
| `e2e/critical/kitchen-display-oldest-first.spec.ts` | e2e  | AC1, AC4      |

AC2 (a new order lands last) and AC3 (stable tie-break) are proved by the unit tests: the display sorts by one pure function and inserting an order through the database raises no socket event, so a browser test would only repeat the unit test.
