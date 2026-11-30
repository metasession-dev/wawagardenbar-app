---
req: REQ-133
generated_by: e2e-test-engineer
generated_at: 2026-11-30T20:00:00Z
e2e_required: true
spec_path: e2e/critical/menu-availability-missing-prices.spec.ts
---

# E2E scope decision — REQ-133

## Outcome

**E2E required — covered.** One critical spec with three cases passes; the same spec fails on the old code (the switch did nothing).

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered below.
- **Spec path(s):** `e2e/critical/menu-availability-missing-prices.spec.ts`
- **ACs covered:** AC1, AC2, AC3 (AC4 is an operator script with a unit-tested planner)

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-11-30

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-11-30; recorded by the agent from the operator's explicit reply._
