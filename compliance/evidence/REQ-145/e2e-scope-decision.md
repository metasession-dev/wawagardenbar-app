---
req: REQ-145
generated_by: e2e-test-engineer
generated_at: 2026-12-23T16:00:00Z
e2e_required: true
spec_path: e2e/critical/kitchen-display-oldest-first.spec.ts
---

# E2E scope decision — REQ-145

## Outcome

**E2E required — covered.** Specs were written and run against the real app and a disposable database; `test-plan.md` maps them to the ACs.

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered.
- **Spec path(s):** e2e/critical/kitchen-display-oldest-first.spec.ts
- **ACs covered:** kitchen-display-oldest-first 2/2 (AC1 oldest first whatever the status; AC4 a status change keeps the card where it is). AC2 and AC3 are proved by the unit tests: the display sorts with one pure function, and inserting an order through the database raises no socket event.
- **Not covered by a screenshot (asserted on DOM or URL state):** see `.e2e-evidence-wired` note in `test-execution-summary.md`.

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-23

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-23; recorded by the agent from the operator's explicit reply ("approved")._
