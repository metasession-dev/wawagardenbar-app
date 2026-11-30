# Security Evidence Summary — REQ-132

**Date:** 2026-11-30
**Risk class:** HIGH

| Control                           | Result            | Evidence                                                                                                                                                                                                                  |
| --------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS              | `npm audit --omit=dev --audit-level=high`: no high or critical findings; no dependency was added or changed                                                                                                               |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npm run lint`: 0 errors. `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                                                            |
| Payment record integrity          | PASS              | Completing a partially refunded, refunded, written-off, mismatched or cancelled order leaves status, method, reference, paid time and business date unchanged; the five new action tests fail on the old code (unit, e2e) |
| Cash mark still works             | PASS              | A pending or failed non-tab order is marked cash paid on completion; tab and paid orders are untouched (unit, e2e)                                                                                                        |
| Who can complete an order         | PASS              | Unchanged: the existing role checks in the action                                                                                                                                                                         |
| Diagnostic script                 | PASS              | Read only; prints order numbers and amounts; matcher unit-tested                                                                                                                                                          |
| New dependencies / external calls | PASS              | None                                                                                                                                                                                                                      |

## Data handling

No personal data is added, moved or removed. The change stops a fulfilment action altering an order's payment data (accuracy, GDPR Art. 5(1)(d)). The diagnostic script reads order numbers and amounts only.

## Post-deploy controls

- Revert the merge to roll back; there is no schema or data change.
- Operator: run `npx tsx scripts/report-overwritten-refund-orders.ts` against production (read only) and restore each listed order from its ledger totals; restore the two UAT orders WG2611260003 and WG2611260004 (changed to `paid` during the REQ-131 UAT).

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-132 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and R-92 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
