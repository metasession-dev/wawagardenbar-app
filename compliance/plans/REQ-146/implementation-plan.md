---
title: 'Implementation plan — REQ-146'
requirement_id: 'REQ-146'
risk_class: 'MEDIUM'
change_type: 'feat'
authored_by: 'sdlc-implementer (agent), operator-directed'
authored_at: '2026-12-23'
---

# Implementation plan — REQ-146

Staff create-order gets a "Sit-in & Pay Now" option with a required free-text table, and the table is shown clearly on the Kitchen Display and Dashboard > Orders. Issue #1236.

**Bundle:** co-tracked member of the declared bundle REQ-145 (#1235, core) + REQ-146 + REQ-147 (#1237). Bundle ceremony runs at MEDIUM.

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (sections 1, 4, 9), ISO 27001 A.8.25 (section 5), GDPR Art. 25 (section 6), EU AI Act Art. 11 (section 7).

## 0. Decisions and grounding

Operator decisions (2026-12-23):

- D1. Staff creating an order need an extra option, "Sit-in & Pay Now", for a seated customer who pays at once instead of running a tab.
- D2. The table is **required**, and it is **free text** (for example `12`, `A4`, `Patio 3`, `Bar stool by window`), not only a number.
- D3. The Kitchen Display and Dashboard > Orders must show the table clearly.
- D4. The Settings > Order toggles (dine-in, pickup, delivery) stay **customer-only**. Staff can create every order type, including the new one, whatever those toggles say. No settings check is added to the staff path.
- D6. (Agent, from F2.) The server requires the table only when the new `sitInPayNow: true` flag is sent, so the existing dine-in-without-a-tab path (no open tabs, no table) keeps working. Issue #1236 put the check on every dine-in, no-tab, paid order; this narrower rule avoids breaking that existing flow.
- D5. (Bundle eligibility, 2026-12-23.) The responsive change to the payment-method button grid on the create-order page (around line 1106), first listed in #1237, moves into this REQ, which reworks the same card. REQ-147 does not touch `create-order/page.tsx`.

Facts from the code (checked 2026-12-23 on `develop` at 26b1c552):

- F1. `app/dashboard/orders/express/create-order/page.tsx` keeps the order type in local state `'dine-in' | 'pickup' | 'delivery' | 'pay-now'` (around line 135) and shows four buttons (around lines 925–964). The table comes only from the `?tableNumber=` query param (`preselectedTable`, around line 113); there is no input for it.
- F2. Dine-in without a tab is blocked whenever any tab is open (submit `disabled` around line 1169). With no open tabs, dine-in without a tab is allowed today: the payment section shows (gated by `!(orderType === 'dine-in' && selectedTabId)`, around line 1103), `paymentMethod` is sent, and the order is created and paid with **no table**. This existing path must not change.
- F3. `expressCreateOrderAction` (`app/actions/admin/express-actions.ts`, params from line 301) already accepts `orderType: 'dine-in'` with no `tabId`, stores `tableNumber` as `dineInDetails: { tableNumber }` (`models/order-model.ts:110`, a required `String` inside the sub-document), and, when `!params.tabId && params.paymentMethod`, calls `OrderService.completeOrderPaymentManually` (tip fields forwarded). Totals come from `SettingsService.calculateOrderTotals(subtotal, orderType)`.
- F4. The table is read for display from `order.dineInDetails?.tableNumber` in `getOrdersAction` (`app/actions/admin/order-management-actions.ts:191`) and the single-order read (`:286`). The Kitchen Display card and the orders-page card both render `ServingHeader` (`components/features/orders/serving-header.tsx`), which calls `servingLabel()` (`lib/serving-label.ts`). It renders `Table ${table} · ${first}` for a dine-in order with a table. A free-text table would read "Table Patio 3".
- F5. Other places print `Table {order.tableNumber}` for an order: `components/features/admin/order-card.tsx:221` (meta line), `components/features/admin/order-details-header.tsx:93` (order detail) and the customer's own orders page `app/(customer)/orders/page.tsx:204`. Tab screens print a tab's table; tabs are out of scope.
- F6. Staff orders reach the kitchen at once (`origin='staff'`, REQ-KITCHEN-009), so a sit-in pay-now order appears on the Kitchen Display like any other staff order.
- F7. `lib/order-type-labels.ts` already labels `dine-in` as "Sit-in", so reports group these orders with dine-in without change.

## 1. Goal + acceptance criteria

- **Goal:** Staff record a seated, pay-now order with its table, and the kitchen and the orders page see that table at a glance.

| AC  | Description (Given / When / Then)                                                                                                                                                                                                                                                   | SRS item                   | Technique                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------ |
| AC1 | **Given** the checkout step of `/dashboard/orders/express/create-order`, **When** staff look at Order Type, **Then** a fifth option "Sit-in & Pay Now" is shown next to Dine-in, Pickup, Delivery and Pay Now.                                                                      | REQ-ORDMGT-022 (new)       | equivalence partitioning |
| AC2 | **Given** "Sit-in & Pay Now" is selected, **When** the checkout renders, **Then** a required "Table / seat" input (free text, at most 40 characters) and the payment section (method, reference, tip) are shown, and the create button stays disabled until the table is not blank. | REQ-ORDMGT-022 (new)       | boundary values          |
| AC3 | **Given** a table and a payment method, **When** staff create the order, **Then** the order is saved with `orderType: 'dine-in'`, `dineInDetails.tableNumber` set to the trimmed table, `paymentStatus: 'paid'` with that method, and no `tabId`; no tab is created or changed.     | REQ-ORDMGT-022 (new)       | state transition         |
| AC4 | **Given** a sit-in pay-now request with a blank, missing or over-40-character table, **When** the server action runs, **Then** it is rejected with a clear error and nothing is saved.                                                                                              | REQ-ORDMGT-022 (new)       | boundary values          |
| AC5 | **Given** tables `12`, `A4`, `Patio 3` and `Bar stool by window`, **When** they are entered, **Then** each is accepted and stored as entered (trimmed).                                                                                                                             | REQ-ORDMGT-022 (new)       | equivalence partitioning |
| AC6 | **Given** a dine-in order whose table starts with a digit, **When** it shows on the Kitchen Display or Dashboard > Orders, **Then** the serving header reads `Table 12 · Ada`; a table that does not start with a digit reads as written, `Patio 3 · Ada`.                          | REQ-KITCHEN-010 (updated)  | decision table           |
| AC7 | **Given** a long table such as `Bar stool by window`, **When** the header renders on a narrow card, **Then** it wraps inside the card and does not overflow.                                                                                                                        | REQ-KITCHEN-010 (updated)  | boundary values          |
| AC8 | **Given** the existing Dine-in (tab), Dine-in without a tab, Pickup, Delivery and Pay Now flows, **When** staff use them, **Then** they behave as before (no table is required for them).                                                                                           | REQ-ORDMGT-009 (unchanged) | risk-based               |
| AC9 | **Given** dine-in is turned off in Settings > Order, **When** staff use "Sit-in & Pay Now", **Then** the order is still created (the toggles apply to customers only).                                                                                                              | REQ-ORDMGT-022 (new)       | decision table           |

## 2. Scope

- **In scope:**
  - `app/dashboard/orders/express/create-order/page.tsx`: the new option, the table input, validation, payload mapping, and the payment-method grid made responsive (D5).
  - `app/actions/admin/express-actions.ts` (`expressCreateOrderAction`): a new optional param `sitInPayNow?: boolean` and its validation.
  - New `lib/sit-in-table.ts`: `SIT_IN_TABLE_MAX = 40`, `normaliseSitInTable(raw)` returning `{ ok: true, value } | { ok: false, error }`.
  - `lib/serving-label.ts`: new exported `formatTableLabel(table)`, used by `servingLabel()`.
  - `components/features/orders/serving-header.tsx`: `break-words` on both variants.
  - `components/features/admin/order-card.tsx:221`, `components/features/admin/order-details-header.tsx:93`, `app/(customer)/orders/page.tsx:204`: use `formatTableLabel`.
  - `docs/SRS.md`: new REQ-ORDMGT-022, updated REQ-KITCHEN-010.
- **Out of scope:**
  - The `OrderType` enum (no new value; D1 is a UI mode that saves `dine-in`).
  - The Settings > Order toggles and the customer checkout (D4).
  - Tab screens (`close-tab`, `create-tab`, tab list, tab checkout).
  - `components/features/admin/order-export.tsx` (it exports the raw table value, which is correct for CSV).

### Surface inventory

| Surface                         | URL / file                                                | Status                |
| ------------------------------- | --------------------------------------------------------- | --------------------- |
| Express create order (checkout) | `/dashboard/orders/express/create-order`                  | In scope              |
| Express create order action     | `app/actions/admin/express-actions.ts`                    | In scope              |
| Kitchen Display serving header  | `/dashboard/kitchen-display`, `serving-header.tsx`        | In scope              |
| Orders page card                | `/dashboard/orders`, `order-card.tsx`                     | In scope              |
| Order detail header             | `/dashboard/orders/[orderId]`, `order-details-header.tsx` | In scope              |
| Customer orders list            | `/orders`, `app/(customer)/orders/page.tsx`               | In scope (label only) |
| Customer checkout               | `/checkout`                                               | Unchanged             |

### SRS items proposed/touched

| AC           | SRS item                   | Status    | Notes                                           |
| ------------ | -------------------------- | --------- | ----------------------------------------------- |
| AC1–AC5, AC9 | REQ-ORDMGT-022 (new)       | added     | Express Sit-in & Pay Now with a free-text table |
| AC6, AC7     | REQ-KITCHEN-010 (existing) | updated   | Table label rule for free-text tables; wrapping |
| AC8          | REQ-ORDMGT-009 (existing)  | unchanged | Trace only                                      |

IDs checked against `docs/SRS.md`: REQ-ORDMGT-001 to 021 exist, so the next free ID is REQ-ORDMGT-022.

`requirements-aligner` (Stage 1, 2026-12-23): every AC traces to an SRS item; no summary-table/heading drift for the MENU, DASH, ORDMGT or KITCHEN prefixes. SRS updated in this cycle (REQ-ORDMGT-022 (new), REQ-KITCHEN-010) in `docs/SRS.md`, drafted by the agent for operator review at the Stage 3 sign-off.

## 3. Architecture decisions

- **No ADR needed** — the new option is a UI mode that reuses the existing dine-in, no-tab, paid path of `expressCreateOrderAction` and the existing `dineInDetails.tableNumber` field; one optional flag and one label helper. No dependency, schema, enum, service or pattern change. Decided by `adr-author` (Stage 1, 2026-12-23).

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2. Expected scenarios, tagged `[REQ-146][ACn]`:

- Staff add an item, go to checkout, pick "Sit-in & Pay Now"; the create button is disabled until a table is entered (AC1, AC2).
- Enter `Patio 3`, pay cash, create; the order is saved paid, dine-in, table `Patio 3`, no tab (AC3, AC5).
- The order shows `Patio 3 · …` in the serving header on `/dashboard/orders` and `/dashboard/kitchen-display` (AC6); an order with table `12` shows `Table 12 · …`.
- Existing Pay Now and Dine-in (tab) flows still work (AC8), through the existing specs.

**Regression sweep:** search `e2e/` for `serving-header` text assertions, for the order type buttons by name ("Pay Now", "Dine-in") and for `grid-cols-3` payment button selectors, and update through `e2e-test-engineer`.

## 5. Threat model + security considerations

| Threat                                                 | Likelihood | Impact | Mitigation                                                                                                                                            |
| ------------------------------------------------------ | ---------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| An order is marked paid without a table (sit-in mode)  | Low        | Medium | The server checks the table when `sitInPayNow` is true, not only the UI                                                                               |
| Script or markup in the free-text table shown to staff | Low        | Medium | React escapes text; the value is trimmed and capped at 40 characters; it is never used as HTML or in a query                                          |
| An existing no-tab dine-in flow starts failing         | Low        | Medium | The check applies only with `sitInPayNow: true` (F2); the existing path sends no flag; AC8 regression tests                                           |
| A payment is recorded for the wrong order type         | Low        | Medium | The mode maps to `dine-in` and reuses the same paid path as Pay Now (`completeOrderPaymentManually`); totals use `calculateOrderTotals(…, 'dine-in')` |
| An unauthorised user creates staff orders              | Low        | High   | Unchanged: `requireAdminSession()` at the start of the action                                                                                         |

**Secrets / credentials:** none. **Dependencies introduced:** none.

### Risk register entries

Entries in `compliance/risk-register.md` (the repository uses `R-NNN` ids):

- **R-112 — A staff order is recorded as a paid sit-in order without its table, or in the wrong place** — Status: OPEN. Opened by `risk-register-keeper` (residual low × medium, draft). Operator edits the canonical row and signs off the residual rating before plan approval.
- **R-113 — Existing staff order flows change when the sit-in option is added** — Status: OPEN. Opened by `risk-register-keeper` (residual low × medium, draft). Operator edits the canonical row and signs off the residual rating before plan approval.

## 6. Data protection (GDPR Art. 25)

N/A — no new personal data. A table or seat description is not personal data. Customer name and phone stay optional for this mode, exactly as for Pay Now. ROPA and DPIA: not affected.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A — this REQ does not introduce or change AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the REQ-146 commit.
- **Data implications of rollback:** orders already created keep `orderType: 'dine-in'` and a free-text table, which older code shows as `Table Patio 3`. No migration.
- **Notification path if rollback during a release:** operator, on the release PR.

## 9. Verification

- **Unit tests (new):**
  - `__tests__/lib/sit-in-table.test.ts`: blank, spaces only, 40 and 41 characters, trimming, `12`, `A4`, `Patio 3`, `Bar stool by window`.
  - `__tests__/lib/serving-label.test.ts` (extended): `formatTableLabel('12')` → `Table 12`, `'4B'` → `Table 4B`, `'Patio 3'` → `Patio 3`, trimmed input; `servingLabel` for dine-in with each.
  - `__tests__/actions/admin/express-sit-in-pay-now-req146.test.ts` (pattern of `express-create-order-req084.test.ts`): `sitInPayNow` with a blank table is rejected and `createOrder` is not called; `"  Patio 3 "` is saved as `dineInDetails.tableNumber: 'Patio 3'`, `orderType: 'dine-in'`, `completeOrderPaymentManually` called, `addOrderToTab` not called; `sitInPayNow` with a `tabId` is rejected; dine-in without a tab and without the flag still saves with no table (AC8).
- **Existing tests to rerun:** `__tests__/actions/admin/express-*`, `__tests__/lib/serving-label.test.ts`.
- **E2E coverage:** section 4.
- **Manual smoke after deploy:** create one sit-in pay-now order with `Patio 3` and one with `12`; check both headers on the orders page and the Kitchen Display.

## 10. Implementation rules (follow exactly)

1. **`lib/sit-in-table.ts`**: `normaliseSitInTable(raw: unknown)`. If `raw` is not a string, or `raw.trim()` is empty, return `{ ok: false, error: 'Table is required for sit-in orders' }`. If the trimmed length is over `SIT_IN_TABLE_MAX` (40), return `{ ok: false, error: 'Table must be 40 characters or fewer' }`. Otherwise `{ ok: true, value: trimmed }`.
2. **`formatTableLabel(table: string)`** in `lib/serving-label.ts`: `t = table.trim()`; return `/^\d/.test(t) ? \`Table ${t}\` : t`. In `servingLabel()`'s `default:` branch use `${formatTableLabel(table)} · ${first}`. The other branches stay as they are.
3. **Action**: add `sitInPayNow?: boolean` to the params. Right after the empty-items check: if `params.sitInPayNow` is true, then (a) reject if `params.tabId` is set (`'A sit-in pay-now order cannot be added to a tab'`); (b) reject if `params.orderType` is set and is not `'dine-in'`; (c) reject if `params.paymentMethod` is missing (`'Payment method is required'`); (d) run `normaliseSitInTable(params.tableNumber)` and return its error, otherwise replace `params.tableNumber` with the trimmed value for the rest of the function. Nothing else in the action changes.
4. **UI state**: widen the local state union to add `'sit-in-pay-now'`. Add `const [sitInTable, setSitInTable] = useState(preselectedTable || '');`.
5. **Button**: a fifth button "Sit-in & Pay Now" (lucide `Armchair` icon), same classes as the others, `data-testid="order-type-sit-in-pay-now"`. Change the button grid from `grid grid-cols-2 gap-3 sm:grid-cols-4` to `grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5`.
6. **Input** (rendered when the mode is selected, inside the Order Type card): `Label htmlFor="sitInTable"` "Table / seat \*"; `Input id="sitInTable" data-testid="sit-in-table-input" maxLength={40} placeholder="e.g. 12, A4, Patio 3, Bar"`.
7. **Payment section**: the existing gate already shows it for this mode. Change the payment-method grid (D5) from `grid grid-cols-3 gap-3` to `grid grid-cols-1 gap-3 min-[400px]:grid-cols-3`.
8. **Validation**: `hasRequiredFields()` returns `sitInTable.trim().length > 0` for the mode. Add `(orderType === 'sit-in-pay-now' && !sitInTable.trim())` to the create button's `disabled` expression.
9. **Payload** in `handleSubmit`: when the mode is `'sit-in-pay-now'`, send `orderType: 'dine-in'`, `sitInPayNow: true`, `tabId: undefined`, `tableNumber: sitInTable.trim()`, and `paymentMethod`, `paymentReference`, `tipAmount`, `tipPaymentMethod` exactly as for Pay Now. For every other mode the payload is unchanged (the existing dine-in path keeps `tableNumber: preselectedTable || undefined`). The success toast says "Order Created".
10. **Header wrapping**: in `ServingHeader` add `break-words` to both class strings.
11. **Other labels**: `order-card.tsx:221`, `order-details-header.tsx:93` and `app/(customer)/orders/page.tsx:204` render `formatTableLabel(...)` instead of `Table {…}`.
12. **Do not** add an `OrderType` value, change the Settings toggles, or call `SettingsService.isOrderTypeEnabled` from the staff path (D4).

## 11. Sign-off

- **Plan reviewer (eng):** pending — operator
- **Plan reviewer (security / DPO):** N/A
- **Plan approved by operator:** pending
