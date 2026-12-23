---
req: REQ-147
generated_by: risk-register-keeper
generated_at: 2026-12-23T16:00:00Z
---

# Risk assessment — REQ-147

## Summary

This REQ opened the following entries in `compliance/risk-register.md` (the repo uses `R-NNN` ids). The residual ratings are the agent's draft; the operator signs them off.

| Risk  | Title                                                                 | Status this cycle                                    | Residual L × I |
| ----- | --------------------------------------------------------------------- | ---------------------------------------------------- | -------------- |
| R-114 | A responsive change breaks desktop layout or an existing e2e contract | OPEN (opened in REQ-147); controls landed and tested | low × medium   |
| R-115 | A mobile-only control is unreachable or the drawer hides navigation   | OPEN (opened in REQ-147); controls landed and tested | low × medium   |

## Outstanding before any entry can be called MITIGATED

- A CI run of the new e2e specs and the agent-executed UAT.

## Operator sign-off

I have reviewed the risk register entries above and confirm:

- [ ] Each entry's residual rating is defensible given the controls landing in this REQ.
- [ ] No risk was downgraded without evidence (control demonstrated effective via tests).
- [ ] OPEN entries have follow-up tracking (issue / deadline / next-review-due).

**Reviewer:** <operator-name>
**Date:** <YYYY-MM-DD>
