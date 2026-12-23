---
title: 'Implementation plan — REQ-147'
requirement_id: 'REQ-147'
risk_class: 'MEDIUM'
change_type: 'fix'
authored_by: 'sdlc-implementer (agent), operator-directed'
authored_at: '2026-12-23'
---

# Implementation plan — REQ-147

Responsive layout: the customer `/menu` category navigation works on phones, the dashboard sidebar becomes a drawer on small screens, and dashboard pages (Expenses first) stop running off the screen. Issue #1237.

**Bundle:** co-tracked member of the declared bundle REQ-145 (#1235, core) + REQ-146 (#1236) + REQ-147. Bundle ceremony runs at MEDIUM.

**Spec:** issue #1237 is the detailed implementation spec (Parts A–D, with file:line and class names). This plan carries the decisions, acceptance criteria, scope, risks and rules; where it says "per #1237 Part X", the issue text is followed literally, except for the deviations in section 0.

## Framework attribution

**Evidence type:** `compliance_document` · **Category:** `planning` · **Scope:** per-REQ

Closes ISO 29119 §3.4 (sections 1, 4, 9), ISO 27001 A.8.25 (section 5), GDPR Art. 25 (section 6), EU AI Act Art. 11 (section 7).

## 0. Decisions and grounding

Operator decisions (2026-12-23):

- D1. `/menu` on phones uses **sticky tap-to-filter**: a sticky bar under the navbar holds a search box, a horizontally scrolling row of main-category pills and, once a main category is chosen, a horizontally scrolling row of subcategory chips. Filters stay in the URL (`?mainCategory=`, `?category=`, `?search=`).
- D2. On phones (below `sm`, 640px) menu items are **compact rows** (thumbnail, name, price, add button). Tablets and desktops keep the image cards.
- D3. Dashboard pages must display correctly on small, medium and large screens. Test widths: 375, 768, 1280.
- D4. Ship it with #1235 and #1236 as one release (operator, 2026-12-23), which overrides #1237's suggestion of three PRs. Each Part is still its own commit.
- D6. (Agent, during implementation.) The sidebar shows from `lg` (1024px), not `md` as #1237 wrote. Reason: at 768px a 256px sidebar leaves 512px for content, which would force many pages to scroll sideways; with `lg`, AC9 holds as written (the drawer at 375px and 768px).
- D5. (Bundle eligibility.) The payment-method grid change on `app/dashboard/orders/express/create-order/page.tsx` (#1237 Part C, around line 1106) moves to REQ-146. REQ-147 does not edit that file.

Facts from the code (checked 2026-12-23 on `develop` at 26b1c552):

- F1. **Bug:** choosing a main category on `/menu` does not filter items. `CategoryNavigation` pushes `?mainCategory=<slug>`, but `app/menu/page.tsx` does not read it and `MenuContent` does not use it. `CategoryService.getItemsByMainCategory()` exists (`services/category-service.ts:92`) and is unused there.
- F2. The main-category `TabsList` is `grid w-full` with `repeat(N+1, minmax(0,1fr))` columns (`category-navigation.tsx:87`), so tabs are squashed and clipped on phones. The subcategory buttons wrap (`flex flex-wrap`) and with "All" show every subcategory, which takes several rows before the first item.
- F3. There is no search box on `/menu`, although `?search=` works.
- F4. Phones get one column of `aspect-square` image cards (`menu-grid.tsx:28`, `menu-item.tsx:47`), about one screen per item. The item modal's "Add to Cart" footer is at the end of a scrolling dialog (`menu-item-detail-modal.tsx:225`), and its description shows the raw category slug.
- F5. **Dashboard root cause:** the sidebar (`components/features/admin/dashboard-nav.tsx:251-253`) is always rendered at `w-64` (256px) with no mobile behaviour, leaving about 119px for content on a 375px phone. The header (`app/dashboard/layout.tsx:55-63`) does not wrap, and `<main className="… overflow-y-auto">` (`:67`) pans sideways when a child is too wide. The bell popover is `w-96` (`staff-notification-bell.tsx:157`).
- F6. Many dashboard pages put several buttons or filters in a `flex gap-2` row with no `flex-wrap`, use fixed `w-[180px]` selects, `grid-cols-N` with no breakpoint, or `TabsList grid-cols-6/7`. The list is in #1237 Part C.
- F7. `components/ui/table.tsx:9` already wraps tables in `relative w-full overflow-auto`, and `components/ui/sheet.tsx` already exists (used by the public navbar's mobile menu).
- F8. `vitest.config.ts` runs only `__tests__/**/*.test.ts` in the `node` environment, so React components cannot be unit-tested; logic moves to pure helpers.
- F9. Test contracts that must not break: `data-testid="menu-item-{slug ?? _id}"` on the clickable card, the item dialog's button named "Add to Cart", `data-testid="cart-button"`, `/menu` with no params showing every available item, the `?category=`, `?search=` and `?tableNumber=` params, and the "Menu - Wawa Garden Bar" title. Dashboard sidebar link text and hrefs at desktop size. List in #1237 "Do not break".

## 1. Goal + acceptance criteria

- **Goal:** customers can browse and order from `/menu` comfortably on a phone, and staff can use every dashboard page on a phone or tablet without content running off the screen.

| AC   | Description (Given / When / Then)                                                                                                                                                                                                                           | SRS item                 | Technique                |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------ |
| AC1  | **Given** `/menu?mainCategory=<slug>` for an enabled main category, **When** the page loads, **Then** only that main category's items are listed; an unknown slug lists every item.                                                                         | REQ-MENU-002 (updated)   | equivalence partitioning |
| AC2  | **Given** `/menu` on any width, **When** the visitor types a term in the search box and presses Enter, **Then** the URL gains `?search=` (category filters cleared) and the results show; a "Clear" control removes the search.                             | REQ-MENU-002 (updated)   | equivalence partitioning |
| AC3  | **Given** `/menu` at 375px, **When** it loads, **Then** the search box and the main-category pills are visible, the pills scroll sideways in one row, and the first item is visible without scrolling.                                                      | REQ-MENU-009 (new)       | boundary values          |
| AC4  | **Given** a main category is chosen, **When** the bar renders, **Then** a single scrolling row of its subcategory chips appears (first chip "All {main}"); choosing a chip sets `?category=` and keeps `?mainCategory=`; with "All" the chip row is hidden. | REQ-MENU-009 (new)       | state transition         |
| AC5  | **Given** an old link `/menu?category=beer`, **When** it loads, **Then** the parent main pill and the Beer chip show as selected.                                                                                                                           | REQ-MENU-009 (new)       | error guessing           |
| AC6  | **Given** the visitor scrolls the item list, **When** they are 1000px down, **Then** the category bar stays visible under the navbar.                                                                                                                       | REQ-MENU-009 (new)       | risk-based               |
| AC7  | **Given** a width below 640px, **When** items render, **Then** each is a compact row (thumbnail, name, price, Add to Cart); from 640px they are image cards in a 2–4 column grid; every item keeps its `menu-item-…` test id and opens the item dialog.     | REQ-MENU-009 (new)       | boundary values          |
| AC8  | **Given** the item dialog on a phone, **When** it opens, **Then** the total and the "Add to Cart" button are visible without scrolling, and the dialog shows the category's label, not its slug.                                                            | REQ-MENU-003 (updated)   | risk-based               |
| AC9  | **Given** any dashboard page at 375px or 768px, **When** it loads, **Then** the sidebar is hidden and an "Open navigation" button opens it as a drawer; choosing a link navigates and closes the drawer. At 1280px the sidebar shows as today.              | REQ-DASH-011 (new)       | state transition         |
| AC10 | **Given** the dashboard pages listed in section 9 at 375, 768 and 1280px, **When** each loads, **Then** no content is wider than the screen (no sideways page scroll); action buttons and filters wrap; tables scroll inside their own box.                 | REQ-DASH-011 (new)       | boundary values          |
| AC11 | **Given** the dashboard header at 375px, **When** it renders, **Then** the menu button, title, on-shift toggle and bell fit on one line, and the bell's panel fits the screen.                                                                              | REQ-DASH-011 (new)       | boundary values          |
| AC12 | **Given** the desktop dashboard and the existing `/menu` flows (add to cart, checkout), **When** they are used, **Then** they behave as before.                                                                                                             | REQ-MENU-001 (unchanged) | risk-based               |

## 2. Scope

- **In scope (per #1237):**
  - **Part A, `/menu`:** `app/menu/page.tsx`, `components/features/menu/menu-content.tsx`, `category-navigation.tsx` (rewritten, same export and props), `menu-grid.tsx`, `menu-item.tsx`, `menu-item-detail-modal.tsx`, `menu-skeleton.tsx`, `app/globals.css` (`no-scrollbar` utility), new `lib/menu-navigation.ts` (pure helpers, section 10).
  - **Part B, dashboard shell:** `components/features/admin/dashboard-nav.tsx` (desktop `hidden lg:flex shrink-0`, new `DashboardMobileNav` drawer), `app/dashboard/layout.tsx`, `components/features/admin/staff-notification-bell.tsx`, `components/features/admin/on-shift-toggle.tsx`, `components/shared/breadcrumb.tsx`.
  - **Part C, page fixes:** the files listed in #1237 Part C (Expenses, Pending, Uploaded and their dialogs; menu, daily report, order queue, settings form, inventory report, reports, rewards, menu categories form, order analytics, issued rewards, close-tab, inventory locations, price update, units of measurement, and the header-row list), plus `components/ui/date-range-picker.tsx`. **Except** `app/dashboard/orders/express/create-order/page.tsx` (D5).
- **Out of scope:** new features on any page; visual redesign beyond layout classes; the kitchen display grid (REQ-145) and serving header (REQ-146); `staff-pot-client.tsx:706` (7-day grid); admin data tables' column content.

### Surface inventory

| Surface                                                                    | URL / file                                                                                           | Status            |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------- |
| Customer menu                                                              | `/menu`                                                                                              | In scope (Part A) |
| Item detail dialog                                                         | `menu-item-detail-modal.tsx`                                                                         | In scope (Part A) |
| Dashboard shell (sidebar, header, main)                                    | `app/dashboard/layout.tsx`, `dashboard-nav.tsx`                                                      | In scope (Part B) |
| Expenses, Pending, Uploaded                                                | `/dashboard/finance/expenses`, `/dashboard/finance/expenses/pending`, `/dashboard/expenses/uploaded` | In scope (Part C) |
| Orders, Menu, Settings, Daily report, Inventory report, Rewards and others | per #1237 Part C                                                                                     | In scope (Part C) |
| Express create order                                                       | `/dashboard/orders/express/create-order`                                                             | REQ-146 (D5)      |
| Public navbar, cart sidebar, checkout                                      | `navbar.tsx`, `/checkout`                                                                            | Unchanged         |

### SRS items proposed/touched

| AC       | SRS item                | Status    | Notes                                            |
| -------- | ----------------------- | --------- | ------------------------------------------------ |
| AC1, AC2 | REQ-MENU-002 (existing) | updated   | `?mainCategory=` honoured; search box            |
| AC3–AC7  | REQ-MENU-009 (new)      | added     | Menu navigation and item layout on small screens |
| AC8      | REQ-MENU-003 (existing) | updated   | Add to Cart always visible; category label       |
| AC9–AC11 | REQ-DASH-011 (new)      | added     | Dashboard usable on phones and tablets           |
| AC12     | REQ-MENU-001 (existing) | unchanged | Trace only                                       |

IDs checked against `docs/SRS.md`: REQ-MENU-001 to 008 and REQ-DASH-001 to 010 exist, so the next free IDs are REQ-MENU-009 and REQ-DASH-011.

`requirements-aligner` (Stage 1, 2026-12-23): every AC traces to an SRS item; no summary-table/heading drift for the MENU, DASH, ORDMGT or KITCHEN prefixes. SRS updated in this cycle (REQ-MENU-009 and REQ-DASH-011 (new), REQ-MENU-002 and REQ-MENU-003) in `docs/SRS.md`, drafted by the agent for operator review at the Stage 3 sign-off.

## 3. Architecture decisions

- **ADR-021 — Responsive layout: a mobile navigation drawer and shared overflow rules** — Proposed by `adr-author` (pattern change across more than three files). Draft at `docs/ADR/ADR-021-responsive-layout-mobile-drawer-and-overflow-rules.md`. Operator edits it and changes the status to _Accepted_ at plan approval.

## 4. E2E test coverage

Delegated to `e2e-test-engineer` in Phase 2 (#1237 Part D):

- A new helper `e2e/helpers/no-horizontal-overflow.ts` (`expectNoHorizontalOverflow(page)`), measuring the children of `<main>` against its width (the shell clips sideways overflow, so the page's own scroll width would hide it).
- A new spec `e2e/critical/responsive-layout.spec.ts`, tagged `[REQ-147][ACn]`, at 375×812, 768×1024 and 1280×800:
  - `/menu`: search box and pills visible; first item in view at 375 (AC3); a main pill sets `mainCategory=` and shows the chip row (AC1, AC4); a chip sets `category=`; the bar stays at the top after scrolling (AC6); `?category=beer` selects its parent pill (AC5); the dialog's Add to Cart is in view (AC8); no sideways overflow.
  - Dashboard (admin storage state): `/dashboard`, `/dashboard/finance/expenses`, `/dashboard/finance/expenses/pending`, `/dashboard/expenses/uploaded`, `/dashboard/orders`, `/dashboard/menu`, `/dashboard/settings`, `/dashboard/reports/daily` have no sideways overflow (AC10); at 375 the drawer opens and closes on navigation, at 1280 the sidebar is visible and the button hidden (AC9).

**Regression sweep:** every spec that clicks dashboard sidebar links, selects `/menu` tabs (`getByRole('tab')` on the menu), clicks "All Items", reads "Filtered by:", or relies on `menu-item-*` cards; plus `e2e/requirements-verification.spec.ts` sections 5.2 and 27.

## 5. Threat model + security considerations

| Threat                                                  | Likelihood | Impact | Mitigation                                                                                                                           |
| ------------------------------------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| The mobile drawer shows nav items a role may not open   | Low        | Medium | The drawer reuses `filterNavItems` with the same roles and permissions as the desktop sidebar; server-side page guards are unchanged |
| The search box sends unsafe input to the database       | Low        | Medium | Unchanged server path: `CategoryService.searchItems` escapes regex characters; the box only sets `?search=`                          |
| An unknown `mainCategory` value reaches the query       | Low        | Low    | Only a slug in `initialCategories.mainCategories` is used; anything else falls back to all items                                     |
| Clipping (`overflow-x-hidden`) hides content staff need | Medium     | Medium | Clipping is a safety net only; the overflow test measures the content inside `<main>`, so real overflow still fails the test         |
| A test contract breaks (test ids, accessible names)     | Medium     | Medium | F9 list; the checklist in #1237; the regression sweep                                                                                |

**Secrets / credentials:** none. **Dependencies introduced:** none.

### Risk register entries

Entries in `compliance/risk-register.md` (the repository uses `R-NNN` ids):

- **R-114 — Responsive layout changes break flows or hide content** — Status: OPEN. Opened by `risk-register-keeper` (residual low × medium, draft). Operator edits the canonical row and signs off the residual rating before plan approval.
- **R-115 — The mobile navigation drawer shows links the user's role should not see** — Status: OPEN. Opened by `risk-register-keeper` (residual low × low, draft). Operator edits the canonical row and signs off the residual rating before plan approval.

## 6. Data protection (GDPR Art. 25)

N/A — layout and navigation only; no personal data is collected, stored or shown differently.

## 7. AI / model considerations (EU AI Act Art. 11)

N/A — this REQ does not introduce or change AI behaviour.

## 8. Rollback plan

- **Reversible via:** git revert of the REQ-147 commits (one per Part).
- **Data implications of rollback:** none.
- **Notification path if rollback during a release:** operator, on the release PR.

## 9. Verification

- **Unit tests (new):** `__tests__/lib/menu-navigation.test.ts`:
  - `resolveMenuQuery({ search, category, mainCategory, knownMains })`: search wins; then category; then a known main; an unknown main falls back to all; blank search is ignored.
  - `parentMainOf(category, mains)` finds the parent or null.
  - `formatCategoryLabel(slug, labels)`: label from the map, else title-cased slug.
- **Existing tests:** `__tests__/components/dashboard-nav.test.ts` (`filterNavItems`, `isNavItemActive` unchanged).
- **E2E coverage:** section 4.
- **Manual check:** DevTools device mode at 375, 768 and 1280 for `/menu` and the dashboard pages listed in section 4.

## 10. Implementation rules (follow exactly)

1. Follow #1237 Parts A, B and C literally (class names, test ids, accessible names), except D5.
2. `lib/menu-navigation.ts` holds the pure logic: `resolveMenuQuery`, `parentMainOf`, `formatCategoryLabel`. `menu-content.tsx` and `category-navigation.tsx` call them; `category-navigation.tsx`'s old inline `formatLabel` is replaced by `formatCategoryLabel`.
3. New test ids: `menu-category-nav`, `menu-search`, `menu-main-categories`, `menu-subcategories`. No existing test id is renamed or removed.
4. One element per item card with responsive classes; never render a mobile and a desktop copy of anything that has a test id.
5. The main pills are `<button role="tab" aria-selected>` inside `role="tablist" aria-label="Menu sections"`, so the accessible role stays `tab`.
6. The drawer trigger is `<Button aria-label="Open navigation" className="lg:hidden">`; `SheetContent side="left"` holds an `sr-only` `SheetTitle` "Dashboard navigation".
7. Commit Part A, Part B and Part C separately, each `Ref: REQ-147`.

## 11. Sign-off

- **Plan reviewer (eng):** pending — operator
- **Plan reviewer (security / DPO):** N/A
- **Plan approved by operator:** pending
