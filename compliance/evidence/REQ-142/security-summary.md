# Security Evidence Summary — REQ-142

**Date:** 2026-12-19
**Risk class:** HIGH

| Control                           | Result            | Evidence                                                                                                                              |
| --------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit                  | PASS              | Quality Gates green on PR #1201 after the vite advisory fix (PR #1202, GHSA-p4f5-76q4-ffq7, dev dependency)                           |
| SAST                              | PASS              | CI Quality Gates (semgrep) green on PR #1201                                                                                          |
| New dependencies / external calls | PASS              | None                                                                                                                                  |
| Authentication surface            | PASS (controlled) | The PIN can now be switched off by an admin: lock-out confirmation, audit log, no incident, master switch never suppresses it (R-102) |
| Roles / authorisation             | PASS              | Settings actions keep their admin and super-admin role gate (unit-tested)                                                             |

## Post-deploy controls

- Revert the merge to roll back; settings stored with a switch off simply default to on once the key is removed.
- Watch the messaging health page for `suppressed_admin_disabled` counts and the incidents page for `ACCOUNT_NOT_REGISTERED`.
