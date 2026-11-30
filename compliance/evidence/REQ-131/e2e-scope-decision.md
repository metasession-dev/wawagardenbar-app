---
req: REQ-131
generated_by: e2e-test-engineer
generated_at: 2026-11-30T15:50:00Z
e2e_required: true
spec_path: e2e/critical/data-export-whatsapp-data.spec.ts, e2e/critical/messaging-health.spec.ts, e2e/critical/whatsapp-template-status.spec.ts
---

# E2E scope decision — REQ-131

## Outcome

**E2E required — covered.** Three critical-tier specs were written and pass; a targeted UI regression sweep of the nearby specs passes.

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered below.
- **Spec path(s):** `e2e/critical/data-export-whatsapp-data.spec.ts` (AC1, AC2), `e2e/critical/messaging-health.spec.ts` (AC3), `e2e/critical/whatsapp-template-status.spec.ts` (AC4, AC5)
- **ACs covered:** AC1 to AC5. AC6 and AC7 are documents reviewed by the operator. AC2 (retention) and AC4's webhook half are transport-layer (no screen): they have no screenshot and are proved by the assertions in the test execution summary.

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-11-30

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-11-30; recorded by the agent from the operator's explicit reply._
