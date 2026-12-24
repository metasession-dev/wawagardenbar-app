---
req: REQ-148
generated_by: e2e-test-engineer
generated_at: 2026-12-24T14:00:00Z
e2e_required: true
spec_path: e2e/critical/kitchen-only-processing.spec.ts, e2e/critical/kitchen-item-completion.spec.ts
---

# E2E scope decision — REQ-148

## Outcome

**E2E required — covered.** Specs were written and run against the real app and a disposable database; `test-plan.md` maps them to the ACs.

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered.
- **Spec path(s):** e2e/critical/kitchen-only-processing.spec.ts (AC1, AC9, AC11), e2e/critical/kitchen-item-completion.spec.ts (AC3 to AC8, AC10).
- **ACs covered:** AC1, AC3 to AC11 in e2e. AC2 (the server refuses a progress status outside the Kitchen Display) has no UI to drive; it is covered by `__tests__/actions/order-status-processing-guard-req148.test.ts` (recorded as an explicit exemption, not an omission).
- **Existing specs updated:** the inventory, tab, refund, staff, WhatsApp and kitchen-item specs that pressed removed buttons or processed from the Orders page (list in `test-execution-summary.md`). None deleted.

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-24

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-24; recorded by the agent from the operator's explicit reply ("approved")._
