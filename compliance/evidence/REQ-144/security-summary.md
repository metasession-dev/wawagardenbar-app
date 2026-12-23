# Security Evidence Summary — REQ-144

**Date:** 2026-12-22
**Risk class:** MEDIUM

| Control                           | Result | Evidence                                                                                                                                                                                                                                          |
| --------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS   | Quality Gates green on PR #1217 after the `papaparse` bump (GHSA-2m3w-6mh6-8j3w, a pre-existing finding in a dependency this REQ does not use); no other dependency changed                                                                       |
| SAST                              | PASS   | CI Quality Gates (semgrep) green on PR #1217                                                                                                                                                                                                      |
| New dependencies / external calls | PASS   | None                                                                                                                                                                                                                                              |
| Authentication surface            | PASS   | No change to sign-in                                                                                                                                                                                                                              |
| Roles / authorisation             | PASS   | Item actions are limited to csr, manager, admin, super-admin and kitchen (`updateOrderItemsKitchenStatusAction`; unit-tested); the write is conditional on order status, item count and menu item ids, so a stale or forged index changes nothing |
| Data handling                     | PASS   | No new personal data; one optional field `kitchenStatus` on order items. An audit log entry `order.items.kitchen_status` records each item action                                                                                                 |

## Post-deploy controls

- Revert the merge to roll back; orders with item statuses keep the field, which older code ignores, and the order status is unchanged by the revert. Watch for orders whose items and order status disagree (R-109) and for repeated customer status messages (R-111).

## Bundled Release Context

- **Core tracked release:** `REQ-143`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** housekeeping commits since `origin/main` (listed in `compliance/pending-releases/BUNDLED-CHANGES-REQ-143.md`)
- **Why bundled here:** REQ-143 (#1216, staff alert sound) and REQ-144 (#1215, per-item kitchen processing) were declared as one bundle at planning time (`Bundles: #1215, #1216`). They ship through one integration PR (#1217) and one UAT. REQ-144 depends on REQ-143's acknowledge-on-process hook, and both edit `app/actions/admin/order-management-actions.ts` in different functions.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-143.
- **Reviewer impact:** approval covers both REQs.
- **Security / risk impact:** see `security-summary.md` and `risk-assessment.md` in each REQ directory, and register entries R-105 to R-111.
- **Reference:** commit range `origin/main..HEAD`; integration PR #1217 (merge commit `fd94e1c1`)
