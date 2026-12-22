# Security Evidence Summary — REQ-143

**Date:** 2026-12-22
**Risk class:** MEDIUM

| Control                           | Result | Evidence                                                                                                                                                                                                                                  |
| --------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS   | Quality Gates green on PR #1217 after the `papaparse` bump (GHSA-2m3w-6mh6-8j3w, a pre-existing finding in a dependency this REQ does not use); no other dependency changed                                                               |
| SAST                              | PASS   | CI Quality Gates (semgrep) green on PR #1217                                                                                                                                                                                              |
| New dependencies / external calls | PASS   | None                                                                                                                                                                                                                                      |
| Authentication surface            | PASS   | No change to sign-in                                                                                                                                                                                                                      |
| Roles / authorisation             | PASS   | Reading and saving the maximum ring time is limited to admin and super-admin (`getAlertSoundSettingsAction`, `updateAlertSoundSettingsAction`; unit-tested); the acknowledge-on-process call never throws and cannot fail an order action |
| Data handling                     | PASS   | The `staff-notification` socket signal stays content-free; the alert text is not sent over the socket. The new setting holds one integer (0 to 120), validated and never clamped                                                          |

## Post-deploy controls

- Revert the merge to roll back. The stored `staff-alert-sound` setting defaults to 0 (ring until acknowledged) if the key is absent. Watch for staff reports of an alert missing for an unprocessed order (R-105) and for sound reports from kitchen screens (R-106).

## Bundled Release Context

- **Core tracked release:** `REQ-143`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** housekeeping commits since `origin/main` (listed in `compliance/pending-releases/BUNDLED-CHANGES-REQ-143.md`)
- **Why bundled here:** REQ-143 (#1216, staff alert sound) and REQ-144 (#1215, per-item kitchen processing) were declared as one bundle at planning time (`Bundles: #1215, #1216`). They ship through one integration PR (#1217) and one UAT. REQ-144 depends on REQ-143's acknowledge-on-process hook, and both edit `app/actions/admin/order-management-actions.ts` in different functions.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-143.
- **Reviewer impact:** approval covers both REQs.
- **Security / risk impact:** see `security-summary.md` and `risk-assessment.md` in each REQ directory, and register entries R-105 to R-111.
- **Reference:** commit range `origin/main..HEAD`; integration PR #1217 (merge commit `fd94e1c1`)
