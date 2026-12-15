# Security Evidence Summary — REQ-141

**Date:** 2026-12-15
**Risk class:** LOW

| Control                           | Result            | Evidence                                                                                                                    |
| --------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS              | No dependency change; `Quality Gates` dependency audit green on PR #1193 and on `develop`                                   |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npx eslint` on changed files: 0 errors. CI Quality Gates runs semgrep on the PR              |
| New dependencies / external calls | PASS              | None                                                                                                                        |
| Input handling                    | PASS              | Address and instructions are plain strings validated by the order model's required-field rules, as on the customer checkout |
| Roles / authorisation             | PASS              | No change; Express create-order keeps its existing staff-role guard                                                         |

## Data handling

The delivery address and phone collected by the Express form are now stored on the order (they were previously dropped because the order failed validation). Same fields and retention as customer-placed delivery orders. No schema change.

## Post-deploy controls

- Revert the merge to roll back; no data migration is involved.
- Watch production logs for `deliveryDetails` validation errors.
