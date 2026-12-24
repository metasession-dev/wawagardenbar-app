# Security Evidence Summary — REQ-148

**Date:** 2026-12-24
**Risk class:** MEDIUM

| Control                           | Result     | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS       | `npm audit --audit-level=high`: no high or critical; no dependency changed                                                                                                                                                                                                                                                                                                                                                                                                                |
| SAST                              | PENDING CI | semgrep is not installed locally; CI Quality Gates runs it                                                                                                                                                                                                                                                                                                                                                                                                                                |
| New dependencies / external calls | PASS       | None                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Authentication surface            | PASS       | No change to sign-in or roles                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Change-specific review            | PASS       | The change narrows what a client can do: the status action refuses `preparing`, `ready`, `out-for-delivery`, `delivered` and `completed` unless the call is inside the server-side Kitchen Display marker (`lib/kitchen-processing-context.ts`), so a forged request from the Orders page or a script with a staff session cannot skip the item steps. Role checks are unchanged. Known remainder: the API-key route `PATCH /api/public/orders/[orderId]` is outside this change (R-117). |

## Post-deploy controls

- Revert the merge commits of this REQ to roll back; no data migration is involved. Orders saved before this release keep working (legacy preparing, ready and delivered orders can still be finished).

## Bundled Release Context

- **Core tracked release:** `REQ-145`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** housekeeping commits since `origin/main` (listed in `compliance/pending-releases/BUNDLED-CHANGES-REQ-145.md`)
- **Why bundled here:** REQ-145 (#1235, Kitchen Display oldest first), REQ-146 (#1236, Sit-in & Pay Now), REQ-147 (#1237, responsive /menu and dashboard) and REQ-148 (#1246, the Kitchen Display is the only order-processing path) ship as one bundle. REQ-148 joined on 2026-12-24 at the operator's request ("i want these changes to ride along with #1242"). They ship through one release PR (#1242) and one UAT.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-145.
- **Reviewer impact:** approval covers all four REQs.
- **Security / risk impact:** see `security-summary.md` and `risk-assessment.md` in each REQ directory, and register entries R-112 to R-118.
- **Reference:** commit range `origin/main..HEAD`; branch `feat/REQ-148-kitchen-only-processing`
