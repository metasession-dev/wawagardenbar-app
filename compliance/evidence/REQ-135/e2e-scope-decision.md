---
req: REQ-135
generated_by: e2e-test-engineer
generated_at: 2026-11-30T20:00:00Z
e2e_required: true
spec_path: e2e/critical/express-pickup-and-admin-toast.spec.ts
---

# E2E scope decision — REQ-135

## Outcome

**E2E required — covered.** One critical spec (two cases) passes; both cases fail on the old code.

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered below.
- **Spec path(s):** `e2e/critical/express-pickup-and-admin-toast.spec.ts`
- **ACs covered:** AC1, AC3 (AC2 is covered by unit tests)

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-01

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-01; recorded by the agent from the operator's explicit reply._

_Re-approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-01 after change request 1 (toast assertions made robust in the REQ-135 and REQ-125 specs; no product change); recorded by the agent from the operator's explicit reply._
