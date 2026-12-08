---
req: REQ-139
generated_by: e2e-test-engineer
generated_at: 2026-12-06T10:02:52Z
e2e_required: true
spec_path: e2e/critical/partial-payment-item-selection.spec.ts, e2e/critical/daily-report-unpaid-and-prior-days.spec.ts
---

# E2E scope decision — REQ-139

## Outcome

**E2E required — covered.** Two new critical-tier specs and two updated existing specs; all pass on an isolated local stack.

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered below.
- **Spec path(s):** `e2e/critical/partial-payment-item-selection.spec.ts` (AC1–AC6), `e2e/critical/daily-report-unpaid-and-prior-days.spec.ts` (AC7–AC11). Updated: `e2e/critical/daily-report-payments.spec.ts`, `e2e/critical/partial-payments.spec.ts` (typed amount replaced by ticking items). Helpers: `e2e/helpers/payment-item-picker.ts`, `e2e/helpers/partial-payment-items-seed.ts`.
- **ACs covered:** AC1–AC11 in e2e. AC12 (range report / export parity) is covered by unit tests (`__tests__/lib/report-export.item-buckets.test.ts`; a file download has no UI surface to assert). AC13 (portion cost) by unit tests. AC14 (30 Oct production data) is verified manually in UAT, not reproducible in a seeded test.
- **Tier:** critical (Must-priority payment and report accuracy).
- **Local result:** 14/14 new tests and 23/23 neighbouring existing specs passed (isolated mongo:7 + worktree dev server, 1 worker, no CI E2E job running). The full regression pack is left to CI.
- **Defects found while testing:** the order pay dialog could not scroll, which hid the submit button below the viewport (fixed in this REQ); the submit button was disabled when no item was ticked, so the AC4 inline error could never show (fixed).

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

- [x] Verdict matches the scope of this REQ.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-06

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-06; recorded by the agent from the operator's explicit reply._
