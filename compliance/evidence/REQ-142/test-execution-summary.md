# Test Execution Summary — REQ-142

**Date:** 2026-12-19
**Implementation branch:** `fix/1176-whatsapp-remediation` (merged by PR #1201)
**Risk class:** HIGH

CI as of: 50484581631 @ 32519cae (develop CI Pipeline success; Compliance Evidence Upload 50484581635 success), 2026-12-19.

## Test design

**Layers planned:** unit, type-check, lint, e2e (UI, settings page), UAT.

**Layers covered:** unit ✓ (`__tests__/lib/whatsapp-notification-catalogue.test.ts`, `whatsapp-send-gate.test.ts`, `whatsapp-error-mapping.test.ts`, `whatsapp-order-status-v1-retired.test.ts`, `whatsapp-template-contract.test.ts`, `__tests__/services/whatsapp-inbound-service.classify.test.ts`, `whatsapp-inbound-service.routing.test.ts`, `__tests__/actions/auth/send-whatsapp-pin.test.ts`); e2e: updated `e2e/critical/whatsapp-notification-settings.spec.ts` (critical tier), see exemptions; visual regression `NOT_NEEDED` (none configured).

**Tiers:** the settings spec is in the `critical` tier; it runs on the release PR gate.

**Exemptions:**

- **E2E run of the updated spec:** ran for the first time on release PR #1204 (critical tier, run 50509537322): 524 passed, 0 failed. This includes the `[REQ-142][AC5][AC6]` settings test. An earlier run of #1204 (50491679485) had one failure, `REQ-095` in `daily-report-business-date-selection.spec.ts`, which this REQ does not touch; it passed on the re-run.
- **Visual regression (`NOT_NEEDED`):** none configured.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-12-19 and the spec update followed; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1.

## Gate results

| Gate               | Result  | Details                                                              |
| ------------------ | ------- | -------------------------------------------------------------------- |
| Dependency audit   | PASS    | Green on PR #1201 after PR #1202 (vite advisory GHSA-p4f5-76q4-ffq7) |
| TypeScript         | PASS    | `npx tsc --noEmit`: 0 errors                                         |
| ESLint             | PASS    | 0 errors (warnings only)                                             |
| Unit + integration | PASS    | `npx vitest run`: 290 files passed, 2805 tests passed, 6 skipped     |
| E2E (critical tier) | PASS    | Release PR #1204, run 50509537322: 524 passed, 0 failed              |
| SAST (semgrep)     | PASS    | CI Quality Gates green on PR #1201 (run 50482766221)                 |

## UI regression sweep

The locked "Always on" section and the `whatsapp-locked-verification_pin` test id are gone. `grep` of `e2e/` for `whatsapp-locked` found only the updated spec, which now asserts the absence.

## E2E failures & triage

No e2e failure is attributable to this REQ. The one failure seen on the first #1204 run (`REQ-095`, time-of-day dependent, unrelated spec) passed on the re-run. The earlier `Dependency Audit` failure on PR #1201 (vite advisory GHSA-p4f5-76q4-ffq7) was a dependency gate, not an e2e test; it was fixed by PR #1202.

**Final assessment:** AC1 to AC4 and AC6 to AC8 are proved by unit tests. AC5 and AC6 are also covered by the updated critical e2e spec, which passed on the release PR gate (524 passed, 0 failed). Remaining #1176 items (1, 2, 7, 8, 9) are out of scope and stay open.
