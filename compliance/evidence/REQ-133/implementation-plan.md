---
title: 'Implementation plan — REQ-133'
requirement_id: 'REQ-133'
risk_class: 'MEDIUM'
change_type: 'fix'
authored_by: 'sdlc-implementer (Claude Sonnet 5.5)'
authored_at: '2026-11-30'
---

# Implementation plan — REQ-133

Issue: [#1119](https://github.com/metasession-dev/wawagardenbar-app/issues/1119) — some menu items cannot be switched unavailable (missing show and happy hour price fails validation). Declared bundle with [#976](https://github.com/metasession-dev/wawagardenbar-app/issues/976) (REQ-131, the core) and [#1118](https://github.com/metasession-dev/wawagardenbar-app/issues/1118) (REQ-132): the operator asked on 2026-11-30 that it ship in the same release. It lands on the same branch and PR as REQ-132 (one shared integration PR). REQ-131 has not been submitted for UAT review, so the bundle is declared before any approval. The bundle runs at HIGH (REQ-132).

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (§1, §9), ISO 27001 A.8.25 (§5), GDPR Art. 25 (§6), EU AI Act Art. 11 (§7).

## 1. Goal + acceptance criteria

- **Goal:** An admin can switch any menu item available or unavailable, and can edit any item, including older items that have no `showPrice` or `happyHourPrice` stored. A later save of such an item stores the two prices (equal to the item's price) instead of failing.

### What the code does today (verified)

- Production log, 2026-11-30 UTC (15:38:17, 15:38:47, 15:39:17, 15:39:47, 16:26:39): `Error toggling menu item availability` and `Error updating menu item`: `MenuItem validation failed: happyHourPrice: Path happyHourPrice is required., showPrice: Path showPrice is required.`
- `toggleMenuItemAvailabilityAction` (`app/actions/admin/menu-actions.ts`) loads the whole item, flips `isAvailable` and calls `menuItem.save()`, which validates every required field. Items that predate `showPrice` and `happyHourPrice` have neither stored (the R-025 backfill never covered them), so the save is refused.
- The item edit page and Edit All fall back to `showPrice ?? price` for display, so the screen shows prices that are not stored. `updateMenuItemAction` does not write the two fields and calls `menuItem.save()`, so the form cannot repair the item.
- `updateMenuItemRowAction` (Edit All) is the one path that writes both prices, through `PriceHistoryService.updatePrice` (an update, not a full validation).

### Decisions for approval

| #   | Decision                                                                                       | Recommendation                                                                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | **Switch.** Flip only `isAvailable`.                                                           | An atomic update of that one field (`findByIdAndUpdate` with `$set`), keeping the audit entry and the cache refresh.                                                                       |
| D2  | **Edit.** When an item has no stored show or happy hour price.                                 | `updateMenuItemAction` sets each missing one to the item's price before saving, and never overwrites one that is stored.                                                                   |
| D3  | **Existing data.**                                                                             | A script, `scripts/backfill-menu-show-prices.ts`, that lists items missing either price and, only with `--apply`, sets them to the item's price. Dry run by default; the operator runs it. |
| D4  | **Bundle.** Same release, UAT and approval as REQ-131 and REQ-132, one shared PR with REQ-132. | Yes (the operator's instruction).                                                                                                                                                          |

### Acceptance criteria

| AC  | Description (Given / When / Then)                                                                                                                                                                                                 | SRS-ID                             | Verification       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------ |
| AC1 | **Given** a menu item with no stored `showPrice` or `happyHourPrice`, **When** an admin switches it Unavailable and back, **Then** each switch succeeds and only `isAvailable` changes (an audit entry is written).               | REQ-MENUMGT-012                    | unit + e2e         |
| AC2 | **Given** such an item, **When** an admin saves its edit form, **Then** the save succeeds and `showPrice` and `happyHourPrice` are stored equal to the item's price; a price already stored is not overwritten.                   | REQ-MENUMGT-012, REQ-MENUMGT-003   | unit + e2e         |
| AC3 | **Given** an item with both prices stored, **When** it is switched or edited, **Then** it behaves as before.                                                                                                                      | REQ-MENUMGT-012                    | unit + e2e         |
| AC4 | **Given** an environment's data, **When** the operator runs the backfill script, **Then** it lists the items missing either price; with `--apply` it sets only the missing ones to the item's price, and a second run finds none. | `@srs-deferred` (operator tooling) | unit (the planner) |

### SRS items proposed/touched

| AC      | SRS item                   | Status  | Notes                                                                         |
| ------- | -------------------------- | ------- | ----------------------------------------------------------------------------- |
| AC1-AC3 | REQ-MENUMGT-012 (new)      | written | Availability switch and item edit tolerate missing show and happy hour prices |
| AC2     | REQ-MENUMGT-003 (existing) | touched | The edit form stores the two prices when missing                              |
| AC4     | `@srs-deferred`            | n/a     | Operator tooling with a dry-run default                                       |

Stories → tests: `e2e/critical/menu-availability-missing-prices.spec.ts` (US-B7.1, B7.2); unit tests in `__tests__/actions/admin/menu-actions.availability-toggle.test.ts`, `__tests__/lib/menu-price-defaults.test.ts`.

## 2. Scope

- **In scope:** `toggleMenuItemAvailabilityAction` (atomic update), `updateMenuItemAction` (default missing prices), a pure `lib/menu-price-defaults.ts` (what is missing, what to set), `scripts/backfill-menu-show-prices.ts` (dry run by default), SRS REQ-MENUMGT-012 and REQ-MENUMGT-003, tests.
- **Out of scope:** changing how prices are edited (price history, Edit All); running the backfill on any environment (operator); other full-document saves of menu items elsewhere (the backfill removes the underlying data gap).

### Surface inventory

| Surface                                      | Process   | Role gate                                            |
| -------------------------------------------- | --------- | ---------------------------------------------------- |
| Availability switch (`/dashboard/menu`)      | B (staff) | admin and super-admin (existing)                     |
| Item edit form (`/dashboard/menu/{id}/edit`) | B (staff) | existing                                             |
| `scripts/backfill-menu-show-prices.ts`       | operator  | run by an operator against an environment's database |

## 3. Architecture decisions

- **No ADR needed** — a bug fix touching two functions and one new pure helper; no new dependency, service, data tier or schema change.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2 (`e2e/critical/menu-availability-missing-prices.spec.ts`: a seeded item with no show or happy hour price is switched Unavailable and Available again from `/dashboard/menu`, and saved from its edit page; a normal item behaves as before). UI regression sweep over the menu specs.

## 5. Threat model + security considerations

| STRIDE    | Threat                                                  | Mitigation                                                                                                   |
| --------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Tampering | A defaulted price is wrong and customers are charged it | The default is the item's own price (what is charged today); a stored price is never overwritten; unit tests |
| Elevation | The switch becomes callable by more roles               | The role check in the action is unchanged (admin and super-admin); a unit test for a refused role            |
| Integrity | The backfill changes data in bulk                       | Dry run by default, `--apply` required, only missing fields set, idempotent, operator-run                    |

No new dependency or secret.

### Risk register entries

- **R-93 — Older menu items missing show and happy hour prices break saves and switches** — OPEN, residual low × low. The switch no longer depends on them, the edit form fills them, and a dry-run-first backfill repairs existing items.

## 6. Data protection (GDPR Art. 25)

No personal data is involved: menu items and prices only.

## 7. AI / model considerations (EU AI Act Art. 11)

No AI in scope. AI assistance in authoring is disclosed in `ai-use-note.md`.

## 8. Rollback plan

Revert the PR. No schema change and no data change is made by the code; if the operator ran the backfill, the added prices equal the item's price and are harmless.

## 9. Verification

`npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, the new critical spec, the UI regression sweep; UAT as part of the REQ-131 bundle on `https://wawagardenbar-uat.ostendo.io` (agent-executed). Production smoke after release.

## 10. Sign-off

Plan authored 2026-11-30. MEDIUM risk: no plan checkpoint; the bundle runs at HIGH and the operator approved the bundle on 2026-11-30.
