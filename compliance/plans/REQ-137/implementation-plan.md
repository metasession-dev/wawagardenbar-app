---
title: 'Implementation plan — REQ-137'
requirement_id: 'REQ-137'
risk_class: 'HIGH'
change_type: 'fix'
authored_by: 'sdlc-implementer (Claude Sonnet 5.5)'
authored_at: '2026-12-01'
---

# Implementation plan — REQ-137

Issue: [#1042](https://github.com/metasession-dev/wawagardenbar-app/issues/1042). Declared bundle with [#976](https://github.com/metasession-dev/wawagardenbar-app/issues/976) (REQ-131, the core): the operator asked on 2026-11-30 that this issue ship in the same release. The bundle runs at HIGH (REQ-132).

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (§1, §9), ISO 27001 A.8.25 (§5), GDPR Art. 25 (§6), EU AI Act Art. 11 (§7).

## 1. Goal + acceptance criteria

- **Goal:** The `/api/auth` rate limit cannot be dodged by a header the client sets, and customers behind one shared address are not locked out.

### What the code does today (verified)

- `/api/auth/*` allows 5 requests a minute per address and `proxy.ts` takes the address from `x-real-ip`, then the first `x-forwarded-for` entry. Both can be set by the client: a caller can dodge the limit, and customers sharing one address (a bar's Wi-Fi) can be locked out.

### Decisions for approval

| #   | Decision             | Recommendation                                                                                                                                                                                                              |
| --- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Trusted address.** | Use the last `x-forwarded-for` entry (the one the proxy appends); `TRUSTED_PROXY_HOPS` (default 1) says how many proxies append. `x-real-ip` and earlier entries are ignored. No header means loopback (local development). |
| D2  | **Limit.**           | `/api/auth/*` allows 30 a minute per address (the operator's decision, 2026-12-01). Sign-in PIN attempts keep their own per-phone limits.                                                                                   |
| D3  | **E2E workaround.**  | `giveOwnClientIp` sets `x-forwarded-for` instead of `x-real-ip`.                                                                                                                                                            |

The operator approved this plan on 2026-12-01 ("approved, go with the 30 per minute and one PR").

### Acceptance criteria

| AC  | Description (Given / When / Then)                                                                                                                                                                              | SRS-ID      | Verification |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------ |
| AC1 | **Given** a client that sets `x-real-ip` or a leading `x-forwarded-for` entry to many values, **When** it calls `/api/auth/*` more than the limit, **Then** it is limited on the trusted address and gets 429. | REQ-SEC-004 | unit + e2e   |
| AC2 | **Given** one address, **When** it makes 30 calls to `/api/auth/*` in a minute, **Then** all are allowed and the 31st gets 429 with Retry-After.                                                               | REQ-SEC-004 | unit + e2e   |

### SRS items proposed/touched

| AC  | SRS item               | Status  | Notes             |
| --- | ---------------------- | ------- | ----------------- |
| AC1 | REQ-SEC-004 (existing) | touched | see `docs/SRS.md` |
| AC2 | REQ-SEC-004 (existing) | touched | see `docs/SRS.md` |

Tests: `e2e/critical/api-scopes-rate-limit-and-order-customer.spec.ts` and the unit tests named in `compliance/evidence/REQ-137/test-plan.md`.

## 2. Scope

- **In scope:** `proxy.ts`, `lib/client-ip.ts`, the `strict` preset, the e2e client-address helper, SRS item, tests.
- **Out of scope:** A shared (cross-instance) limiter store; per-phone limits; limits on other API groups.

### Surface inventory

| Surface                            | Process | Role gate              |
| ---------------------------------- | ------- | ---------------------- |
| `/api/*` (rate limit, all callers) | C (API) | none (unauthenticated) |

## 3. Architecture decisions

- **No ADR needed** — HIGH risk class is a signal, but there is no new dependency, service, data tier or schema change, and the change is confined to a few files; the operator confirmed on 2026-12-01.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2 (`e2e/critical/api-scopes-rate-limit-and-order-customer.spec.ts`). Each case fails on the old code and passes on the fix.

## 5. Threat model + security considerations

The limit protects sign-in. Raising it to 30 a minute lowers friction for shared addresses and keeps brute force bounded by the per-phone PIN limits. If the deployment has more than one proxy appending to `x-forwarded-for`, `TRUSTED_PROXY_HOPS` must be set (operator, post-deploy); a wrong value only groups callers more coarsely or more finely.

### Risk register entries

This REQ opens the following entry in `compliance/risk-register.md`:

- **R-95** — Status: OPEN (draft rows; the operator signs off the residual rating at Stage 3).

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

**Trigger:** the operator's review found that `TRUSTED_PROXY_HOPS` was documented only in the plan. The operator approved the fix on 2026-12-01.

**Change:** documentation only: `.env.example` and `docs/operations/environment-variables-fixed.md` describe `TRUSTED_PROXY_HOPS` (default 1, raise it when another proxy appends to `x-forwarded-for`, check after deploy). No code or AC change.
