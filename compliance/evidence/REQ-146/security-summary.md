# Security Evidence Summary — REQ-146

**Date:** 2026-12-23
**Risk class:** MEDIUM

| Control                           | Result     | Evidence                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS       | `npm audit --audit-level=high`: no high or critical; no dependency changed                                                                                                                                                                                                                                                                                                            |
| SAST                              | PENDING CI | semgrep is not installed locally; CI Quality Gates runs it                                                                                                                                                                                                                                                                                                                            |
| New dependencies / external calls | PASS       | None                                                                                                                                                                                                                                                                                                                                                                                  |
| Authentication surface            | PASS       | No change to sign-in                                                                                                                                                                                                                                                                                                                                                                  |
| Change-specific review            | PASS       | The server action rejects a blank, missing or over-40-character table, a tab id, another order type, and a missing payment method before anything is saved (unit-tested). The table is stored as text and rendered by React, so it is escaped. Staff-only action behind the existing staff session check; the customer-only order-type toggles are deliberately not applied to staff. |

## Post-deploy controls

- Revert the merge commits of this REQ to roll back; no data migration is involved.

## Bundled Release Context

- **Core tracked release:** `REQ-145`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** housekeeping commits since `origin/main` (listed in `compliance/pending-releases/BUNDLED-CHANGES-REQ-145.md`)
- **Why bundled here:** REQ-145 (#1235, Kitchen Display oldest first), REQ-146 (#1236, Sit-in & Pay Now) and REQ-147 (#1237, responsive /menu and dashboard) were declared as one bundle on 2026-12-23. They ship through one integration PR and one UAT. The only overlap found at planning (the payment-method grid on the express create-order page) was moved into REQ-146.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-145.
- **Reviewer impact:** approval covers all three REQs.
- **Security / risk impact:** see `security-summary.md` and `risk-assessment.md` in each REQ directory, and register entries R-112 to R-115.
- **Reference:** commit range `origin/main..HEAD`; branch `feat/bundle-kitchen-sitin-responsive`
