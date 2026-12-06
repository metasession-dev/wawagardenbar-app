---
req: REQ-139
generated_by: risk-register-keeper
generated_at: 2026-12-06T10:07:19Z
---

# Risk assessment — REQ-139

## Summary

This REQ opened the following entries in `compliance/risk-register.md`:

| Risk | Title                                                                                | Status this cycle                                                      | Residual L × I |
| ---- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | -------------- |
| R-97 | A partial payment is recorded for the wrong amount, or the same item is paid twice   | OPEN, controls landed (server recompute, atomic allocation, audit log) | low × medium   |
| R-98 | The Daily Report counts an item twice, or in no bucket, and no longer reconciles     | OPEN, controls landed (single classifier, reconciliation line, tests)  | low × medium   |
| R-99 | Rounding or the half/quarter cost correction changes historical figures unexpectedly | OPEN, report-time correction, no data rewritten                        | low × medium   |

Known residuals carried into UAT: the 30 Oct 2026 legacy payments have no allocation and appear as "unallocated" until a one-off allocation is done (AC14, manual); per-line quantity splitting is not supported; past half/quarter cost figures change by design (R-99).

## Framework cross-references

- ISO27001.A.8.25 — R-97
- SOC2.CC6.1, SOC2.CC8.1 — R-97, R-98

## Operator sign-off

I have reviewed the risk register entries above and confirm:

- [ ] Each entry's residual rating is defensible given the controls landing in this REQ.
- [ ] No risk was downgraded without evidence (control demonstrated effective via tests).
- [ ] OPEN entries have follow-up tracking (issue / deadline / next-review-due).

**Reviewer:** <operator-name>
**Date:** <YYYY-MM-DD>
