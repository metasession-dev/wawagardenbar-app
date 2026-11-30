# Security Evidence Summary — REQ-134

**Date:** 2026-11-30
**Risk class:** MEDIUM

| Control                           | Result            | Evidence                                                                                                                                       |
| --------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS              | `npm audit --omit=dev --audit-level=high`: no high or critical findings; no dependency was added or changed                                    |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npm run lint`: 0 errors. `semgrep` is not installed locally; CI Quality Gates runs it on the PR                 |
| Fee and total calculation         | PASS              | Unchanged: the delivery fee still comes from `SettingsService.calculateDeliveryFee`; only the message and badge read the threshold (unit, e2e) |
| New data to the browser           | PASS              | One value, the configured free-delivery threshold, already implied by the fee the customer sees                                                |
| Authentication and roles          | PASS              | No change                                                                                                                                      |
| New dependencies / external calls | PASS              | None                                                                                                                                           |

## Data handling

No personal data is added, moved or removed.

## Post-deploy controls

- Revert the merge to roll back; there is no schema or data change.
- Operator: set real delivery fee values and a free-delivery threshold in Settings on UAT (it reads 0, 0, 0) and check production; #1052 stays open until then.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-134 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and the risk register in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
