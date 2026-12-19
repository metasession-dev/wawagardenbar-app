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

- **E2E run of the updated spec (`SKIPPED`, flagged for the reviewer):** the Feature In-Scope E2E job was skipped on PR #1201 and the spec has not run on a local isolated stack in this session. It first runs on the release PR (critical tier). Honest gap: no run result for the new `[REQ-142][AC5][AC6]` test exists yet.
- **Visual regression (`NOT_NEEDED`):** none configured.

**Skill invocation:** `e2e-test-engineer` was invoked in Phase 2 on 2026-12-19 and the spec update followed; `requirements-aligner`, `adr-author` and `risk-register-keeper` were applied at Stage 1.

## Gate results

| Gate               | Result  | Details                                                              |
| ------------------ | ------- | -------------------------------------------------------------------- |
| Dependency audit   | PASS    | Green on PR #1201 after PR #1202 (vite advisory GHSA-p4f5-76q4-ffq7) |
| TypeScript         | PASS    | `npx tsc --noEmit`: 0 errors                                         |
| ESLint             | PASS    | 0 errors (warnings only)                                             |
| Unit + integration | PASS    | `npx vitest run`: 290 files passed, 2805 tests passed, 6 skipped     |
| E2E (updated spec) | SKIPPED | Not run yet, see exemptions                                          |
| SAST (semgrep)     | PASS    | CI Quality Gates green on PR #1201 (run 50482766221)                 |

## UI regression sweep

The locked "Always on" section and the `whatsapp-locked-verification_pin` test id are gone. `grep` of `e2e/` for `whatsapp-locked` found only the updated spec, which now asserts the absence.

## E2E failures & triage

| Spec / check                                            | Source                    | Classification                                   | Evidence                                                                                                         | Disposition                                        | Reference |
| ------------------------------------------------------- | ------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------- |
| `Dependency Audit` (vite, critical GHSA-p4f5-76q4-ffq7) | PR #1201, run 50480346716 | external (new advisory, unrelated to the change) | `npm audit` reported the critical on `vite@8.3.4`, a dev dependency, on every PR; no code of this REQ touches it | Fixed by PR #1202 (vite 8.4.4); #1201 re-run green | #1176     |

**Final assessment:** AC1 to AC4 and AC6 to AC8 are proved by unit tests. AC5 and AC6 are also covered by the updated critical e2e spec, which has not yet run (flagged above). Remaining #1176 items (1, 2, 7, 8, 9) are out of scope and stay open.
