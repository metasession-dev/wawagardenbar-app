# Security Evidence Summary — REQ-140

**Date:** 2026-12-14
**Risk class:** MEDIUM

| Control                           | Result            | Evidence                                                                                                                                     |
| --------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS (local)      | `npm audit --audit-level=high` exits 0 after the upgrade; before it, GHSA-qmhq-mh7j-xr7c (critical) and GHSA-77w5-j825-v4qm (high) were open |
| SAST                              | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npx eslint`: 0 errors on changed files. `semgrep` is not installed locally; CI Quality Gates runs it          |
| New dependencies / external calls | PASS              | None new; `mongoose` 8.24.x to 9.13.4 brings `mongodb` 6.20.0 to 7.9.1 (Node >= 20.19; CI and development run Node 22)                       |
| Query-filter handling             | PASS              | No query semantics changed; type-level casts only. The repo's own `sanitizeFilter` usage is untouched                                        |
| Roles / authorisation             | PASS              | No change                                                                                                                                    |

## Data handling

No change to what is stored or processed; no schema change.

## Post-deploy controls

- Revert the merge to roll back; no data migration is involved.
- Watch production logs after deploy for Mongoose validation or hook errors.
