---
req: REQ-142
generated_by: risk-register-keeper
generated_at: 2026-12-19T12:00:00Z
---

# Risk assessment — REQ-142

## Summary

This REQ opened the following entries in `compliance/risk-register.md`:

| Risk  | Title                                                                            | Status this cycle                          | Residual L × I (draft) |
| ----- | -------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------- |
| R-102 | An admin switches the sign-in PIN off and locks customers out                    | OPEN (opened in this REQ, controls landed) | medium × medium        |
| R-103 | A paid customer gets no cancellation or refund message when its switch is off    | OPEN (opened in this REQ, controls landed) | low × medium           |
| R-104 | Staff alert-number verification codes are suppressed with the Sign-in PIN switch | OPEN (opened in this REQ, controls landed) | low × low              |

Controls landed: lock-out confirmation dialog, master switch never suppresses the PIN, unavailable notice with no incident, high-impact confirmations for cancelled and refund, suppressed sends logged `suppressed_admin_disabled`, and the staff code message now names the switch (R-104).

## Framework cross-references

- ISO27001.A.8.5, A.8.25 — R-102
- SOC2.CC6.1, CC8.1 — R-102
- ISO27001.A.5.34, GDPR.Art-5(1)(a), SOC2.CC2.3 — R-103
- ISO27001.A.8.25, SOC2.CC7.1 — R-104

## Operator sign-off

I have reviewed the risk register entries above and confirm:

- [x] Each entry's residual rating is defensible given the controls landing in this REQ.
- [x] No risk was downgraded without evidence (control demonstrated effective via tests).
- [x] OPEN entries have follow-up tracking (issue / deadline / next-review-due).

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-19
