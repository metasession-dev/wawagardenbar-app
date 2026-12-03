---
title: 'Implementation plan — REQ-138'
requirement_id: 'REQ-138'
risk_class: 'HIGH'
change_type: 'fix'
authored_by: 'sdlc-implementer (Claude Sonnet 5.5)'
authored_at: '2026-12-01'
---

# Implementation plan — REQ-138

Issue: [#677](https://github.com/metasession-dev/wawagardenbar-app/issues/677). Declared bundle with [#976](https://github.com/metasession-dev/wawagardenbar-app/issues/976) (REQ-131, the core): the operator asked on 2026-11-30 that this issue ship in the same release. The bundle runs at HIGH (REQ-132).

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (§1, §9), ISO 27001 A.8.25 (§5), GDPR Art. 25 (§6), EU AI Act Art. 11 (§7).

## 1. Goal + acceptance criteria

- **Goal:** The Customer Information on an order shows the customer (or the table label, or Guest), never the name, email or phone of the staff member who rang it up.

### What the code does today (verified)

- `getOrderDetailsAction`, `getOrdersAction` and `app/dashboard/orders/[orderId]/page.tsx` read the customer as `order.guestName || order.userId?.name || 'Guest'` (and the same for email and phone). For orders rung up by staff `userId` is the staff member's own account, so their details appear as the customer's.

### Decisions for approval

| #   | Decision        | Recommendation                                                                                                                                                                                                          |
| --- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **One helper.** | `lib/order-customer.ts` `resolveOrderCustomer` is used in all three places. The linked account counts as the customer only if it is not a staff account and is not the account that created the order for a staff role. |
| D2  | **Label.**      | With no guest name or customer account the name is the dine-in table label, else "Guest".                                                                                                                               |
| D3  | **Population.** | `getOrderById` also reads `role roles` of the linked user so the helper can tell staff from customers.                                                                                                                  |

The operator approved this plan on 2026-12-01 ("approved, go with the 30 per minute and one PR").

### Acceptance criteria

| AC  | Description (Given / When / Then)                                                                                                                                                                                    | SRS-ID         | Verification |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------ |
| AC1 | **Given** an order rung up by staff with no guest name, **When** an admin opens its detail page, **Then** Customer Information shows the table label (or Guest) and none of the staff member's name, email or phone. | REQ-ORDMGT-021 | unit + e2e   |
| AC2 | **Given** an order placed by a real customer account, **When** the detail is opened, **Then** the customer's own name, email and phone are shown; guest details entered by staff are kept.                           | REQ-ORDMGT-021 | unit         |

### SRS items proposed/touched

| AC  | SRS item             | Status  | Notes             |
| --- | -------------------- | ------- | ----------------- |
| AC1 | REQ-ORDMGT-021 (new) | written | see `docs/SRS.md` |
| AC2 | REQ-ORDMGT-021 (new) | written | see `docs/SRS.md` |

Tests: `e2e/critical/api-scopes-rate-limit-and-order-customer.spec.ts` and the unit tests named in `compliance/evidence/REQ-138/test-plan.md`.

## 2. Scope

- **In scope:** `lib/order-customer.ts`, the three call sites, the user fields read by `getOrderById`, SRS item, tests.
- **Out of scope:** Cleaning up existing order documents; other screens that show a customer.

### Surface inventory

| Surface                                           | Process       | Role gate               |
| ------------------------------------------------- | ------------- | ----------------------- |
| `/dashboard/orders/[orderId]`, order list actions | B (dashboard) | staff roles (unchanged) |

## 3. Architecture decisions

- **No ADR needed** — HIGH risk class is a signal, but there is no new dependency, service, data tier or schema change, and the change is confined to a few files; the operator confirmed on 2026-12-01.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2 (`e2e/critical/api-scopes-rate-limit-and-order-customer.spec.ts`). Each case fails on the old code and passes on the fix.

## 5. Threat model + security considerations

This removes an internal PII exposure (staff name, email, phone shown in a customer field). A wrong staff/customer call could hide a real customer's details; the helper hides only staff-role accounts and the creating staff account, and unit tests cover both cases.

### Risk register entries

This REQ opens the following entry in `compliance/risk-register.md`:

- **R-96** — Status: OPEN (draft rows; the operator signs off the residual rating at Stage 3).

## 6. Data protection (GDPR Art. 25)

Reduces exposure: staff personal data is no longer shown as a customer's. No new data is collected.

## 7. AI / model considerations (EU AI Act Art. 11)

No AI in scope. AI assistance in authoring is disclosed in `ai-use-note.md`.

## 8. Rollback plan

Revert the PR. No schema or data change.

## 9. Verification

`npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, the critical spec, a sweep of the API, auth, checkout and order specs; UAT as part of the REQ-131 bundle on `https://wawagardenbar-uat.ostendo.io` (agent-executed). Production smoke after release.

## 10. Sign-off

Plan authored 2026-12-01 and approved by the operator the same day.

## Change-request iteration 2 (2026-12-01)

**Trigger:** the full regression run found that the table-label fallback of `resolveOrderCustomer` reached the serving header: an order with no name read "Table 5 · 5" instead of "Table 5 · No name" on the kitchen and dashboard cards (REQ-124 AC4 spec red on `develop` CI). The operator approved the fix on 2026-12-01.

**Change:** `lib/serving-label.ts` `servingNameOf` treats a serving name that is present but null as final, so `customer.name` (now the table label or "Guest") is never read as a person's name. Orders serialised with no `servingName` field still fall back to `customer.name`.

**AC:** unchanged (AC1 and AC2 hold; the new rule keeps REQ-KITCHEN-010 intact). **Tests:** `__tests__/lib/serving-label.test.ts` (null serving name is final); the existing `e2e/critical/kitchen-serving-check.spec.ts` [REQ-124][AC4] covers it end to end and fails without the fix.
