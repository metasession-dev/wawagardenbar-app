---
title: 'Implementation plan — REQ-136'
requirement_id: 'REQ-136'
risk_class: 'HIGH'
change_type: 'fix'
authored_by: 'sdlc-implementer (Claude Sonnet 5.5)'
authored_at: '2026-12-01'
---

# Implementation plan — REQ-136

Issue: [#1022](https://github.com/metasession-dev/wawagardenbar-app/issues/1022). Declared bundle with [#976](https://github.com/metasession-dev/wawagardenbar-app/issues/976) (REQ-131, the core): the operator asked on 2026-11-30 that this issue ship in the same release. The bundle runs at HIGH (REQ-132).

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (§1, §9), ISO 27001 A.8.25 (§5), GDPR Art. 25 (§6), EU AI Act Art. 11 (§7).

## 1. Goal + acceptance criteria

- **Goal:** A signed-in session may use a public API route only for the scopes its role holds; a customer session is refused on every non-customer scope.

### What the code does today (verified)

- `authenticateRequest` (`lib/api-key-validator.ts`) falls back to the signed-in session when no API key is sent and returns `authenticated: true` without checking the required scopes or the caller's role, so any signed-in session, a customer included, could call routes that only check scopes, for example `PATCH /api/public/settings` (`settings:write`).

### Decisions for approval

| #   | Decision            | Recommendation                                                                                                                                                                                                                          |
| --- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Session scopes.** | A session holds the scopes of its role from `API_KEY_ROLE_SCOPES` (the table keys of that role use). A role with no entry (for example kitchen) holds none and is refused on any scoped route. Routes that pass no scopes keep working. |
| D2  | **Status code.**    | A recognised session without the scope gets 403; no credential gets 401.                                                                                                                                                                |

The operator approved this plan on 2026-12-01 ("approved, go with the 30 per minute and one PR").

### Acceptance criteria

| AC  | Description (Given / When / Then)                                                                                                                                                                                                                                             | SRS-ID      | Verification |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------ |
| AC1 | **Given** a signed-in customer session, **When** it calls a route that needs `settings:write`, `menu:write`, `inventory:write`, `customers:write` or `tabs:write`, **Then** it gets 403 and nothing changes.                                                                  | REQ-API-008 | unit + e2e   |
| AC2 | **Given** a staff session, **When** it calls a route, **Then** it is allowed exactly the scopes its roles hold, as a union across all of its roles (super-admin may write settings; admin and csr may not; a manager holds the csr scopes plus inventory and analytics read). | REQ-API-008 | unit         |
| AC3 | **Given** a customer session, **When** it calls a route whose scopes its role holds (menu or order read), **Then** it still works.                                                                                                                                            | REQ-API-008 | unit + e2e   |

### SRS items proposed/touched

| AC  | SRS item          | Status  | Notes             |
| --- | ----------------- | ------- | ----------------- |
| AC1 | REQ-API-008 (new) | written | see `docs/SRS.md` |
| AC2 | REQ-API-008 (new) | written | see `docs/SRS.md` |
| AC3 | REQ-API-008 (new) | written | see `docs/SRS.md` |

Tests: `e2e/critical/api-scopes-rate-limit-and-order-customer.spec.ts` and the unit tests named in `compliance/evidence/REQ-136/test-plan.md`.

## 2. Scope

- **In scope:** `authenticateRequest`, `withApiAuth`, a scope helper, SRS item, tests.
- **Out of scope:** Per-route role rules beyond scopes (REQ-120 tab rules stay); changing the role-to-scope table; kitchen and manager scope tables (they hold none until the operator defines them).

### Surface inventory

| Surface                           | Process | Role gate                   |
| --------------------------------- | ------- | --------------------------- |
| `/api/public/*` (session callers) | C (API) | scope from the session role |

## 3. Architecture decisions

- **No ADR needed** — HIGH risk class is a signal, but there is no new dependency, service, data tier or schema change, and the change is confined to a few files; the operator confirmed on 2026-12-01.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2 (`e2e/critical/api-scopes-rate-limit-and-order-customer.spec.ts`). Each case fails on the old code and passes on the fix.

## 5. Threat model + security considerations

Authorization is the point of the change. Fails closed: an unknown role holds no scopes. Existing key behaviour is unchanged. Residual risk is a legitimate session caller now refused; the only in-app caller (`/api/payment/verify`, `orders:read`) is covered by the customer and staff tables.

### Risk register entries

This REQ opens the following entry in `compliance/risk-register.md`:

- **R-94** — Status: OPEN (draft rows; the operator signs off the residual rating at Stage 3).

## 6. Data protection (GDPR Art. 25)

No personal data is added or moved.

## 7. AI / model considerations (EU AI Act Art. 11)

No AI in scope. AI assistance in authoring is disclosed in `ai-use-note.md`.

## 8. Rollback plan

Revert the PR. No schema or data change.

## 9. Verification

`npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, the critical spec, a sweep of the API, auth, checkout and order specs; UAT as part of the REQ-131 bundle on `https://wawagardenbar-uat.ostendo.io` (agent-executed). Production smoke after release.

## 10. Sign-off

Plan authored 2026-12-01 and approved by the operator the same day.

## Change-request iteration 1 (2026-12-01)

**Trigger:** the operator's review found that a manager session held no public-API scopes (no manager entry in the scope table) and that a session with several roles held only its highest role's scopes. The operator approved the fix on 2026-12-01 (option (b), amend AC2).

**Change:** `constants/api-key-scopes.ts` adds `SESSION_ONLY_ROLE_SCOPES.manager` (the csr scopes plus `inventory:read` and `analytics:read`; API keys gain no manager role). `lib/api-key-validator.ts` gives a session the union of its roles' scopes (`scopesForSessionRoles(getRoles(session))`).

**AC amended:** AC2. SRS REQ-API-008 updated.

**Tests:** `__tests__/lib/api-session-scopes.test.ts` (manager allowed and refused scopes; union).
