# Security Evidence Summary — REQ-137

**Date:** 2026-11-30
**Risk class:** HIGH

| Control                           | Result            | Evidence                                                                                                               |
| --------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | See gates         | No dependency added or changed by this REQ                                                                             |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npm run lint`: 0 errors. `semgrep` runs in CI                                           |
| New dependencies / external calls | PASS              | None                                                                                                                   |
| Rate limit bypass                 | PASS              | A spoofed `x-real-ip` and a leading `x-forwarded-for` entry no longer buy a new bucket (unit `client-ip.test.ts`, e2e) |
| Brute force                       | PASS              | Sign-in PIN attempts keep their own per-phone limits; the per-address limit is 30 a minute                             |

## Data handling

No personal data is added, moved or removed (the client address is held in memory for the minute window, as before).

## Post-deploy controls

- Revert the merge to roll back; there is no schema or data change.
- Operator: confirm Railway puts the client address last in `x-forwarded-for`; if more than one proxy appends, set `TRUSTED_PROXY_HOPS` (default 1). Check after deploy that signing in from two different networks is not limited together.

## Bundled Release Context

- **Core tracked release:** `REQ-131`
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** the operator asked on 2026-11-30 that this change ship in the REQ-131 release; REQ-131 had not been submitted for UAT review, so the bundle was declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for this REQ.
- **Reviewer impact:** approval covers REQ-131 and all of its co-tracked members, including REQ-137 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md` and R-95 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
