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

- [x] Each entry's residual rating is defensible given the controls landing in this REQ.
- [x] No risk was downgraded without evidence (control demonstrated effective via tests).
- [x] OPEN entries have follow-up tracking (issue / deadline / next-review-due).

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-23

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-23; recorded by the agent from the operator's explicit reply ("approved")._
