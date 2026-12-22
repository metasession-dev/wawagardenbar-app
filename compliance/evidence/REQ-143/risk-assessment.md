---
req: REQ-143
generated_by: risk-register-keeper
generated_at: 2026-12-22T14:05:23Z
---

# Risk assessment — REQ-143

## Summary

This REQ opened the following entries in `compliance/risk-register.md` (the repo uses `R-NNN` ids, not `RISK-NNN`). No residual rating was changed.

Status wording: the register rows still read "OPEN (to be MITIGATED when REQ-143 merges)". The code merged to `develop` in PR #1217 (fd94e1c1). The controls below are landed and were run locally (unit tests on every commit; e2e against a disposable database). CI has not yet run the new e2e specs (the feature e2e job was skipped on the PR and on `develop`), and the human UAT has not run, so this assessment proposes the status but does not flip the register. The operator decides at sign-off.

| Risk  | Title                                                                              | Status this cycle                                                                             | Residual L × I           | Evidence                                                                                                                                                                                                                                                                     |
| ----- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-105 | Alert cleared, or never raised, while its order still needs staff                  | OPEN (opened in REQ-143); controls landed and tested, proposed MITIGATED after CI e2e and UAT | low × high (unchanged)   | `__tests__/services/staff-notification-order-processed.test.ts`, `__tests__/actions/order-status-notify-call-site.test.ts`; e2e `staff-alert-clear-on-process.spec.ts` 8/8 locally                                                                                           |
| R-106 | Sound does not ring in a frozen or discarded tab, or when audio is blocked         | OPEN (opened in REQ-143); mitigated in part only                                              | medium × low (unchanged) | `__tests__/lib/alert-ring-controller.test.ts`, `__tests__/lib/alert-ring.test.ts`; e2e `staff-alert-ring.spec.ts` 9/9 locally (hidden tab, blocked audio, enable control). A frozen or discarded tab cannot be rung by any code; the real-browser step stays in the UAT pack |
| R-107 | A status route does not clear the alert at once, so the sound rings up to a minute | OPEN (opened in REQ-143); controls landed and tested                                          | low × low (unchanged)    | escalation backstop (`system:order-processed`) in `services/staff-notification-service.ts`; unit test above; e2e backstop test (about 1 minute through the real scheduler)                                                                                                   |
| R-108 | Maximum ring time set so alerts are effectively muted                              | OPEN (opened in REQ-143); controls landed and tested                                          | low × low (unchanged)    | `__tests__/lib/staff-alert-sound-rules.test.ts` (0 to 120, invalid rejected, never clamped); e2e `staff-alert-sound-settings.spec.ts` 4/4 locally                                                                                                                            |

## Framework cross-references

- ISO27001.A.8.25 — R-105, R-106, R-107, R-108
- SOC2.CC7.2 — R-105, R-106; SOC2.CC7.3 — R-105; SOC2.CC6.1, CC8.1 — R-108

## Outstanding before any entry can be called MITIGATED

- A CI run of the new e2e specs (the feature e2e job did not run on PR #1217 or on `develop`).
- Agent-executed UAT (the only UAT; it cannot hear audio or test a real hidden tab, an accepted limit in `uat-briefing.md` section 9).
- Not run anywhere yet: `whatsapp-order-tracking`, the inventory delta specs and `inventory-deduction-checkout` (they need seed data the local database lacked).

## Operator sign-off

I have reviewed the risk register entries above and confirm:

- [x] Each entry's residual rating is defensible given the controls landing in this REQ.
- [x] No risk was downgraded without evidence (control demonstrated effective via tests).
- [x] OPEN entries have follow-up tracking (issue / deadline / next-review-due).

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-22

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-22; recorded by the agent from the operator's explicit reply._
