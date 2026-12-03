# Security Evidence Summary — REQ-135

**Date:** 2026-11-30
**Risk class:** MEDIUM

| Control                           | Result            | Evidence                                                                                                                       |
| --------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Dependency audit                  | PASS              | `npm audit --omit=dev --audit-level=high`: no high or critical findings; no dependency was added or changed                    |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npm run lint`: 0 errors. `semgrep` is not installed locally; CI Quality Gates runs it on the PR |
| Input handling                    | PASS              | The pickup time is now parsed and rejected when unreadable, before any order is created (unit)                                 |
| Authentication and roles          | PASS              | No change; Express Create Order keeps its role gate                                                                            |
| New dependencies / external calls | PASS              | None                                                                                                                           |

## Data handling

No personal data is added, moved or removed. A Pickup order stores the same customer details as before.

## Post-deploy controls

- Revert the merge to roll back; there is no schema or data change.
- The `sonner` package stays installed and is no longer imported by app code; removing it is a later clean-up.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-135 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and the risk register in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
