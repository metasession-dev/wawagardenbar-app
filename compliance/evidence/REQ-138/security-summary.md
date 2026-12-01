# Security Evidence Summary — REQ-138

**Date:** 2026-11-30
**Risk class:** HIGH

| Control                           | Result            | Evidence                                                                                               |
| --------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------ |
| Dependency audit                  | See gates         | No dependency added or changed by this REQ                                                             |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npm run lint`: 0 errors. `semgrep` runs in CI                           |
| New dependencies / external calls | PASS              | None                                                                                                   |
| PII exposure                      | PASS              | Staff name, email and phone are no longer shown as the customer's (unit `order-customer.test.ts`, e2e) |
| Roles                             | PASS              | No change to who may open order detail                                                                 |

## Data handling

Reduces exposure: staff personal data is no longer shown in a customer field. No new data is collected or stored.

## Post-deploy controls

- Revert the merge to roll back; there is no schema or data change.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-138 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and R-96 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
