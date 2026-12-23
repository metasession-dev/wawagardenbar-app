---
adr_id: 'ADR-021'
status: 'Proposed'
date: '2026-12-23'
authored_by: 'agent (adr-author) — operator to edit and accept'
related_reqs: ['REQ-147']
supersedes: []
superseded_by: null
---

# ADR-021: Responsive layout: a mobile navigation drawer and shared overflow rules

## Status

**Proposed** (draft; the operator edits it and changes the status to _Accepted_ at plan approval)

## Context

Staff and customers use the app on phones (REQ-147, issue #1237). The dashboard sidebar is always rendered at 256px (`dashboard-nav.tsx`), which leaves about 119px for content on a 375px phone, so every dashboard page runs off the screen. Pages also repeat the same layout mistakes by hand: action rows that do not wrap, fixed-width selects, grids with no breakpoint, many-tab lists in a fixed grid. On `/menu`, the category navigation was built for desktop. SRS items: REQ-DASH-011, REQ-MENU-009, REQ-MENU-002, REQ-MENU-003. The test runner can check no component in a browser-free unit test (`vitest` runs `node` tests only), so layout has to be checked end to end.

## Decision

1. **Navigation:** below `lg` (1024px) the dashboard sidebar is hidden and the same content (`DashboardNavContent`, filtered by the existing `filterNavItems`) opens in a left `Sheet` drawer from an "Open navigation" button in the header. From `lg` up the sidebar is unchanged. (#1237 said `md`; `lg` was chosen so a tablet in portrait, 768px, keeps its full width for content instead of 512px beside a 256px sidebar.) One source of nav items serves both.
2. **Shell:** the content column has `min-w-0`; `<main>` has `overflow-x-hidden` only as a safety net; padding is responsive (`p-3 sm:p-4 lg:p-6`).
3. **Page rules** (named in #1237 Part C and used for every dashboard page from now on):
   - P1, header rows stack on phones;
   - P2, action and filter rows wrap, fixed-width selects are `w-full` below `sm`;
   - P3, grids of 3 or more columns gain breakpoints;
   - P4, many-tab lists scroll sideways;
   - P5, no second page padding inside the shell;
   - P6, popovers are no wider than the screen.
4. **Customer menu:** one sticky bar (search, main pills, sub chips) with rows that scroll sideways on phones (`no-scrollbar` utility) and wrap on desktop. Filter logic lives in pure helpers (`lib/menu-navigation.ts`).
5. **Checking:** one Playwright helper, `expectNoHorizontalOverflow`, measures the content inside `<main>` (not the page scroll width, which the safety net clips) at 375, 768 and 1280px.

## Consequences

- **Good:** every dashboard page becomes usable on a phone at once through the shell fix; the rules give future pages a checklist; one nav-item source means the drawer cannot drift from the sidebar's permissions.
- **Bad:** `overflow-x-hidden` can hide a future overflow from a person, so it relies on the overflow test to catch regressions; about 40 files change in one release, which makes the diff long to review.
- **Neutral / tradeoffs:** no new dependency (Tailwind and the existing `Sheet`); the layout is class-based, not a new layout component, so it is not enforced by code, only by the rules and the test.

## Alternatives considered

- **A shared `ResponsivePage`/`PageHeader` component for every dashboard page:** ruled out for this release: it would touch every page's structure, not only classes, and raise the regression risk. Can follow later.
- **A `useMediaQuery` hook to render separate mobile and desktop trees:** ruled out because it duplicates elements that tests select by id, and it renders differently on the server and the client.
- **A bottom tab bar for mobile dashboard navigation:** ruled out because the dashboard has over twenty role-filtered destinations; a drawer holds them all.

## Cross-references

- Implementation plan: `compliance/plans/REQ-147/implementation-plan.md`
- SRS items: REQ-DASH-011, REQ-MENU-009, REQ-MENU-002, REQ-MENU-003
- Risk register: entries opened for REQ-147 by `risk-register-keeper` (see `compliance/evidence/REQ-147/risk-assessment.md`)
- Supersedes / superseded-by: none
