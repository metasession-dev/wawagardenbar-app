# Security Evidence Summary — REQ-133

**Date:** 2026-11-30
**Risk class:** MEDIUM

| Control                           | Result            | Evidence                                                                                                                       |
| --------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Dependency audit                  | PASS              | `npm audit --omit=dev --audit-level=high`: no high or critical findings; no dependency was added or changed                    |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npm run lint`: 0 errors. `semgrep` is not installed locally; CI Quality Gates runs it on the PR |
| Who can switch availability       | PASS              | Admin and super-admin only (unchanged); a csr session is refused (unit)                                                        |
| Prices are never overwritten      | PASS              | A stored show or happy hour price, including 0, is kept; only a missing one is set, to the item's own price (unit, e2e)        |
| Audit                             | PASS              | Each switch writes one `menu.update` audit entry with the item name and new state (unit, e2e)                                  |
| Backfill script                   | PASS              | Dry run by default; `--apply` required to write; sets only missing fields; idempotent; operator-run                            |
| New dependencies / external calls | PASS              | None                                                                                                                           |

## Data handling

No personal data is involved: menu items and prices only.

## Post-deploy controls

- Revert the merge to roll back; no schema or data change is made by the code.
- Operator: run `npx tsx scripts/backfill-menu-show-prices.ts` against production (dry run first), review the list, then `--apply`.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-133 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and R-93 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
