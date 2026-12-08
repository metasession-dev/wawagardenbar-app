# Security Evidence Summary — REQ-139

**Date:** 2026-12-06
**Risk class:** HIGH

| Control                           | Result            | Evidence                                                                                                                   |
| --------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS              | `npm audit --omit=dev`: 0 high, 0 critical (10 moderate, in dev tooling; no dependency added or changed)                   |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npm run lint`: 0 errors. `semgrep` is not installed locally; CI Quality Gates runs it       |
| New dependencies / external calls | PASS              | None                                                                                                                       |
| Server-side validation            | PASS              | The server recomputes the amount from stored lines and rejects a mismatch (`payment-allocation`, tab and order unit tests) |
| Double allocation                 | PASS              | Atomic conditional update with rollback (`payment-allocation-service`; tab and order unit tests)                           |
| Authorisation                     | PASS              | New actions reuse the admin role check used by the existing partial-payment action                                         |
| Audit trail                       | PASS              | `tab.partial_payment` and the new `order.partial_payment` audit entries list the items paid                                |

## Data handling

No new personal data. Payment rows and order lines gain allocation fields (item references, amounts, paid timestamps).

## Post-deploy controls

- Existing payments stay valid and report as "unallocated"; no data is migrated or rewritten.
- Revert the merge to roll back; added fields are optional.
