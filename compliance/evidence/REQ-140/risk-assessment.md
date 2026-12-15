---
req: REQ-140
generated_by: risk-register-keeper
generated_at: 2026-12-14T12:35:10Z
---

# Risk assessment — REQ-140

## Summary

| Risk  | Title                                                                      | Status this cycle                                 | Residual L × I |
| ----- | -------------------------------------------------------------------------- | ------------------------------------------------- | -------------- |
| R-100 | Model middleware or query behaviour regresses after the Mongoose 9 upgrade | OPEN (opened in this REQ)                         | low × medium   |
| R-101 | Critical mongodb driver advisory while the dependency stays on 6.20        | MITIGATED when this REQ merges (audit clean, AC1) | low × low      |

The register uses the `R-NNN` format (`compliance/risk-register.md`).

## Framework cross-references

- ISO 27001 A.8.8, A.8.25, A.8.28: R-100, R-101
- SOC 2 CC7.1, CC8.1: R-101, R-100

## Operator sign-off

I have reviewed the evidence above and confirm it matches this REQ.

- [x] Reviewed and confirmed.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-14
