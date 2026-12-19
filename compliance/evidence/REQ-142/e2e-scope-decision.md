---
req: REQ-142
generated_by: e2e-test-engineer
generated_at: 2026-12-19T12:00:00Z
e2e_required: true
spec_path: e2e/critical/whatsapp-notification-settings.spec.ts
---

# E2E scope decision — REQ-142

## Outcome

**E2E required — covered.** The settings spec (critical tier) now asserts that nothing is locked, that the PIN, cancelled and refund switches exist, that the master switch leaves the PIN switch enabled, and that switching each off asks first (the PIN dialog says customers cannot sign in).

## Detail

- **`e2e_required`:** true
- **Rationale:** N/A — covered below. The sign-in notice, 133010 mapping, payload routing and v1 retirement are unit-tested (WhatsApp sends are off in the e2e environment).
- **Spec path(s):** `e2e/critical/whatsapp-notification-settings.spec.ts`
- **ACs covered:** AC5, AC6 (AC8 in the master-off assertions)

## Operator sign-off

I have reviewed the e2e-scope verdict above and confirm it matches the actual scope of this REQ's diff.

- [x] The verdict matches the actual scope of this REQ.

**Reviewer:** metasession-dev (Metassession Dev)
**Date:** 2026-12-19
