---
req: REQ-148
generated_by: risk-register-keeper
generated_at: 2026-12-24T14:00:00Z
---

# Risk assessment — REQ-148

## Summary

This REQ opened the following entries in `compliance/risk-register.md` (the repo uses `R-NNN` ids). The residual ratings are the agent's draft; the operator signs them off.

| Risk  | Title                                                                        | Status this cycle                                    | Residual L × I |
| ----- | ---------------------------------------------------------------------------- | ---------------------------------------------------- | -------------- |
| R-116 | Customers lose the preparing, ready and out-for-delivery progress messages   | OPEN (opened in REQ-148); accepted by the operator   | medium × low   |
| R-117 | The Orders page cannot correct a stuck order; the public API route remains   | OPEN (opened in REQ-148); API route left unchanged   | low × medium   |
| R-118 | The new Completed step or the legacy path leaves an order stuck on the board | OPEN (opened in REQ-148); controls landed and tested | low × medium   |

## Outstanding before any entry can be called MITIGATED

- A CI run of the new e2e specs and the agent-executed UAT. One defect was found and fixed by the local e2e run (the order schema rejected the `completed` item status); a schema test now guards it.

## Operator sign-off

I have reviewed the risk register entries above and confirm:

- [ ] Each entry's residual rating is defensible given the controls landing in this REQ.
- [ ] No risk was downgraded without evidence (control demonstrated effective via tests).
- [ ] OPEN entries have follow-up tracking (issue / deadline / next-review-due).

**Reviewer:** <operator-name>
**Date:** <YYYY-MM-DD>
