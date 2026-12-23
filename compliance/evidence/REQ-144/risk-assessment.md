---
req: REQ-144
generated_by: risk-register-keeper
generated_at: 2026-12-22T14:05:23Z
---

# Risk assessment — REQ-144

## Summary

This REQ opened the following entries in `compliance/risk-register.md` (the repo uses `R-NNN` ids, not `RISK-NNN`). No residual rating was changed.

Status wording: the register rows still read "OPEN (to be MITIGATED when REQ-144 merges)". The code merged to `develop` in PR #1217 (fd94e1c1). The controls below are landed and were run locally (unit tests on every commit; e2e against a disposable database). CI has not yet run the new e2e specs (the feature e2e job was skipped on the PR and on `develop`), and the human UAT has not run, so this assessment proposes the status but does not flip the register. The operator decides at sign-off.

| Risk  | Title                                                     | Status this cycle                                                                             | Residual L × I           | Evidence                                                                                                                                                                                                                                   |
| ----- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R-109 | Item states and the order status disagree                 | OPEN (opened in REQ-144); controls landed and tested, proposed MITIGATED after CI e2e and UAT | low × medium (unchanged) | `__tests__/lib/order-item-status.test.ts`, `__tests__/actions/kitchen/order-item-actions.test.ts`; e2e `kitchen-item-processing.spec.ts` and `-legacy.spec.ts` (11/11 across the three specs, locally)                                     |
| R-110 | A stale or wrong item index changes the wrong item        | OPEN (opened in REQ-144); controls landed and tested                                          | low × medium (unchanged) | conditional write on status, item count and `menuItemId` in `app/actions/kitchen/order-item-actions.ts`; unit test above; e2e `kitchen-item-processing-realtime.spec.ts` (stale action refused)                                            |
| R-111 | A customer receives repeated or premature status messages | OPEN (opened in REQ-144); mitigated in part                                                   | low × medium (unchanged) | item actions never notify; the derived order change goes through `updateOrderStatusAction`, so one status history entry per status (checked in e2e through `statusHistory`). The customer message count itself is not asserted by any test |

## Framework cross-references

- ISO27001.A.8.25 — R-109, R-110, R-111; ISO27001.A.5.34 and GDPR.Art-5(1)(a) — R-111
- SOC2.CC7.1 — R-109, R-110; SOC2.CC2.3 — R-111

## Outstanding before any entry can be called MITIGATED

- A CI run of the new e2e specs (not run on PR #1217 or `develop`).
- Agent-executed UAT with two browser contexts standing in for two screens (accepted limit in the REQ-143 `uat-briefing.md` section 9).
- No test asserts the customer status message count (R-111), and REQ-144 AC11 (edit carry-over) is unit-tested only.

## Operator sign-off

I have reviewed the risk register entries above and confirm:

- [x] Each entry's residual rating is defensible given the controls landing in this REQ.
- [x] No risk was downgraded without evidence (control demonstrated effective via tests).
- [x] OPEN entries have follow-up tracking (issue / deadline / next-review-due).

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-22

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-22; recorded by the agent from the operator's explicit reply._
