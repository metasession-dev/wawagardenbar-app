---
req: REQ-131
generated_by: risk-register-keeper
generated_at: 2026-11-30T15:50:00Z
---

# Risk assessment — REQ-131

## Summary

This REQ opened the following entries in `compliance/risk-register.md`. The residual ratings are drafts for the operator to sign off.

| RISK-NNN | Title                                                                               | Status this cycle         | Residual L × I  |
| -------- | ----------------------------------------------------------------------------------- | ------------------------- | --------------- |
| R-88     | Deletion or export is incomplete or over-broad                                      | OPEN (opened in this REQ) | low × high      |
| R-89     | The retention job purges the wrong rows, or silently stops running                  | OPEN (opened in this REQ) | low × medium    |
| R-90     | A failing token or rejected template goes unnoticed, or alerts are ignored as noise | OPEN (opened in this REQ) | medium × medium |
| R-91     | The health page or alerts expose message content or secrets                         | OPEN (opened in this REQ) | low × medium    |

## Framework cross-references

- GDPR.Art-5(1)(e), Art-15, Art-17, Art-25, Art-32: R-88, R-89, R-91
- ISO27001.A.5.34, A.8.10, A.8.12, A.8.13, A.8.24: R-88, R-89, R-91
- ISO27001.A.5.30, A.8.16; SOC2.CC7.2, A1.2: R-90
- SOC2.C1.1, C1.2, CC6.1, P4.3: R-88, R-89, R-91

## Operator sign-off

I have reviewed the risk register entries above and confirm:

- [x] Each entry's residual rating is defensible given the controls landing in this REQ.
- [x] No risk was downgraded without evidence (control demonstrated effective via tests).
- [x] OPEN entries have follow-up tracking (issue / deadline / next-review-due).

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-11-30

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-11-30; recorded by the agent from the operator's explicit reply._
