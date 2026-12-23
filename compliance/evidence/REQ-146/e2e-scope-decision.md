---
req: REQ-146
generated_by: e2e-test-engineer
generated_at: 2026-12-23T16:00:00Z
e2e_required: true
spec_path: e2e/critical/express-sit-in-pay-now.spec.ts
---

# E2E scope decision — REQ-146

## Outcome

**E2E required — covered.** Specs were written and run against the real app and a disposable database; `test-plan.md` maps them to the ACs.

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered.
- **Spec path(s):** e2e/critical/express-sit-in-pay-now.spec.ts
- **ACs covered:** express-sit-in-pay-now 4/4 (AC1, AC2, AC8 option offered, table required, Pay Now unchanged; AC3, AC5 saved as a paid dine-in order with the trimmed table and no tab; AC6 table label on the Kitchen Display and Dashboard > Orders; AC7 a long table wraps in a 375px card). AC4 and AC9 are unit-tested at the server action.
- **Not covered by a screenshot (asserted on DOM or URL state):** see `.e2e-evidence-wired` note in `test-execution-summary.md`.

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-23

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-23; recorded by the agent from the operator's explicit reply ("approved")._
