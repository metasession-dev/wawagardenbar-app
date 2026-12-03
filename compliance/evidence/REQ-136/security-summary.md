# Security Evidence Summary — REQ-136

**Date:** 2026-11-30
**Risk class:** HIGH

| Control                           | Result            | Evidence                                                                                                                                               |
| --------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dependency audit                  | See gates         | No dependency added or changed by this REQ                                                                                                             |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npm run lint`: 0 errors. `semgrep` runs in CI                                                                           |
| New dependencies / external calls | PASS              | None                                                                                                                                                   |
| Authorization                     | PASS              | A session holds only its role's scopes; unknown roles hold none; customer is refused on every write scope (unit `api-session-scopes.test.ts`, e2e 403) |
| Existing key auth                 | PASS              | Unchanged; the API contract spec passes                                                                                                                |

## Data handling

No personal data is added, moved or removed.

## Post-deploy controls

- Revert the merge to roll back; there is no schema or data change.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-136 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and R-94 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
