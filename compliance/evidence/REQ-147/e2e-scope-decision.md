---
req: REQ-147
generated_by: e2e-test-engineer
generated_at: 2026-12-23T16:00:00Z
e2e_required: true
spec_path: e2e/critical/responsive-layout-menu.spec.ts, e2e/critical/responsive-layout-dashboard.spec.ts
---

# E2E scope decision — REQ-147

## Outcome

**E2E required — covered.** Specs were written and run against the real app and a disposable database; `test-plan.md` maps them to the ACs.

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered.
- **Spec path(s):** e2e/critical/responsive-layout-menu.spec.ts, e2e/critical/responsive-layout-dashboard.spec.ts
- **ACs covered:** responsive-layout-menu 9/9 and responsive-layout-dashboard 43/43 (AC9 drawer at 375 and 768 and the sidebar at 1280; AC11 header fits at 375; AC10 13 dashboard pages at 3 widths with no sideways overflow). The overflow check found four real problems, fixed in the e2e commit: Kitchen Display header, order filter row, rewards rate buttons, units form scroller.
- **Not covered by a screenshot (asserted on DOM or URL state):** see `.e2e-evidence-wired` note in `test-execution-summary.md`.

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-23

_Approved by metasession-dev (Metassession Dev) in the Claude Code session on 2026-12-23; recorded by the agent from the operator's explicit reply ("approved")._
