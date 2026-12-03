---
title: 'Implementation plan — REQ-135'
requirement_id: 'REQ-135'
risk_class: 'MEDIUM'
change_type: 'fix'
authored_by: 'sdlc-implementer (Claude Sonnet 5.5)'
authored_at: '2026-12-01'
---

# Implementation plan — REQ-135

Issues: [#1072](https://github.com/metasession-dev/wawagardenbar-app/issues/1072) (Express Create Order rejects Pickup) and [#1043](https://github.com/metasession-dev/wawagardenbar-app/issues/1043) (admin sonner toasts never render). Declared bundle with [#976](https://github.com/metasession-dev/wawagardenbar-app/issues/976) (REQ-131, the core): the operator asked on 2026-11-30 that these issues ship in the same release. The bundle runs at HIGH (REQ-132).

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (§1, §9), ISO 27001 A.8.25 (§5), GDPR Art. 25 (§6), EU AI Act Art. 11 (§7).

## 1. Goal + acceptance criteria

- **Goal:** Staff can create a Pickup order from Express Create Order, and the admin messages that report success or failure are shown.

### What the code does today (verified)

- `createExpressOrder` in `app/actions/admin/express-actions.ts` builds `pickupDetails: { pickupTime }` behind an `as any` cast. The order model (`models/order-model.ts`) requires `pickupDetails.preferredPickupTime`, so saving fails with "Path 'preferredPickupTime' is required" and no order is created (#1072).
- The app mounts only the `use-toast` Toaster (`components/shared/providers.tsx`). Ten admin and order components import `toast` from `sonner`, so their success and error messages never appear (#1043). Examples: change password, API key revoke, location settings, notification settings, verify payment, stock transfer.

### Decisions for approval

| #   | Decision                                               | Recommendation                                                                                                                                        |
| --- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Pickup time key.**                                   | Write `preferredPickupTime` as a `Date`; reject an unparseable time with a clear message. Remove the `as any` cast for this field.                    |
| D2  | **One toast system.**                                  | Keep `use-toast` (already mounted; REQ-122 moved to it). Add `lib/admin-toast.ts` with `success`, `error`, `warning` and point the ten imports at it. |
| D3  | **Bundle.** Same release, UAT and approval as REQ-131. | Yes (the operator's instruction).                                                                                                                     |

### Acceptance criteria

| AC  | Description (Given / When / Then)                                                                                                                                                             | SRS-ID         | Verification |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------ |
| AC1 | **Given** staff on Express Create Order with one item, **When** they choose Pickup, enter a time, name and phone and press Create Order, **Then** the order is created with that pickup time. | REQ-ORDMGT-009 | unit + e2e   |
| AC2 | **Given** an unparseable pickup time reaches the action, **Then** no order is created and a clear error is returned.                                                                          | REQ-ORDMGT-009 | unit         |
| AC3 | **Given** an admin action in one of the ten components succeeds or fails, **When** it finishes, **Then** a visible toast shows the success or error message.                                  | REQ-DASH-008   | unit + e2e   |

### SRS items proposed/touched

| AC  | SRS item                  | Status  | Notes                                             |
| --- | ------------------------- | ------- | ------------------------------------------------- |
| AC1 | REQ-ORDMGT-009 (existing) | touched | Pickup order is saved with the chosen pickup time |
| AC2 | REQ-ORDMGT-009 (existing) | touched | Invalid time is rejected, not saved               |
| AC3 | REQ-DASH-008 (new)        | written | Admin success and error messages are shown        |

Stories → tests: `__tests__/actions/express-pickup-details.test.ts`, `__tests__/lib/admin-toast.test.ts`; `e2e/critical/express-pickup-and-admin-toast.spec.ts`.

## 2. Scope

- **In scope:** the pickup details built by the express action, `lib/admin-toast.ts`, the ten component imports, SRS items, tests.
- **Out of scope:** other `as any` casts in the express action; the dine-in and delivery paths; restyling toasts; removing the `sonner` package (left for a later clean-up).

### Surface inventory

| Surface                                         | Process       | Role gate                           |
| ----------------------------------------------- | ------------- | ----------------------------------- |
| `/dashboard/orders/express/create-order`        | B (dashboard) | csr, admin, super-admin (unchanged) |
| Ten admin and order components (toast messages) | B             | unchanged                           |

## 3. Architecture decisions

- **No ADR needed** — one key correction and a thin wrapper over the toast system already mounted; no new dependency, service, data tier or schema change.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2 (`e2e/critical/express-pickup-and-admin-toast.spec.ts`): a csr creates a Pickup order and the order shows the chosen time; an admin action shows its toast. Sweep over the express and admin settings specs.

## 5. Threat model + security considerations

No new input, role or data. The pickup time was already accepted from the form; it is now validated and stored under the right key. No new dependency or secret. No register entry needed: `@risk-deferred: a field-name correction and a message-display fix, with no auth, data or payment-amount change`.

## 6. Data protection (GDPR Art. 25)

No personal data is added or moved.

## 7. AI / model considerations (EU AI Act Art. 11)

No AI in scope. AI assistance in authoring is disclosed in `ai-use-note.md`.

## 8. Rollback plan

Revert the PR. No schema or data change.

## 9. Verification

`npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, the new critical spec, an express and admin sweep; UAT as part of the REQ-131 bundle on `https://wawagardenbar-uat.ostendo.io` (agent-executed). Production smoke after release.

## 10. Sign-off

Plan authored 2026-12-01. MEDIUM risk: no plan checkpoint; the operator approved the bundle on 2026-11-30.

## Change-request iteration 1 (2026-12-01)

**Trigger:** the full regression run found test fragility around the new toast: `getByText('API key deleted')` matched two elements (the toast and Radix's screen-reader announcement), and `e2e/critical/whatsapp-notification-settings.spec.ts` (REQ-125) waited on the transient `role=status` announcer, which races (red on `develop` CI). The operator approved the fix on 2026-12-01.

**Change (tests only):** `e2e/critical/express-pickup-and-admin-toast.spec.ts` takes the first match and sits under a `[REQ-135]` describe the title checker can read; the REQ-125 `saved()` helper asserts the visible toast text. No product code or AC change.
