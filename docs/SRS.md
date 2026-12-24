# Software Requirements Specification — Wawa Garden Bar

**Status:** Living document · **Supersedes:** `docs/REQUIREMENTS.md` (v1.0, 2026-03-06)
**Audience:** Internal developers **and Claude Code**, for authoring and executing end-to-end tests.
**Convention:** Mirrors the META-JOBS SRS. Every requirement is **observable and testable from the outside** (UI / API / webhook) — no internal-implementation-only assertions.

**How to read this:** Pick a requirement by its `REQ-<AREA>-NNN` ID, read its **Behaviour** and **Given/When/Then**, set up the area's **Fixtures/env**, and write the test. The **Source** line points at where the behaviour lives. Existing `compliance/RTM.md` change-request IDs (`REQ-0NN`) are cited in Source where a behaviour traces to one; those numeric IDs remain the compliance source of truth, while the area-scoped IDs here are the test-authoring handles.

> **Line numbers are indicative** — they reflect the code at authoring time and locate the behaviour; treat the file + symbol as authoritative if they drift.

---

## 1. Codebase Inventory

### 1.1 Stack

| Layer         | Technology                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------- |
| Framework     | Next.js 16 (App Router), React 19, TypeScript 5.6, custom HTTP server (`server.ts`) for Socket.IO                   |
| UI            | Shadcn UI, Radix UI, Tailwind CSS 3, Lucide icons                                                                   |
| Client state  | Zustand (`stores/cart-store.ts`, `stores/order-store.ts`), nuqs (URL state), TanStack Query                         |
| Forms         | React Hook Form + Zod                                                                                               |
| Database      | MongoDB via Mongoose 8                                                                                              |
| Auth          | iron-session 8 (encrypted cookies) for sessions; bcrypt for admin passwords; passwordless 4-digit PIN for customers |
| Real-time     | Socket.IO 4 (`lib/socket-server.ts`, path `/api/socket`)                                                            |
| Payments      | Monnify (active), Paystack (infrastructure only, not wired into checkout UI)                                        |
| Messaging     | Nodemailer (email), SMS provider, WhatsApp Business API                                                             |
| Charts/Export | Recharts, jsPDF, xlsx                                                                                               |
| Testing       | Vitest (unit, `__tests__/`), Playwright (E2E, `e2e/`)                                                               |
| Hosting       | Railway (auto-deploy from `main`), Docker                                                                           |

**Region/currency:** Lagos, Nigeria · Nigerian Naira (₦).

### 1.2 Entry points

- **Customer pages** — `app/page.tsx` (home), `app/menu/page.tsx`, `app/checkout/page.tsx`, `app/(customer)/orders/`, `app/(customer)/profile/`, `app/(customer)/profile/rewards/`, `app/(auth)/login/`, `app/(public)/privacy`, `app/(public)/data-deletion`.
- **Admin dashboard** — `app/dashboard/**` (overview, orders, kitchen, kitchen-display, menu, customers, inventory, finance, reports, analytics, rewards, settings, audit-logs). Protected by `app/dashboard/**/layout.tsx` gates.
- **Server Actions** — `app/actions/**` (auth, cart, payment, admin, inventory, finance, reports, tabs, rewards).
- **Internal API** — `app/api/auth/*`, `app/api/payment/*`, `app/api/admin/*`.
- **Public REST API** — `app/api/public/**` (~31 route files; API-key auth).
- **Webhooks** — `app/api/webhooks/{monnify,paystack,whatsapp}/route.ts`.
- **Edge gate** — `proxy.ts` (route protection, rate limiting, CORS preflight).

### 1.3 External dependencies (E2E must stand up / stub)

| Dependency             | Used for                      | E2E handling                                                                                          |
| ---------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------- |
| MongoDB (local :27017) | All persistence               | Stand up real instance; seed via `scripts/seed-*.ts`.                                                 |
| Monnify                | Payment init/verify + webhook | Stub/mizock at the API boundary; do not call live. Drive webhook by POSTing a signed payload.         |
| Paystack               | Payment (infra only)          | Out of scope — not in checkout UI.                                                                    |
| SMS / Email / WhatsApp | PIN delivery, notifications   | Stub; assert the PIN is requested, not delivery. For login tests, read PIN from DB seed or test hook. |
| Socket.IO              | Live order/kitchen updates    | Real (in-process). See [REQ-RT-\*](#feature-area-22--real-time-socketio-rt).                          |

### 1.4 Existing test setup (summary; full detail in [§3](#3-e2e-testing-stack))

- **Playwright** — `playwright.config.ts`, `testDir: ./e2e`, baseURL `http://localhost:3000`. **~33 spec files / ~25 projects.**
- **Vitest** — unit/service tests under `__tests__/`.
- **CI execution:** `ci.yml` Gate 4 seeds the test DB and runs the **`smoke`** project (fast critical-path subset) on every develop push + PR; the project-owned **`e2e-regression.yml`** runs the full **`regression`** project on PRs to `main` and nightly. The **Suite** column below drives membership: `smoke`-tier specs live in `e2e/smoke/`, everything else runs in `regression`. See [§3.4](#34-running) and [Appendix B](#appendix-b--e2e-test-environment).

### 1.5 Domain model (key collections)

20 MongoDB collections (`models/`). The ones E2E most often touches:

- **User** — customers + admins. Roles: `customer`, `csr`, `admin`, `super-admin`. Admins carry `IAdminPermissions`. Customers carry `loyaltyPoints`, `addresses`, `isGuest`/`guestId`, `verificationPin`/`pinExpiresAt`, `accountStatus`.
- **Order** — `orderNumber`, `idempotencyKey`, `orderType` (`dine-in`|`pickup`|`delivery`|`pay-now`), `status` lifecycle, `tabId`, `items[]`, financial fields (`subtotal`/`serviceFee`/`tax`/`deliveryFee`/`tipAmount`/`total`/`totalCost`/`grossProfit`), `paymentMethod`/`paymentStatus`, `statusHistory[]`, loyalty fields.
- **Tab** — dine-in bar tab. `tabNumber`, `tableNumber`, `status` (`open`|`settling`|`closed`), `orders[]`, totals, partial payments (with `tipAmount`/`tipPaymentMethod`).
- **MenuItem** — `kind` is either `menu-item` (sellable) or `kitchen-ingredient` (recipe input). Customizations, portion options (full/half/quarter + surcharges), `trackInventory`, `pointsValue`.
- **Inventory / StockMovement / InventorySnapshot** — stock, movements, staff-count approval workflow, multi-location.
- **RewardRule / Reward / PointsTransaction** — reward config, issued rewards, points ledger.
- **Expense / UploadedExpense / Settings / SystemSettings / ApiKey / AuditLog**.

---

## 2. Prioritized Requirements Index

MoSCoW also signals **test execution order**: **Must** → smoke; **Should** → regression; **Could** → extended/edge; **Won't** → excluded this cycle.

| ID               | Title                                                                                                                                              | Priority | Suite      | Source                                                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REQ-HOME-001     | Home renders branding + order-type CTAs                                                                                                            | Should   | regression | `app/page.tsx`                                                                                                                                           |
| REQ-HOME-002     | "View Menu" navigates to `/menu`                                                                                                                   | Must     | smoke      | `app/page.tsx:14`                                                                                                                                        |
| REQ-MENU-001     | Menu lists items by category                                                                                                                       | Must     | smoke      | `app/menu/page.tsx`, `components/features/menu/menu-content.tsx`                                                                                         |
| REQ-MENU-002     | Menu search & category filter via URL params                                                                                                       | Must     | smoke      | `app/menu/page.tsx:20`, `category-navigation.tsx`                                                                                                        |
| REQ-MENU-003     | Item detail modal: portion, qty, customizations, instructions                                                                                      | Must     | regression | `components/features/menu/menu-item-detail-modal.tsx`                                                                                                    |
| REQ-MENU-004     | Out-of-stock blocks add-to-cart; qty capped by stock                                                                                               | Should   | regression | `menu-item-detail-modal.tsx:82,98`; REQ-030                                                                                                              |
| REQ-MENU-005     | Add to cart merges identical lines; cart count updates                                                                                             | Must     | smoke      | `stores/cart-store.ts:66`, `lib/cart-store-helpers.ts:43`                                                                                                |
| REQ-MENU-006     | Cart line total = (base + Σ surcharge×portionMult)×qty                                                                                             | Must     | regression | `lib/cart-store-helpers.ts:97`; REQ-031                                                                                                                  |
| REQ-MENU-007     | Cart persists across reload (localStorage)                                                                                                         | Should   | regression | `stores/cart-store.ts:199`                                                                                                                               |
| REQ-MENU-008     | Displayed menu price matches whichever price would actually be charged right now                                                                   | Should   | regression | `components/features/menu/menu-item.tsx`; `menu-item-detail-modal.tsx`; `app/api/public/menu/route.ts`; REQ-102                                          |
| REQ-MENU-009     | Menu navigation and item layout on small screens (sticky search + category bar, compact rows)                                                      | Should   | regression | `category-navigation.tsx`, `menu-item.tsx`, `lib/menu-navigation.ts`; REQ-147                                                                            |
| REQ-CHECKOUT-001 | Multi-step checkout renders & validates per step                                                                                                   | Must     | smoke      | `components/features/checkout/checkout-form.tsx`                                                                                                         |
| REQ-CHECKOUT-002 | Order-type-specific required fields enforced                                                                                                       | Must     | regression | `checkout/order-details-step.tsx:79`                                                                                                                     |
| REQ-CHECKOUT-003 | Fees computed (service %, delivery tiers, VAT)                                                                                                     | Must     | regression | `services/settings-service.ts:82`                                                                                                                        |
| REQ-CHECKOUT-004 | Minimum-order threshold blocks checkout                                                                                                            | Should   | regression | `services/settings-service.ts:145`                                                                                                                       |
| REQ-CHECKOUT-005 | RETIRED (REQ-120): dine-in tab options removed from customer checkout                                                                              | Should   | regression | `checkout/tab-options-step.tsx`                                                                                                                          |
| REQ-CHECKOUT-006 | Independent tip amount + tip payment method                                                                                                        | Should   | regression | `checkout/tip-input-step.tsx`; REQ-035/036                                                                                                               |
| REQ-CHECKOUT-007 | Submit creates order (happy path) + clears cart                                                                                                    | Must     | smoke      | `app/actions/payment/payment-actions.ts:65`                                                                                                              |
| REQ-CHECKOUT-008 | Idempotency key prevents duplicate orders                                                                                                          | Must     | regression | `payment-actions.ts:82`                                                                                                                                  |
| REQ-CHECKOUT-009 | Apply reward code / redeem points at checkout                                                                                                      | Could    | extended   | `checkout/order-summary.tsx`                                                                                                                             |
| REQ-CHECKOUT-010 | Customer checkout pays through Paystack only (no manual cash/transfer/card; REQ-123)                                                               | Must     | regression | `services/payment-service.ts`, `app/actions/payment/payment-actions.ts`; REQ-084, REQ-123                                                                |
| REQ-CHECKOUT-011 | Anonymous user can add to cart and reach checkout without login redirect                                                                           | Must     | smoke      | `app/menu/page.tsx`, `menu-item-detail-modal.tsx`, `app/checkout/page.tsx`; REQ-084                                                                      |
| REQ-CHECKOUT-012 | Single customer order service (validation, typed errors, idempotency, one order number)                                                            | Must     | regression | `services/customer-order-service.ts`                                                                                                                     |
| REQ-CHECKOUT-013 | Ordering options exposed read-only                                                                                                                 | Should   | regression | `app/actions/ordering/ordering-options-actions.ts`                                                                                                       |
| REQ-CHECKOUT-014 | One-page customer checkout, single Pay, no stepper or info/tab/payment-method step                                                                 | Must     | regression | `components/features/checkout/customer-checkout-form.tsx`; REQ-121                                                                                       |
| REQ-CHECKOUT-015 | Name asked once only if missing; no email at checkout                                                                                              | Must     | regression | `customer-checkout-form.tsx`, `app/actions/profile/profile-actions.ts`; REQ-121                                                                          |
| REQ-CHECKOUT-016 | Minimal fields per order type; saved delivery address; pickup ASAP default                                                                         | Must     | regression | `checkout/order-details-step.tsx`, `address-selector.tsx`; REQ-121                                                                                       |
| REQ-CHECKOUT-017 | Order type and table preselected from query parameters                                                                                             | Should   | regression | `customer-checkout-form.tsx`; REQ-121                                                                                                                    |
| REQ-CHECKOUT-018 | Inline typed errors; closed hours disable Pay                                                                                                      | Must     | regression | `customer-checkout-form.tsx`, `business-hours-banner.tsx`; REQ-121                                                                                       |
| REQ-CHECKOUT-019 | Failed payment start keeps the cart; one Pending order per cart; retry reuses it, a changed cart replaces it                                       | Must     | regression | `customer-checkout-form.tsx`, `lib/checkout-attempt.ts`; REQ-127                                                                                         |
| REQ-CHECKOUT-020 | The cookie banner never hides the checkout Pay button                                                                                              | Should   | regression | `cookie-consent-banner.tsx`, `customer-checkout-form.tsx`; #1044                                                                                         |
| REQ-CHECKOUT-021 | Free-delivery message and badge use the configured threshold                                                                                       | Should   | regression | `order-summary.tsx`, `cart-actions.ts`; #1052                                                                                                            |
| REQ-ORDER-001    | Order tracking page shows live status                                                                                                              | Should   | regression | `app/(customer)/orders/[orderId]/page.tsx`, `real-time-order-tracker.tsx`                                                                                |
| REQ-ORDER-002    | Orders & Tabs page lists orders + tabs (auth)                                                                                                      | Must     | smoke      | `app/(customer)/orders/page.tsx`                                                                                                                         |
| REQ-ORDER-003    | RETIRED (REQ-120): guest tab access (tabs are staff-only)                                                                                          | Should   | regression | `app/(customer)/orders/page.tsx:55`                                                                                                                      |
| REQ-ORDER-004    | RETIRED (REQ-120): customer pay & close tab (tabs are staff-only)                                                                                  | Should   | regression | `app/(customer)/orders/tabs/[tabId]/checkout/`                                                                                                           |
| REQ-ORDER-005    | Labeled kitchen/payment status badges on order surfaces                                                                                            | Must     | regression | `order-details-header.tsx`, `order-card.tsx`, `orders/page.tsx`; REQ-085                                                                                 |
| REQ-ORDER-006    | Time-window price resolution at order creation (happy-hour > show > default; override wins)                                                        | Must     | regression | `lib/order-line-totals.ts`; `services/settings-service.ts`; REQ-102                                                                                      |
| REQ-ORDER-007    | Customer WhatsApp status messages: confirmed and completed only (once per status, customer orders)                                                 | Must     | regression | `services/order-status-notifier.ts`, `order-management-actions.ts`; REQ-124                                                                              |
| REQ-ORDER-008    | Order tracking page and socket room require owner or signed token                                                                                  | Must     | critical   | `lib/order-tracking-token.ts`, `app/(customer)/orders/[orderId]`, `lib/socket-server.ts`; REQ-124                                                        |
| REQ-ORDER-009    | Half and quarter portion cost is proportional to full cost                                                                                         | Must     | critical   | REQ-139                                                                                                                                                  |
| REQ-PROFILE-001  | View/edit personal info                                                                                                                            | Should   | regression | `app/(customer)/profile/page.tsx`, `personal-info-tab.tsx`                                                                                               |
| REQ-PROFILE-002  | Address CRUD + default address                                                                                                                     | Could    | extended   | `addresses-tab.tsx`                                                                                                                                      |
| REQ-REWARDC-001  | Rewards page shows active rewards, codes, expiry                                                                                                   | Should   | regression | `app/(customer)/profile/rewards/page.tsx`                                                                                                                |
| REQ-REWARDC-002  | Points balance + ₦ equivalent + history                                                                                                            | Could    | extended   | `profile/rewards/page.tsx:89`                                                                                                                            |
| REQ-AUTHC-001    | Passwordless PIN login (WhatsApp only, 90-day session)                                                                                             | Must     | smoke      | `components/shared/auth/login-form.tsx`, `app/actions/auth/verify-whatsapp-pin.ts`                                                                       |
| REQ-AUTHC-002    | PIN expiry / invalid-PIN error handling (5 attempts)                                                                                               | Should   | regression | `app/actions/auth/verify-whatsapp-pin.ts`                                                                                                                |
| REQ-AUTHC-003    | Guest checkout (removed from the customer flow, REQ-117)                                                                                           | Should   | regression | `app/actions/auth/guest-checkout.ts`                                                                                                                     |
| REQ-AUTHC-004    | Sign-in consent display and not-on-WhatsApp terminal message                                                                                       | Must     | smoke      | `components/shared/auth/login-form.tsx`; REQ-117                                                                                                         |
| REQ-AUTHC-005    | PIN hardening: hashed storage, attempt and request limits, unverified-user purge                                                                   | Must     | regression | `app/actions/auth/send-whatsapp-pin.ts`, `verify-whatsapp-pin.ts`, `lib/scheduled-jobs.ts`; REQ-117                                                      |
| REQ-AUTHC-006    | Customer session lifetime, legacy re-verification, inbound never mints a session                                                                   | Must     | regression | `lib/session.ts`, `app/actions/auth/verify-whatsapp-pin.ts`, `app/api/webhooks/whatsapp/route.ts`; REQ-117                                               |
| REQ-AUTHC-007    | WhatsApp-unavailable notice and incident for customer sign-in                                                                                      | Must     | regression | `components/shared/auth/login-form.tsx`, `app/actions/auth/send-whatsapp-pin.ts`; REQ-117                                                                |
| REQ-AUTHC-008    | Sign-in PIN switched off by an admin: no PIN sent, unavailable notice, no incident                                                                 | Must     | regression | `app/actions/auth/send-whatsapp-pin.ts`, `lib/whatsapp-send-gate.ts`; REQ-142                                                                            |
| REQ-AUTHA-001    | Admin login (username + bcrypt)                                                                                                                    | Must     | smoke      | `app/actions/auth/admin-login.ts`, `services/admin-service.ts:478`                                                                                       |
| REQ-AUTHA-002    | Failed-login lockout (5 attempts / 15 min)                                                                                                         | Should   | regression | `services/admin-service.ts:13,499`                                                                                                                       |
| REQ-AUTHA-003    | Force password change flag                                                                                                                         | Could    | extended   | `admin-login.ts:78`                                                                                                                                      |
| REQ-AUTHA-004    | RBAC route gating (any-of over staff roles + permission)                                                                                           | Must     | smoke      | `proxy.ts`, `lib/auth-middleware.ts:90`, `lib/permissions.ts:13`; REQ-119                                                                                |
| REQ-AUTHA-005    | Multiple roles per staff account: union of access, permissions and navigation                                                                      | Must     | regression | `lib/session.ts`, `lib/permissions.ts`, `proxy.ts`, `components/features/admin/dashboard-nav.tsx`; REQ-119                                               |
| REQ-AUTHA-006    | Role management: checkboxes, grant limits, self and last-super-admin guards, audit                                                                 | Must     | regression | `services/admin-service.ts`, `app/actions/admin/admin-management-actions.ts`, `create-admin-dialog.tsx`; REQ-119                                         |
| REQ-AUTHA-007    | Staff role migration and backward compatibility (fallback, public API, pre-release sessions)                                                       | Must     | regression | `scripts/migrate-staff-roles.ts`, `lib/session.ts`, `app/api/public/admins/route.ts`; REQ-119                                                            |
| REQ-AUTHA-008    | Staff alert number with WhatsApp PIN verification and consent                                                                                      | Must     | regression | `models/user-model.ts`, `send-whatsapp-pin.ts`; REQ-122                                                                                                  |
| REQ-DASH-001     | Super-admin dashboard overview stats                                                                                                               | Should   | regression | `app/dashboard/page.tsx:53`; REQ-007                                                                                                                     |
| REQ-DASH-002     | Admin redirected from `/dashboard` to `/orders`                                                                                                    | Must     | smoke      | `app/dashboard/page.tsx:303`                                                                                                                             |
| REQ-DASH-003     | Staff notification model and raise rules (paid customer orders not yet started, support)                                                           | Must     | regression | `models/staff-notification-model.ts`, `services/staff-notification-service.ts`; REQ-122, REQ-131 (messaging_health alert type), REQ-143                  |
| REQ-DASH-004     | Dashboard bell: live count, the only alert sound, action badge, toast, tab badge, acknowledge                                                      | Must     | regression | `app/dashboard/layout.tsx`; REQ-122, REQ-143                                                                                                             |
| REQ-DASH-005     | Needs-attention panel on the dashboard overview and the orders landing page                                                                        | Should   | regression | `app/dashboard/page.tsx`, `app/dashboard/orders/page.tsx`; REQ-122                                                                                       |
| REQ-DASH-006     | On-shift toggle in the top bar                                                                                                                     | Should   | regression | `app/dashboard/layout.tsx`; REQ-122                                                                                                                      |
| REQ-DASH-007     | Dashboard menu shows a Support link to the roles that can open the Support queue                                                                   | Should   | critical   | `components/features/admin/dashboard-nav.tsx`, `app/dashboard/support/layout.tsx`; REQ-130                                                               |
| REQ-DASH-008     | Admin success and error messages are shown as visible toasts                                                                                       | Should   | regression | `lib/admin-toast.ts`, `components/shared/providers.tsx`; #1043                                                                                           |
| REQ-DASH-009     | Alert sound rings until acknowledged: hidden tab, rings at load, silence, sound-off control, maximum ring time                                     | Must     | regression | `components/features/admin/staff-notification-bell.tsx`, `lib/staff-alerts/alert-ring.ts`, `hooks/use-alert-ring.ts`; REQ-143                            |
| REQ-DASH-010     | Order alert cleared when the order is processed (staff actions at once; other routes by the escalation backstop)                                   | Must     | regression | `app/actions/admin/order-management-actions.ts`, `services/staff-notification-service.ts`; REQ-143                                                       |
| REQ-DASH-011     | Dashboard usable on phones and tablets (navigation drawer, no sideways overflow)                                                                   | Must     | regression | `app/dashboard/layout.tsx`, `dashboard-nav.tsx`; REQ-147                                                                                                 |
| REQ-ORDMGT-001   | Order queue with filters + real-time                                                                                                               | Must     | smoke      | `app/dashboard/orders/page.tsx`, `order-management-actions.ts:42`                                                                                        |
| REQ-ORDMGT-002   | Order detail: timeline, payment, actions                                                                                                           | Should   | regression | `app/dashboard/orders/[orderId]/page.tsx`                                                                                                                |
| REQ-ORDMGT-003   | Edit order items (unpaid only); unchanged items keep their kitchen state                                                                           | Should   | regression | `app/actions/admin/order-edit-actions.ts:33`; REQ-144                                                                                                    |
| REQ-ORDMGT-004   | Price override with reason → audit                                                                                                                 | Should   | regression | `payment-actions.ts:129`                                                                                                                                 |
| REQ-ORDMGT-005   | Cancel order: reason required, paid blocked                                                                                                        | Should   | regression | `order-management-actions.ts`                                                                                                                            |
| REQ-ORDMGT-006   | Manual payment recording                                                                                                                           | Should   | regression | `order-payment-actions.ts:16`                                                                                                                            |
| REQ-ORDMGT-007   | Order completion → inventory deduction chokepoint                                                                                                  | Must     | regression | `services/order-service.ts:806`; REQ-066                                                                                                                 |
| REQ-ORDMGT-008   | Express order item selection uses progressive category display with grouped items                                                                  | Should   | regression | `app/dashboard/orders/express/create-order/page.tsx`; `app/actions/admin/express-actions.ts`; REQ-082                                                    |
| REQ-ORDMGT-009   | Express create order: order type selector + customer info for pickup/delivery                                                                      | Must     | regression | `app/dashboard/orders/express/create-order/page.tsx`; `app/actions/admin/express-actions.ts`; REQ-084                                                    |
| REQ-ORDMGT-010   | Admin Order Management section on orders dashboard (no separate Quick Actions)                                                                     | Should   | smoke      | `app/dashboard/orders/page.tsx`; REQ-086, REQ-109                                                                                                        |
| REQ-ORDMGT-018   | Order-management action parity for `csr`                                                                                                           | Should   | regression | `order-management-actions.ts`, `express-actions.ts`; REQ-109                                                                                             |
| REQ-ORDMGT-019   | Order `origin` and `channel` recorded and migrated                                                                                                 | Must     | regression | `models/order-model.ts`, `scripts/migrate-order-origin.ts`                                                                                               |
| REQ-ORDMGT-020   | Delivery orders: optional Out for delivery from the Kitchen Display, completes with last item                                                      | Must     | regression | `lib/order-status-transitions.ts`, `order-management-actions.ts`, `order-card.tsx`; REQ-124                                                              |
| REQ-ORDMGT-021   | Order detail shows the customer, never the staff member who rang it up                                                                             | Must     | regression | `lib/order-customer.ts`, `order-management-actions.ts`; #677                                                                                             |
| REQ-ORDMGT-022   | Express create order: Sit-in & Pay Now with a required free-text table                                                                             | Must     | regression | `create-order/page.tsx`, `express-actions.ts`, `lib/sit-in-table.ts`; REQ-146                                                                            |
| REQ-ORDMGT-023   | Orders are processed only on the Kitchen Display; the Orders page and server refuse processing steps                                               | Must     | regression | `order-management-actions.ts`, `lib/kitchen-processing-context.ts`, `order-card.tsx`, `order-actions-sidebar.tsx`; REQ-148                               |
| REQ-ORDMGT-013   | Delete order (soft-delete; super-admin override for live orders)                                                                                   | Could    | extended   | `order-service.ts` `deleteOrder()`; REQ-096                                                                                                              |
| REQ-ORDMGT-014   | Delete order: independent inventory/payment revert choices                                                                                         | Could    | extended   | `order-service.ts` `deleteOrder()`; REQ-096                                                                                                              |
| REQ-ORDMGT-017   | Order completion auto-cash-mark applies only to non-tab orders with no payment (pending or failed), never to refunded or settled ones; REQ-132     | Must     | regression | `order-management-actions.ts:376-394`; `tab-service.ts` `addOrderToTab`; REQ-108                                                                         |
| REQ-TABMGT-001   | Tab list with status filter + stats                                                                                                                | Should   | regression | `app/dashboard/orders/tabs/page.tsx`                                                                                                                     |
| REQ-TABMGT-002   | Tab detail with partial payments                                                                                                                   | Should   | regression | `tabs/[tabId]/page.tsx:82`; REQ-012/035/036                                                                                                              |
| REQ-TABMGT-003   | Admin pay tab with method + independent tip                                                                                                        | Should   | regression | `admin-pay-tab-dialog`; REQ-036                                                                                                                          |
| REQ-TABMGT-004   | Delete tab (guard closed/paid; super-admin override with inventory/payment revert)                                                                 | Could    | extended   | `delete-tab-dialog`; REQ-096                                                                                                                             |
| REQ-TABMGT-005   | Admin tab checkout: manual payment (no Monnify redirect)                                                                                           | Must     | regression | `components/features/admin/admin-tab-checkout-form.tsx`; REQ-084                                                                                         |
| REQ-TABMGT-006   | Tab payment preserves order fulfillment status                                                                                                     | Must     | regression | `services/tab-service.ts`; REQ-085                                                                                                                       |
| REQ-TABMGT-007   | Dormant tab write-off (bad-debt accounting; csr parity — REQ-109)                                                                                  | Should   | regression | `services/tab-service.ts` `writeOffTab()`; REQ-098, REQ-109                                                                                              |
| REQ-TABMGT-008   | Dormant open-tab visibility (list flag)                                                                                                            | Could    | extended   | `app/dashboard/orders/tabs/page.tsx`; REQ-098                                                                                                            |
| REQ-TABMGT-009   | Written-off tab list badge + filter (distinct from generic closed/paid)                                                                            | Should   | regression | `dashboard-tabs-list-client.tsx`, `dashboard-tabs-filter.tsx`; REQ-099                                                                                   |
| REQ-TABMGT-010   | Tab-management action parity for `csr` (super-admin override unaffected)                                                                           | Should   | regression | `app/actions/tabs/tab-actions.ts`; REQ-109                                                                                                               |
| REQ-TABMGT-011   | Tabs are staff-only on every server entry point                                                                                                    | Must     | regression | `app/actions/tabs/tab-actions.ts`, `app/api/public/tabs/**`                                                                                              |
| REQ-KITCHEN-001  | Kitchen display shows active orders real-time                                                                                                      | Should   | regression | `app/dashboard/kitchen-display/page.tsx`                                                                                                                 |
| REQ-KITCHEN-002  | `kitchenManagement` gates kitchen routes                                                                                                           | Must     | regression | `app/dashboard/kitchen/layout.tsx`; REQ-034                                                                                                              |
| REQ-KITCHEN-003  | Recipe CRUD + validation                                                                                                                           | Should   | regression | `services/recipe-service.ts:41`; REQ-034                                                                                                                 |
| REQ-KITCHEN-004  | Make-a-batch deducts ingredients, yields stock                                                                                                     | Should   | regression | `app/dashboard/kitchen/production/page.tsx`; REQ-034                                                                                                     |
| REQ-KITCHEN-005  | Void batch (super-admin only)                                                                                                                      | Could    | extended   | `production-history`; REQ-034                                                                                                                            |
| REQ-KITCHEN-006  | Kitchen ingredient CRUD                                                                                                                            | Could    | extended   | REQ-037                                                                                                                                                  |
| REQ-KITCHEN-007  | Completed orders do not reappear on kitchen display after tab payment                                                                              | Must     | regression | `services/tab-service.ts`; REQ-085                                                                                                                       |
| REQ-KITCHEN-008  | Payment status indicator on kitchen order card                                                                                                     | Should   | regression | `components/features/kitchen/kitchen-order-card.tsx`; REQ-085                                                                                            |
| REQ-KITCHEN-009  | Kitchen and live queues show staff orders and paid customer orders only (paid-only gate)                                                           | Must     | regression | `services/order-service.ts`, `app/dashboard/kitchen*`, `order-management-actions.ts`; REQ-123                                                            |
| REQ-KITCHEN-010  | Serving check header (Table N · FirstName) on kitchen, order card and queue                                                                        | Must     | regression | `lib/serving-label.ts`, `kitchen-order-card.tsx`, `order-card.tsx`, `order-queue.tsx`; REQ-124                                                           |
| REQ-KITCHEN-011  | Delivery address and instructions on the kitchen card                                                                                              | Should   | regression | `components/features/kitchen/kitchen-order-card.tsx`; REQ-124                                                                                            |
| REQ-KITCHEN-012  | Kitchen Display: select items and process only those, Start → Ready → Complete, same status only; no order-level buttons                           | Must     | regression | `components/features/kitchen/kitchen-order-card.tsx`, `app/actions/kitchen/order-item-actions.ts`, `lib/order-item-status.ts`; REQ-144                   |
| REQ-KITCHEN-013  | An order completes with its last item (and leaves the Kitchen Display); legacy orders keep working                                                 | Must     | regression | `lib/order-item-status.ts`, `order-item-actions.ts`, `order-status-actions.ts`, `kitchen-order-grid.tsx`; REQ-148                                        |
| REQ-MENUMGT-001  | Menu item list + stats (super-admin)                                                                                                               | Should   | regression | `app/dashboard/menu/page.tsx`                                                                                                                            |
| REQ-MENUMGT-002  | Create menu item (+ optional inventory)                                                                                                            | Should   | regression | `app/actions/admin/menu-actions.ts:60`                                                                                                                   |
| REQ-MENUMGT-003  | Edit item incl. customization inventory links                                                                                                      | Should   | regression | `menu/[itemId]/edit/page.tsx`; REQ-030                                                                                                                   |
| REQ-MENUMGT-004  | Delete/duplicate item                                                                                                                              | Could    | extended   | `menu-items-client`                                                                                                                                      |
| REQ-MENUMGT-005  | Configurable main categories (rename / add / delete, reference-blocked)                                                                            | Should   | regression | `app/dashboard/settings/page.tsx`; `services/main-category-service.ts`; REQ-075                                                                          |
| REQ-MENUMGT-006  | Per-main-category report + per-user access control                                                                                                 | Should   | regression | `app/dashboard/reports/by-main-category/`; `services/financial-report-service.ts`; `lib/permissions.ts`; REQ-076                                         |
| REQ-MENUMGT-007  | Menu management item lists use progressive category display with grouped items                                                                     | Should   | regression | `components/features/admin/menu-items-client.tsx`; `menu-item-form.tsx`; `menu-item-edit-form.tsx`; REQ-082                                              |
| REQ-MENUMGT-008  | Price Management: default/show/happy-hour price editing with audited history                                                                       | Should   | regression | `components/features/admin/price-update-form.tsx`; `services/price-history-service.ts`; REQ-102                                                          |
| REQ-MENUMGT-009  | "Edit All" bulk page: view/edit price fields, name, categories, availability                                                                       | Should   | regression | `app/dashboard/menu/edit-all/page.tsx`; `components/features/admin/menu-edit-all-table.tsx`; REQ-102                                                     |
| REQ-MENUMGT-010  | Pricing Windows: dedicated configuration page (linked from Menu, not Settings)                                                                     | Should   | regression | `app/dashboard/menu/pricing-windows/page.tsx`; `components/features/admin/pricing-windows-form.tsx`; REQ-102                                             |
| REQ-MENUMGT-011  | Print New Menu: printable A4 menu (category/price-type selection, columns, templates, PDF)                                                         | Should   | regression | `app/dashboard/menu/print/page.tsx`; `lib/menu-print/*`; `app/actions/admin/menu-print-actions.ts`; REQ-113                                              |
| REQ-MENUMGT-012  | Availability switch and item edit work for items with no stored show or happy hour price (REQ-133)                                                 | Should   | regression | `app/actions/admin/menu-actions.ts`, `lib/menu-price-defaults.ts`; REQ-133                                                                               |
| REQ-CUST-001     | Customer list (csr/super-admin)                                                                                                                    | Should   | regression | `app/dashboard/customers/page.tsx`                                                                                                                       |
| REQ-CUST-002     | Delete + recreate customer by email                                                                                                                | Could    | extended   | REQ-027                                                                                                                                                  |
| REQ-INV-001      | Inventory list with live status                                                                                                                    | Should   | regression | `app/dashboard/inventory/page.tsx:77`                                                                                                                    |
| REQ-INV-002      | Inventory detail: movements + locations                                                                                                            | Should   | regression | `inventory/[id]/page.tsx`                                                                                                                                |
| REQ-INV-003      | Snapshot submit → pending                                                                                                                          | Should   | regression | `app/actions/inventory/snapshot-actions.ts:52`; REQ-018                                                                                                  |
| REQ-INV-004      | Snapshot approve/reject (super-admin)                                                                                                              | Should   | regression | `snapshot-actions.ts:154,190`; REQ-018                                                                                                                   |
| REQ-INV-005      | Restock recommendations                                                                                                                            | Could    | extended   | `restock-recommendation-actions.ts:27`; REQ-019/020                                                                                                      |
| REQ-INV-006      | Inter-location stock transfer                                                                                                                      | Could    | extended   | `inventory/transfer/page.tsx`                                                                                                                            |
| REQ-INV-007      | Cost-snapshot integrity                                                                                                                            | Could    | extended   | REQ-022                                                                                                                                                  |
| REQ-INV-008      | Units of measurement registry                                                                                                                      | Could    | extended   | REQ-033                                                                                                                                                  |
| REQ-INV-009      | Sale-point routing for deductions (`defaultSalesLocation`)                                                                                         | Must     | regression | `services/inventory-service.ts:48`; REQ-066                                                                                                              |
| REQ-INV-010      | IncidentEvent model + recording                                                                                                                    | Must     | regression | `models/incident-event-model.ts`; REQ-066                                                                                                                |
| REQ-INV-011      | Reconciliation cron + stale-paid scan                                                                                                              | Must     | regression | `lib/scheduled-jobs.ts`; `services/order-service.ts`; REQ-066                                                                                            |
| REQ-INV-012      | `/dashboard/incidents` page + deduction-failure toast                                                                                              | Should   | regression | `app/dashboard/incidents/page.tsx`; REQ-066                                                                                                              |
| REQ-INV-013      | Retry-now remediation + audit log                                                                                                                  | Should   | regression | `app/actions/admin/incidents-actions.ts`; REQ-066                                                                                                        |
| REQ-INV-014      | Incidents queue row expansion UX                                                                                                                   | Should   | regression | `app/dashboard/incidents/page.tsx`; `components/features/admin/incident-row.tsx`; REQ-077                                                                |
| REQ-INV-015      | Incident details panel: errorDetails + Order snapshot                                                                                              | Should   | regression | `components/features/admin/incident-details-panel.tsx`; REQ-077                                                                                          |
| REQ-INV-016      | Stale-paid-order incident: status-history trail                                                                                                    | Could    | regression | `components/features/admin/incident-details-panel.tsx`; REQ-077                                                                                          |
| REQ-INV-017      | Incidents URL state: filter + expanded-row hash                                                                                                    | Could    | regression | `components/features/admin/incident-row.tsx`; REQ-077                                                                                                    |
| REQ-INV-018      | Sellable inventory list uses progressive category display with grouped items                                                                       | Should   | regression | `components/features/admin/inventory-items-client.tsx`; REQ-082                                                                                          |
| REQ-INV-019      | Dormant-open-tab incident scan                                                                                                                     | Should   | regression | `services/tab-service.ts` `scanDormantOpenTabs()`; `lib/scheduled-jobs.ts`; REQ-098, REQ-INV-010/011                                                     |
| REQ-FIN-001      | Create + list expenses by date/filters                                                                                                             | Should   | regression | `app/actions/finance/expense-actions.ts:17,52`                                                                                                           |
| REQ-FIN-002      | Bank statement (XLSX) import + dedupe                                                                                                              | Should   | regression | `app/actions/expenses/csv-import-actions.ts:31`                                                                                                          |
| REQ-FIN-003      | Pending expense group submit/edit/approve                                                                                                          | Should   | regression | `pending-expense-actions.ts:49`; REQ-026/032                                                                                                             |
| REQ-FIN-004      | Grouped expense category dropdown                                                                                                                  | Could    | extended   | `expense-categories-actions.ts`; REQ-028                                                                                                                 |
| REQ-FIN-005      | Staff pot balance from approved expenses                                                                                                           | Could    | extended   | REQ-015                                                                                                                                                  |
| REQ-FIN-006      | Expense tags: create, archive, attach to pending expenses, filter                                                                                  | Should   | regression | `services/tag-service.ts`; `components/ui/tag-combobox.tsx`; REQ-026/REQ-FIN-003                                                                         |
| REQ-FIN-007      | Expense edit dialog: full field visibility/editability (super-admin)                                                                               | Should   | regression | `components/features/finance/edit-expense-dialog.tsx`; `app/actions/finance/expense-actions.ts`; REQ-FIN-001, REQ-034                                    |
| REQ-FIN-008      | Cash deposit workflow: pending \| approved \| transferred, till → bank                                                                             | Should   | regression | `services/cash-deposit-service.ts`; `app/actions/finance/cash-deposit-actions.ts`; REQ-REPORT-007                                                        |
| REQ-FIN-009      | Expense summary totals recompute from the list's applied filters                                                                                   | Should   | regression | `app/dashboard/finance/expenses/expenses-client.tsx`; `components/features/finance/expense-list.tsx`; REQ-FIN-001                                        |
| REQ-FIN-010      | Refunds report: totals, by type and by approver for a date range; audit-logged refund actions                                                      | Should   | regression | `app/dashboard/finance/refunds`, `services/refund-report-service.ts`; REQ-128                                                                            |
| REQ-REPORT-001   | Daily report: payment accuracy + reconciliation                                                                                                    | Should   | regression | `app/actions/reports/report-actions.ts:11`; REQ-013/014                                                                                                  |
| REQ-REPORT-002   | Business-day cutoff grouping                                                                                                                       | Should   | regression | REQ-025                                                                                                                                                  |
| REQ-REPORT-003   | Profitability report by item/category                                                                                                              | Could    | extended   | `profitability-analytics-actions.ts:15`                                                                                                                  |
| REQ-REPORT-004   | PDF/Excel export                                                                                                                                   | Could    | extended   | `report-actions.ts`                                                                                                                                      |
| REQ-REPORT-005   | Dashboard ↔ daily report revenue consistency                                                                                                      | Should   | regression | `dashboard-revenue.spec.ts`                                                                                                                              |
| REQ-REPORT-006   | Written-off (bad debt) report section                                                                                                              | Should   | regression | `services/financial-report-service.ts`; REQ-098                                                                                                          |
| REQ-REPORT-007   | Daily report: Current Cash Position section + super-admin adjustment                                                                               | Should   | regression | `services/cash-position-service.ts`; `components/features/reports/cash-position-section.tsx`; REQ-FIN-003/REQ-FIN-008                                    |
| REQ-REPORT-008   | Daily report: unpaid items and unallocated payments by main category                                                                               | Must     | critical   | REQ-139                                                                                                                                                  |
| REQ-REPORT-009   | Daily report: revenue from prior days, one line per tab/order                                                                                      | Must     | critical   | REQ-139                                                                                                                                                  |
| REQ-REWMGT-001   | Reward rule CRUD (+ probability, campaign)                                                                                                         | Should   | regression | `app/actions/admin/reward-rules-actions.ts:95`                                                                                                           |
| REQ-REWMGT-002   | Social (Instagram) rule config                                                                                                                     | Could    | extended   | `reward-rules-actions.ts:42`; REQ-046                                                                                                                    |
| REQ-REWMGT-003   | Issued rewards: filter, manual issue/expire, export                                                                                                | Could    | extended   | `issued-rewards-actions.ts`                                                                                                                              |
| REQ-REWMGT-004   | Apply reward template (one-click)                                                                                                                  | Could    | extended   | `rewards/templates/page.tsx:111`                                                                                                                         |
| REQ-SETTINGS-001 | Fees/delivery/hours config persists                                                                                                                | Should   | regression | `app/dashboard/settings/page.tsx`                                                                                                                        |
| REQ-SETTINGS-002 | Admin CRUD + roles + permissions (super-admin; admins limited, see REQ-AUTHA-006)                                                                  | Should   | regression | `admin-management-actions.ts:11`; REQ-119                                                                                                                |
| REQ-SETTINGS-003 | API key create/revoke with scopes                                                                                                                  | Should   | regression | `settings/api-keys/page.tsx`, `services/api-key-service.ts:54`                                                                                           |
| REQ-SETTINGS-004 | Process data-deletion requests                                                                                                                     | Could    | extended   | `settings/data-requests/`; REQ-027                                                                                                                       |
| REQ-SETTINGS-005 | `incidentsAccess` admin permission                                                                                                                 | Should   | regression | `interfaces/admin-permissions.interface.ts`; REQ-066                                                                                                     |
| REQ-SETTINGS-006 | Staff alert rules with defaults and quiet hours                                                                                                    | Should   | regression | `notification-settings-form.tsx`, `services/system-settings-service.ts`; REQ-122                                                                         |
| REQ-SETTINGS-007 | WhatsApp message switches in Settings, each with purpose, importance and consequences; admin-only, audited                                         | Must     | regression | `components/features/admin/*`, `services/system-settings-service.ts`; REQ-125                                                                            |
| REQ-SETTINGS-008 | WhatsApp as an admin notification channel for the daily incident summary and incident alerts                                                       | Should   | regression | `components/features/admin/notification-settings-form.tsx`, `services/system-settings-service.ts`, `lib/scheduled-jobs.ts`; REQ-131                      |
| REQ-SETTINGS-009 | Maximum ring time for the staff alert sound (0 = until acknowledged), admin-only, with history                                                     | Should   | regression | `components/features/admin/alert-sound-settings-form.tsx`, `services/staff-notification-service.ts`; REQ-143                                             |
| REQ-AUDIT-001    | Admin actions appear in audit log                                                                                                                  | Should   | regression | `app/dashboard/audit-logs/page.tsx`, `AuditLogService`                                                                                                   |
| REQ-API-001      | Public API requires valid key (401)                                                                                                                | Must     | smoke      | `lib/api-key-validator.ts:39`; REQ-007                                                                                                                   |
| REQ-API-002      | Insufficient scope → 403                                                                                                                           | Must     | smoke      | `api-key-validator.ts`                                                                                                                                   |
| REQ-API-003      | Response envelope `{success,data,meta}`                                                                                                            | Must     | regression | `lib/api-response.ts:9`                                                                                                                                  |
| REQ-API-004      | Health endpoint is unauthenticated                                                                                                                 | Should   | smoke      | `app/api/public/health/route.ts`                                                                                                                         |
| REQ-API-005      | Rate limit returns 429 + Retry-After                                                                                                               | Should   | regression | `lib/rate-limiter.ts:82`                                                                                                                                 |
| REQ-API-006      | Per-group contracts (menu/orders/inventory/…)                                                                                                      | Should   | regression | `app/api/public/**`                                                                                                                                      |
| REQ-API-007      | Customer-scoped keys bound to a user; server totals on order create                                                                                | Must     | regression | `app/api/public/orders/route.ts`, `models/api-key-model.ts`                                                                                              |
| REQ-API-008      | Public API: a signed-in session holds only the scopes of its roles                                                                                 | Must     | regression | `lib/api-key-validator.ts`, `lib/api-response.ts`; #1022                                                                                                 |
| REQ-RT-001       | Order status broadcast to subscribers                                                                                                              | Could    | extended   | `lib/socket-server.ts:108`, `hooks/use-order-socket.ts`                                                                                                  |
| REQ-RT-002       | New order broadcast to kitchen room                                                                                                                | Could    | extended   | `lib/socket-server.ts:134`                                                                                                                               |
| REQ-RT-003       | Order-updated payload carries top-level status; terminal orders removed from store                                                                 | Must     | regression | `lib/socket-emit-helper.ts`, `kitchen-order-grid.tsx`, `order-queue.tsx`; REQ-083                                                                        |
| REQ-PAY-001      | Payment init returns checkout URL + ref                                                                                                            | Should   | regression | `app/api/public/payments/route.ts`                                                                                                                       |
| REQ-PAY-002      | Monnify webhook updates order on valid hash                                                                                                        | Should   | regression | `app/api/webhooks/monnify/route.ts:24`                                                                                                                   |
| REQ-PAY-003      | Webhook rejects invalid signature                                                                                                                  | Must     | regression | `webhooks/{monnify,whatsapp,paystack}/route.ts`                                                                                                          |
| REQ-PAY-004      | Partial payments on a tab                                                                                                                          | Should   | regression | `tabs/[tabId]/page.tsx`; REQ-012                                                                                                                         |
| REQ-PAY-005      | Customer orders always pay through Paystack; staff and tab routing unchanged                                                                       | Must     | regression | `services/payment-service.ts`; REQ-123                                                                                                                   |
| REQ-PAY-006      | Stable Paystack reference and checkout URL per unpaid order                                                                                        | Must     | regression | `app/actions/payment/payment-actions.ts`, `services/paystack-service.ts`; REQ-123                                                                        |
| REQ-PAY-007      | Paystack webhook: raw-body signature, lookup before dedup, amount check                                                                            | Must     | regression | `app/api/webhooks/paystack/route.ts`; REQ-123                                                                                                            |
| REQ-PAY-008      | One idempotent `markOrderPaid` (kitchen emit once, rewards, confirmation and receipt)                                                              | Must     | regression | `services/order-service.ts`; REQ-123                                                                                                                     |
| REQ-PAY-009      | Unpaid customer orders expire after 30 minutes                                                                                                     | Must     | regression | `lib/scheduled-jobs.ts`; REQ-123                                                                                                                         |
| REQ-PAY-010      | One `payment_link` WhatsApp message for an abandoned payment                                                                                       | Should   | regression | `lib/scheduled-jobs.ts`, `lib/whatsapp-template-params.ts`; REQ-123                                                                                      |
| REQ-PAY-011      | Paystack refund client, `Refund` ledger and refund webhooks (processed, failed)                                                                    | Must     | critical   | `services/paystack-service.ts`, `services/refund-service.ts`, `app/api/webhooks/paystack/route.ts`; REQ-128                                              |
| REQ-PAY-012      | Customer cancel before preparation: cancellation, reversal and automatic full refund, once                                                         | Must     | critical   | `services/refund-service.ts`, `services/order-service.ts`; REQ-128                                                                                       |
| REQ-PAY-013      | Cancel after preparation becomes a refund request that a manager approves (full or partial) or rejects                                             | Must     | critical   | `services/refund-service.ts`, `models/support-ticket-model.ts`; REQ-128                                                                                  |
| REQ-PAY-014      | Refunds are staff-gated: only manager, admin and super-admin refund; customers never refund partially                                              | Must     | critical   | `app/actions/admin/refund-actions.ts`, `lib/roles.ts`; REQ-128                                                                                           |
| REQ-PAY-015      | Partial payments select the items they cover; amount auto-calculated and validated; already-paid items locked                                      | Must     | critical   | REQ-139                                                                                                                                                  |
| REQ-PAY-016      | Partial payments on a single order                                                                                                                 | Must     | critical   | REQ-139                                                                                                                                                  |
| REQ-PAY-017      | Payment item allocation persisted; legacy payments shown unallocated                                                                               | Must     | critical   | REQ-139                                                                                                                                                  |
| REQ-SEC-001      | Security headers present                                                                                                                           | Must     | smoke      | `next.config.ts:5`                                                                                                                                       |
| REQ-SEC-002      | Session cookie httpOnly/secure/sameSite                                                                                                            | Should   | regression | `lib/session.ts:18`                                                                                                                                      |
| REQ-SEC-003      | CORS: no wildcard origin with credentials                                                                                                          | Should   | regression | `lib/cors.ts`; REQ-047                                                                                                                                   |
| REQ-SEC-004      | Auth endpoints rate limit (30/min per trusted address)                                                                                             | Should   | regression | `lib/rate-limiter.ts:19`                                                                                                                                 |
| REQ-PRIVACY-001  | `/privacy` + `/data-deletion` public                                                                                                               | Should   | smoke      | `app/(public)/privacy`, `app/(public)/data-deletion`                                                                                                     |
| REQ-PRIVACY-002  | Data-deletion request: approval deletes the user and removes or anonymises their data (REQ-131)                                                    | Could    | extended   | `app/dashboard/settings/data-requests/actions.ts`, `services/data-deletion-service.ts`; REQ-131                                                          |
| REQ-PRIVACY-003  | `/terms` public legal page                                                                                                                         | Should   | smoke      | `app/(public)/terms`                                                                                                                                     |
| REQ-PRIVACY-004  | Data export includes bookings, refunds, and messages and tickets matched by verified phone                                                         | Must     | critical   | `app/api/user/export/route.ts`, `lib/customer-data-scope.ts`; REQ-131                                                                                    |
| REQ-PRIVACY-005  | Approved deletion removes customer content and anonymises financial records                                                                        | Must     | critical   | `services/data-deletion-service.ts`, `app/dashboard/settings/data-requests/actions.ts`; REQ-131                                                          |
| REQ-PRIVACY-006  | Message and notification content older than 12 months is cleared by a daily job; rows and counts kept                                              | Must     | critical   | `services/messaging-retention-service.ts`, `lib/scheduled-jobs.ts`; REQ-131                                                                              |
| REQ-CONTACT-001  | Centralized contact information (WhatsApp + email only, legal pages link here)                                                                     | Should   | smoke      | `app/(customer)/contact/page.tsx`                                                                                                                        |
| REQ-CONTACT-002  | Footer business address and social handles                                                                                                         | Should   | smoke      | `components/shared/navigation/footer.tsx`                                                                                                                |
| REQ-BOOK-001     | Table and event booking form at /book: PIN gate, prefill, validation, 5 per phone per day                                                          | Must     | critical   | `app/(customer)/book/*`, `app/actions/booking/*`, `services/booking-service.ts`, `models/booking-model.ts`; REQ-129                                      |
| REQ-BOOK-002     | Booking confirmation screen and `booking_received` message (window-aware, template held until approved)                                            | Must     | critical   | `app/(customer)/book/*`, `services/booking-service.ts`, `lib/notification-templates.ts`; REQ-129                                                         |
| REQ-BOOK-003     | Staff Bookings page: list, calendar, detail, status, assignee, notes, replies, confirm/decline, audit, staff alert                                 | Must     | critical   | `app/dashboard/bookings/*`, `app/actions/booking/*`, `services/booking-service.ts`, `services/staff-notification-service.ts`; REQ-129                    |
| REQ-BOOK-004     | Customer "My bookings" list and read-only detail, owner only                                                                                       | Should   | regression | `app/(customer)/profile/bookings/*`; REQ-129                                                                                                             |
| REQ-WA-001       | OTP delivery via WhatsApp (authentication category, no consent gate)                                                                               | Must     | regression | `lib/notification-templates.ts`; `services/notification-service.ts`; REQ-053/054                                                                         |
| REQ-WA-002       | Transactional WhatsApp templates (order confirmation, status update, receipt, payment)                                                             | Should   | regression | `lib/notification-templates.ts`; `services/notification-service.ts`; REQ-054/062                                                                         |
| REQ-WA-003       | Support reply via WhatsApp (transactional, falls through to email until Meta approval)                                                             | Should   | regression | `lib/notification-templates.ts`; `services/notification-service.ts`; REQ-064                                                                             |
| REQ-WA-004       | Marketing WhatsApp templates (reward earned, expiring soon) with consent gate                                                                      | Should   | regression | `lib/notification-templates.ts`; `services/notification-service.ts`; REQ-063                                                                             |
| REQ-WA-005       | Inbound WhatsApp message handling (welcome, opt-out, support routing)                                                                              | Should   | regression | `services/whatsapp-inbound-service.ts`; `app/api/webhooks/whatsapp/route.ts`; REQ-056                                                                    |
| REQ-WA-006       | Consent model: transactional default on, marketing default off                                                                                     | Must     | regression | `services/notification-service.ts`; `lib/notification-templates.ts`; REQ-053/063                                                                         |
| REQ-WA-007       | Account-recovery detection for inbound WhatsApp messages (phone-mismatch via email/order no.)                                                      | Should   | regression | `services/whatsapp-inbound-service.ts`; `models/incoming-message-model.ts`; `lib/whatsapp-inbound-templates.ts`; REQ-WA-005                              |
| REQ-WA-008       | Canonical E.164 phone format for WhatsApp identity lookups                                                                                         | Must     | regression | `lib/auth-utils.ts` (`normalizePhone`); `services/whatsapp-inbound-service.ts`; REQ-115                                                                  |
| REQ-WA-009       | Webhook authenticity: fail closed, safe signature compare, no secret logging                                                                       | Must     | regression | `app/api/webhooks/whatsapp/route.ts`; REQ-116                                                                                                            |
| REQ-WA-010       | WhatsApp marketing opt-in (START) and marketing-only opt-out (STOP)                                                                                | Must     | regression | `services/whatsapp-inbound-service.ts`; REQ-116                                                                                                          |
| REQ-WA-011       | Support conversation threading: one open ticket per customer, 72-hour reopen                                                                       | Should   | regression | `services/support-ticket-service.ts`, `services/whatsapp-inbound-service.ts`; REQ-118                                                                    |
| REQ-WA-012       | Window-aware support reply: free-form inside 24 hours, template outside, mode shown                                                                | Should   | regression | `services/support-ticket-service.ts`, `app/dashboard/support/*`; REQ-118                                                                                 |
| REQ-WA-013       | Human handoff: urgent ticket, 15-minute SLA, queue ordering and overdue highlight                                                                  | Should   | regression | `services/support-ticket-service.ts`, `app/dashboard/support/*`; REQ-118                                                                                 |
| REQ-WA-014       | Staff alert escalation by WhatsApp: once per level, on-shift fallback, multi-role dedup                                                            | Must     | regression | `lib/scheduled-jobs.ts`, `services/staff-notification-service.ts`; REQ-122                                                                               |
| REQ-WA-015       | Verified staff alert numbers are not treated as customers by the inbound router                                                                    | Must     | regression | `services/whatsapp-inbound-service.ts`; REQ-122                                                                                                          |
| REQ-WA-016       | Admin switches for WhatsApp notifications: central gate in the send path, locked always-on messages, suppressed sends logged                       | Must     | regression | `lib/whatsapp.ts`, `lib/whatsapp-notification-catalogue.ts`, `services/notification-service.ts`; REQ-125                                                 |
| REQ-WA-017       | Texting "order" returns the menu link (no ordering in WhatsApp)                                                                                    | Should   | regression | `services/whatsapp-inbound-service.ts`; REQ-126                                                                                                          |
| REQ-WA-018       | Order-status enquiry by text raises an urgent support ticket; no status or order data by text                                                      | Must     | regression | `services/whatsapp-inbound-service.ts`, `services/support-ticket-service.ts`; REQ-126                                                                    |
| REQ-WA-019       | Cancel by WhatsApp from the order's own phone; cancellation, refund and rejection messages (window-aware, template held until approved)            | Must     | critical   | `services/whatsapp-inbound-service.ts`, `services/refund-notifier.ts`, `docs/whatsapp-templates/order_cancelled.json`, `refund_processed.json`; REQ-128  |
| REQ-WA-020       | Booking intent replies with the /book link; `booking_received` and `booking_update` templates submitted per environment                            | Must     | critical   | `services/whatsapp-inbound-service.ts`, `lib/notification-templates.ts`, `docs/whatsapp-templates/booking_received.json`, `booking_update.json`; REQ-129 |
| REQ-WA-021       | Messaging health page: sent, delivered, read, failed by template for 7 and 30 days, rejections, window misses, held messages, Meta template status | Must     | critical   | `app/dashboard/settings/messaging/*`, `services/messaging-health-service.ts`; REQ-131                                                                    |
| REQ-WA-022       | Token-expiry, failure-rate and template-status alerts raise one Incident and one admin staff alert per condition                                   | Must     | critical   | `services/messaging-health-service.ts`, `lib/whatsapp.ts`, `lib/staff-alerts/staff-alert-rules.ts`; REQ-131                                              |

---

## Feature Area 1 — Home & Discovery (HOME)

**Fixtures/env:** None (static, unauthenticated).

#### REQ-HOME-001 — Home renders branding + order-type CTAs · **Should** · regression

**Source:** `app/page.tsx` (hero lines ~14-37, feature cards ~40-97)
**Behaviour:** `/` renders the logo, tagline, a "View Menu" CTA, and three feature cards (Dine In, Pickup, Delivery). Logo failure falls back to alt text.

- **Given** a visitor, **When** they open `/`, **Then** the hero, "View Menu" CTA, and three order-type cards are visible.

#### REQ-HOME-002 — "View Menu" navigates to `/menu` · **Must** · smoke

**Source:** `app/page.tsx:14`

- **Given** a visitor on `/`, **When** they click "View Menu", **Then** they land on `/menu`.

---

## Feature Area 2 — Menu & Cart (MENU)

**Fixtures/env:** ≥1 menu category with ≥2 available `kind:'menu-item'` items (seed `scripts/seed-menu.ts` / `seed-food-menu.ts` / `seed-drinks-menu.ts`); at least one item with a customization group and portion options; one item flagged out-of-stock for REQ-MENU-004.

#### REQ-MENU-001 — Menu lists items by category · **Must** · smoke

**Source:** `app/menu/page.tsx` (`CategoryService.getItemsByCategory`), `components/features/menu/menu-content.tsx`, `category-navigation.tsx`
**Behaviour:** `/menu` renders category navigation and a grid of item cards (name, price, image, availability). Only sellable items appear.

- **Given** seeded menu items, **When** a visitor opens `/menu`, **Then** category navigation and item cards render.

#### REQ-MENU-002 — Search & category filter sync to URL · **Must** · smoke

**Source:** `app/menu/page.tsx` (reads `?mainCategory=`, `?category=`, `?search=`, `?tableNumber=`), `components/features/menu/menu-content.tsx`, `lib/menu-navigation.ts` (`resolveMenuQuery`); cross-ref REQ-147.
**Behaviour:** The item list follows the URL, in this order: `?search=` (a non-blank term), then `?category=`, then `?mainCategory=` (only a slug of an enabled main category; any other value lists every item), else every available item. The search box in the menu bar sets `?search=` on Enter and clears the category filters.

- **Given** `/menu`, **When** the visitor selects a category or types a search term, **Then** the URL gains `?category=` / `?search=` and the grid updates; an unmatched search shows an empty state.
- **Given** `/menu?mainCategory=drinks`, **When** the page loads, **Then** only items of the Drinks main category are listed; **Given** `/menu?mainCategory=unknown`, **Then** every item is listed.
- **Given** the visitor types "rice" in the search box and presses Enter, **Then** the URL is `/menu?search=rice` and a "Clear" control removes the search.

#### REQ-MENU-003 — Item detail modal · **Must** · regression

**Source:** `components/features/menu/menu-item-detail-modal.tsx` (portions ~65-80, qty ~86-99)
**Behaviour:** Clicking an item opens a modal with image, description, price, portion selector (full/half/quarter with surcharge pricing), customization picker, special-instructions field, and quantity stepper. "Add to Cart" is disabled until required customization groups are chosen.

- **Given** an item with customizations, **When** the visitor opens its modal without choosing a required group, **Then** "Add to Cart" stays disabled until the group is selected.
- **Given** a phone (375px wide), **When** the visitor opens an item's modal, **Then** the total and "Add to Cart" are visible at the bottom without scrolling, and the modal names the item's category by its label, not its slug (REQ-147).

#### REQ-MENU-004 — Stock gating · **Should** · regression

**Source:** `menu-item-detail-modal.tsx:82,98`; cross-ref REQ-030
**Behaviour:** Out-of-stock items disable "Add to Cart"; max selectable quantity is derived from `currentStock ÷ portionMultiplier`.

- **Given** an out-of-stock item, **When** its modal opens, **Then** "Add to Cart" is disabled and an out-of-stock badge shows.
- **Given** an item with stock N, **When** the visitor raises quantity, **Then** it cannot exceed the stock-derived max.

#### REQ-MENU-005 — Add to cart merges identical lines · **Must** · smoke

**Source:** `stores/cart-store.ts:66` (`addItem`), `lib/cart-store-helpers.ts:43` (`computeCartItemMergeKey` = id|portion|instructions|customizations)

- **Given** an empty cart, **When** the visitor adds the same item+portion+customizations twice, **Then** one line shows quantity 2 and the header cart count reads 2.

#### REQ-MENU-006 — Line total math · **Must** · regression

**Source:** `lib/cart-store-helpers.ts:97` (`computeCartItemTotal`); cross-ref REQ-031
**Behaviour:** Line total = `(basePrice + Σ customizationSurcharge × portionMultiplier) × quantity`.

- **Given** an item with a ₦X surcharge customization at half portion (×0.5) and quantity 2, **When** added, **Then** the line total equals `(base + X×0.5) × 2`.

#### REQ-MENU-007 — Cart persistence · **Should** · regression

**Source:** `stores/cart-store.ts:199` (persist key `wawa-cart-storage`)

- **Given** items in the cart, **When** the page reloads, **Then** the cart contents and count survive.

#### REQ-MENU-008 — Displayed menu price matches whichever price would actually be charged right now · **Should** · regression

**Source:** `components/features/menu/menu-item.tsx`, `components/features/menu/menu-item-detail-modal.tsx`, `app/api/public/menu/route.ts`, `app/api/public/menu/[itemId]/route.ts`; cross-ref REQ-ORDER-006, REQ-102.
**Behaviour:** The public menu's item price display is server-resolved (never computed client-side), using the same precedence as REQ-ORDER-006 (happy-hour > show > default), so what a customer sees always matches what they'd be charged.

- **Given** the happy-hour or show-price window is active, **When** a customer views the menu list or an item's detail modal, **Then** the displayed price is the currently-active resolved price (`happyHourPrice`/`showPrice`), not the default `price`.
- **Given** neither window is active, **When** a customer views the menu, **Then** the displayed price is the default `price`, unchanged from pre-REQ-102 behaviour.

---

## Feature Area 3 — Checkout & Payment Initiation (CHECKOUT)

**Fixtures/env:** Non-empty cart (seed via localStorage as `requirements-verification.spec.ts` does); `Settings` with serviceFeePercentage, delivery tiers, tax, minimum order; for tab tests an open dine-in tab.

#### REQ-MENU-009 — Menu navigation and item layout on small screens · **Should** · regression

**Source:** `components/features/menu/category-navigation.tsx`, `menu-grid.tsx`, `menu-item.tsx`, `lib/menu-navigation.ts`; cross-ref REQ-147.
**Behaviour:** A bar under the navbar stays visible while the list scrolls. It holds the search box, one row of main-category pills ("All" first) and, when a main category is chosen, one row of its subcategory chips ("All {main}" first). On phones each row scrolls sideways instead of wrapping; on desktop the rows wrap. A `?category=` with no `?mainCategory=` selects the category's parent pill. Below 640px each item is a compact row (thumbnail, name, price, Add to Cart); from 640px items are image cards in two to four columns.

- **Given** `/menu` on a 375px phone, **When** it loads, **Then** the search box and the main-category pills are visible in one row and the first item is visible without scrolling.
- **Given** the visitor chooses the Drinks pill, **Then** a row of Drinks subcategory chips appears; choosing "Beer" sets `?mainCategory=drinks&category=beer`; choosing "All" hides the chip row.
- **Given** `/menu?category=beer`, **Then** the Drinks pill and the Beer chip are shown as selected.
- **Given** the visitor has scrolled 1000px down the list, **Then** the bar is still shown under the navbar.

#### REQ-CHECKOUT-001 — Checkout form renders & validates (one page, REQ-121) · **Must** · smoke

**Source:** `components/features/checkout/checkout-form.tsx`, `customer-info-step.tsx`
**Behaviour:** Since REQ-121 the customer checkout is one page (REQ-CHECKOUT-014): order type, that type's fields, tip, summary, Pay. The earlier multi-step flow (tab options, customer details with email, payment-method step) is removed from the customer path; the staff checkout is unchanged. Customer name ≥2 chars when asked (REQ-CHECKOUT-015); phone comes from the verified session.

- **Given** a non-empty cart at `/checkout`, **When** the customer presses Pay with a required field for their order type empty, **Then** a validation error blocks the order.

#### REQ-CHECKOUT-002 — Order-type-specific fields · **Must** · regression

**Source:** `checkout/order-details-step.tsx:79` (Zod refine)
**Behaviour:** Dine-in requires `tableNumber`; delivery requires an address line and landmark (REQ-CHECKOUT-016); pickup defaults to as soon as possible and requires a time only when scheduled. Customer tabs were retired in REQ-120, so no table lock or delivery disable applies to customers.

- **Given** order type = dine-in, **When** the visitor proceeds without a table number, **Then** a "table number required" error shows.

#### REQ-CHECKOUT-003 — Fee calculation · **Must** · regression

**Source:** `services/settings-service.ts:82` (service fee), `:90` (delivery tiers), `:103` (tax), `:131` (total)
**Behaviour:** Service fee = subtotal × serviceFeePercentage; delivery fee tiered (base / reduced above free-threshold; zero unless delivery); tax = subtotal × taxPercentage when enabled. Summary shows each line and a total.

- **Given** a delivery order below the free-delivery threshold, **When** the visitor reaches review, **Then** the base delivery fee, service fee and (if enabled) VAT appear and sum into the total.

#### REQ-CHECKOUT-004 — Minimum order · **Should** · regression

**Source:** `services/settings-service.ts:145` (`meetsMinimumOrder`)

- **Given** a subtotal below the configured minimum, **When** the visitor tries to pay, **Then** checkout is blocked with a minimum-order message.

#### REQ-CHECKOUT-005 — Dine-in tab options · **Should** · RETIRED (REQ-120)

**Status:** retired. Tabs are staff-only (REQ-TABMGT-011); `checkout/tab-options-step.tsx` was deleted and customer checkout is four steps (Customer Info, Order Details, Tip, Payment).

- **Given** a customer on the checkout, **Then** no tab option is offered and every order is paid at checkout.

#### REQ-CHECKOUT-006 — Independent tip · **Should** · regression

**Source:** `checkout/tip-input-step.tsx`; cross-ref REQ-035 (tipAmount), REQ-036 (tipPaymentMethod)
**Behaviour:** Since REQ-121 the customer sees an "Add a tip" checkbox on the summary that expands inline with presets (5%, 10%, 15%) and a custom amount; the tip (≥0) is added to the total and to the charge, and no tip payment method is captured for customers. Staff-recorded tips keep their payment method (REQ-035, REQ-036).

- **Given** "Add a tip" is checked and 10% chosen, **When** the summary updates, **Then** the total increases by 10% of the subtotal and no tip-method field exists.

#### REQ-CHECKOUT-007 — Create order (happy path) · **Must** · smoke

**Source:** `app/actions/payment/payment-actions.ts` (`createOrder`, a wrapper over `createCustomerOrder`, REQ-CHECKOUT-012)
**Behaviour:** On submit, an Order is created with a unique `orderNumber`, computed totals, `paymentStatus:'pending'`, estimated wait time; the cart is cleared and the kitchen is notified. **Inventory is NOT deducted at order creation** — deduction happens on transition to `status === 'completed'` via `OrderService.completeOrder` (see **REQ-ORDMGT-007**). Pre-REQ-066 the create/payment path called `deductStockForOrder` inline; those six call sites were removed by AC2.

- **Given** a valid checkout, **When** the visitor submits, **Then** an order is created and they reach the order/payment confirmation; the cart empties.
- **Given** the order is created with stock-tracked items, **When** the create-action returns, **Then** no inventory mutation has occurred (deduction is deferred to completion per REQ-ORDMGT-007).

#### REQ-CHECKOUT-008 — Idempotency · **Must** · regression

**Source:** `services/customer-order-service.ts` (`createCustomerOrder`)

- **Given** a submission carrying an idempotency key, **When** the same key is submitted twice, **Then** the second returns the existing order rather than creating a duplicate.
- **Given** a customer submission with no idempotency key, **Then** it is refused (`IDEMPOTENCY_KEY_REQUIRED`).
- **Given** a failed payment start followed by a retry of the same cart, **Then** the same key returns the same order (REQ-CHECKOUT-019); a changed cart uses a new key.

#### REQ-CHECKOUT-009 — Rewards/points at checkout · **Could** · extended

**Source:** `checkout/order-summary.tsx`

- **Given** a customer with an active reward code, **When** they apply it on the summary, **Then** the discount/points reduce the total; removing it restores the total.

> ⚠ **Known gap (#117 P0#4):** the **dine-in tab** checkout path does not surface eligible rewards — `services/tab-service.ts:256` returns `eligibleRewards: []` as a hardcoded TODO. This requirement is therefore testable only for the standalone-order path today; see [§4](#4-roadmap--cross-reference-to-issue-117).

#### REQ-CHECKOUT-010 — Customer checkout: Paystack-only gateway · **Must** · regression

**Source:** `services/payment-service.ts`, `app/actions/payment/payment-actions.ts`; cross-ref REQ-084, REQ-121, REQ-123.
**Behaviour:** The customer checkout path (`/checkout`) pays through the Paystack hosted checkout only (REQ-PAY-005); it no longer uses the `activeProvider` setting, and it offers no manual payment methods (cash, transfer, card). Admin-only payment recording remains available via the admin tab checkout form and order management actions. (Was "Monnify-only"; superseded by REQ-123.)

- **Given** a customer at `/checkout`, **When** Pay is pressed, **Then** the Paystack hosted checkout opens whatever `activeProvider` says.
- **Given** the customer checkout submission, **When** the order is created, **Then** no admin price override or manual payment fields are present in the request.

#### REQ-CHECKOUT-011 — Anonymous browsing: no login gate on add-to-cart · **Must** · smoke

**Source:** `app/menu/page.tsx`, `components/features/menu/menu-item-detail-modal.tsx`, `app/checkout/page.tsx`; cross-ref REQ-084.
**Behaviour:** An unauthenticated visitor can browse the menu, open an item detail modal, add an item to the cart, and navigate to `/checkout` without being redirected to login. A "Continue as Guest" banner is visible on the checkout page for unauthenticated users.

- **Given** an anonymous visitor on `/menu`, **When** they click an item and add it to the cart, **Then** the cart count updates and no login redirect occurs.
- **Given** an anonymous visitor with items in the cart, **When** they navigate to `/checkout`, **Then** the checkout page renders with a "Continue as Guest" banner.

#### REQ-CHECKOUT-012 — Single customer order service (validation, typed errors, idempotency, one order number) · **Must** · regression

**Source:** `services/customer-order-service.ts`

- **Given** a customer order from the web checkout or the public API, **When** it is submitted, **Then** it is created by `createCustomerOrder`, validated server-side (type enabled, hours, minimum, `maxOrdersPerHour`, table/pickup/delivery fields, radius, availability), totals are computed by the server and client totals are ignored, and a failure returns one of `OUT_OF_HOURS`, `BELOW_MINIMUM`, `ITEM_UNAVAILABLE`, `OUT_OF_RADIUS`, `ORDER_TYPE_DISABLED`, `RATE_LIMITED` with no order created.
- **Given** the same idempotency key twice, **Then** one order exists; **Given** any new order, **Then** its number is `WG` + 10 digits from the single generator.

#### REQ-CHECKOUT-013 — Ordering options exposed read-only · **Should** · regression

**Source:** `app/actions/ordering/ordering-options-actions.ts`

- **Given** any visitor, **When** `getOrderingOptionsAction` is called, **Then** it returns enabled order types, today's hours, pickup slots, delivery fee rule, minimum order and radius, and no staff data.
- **Given** the checkout Order Details step, **When** it loads, **Then** it offers only the order types enabled in Settings, and a type that is not enabled is not shown (found in UAT step 10).

#### REQ-CHECKOUT-014 — One-page customer checkout · **Must** · regression

**Source:** `components/features/checkout/customer-checkout-form.tsx`; cross-ref REQ-121, REQ-120 (ADR-010).
**Behaviour:** The customer checkout is a single page: an order-type selector, only the fields that type needs, a summary with the total, and one **Pay** button. There is no stepper and no customer-info, tab or payment-method step. Pay starts the payment through the existing `initializePayment` action with all payment methods offered, so the hosted page lets the customer choose. There is no pay-later option.

- **Given** a signed-in customer with a non-empty cart, **When** they open `/checkout`, **Then** one page shows the order-type selector, that type's fields, the summary and a single Pay button, and no stepper or customer-info, tab or payment-method step exists.

#### REQ-CHECKOUT-015 — Name asked once, no email at checkout · **Must** · regression

**Source:** `customer-checkout-form.tsx`, `app/actions/profile/profile-actions.ts`, `hooks/use-auth.ts`; cross-ref REQ-121.
**Behaviour:** The phone comes from the verified session. If the account has a name, no name, email or phone field is shown. If it has none, exactly one required "First name" field is shown and saved to the profile. Email is never asked.

- **Given** a signed-in customer whose account has a name, **When** they open checkout, **Then** no name, email or phone field is shown.
- **Given** an account without a name, **When** they open checkout, **Then** exactly one required "First name" field is shown and its value is saved to the profile on submit.

#### REQ-CHECKOUT-016 — Minimal fields per order type, saved address · **Must** · regression

**Source:** `checkout/order-details-step.tsx`, `address-selector.tsx`, `app/actions/profile/profile-actions.ts`; cross-ref REQ-121, REQ-CHECKOUT-013 (`getPickupSlots`).
**Behaviour:** Dine-in asks only for the table number. Pickup selects "As soon as possible" by default and offers an optional schedule from `getPickupSlots`. Delivery preselects the saved default address, or asks for one address line, a landmark and optional instructions (street2, postal code and country are hidden, country defaults to NG), saves the address to the profile automatically, and shows the delivery fee and any out-of-radius error before Pay. Address fields exist for delivery only.

- **Given** dine-in, **Then** no address fields exist and only the table number is asked.
- **Given** pickup, **Then** "As soon as possible" is selected and no address fields exist.
- **Given** delivery with a saved default address, **Then** it is preselected and the delivery fee is shown; **Given** a new address, **Then** one address line plus landmark is asked and the address is saved to the profile.

#### REQ-CHECKOUT-017 — Order type and table preselected from the link · **Should** · regression

**Source:** `customer-checkout-form.tsx`; cross-ref REQ-121 (QR code at the table, WhatsApp link from WA-09).
**Behaviour:** `?type=` selects the order type and `?table=` prefills the table number (editable). Without them the customer's last-used order type is selected. A type the customer has already picked is never replaced by this preselection, even if the ordering options arrive after the tap (#1076).

- **Given** `/checkout?type=dine-in&table=12`, **When** the page loads, **Then** dine-in is selected and the table field shows 12.
- **Given** no query parameters and a customer whose last order was pickup, **Then** pickup is selected.
- **Given** the customer taps Pickup before the ordering options have loaded, **When** the options arrive, **Then** Pickup is still selected.

#### REQ-CHECKOUT-018 — Inline typed errors and closed-hours block · **Must** · regression

**Source:** `customer-checkout-form.tsx`, `business-hours-banner.tsx`, `services/customer-order-service.ts`; cross-ref REQ-121, REQ-CHECKOUT-012.
**Behaviour:** A `createCustomerOrder` typed error is shown inline next to the relevant field. When the business is closed the hours banner shows before the cart and Pay is disabled; the server also rejects the order with a typed error.

- **Given** a typed error for a field, **When** the customer presses Pay, **Then** the message appears next to that field.
- **Given** the business is closed, **When** checkout loads, **Then** the hours banner is shown and Pay is disabled.

#### REQ-CHECKOUT-019 — Failed payment start keeps one Pending order · **Must** · regression

**Source:** `components/features/checkout/customer-checkout-form.tsx`, `lib/checkout-attempt.ts`, `services/customer-order-service.ts`; cross-ref REQ-127, REQ-CHECKOUT-008.
**Behaviour:** When the order is created but payment initialisation fails, the cart is kept and the stored attempt (idempotency key, order id, cart fingerprint) is retained for the session. A retry with the same cart reuses the key, so the server returns the same Pending order and payment is initialised for it, including after a reload or a return from the menu. A changed cart cancels the superseded unpaid order (best effort; unpaid orders also expire after 30 minutes) and creates a new order. The amount sent to payment is the order's total. On success the cart and the stored attempt are cleared.

- **Given** payment initialisation fails, **When** the customer retries with the same cart, **Then** there is still exactly one Pending order and payment is started for it.
- **Given** payment initialisation fails, **When** the customer leaves checkout and returns with the same cart, **Then** the retry reuses the same order.
- **Given** payment initialisation fails, **When** the customer changes the cart and pays, **Then** the old unpaid order is cancelled and the new order's total is charged.

---

#### REQ-CHECKOUT-020 — The cookie banner never hides the Pay button · **Should** · regression

**Source:** `components/shared/cookie-consent-banner.tsx`, `components/features/checkout/customer-checkout-form.tsx`; cross-ref REQ-065, #1044.
**Behaviour:** While the cookie banner is shown it publishes its height as `--cookie-banner-height` on the page; the fixed Pay bar on a phone sits above it. When the banner is dismissed the variable is removed and the Pay bar returns to the bottom.

- **Given** a first visit with the cookie banner showing, **When** the customer opens checkout on a phone, **Then** the Pay button is fully visible and not covered by the banner.
- **Given** the banner is dismissed, **Then** the Pay bar is at the bottom of the screen.

#### REQ-CHECKOUT-021 — Free-delivery message uses the configured threshold · **Should** · regression

**Source:** `components/features/checkout/order-summary.tsx`, `app/actions/cart/cart-actions.ts`, `services/settings-service.ts`; cross-ref #1052.
**Behaviour:** At or above the free-delivery threshold from settings the reduced delivery fee is charged. The checkout summary shows "Free Delivery!" there only when the reduced fee is 0, and "Reduced fee applied" when it is above 0. Below the threshold it shows "Add ₦N more for free delivery" (or "for the reduced fee" when the reduced fee is above 0), where N is the threshold less the subtotal. A threshold of 0 shows no such message. The delivery fee rule is unchanged.

- **Given** a delivery order below the configured threshold, **Then** the message states the amount needed to reach that threshold.
- **Given** a delivery order at or above the threshold and a reduced fee of 0, **Then** the summary shows "Free Delivery!".
- **Given** a reduced fee of ₦400 and an order at or above the threshold, **Then** the summary shows "Reduced fee applied" and not "Free Delivery!".
- **Given** a threshold of 0, **Then** no free or reduced delivery message is shown.

## Feature Area 4 — Order Tracking & Customer Tabs (ORDER)

**Fixtures/env:** A logged-in (or guest) customer with ≥1 order and ≥1 open tab; an order in a non-terminal status for live-tracking.

#### REQ-ORDER-001 — Live order tracking · **Should** · regression

**Source:** `app/(customer)/orders/[orderId]/page.tsx`, `components/features/orders/real-time-order-tracker.tsx`
**Behaviour:** The page shows order number, items, total, estimated wait, a status timeline, and a live-connection indicator; status updates arrive over Socket.IO. Pending-payment and confirmed/paid states show distinct alerts.

- **Given** an order page open, **When** the order status changes server-side, **Then** the timeline advances without a manual reload.
- **Given** a page opened without owner session or valid token, **Then** 404 (REQ-124, see REQ-ORDER-008).

> ⚠ **Known gap (#117 P1#7):** the page also renders a "Receipt" download button (`orders/[orderId]/page.tsx:68`) that is a **dead stub** (no handler) — do not write a test asserting it works. Tracked in [§4](#4-roadmap--cross-reference-to-issue-117).

#### REQ-ORDER-002 — Orders & Tabs list (auth) · **Must** · smoke

**Source:** `app/(customer)/orders/page.tsx`
**Behaviour:** A registered user sees standalone orders plus all their tabs (open and closed), each with status, total and actions. Unauthenticated access redirects to `/login?redirect=/orders`. Empty state when none.

- **Given** an unauthenticated visitor, **When** they open `/orders`, **Then** they are redirected to login.
- **Given** a registered user with orders, **When** they open `/orders`, **Then** their orders and tabs list with statuses.

#### REQ-ORDER-003 — Guest tab access · **Should** · RETIRED (REQ-120)

**Status:** retired with guest checkout (REQ-117) and customer tabs (REQ-TABMGT-011). `/orders` lists a signed-in customer's own orders only.

#### REQ-ORDER-004 — Pay & close tab (customer) · **Should** · RETIRED (REQ-120)

**Status:** retired. `/orders/tabs` and its checkout were removed; a tab is settled by staff from `/dashboard/orders/tabs` (REQ-TABMGT-005). `initializeTabPayment` refuses non-staff sessions.

#### REQ-ORDER-005 — Labeled kitchen/payment status badges on order surfaces · **Must** · regression

**Source:** `components/features/admin/order-details-header.tsx`, `components/features/admin/order-card.tsx`, `app/(customer)/orders/page.tsx`; cross-ref REQ-085.

- **Given** an admin views an order detail page, **When** the order has distinct kitchen and payment statuses, **Then** the header shows labeled badges: "Kitchen: \<status\>" and "Payment: \<status\>".
- **Given** an admin views the order queue, **When** an order has been paid, **Then** the order card shows both a kitchen status badge and a small "Payment: \<status\>" indicator.
- **Given** a customer views their orders page, **When** an order has distinct kitchen and payment statuses, **Then** badges are labeled "Kitchen: \<status\>" and "Payment: \<status\>" instead of bare values.

#### REQ-ORDER-006 — Time-window price resolution at order creation (happy-hour > show > default; override wins) · **Must** · regression

**Source:** `lib/order-line-totals.ts` (`reconcileAndValidateOrderLines`), `services/settings-service.ts` (`isShowPriceActive`, `isHappyHourActive`, `resolveActivePriceField`); cross-ref REQ-089 (manual price override), REQ-102. Shared by all three order-creating paths: `app/api/public/orders/route.ts`, `app/actions/admin/express-actions.ts`, `app/actions/admin/order-edit-actions.ts`.
**Behaviour:** Each menu item has a default, show, and happy-hour price. Two independently-configurable daily time windows (Show Price Window, Happy Hour Window — see REQ-MENUMGT-010) determine which price is charged for a line, in this precedence: happy-hour (if its window is active) beats show (if its window is active) beats default (if neither is active). A line-level manual price override (REQ-089, `allowManualPriceOverride` items only) always wins over the window-resolved price, regardless of window state.

- **Given** the happy-hour window is active (regardless of the show-price window's state), **When** an order is created via any of the three order-creating paths, **Then** the charged line price is the item's `happyHourPrice`.
- **Given** only the show-price window is active, **When** an order is created, **Then** the charged line price is the item's `showPrice`.
- **Given** neither window is active, **When** an order is created, **Then** the charged line price is the item's `price` (default) — unchanged from pre-REQ-102 behaviour.
- **Given** a line carries an admin-supplied `priceOverride` on an item with `allowManualPriceOverride: true`, **When** an order is created regardless of window state, **Then** the override price is charged, not the window-resolved price.

#### REQ-ORDER-007 — Customer WhatsApp status notifications · **Must** · regression

**Source:** `services/order-status-notifier.ts` (`notifyOrderStatus`), `app/actions/admin/order-management-actions.ts` (`updateOrderStatusAction`), `lib/whatsapp-template-params.ts` (`orderStatusUpdateParams`), `docs/whatsapp-templates/order_status_update_v2.json`; cross-ref REQ-WA-002, REQ-123, REQ-124, REQ-148.
**Behaviour:** On a `origin='customer'` order the customer gets `order_status_update_v2` (URL button "Track order" carrying the signed token) at two moments: when payment confirms the order ("confirmed") and when the order is `completed` (dine-in "completed, thank you for dining with us"; delivery "delivered, enjoy your order"; pickup "collected, thank you"). No message is sent for preparing, ready, out-for-delivery, delivered or any item step. Inside the 24-hour window the message is free-form text, outside it the template. Each status is sent at most once per order. `cancelled` is WA-11. Staff-origin orders never message the customer. `notifyOrderStatus` is called from exactly one place (`updateOrderStatusAction`). A failed send never fails the status change.

- **Given** a customer order taken through every step, **When** it is Completed, **Then** exactly one processing message (a completed row) exists and none for preparing, ready or out-for-delivery.
- **Given** a delivery order, **When** staff set Out for delivery, **Then** no message is logged.
- **Given** a staff express order, **When** its status changes, **Then** no customer message is logged.
- **Given** a status already notified, **When** it is saved again, **Then** no second message is sent.

#### REQ-ORDER-008 — Order access by owner or signed tracking token · **Must** · critical

**Source:** `lib/order-tracking-token.ts` (`createTrackingToken`, `verifyTrackingToken`), `app/(customer)/orders/[orderId]/*`, `lib/socket-server.ts` (`join-order`), `hooks/use-order-socket.ts`; cross-ref REQ-ORDER-001, REQ-124.
**Behaviour:** `/orders/[orderId]` and its sub-routes, and the socket `join-order` event, are available only to the signed-in owner of the order or to a holder of a valid `?t=` token (HMAC-SHA256 with `ORDER_TRACKING_SECRET`, bound to the order id, 30-day expiry). Anyone else gets 404 (page) or is not joined (socket). Without the secret configured, tokens are neither created nor accepted. Every customer message links with the token.

- **Given** an order id with no token and no login, **When** the tracking page is opened, **Then** 404.
- **Given** a valid token for that order, **When** the page is opened, **Then** it renders; **Given** a token for another order, or an expired or altered token, **Then** 404.
- **Given** a socket without owner session or valid token, **When** it emits `join-order`, **Then** it receives no updates for the order.

#### REQ-ORDER-009 — Half and quarter portion cost is proportional · **Must** · critical

**Source:** `services/order-service.ts` (`enrichOrderItemsWithCosts`), `services/financial-report-service.ts` (`aggregateItemsIntoCategories`); cross-ref REQ-139 (#990)

- **Given** an order line sold as a half or quarter portion, **When** its cost is recorded or reported, **Then** the cost is the full-portion `costPerUnit` × 0.5 or × 0.25 (no separate setting), and existing half/quarter lines are reported at the corrected cost.

---

## Feature Area 5 — Customer Profile (PROFILE)

**Fixtures/env:** A registered customer with profile + ≥1 saved address.

#### REQ-PROFILE-001 — View/edit personal info · **Should** · regression

**Source:** `app/(customer)/profile/page.tsx`, `personal-info-tab.tsx`

- **Given** a logged-in customer on `/profile`, **When** they edit and save their name/phone, **Then** the change persists and a success toast shows; unauthenticated access redirects to login.

#### REQ-PROFILE-002 — Address management · **Could** · extended

**Source:** `addresses-tab.tsx`

- **Given** the Addresses tab, **When** the customer adds an address and marks it default, **Then** it appears in the list flagged default and is preselected at delivery checkout.

---

## Feature Area 6 — Customer Rewards & Loyalty (REWARDC)

**Fixtures/env:** A customer with ≥1 active reward (with code + expiry), some points balance, and reward/points history.

#### REQ-REWARDC-001 — Active rewards display · **Should** · regression

**Source:** `app/(customer)/profile/rewards/page.tsx` (RewardCard ~222-288)
**Behaviour:** Shows each active reward's code, type (% off / ₦ off / free item / loyalty points) and expiry; rewards expiring ≤3 days show a red countdown badge. Empty state when none.

- **Given** a reward expiring in 2 days, **When** the customer opens `/profile/rewards`, **Then** that reward shows a red expiry badge with a countdown.

#### REQ-REWARDC-002 — Points balance & history · **Could** · extended

**Source:** `profile/rewards/page.tsx:89` (balance + conversion), points history tab

- **Given** a points balance, **When** the customer views the stats, **Then** the balance and its ₦ equivalent (balance ÷ conversionRate) and a transaction history are shown.

---

## Feature Area 7 — Customer Authentication (AUTHC)

**Fixtures/env:** Ability to read the issued PIN (DB seed/test hook) since SMS/email/WhatsApp delivery is stubbed.

#### REQ-AUTHC-001 — Passwordless PIN login · **Must** · smoke

**Source:** `components/shared/auth/login-form.tsx`, `app/actions/auth/send-whatsapp-pin.ts`, `verify-whatsapp-pin.ts`; cross-ref REQ-117.
**Behaviour:** The customer enters a phone number only; a 6-digit PIN (generated with a cryptographically secure RNG) is sent over WhatsApp; the customer enters it and a session is created, `phoneVerified=true`, and they are redirected to `?redirect=` (default `/`). There is no method step: SMS and email PIN delivery do not exist for customers. Browsing the menu and building a cart need no sign-in; pressing Checkout without a session opens this form and returns to `/checkout` with the cart intact. Resend has a 60s countdown.

- **Given** a visitor with a cart and no session, **When** they press Checkout, **Then** only a phone field is shown and, after the correct WhatsApp PIN, they land on `/checkout` with the same cart.
- **Given** a customer enters a 4-digit (or any non-6-digit) PIN, **When** they submit, **Then** the normal "Invalid PIN" error shows and no session is created.

#### REQ-AUTHC-002 — PIN error handling · **Should** · regression

**Source:** `app/actions/auth/verify-whatsapp-pin.ts`; cross-ref REQ-117.

- **Given** an expired PIN (older than ten minutes), **When** the customer submits it, **Then** "PIN has expired" shows.
- **Given** a wrong PIN, **When** submitted, **Then** "Invalid PIN" shows and no session is created.
- **Given** five wrong attempts on one PIN, **When** the fifth fails, **Then** that PIN is invalidated and a new one must be requested.

#### REQ-AUTHC-003 — Guest checkout · **Should** · regression

**Source:** `app/actions/auth/guest-checkout.ts` (removed by REQ-117)
**Status:** Deprecated for customers. Guest checkout, the guest banner and the email-as-guest path no longer exist; checkout and booking require the WhatsApp PIN sign-in (REQ-AUTHC-001).

- **Given** the guest checkout URL or flow, **When** a visitor looks for it, **Then** it no longer exists.

#### REQ-AUTHC-004 — Sign-in consent display and not-on-WhatsApp message · **Must** · smoke

**Source:** `components/shared/auth/login-form.tsx`; cross-ref REQ-117, REQ-WA-006.
**Behaviour:** For a new number, the PIN step shows "WhatsApp messages about my orders and bookings" checked and disabled as part of the service; marketing options are unchecked by default. A number that is not on WhatsApp gets a terminal message with no retry through another channel.

- **Given** a new number at the PIN step, **When** the consent choices show, **Then** order messages are required and marketing is unchecked.
- **Given** a number not on WhatsApp, **When** the send fails with `NOT_ON_WHATSAPP`, **Then** "This number isn't on WhatsApp. To order, please use the counter or call us." shows with no retry option.

#### REQ-AUTHC-005 — PIN hardening · **Must** · regression

**Source:** `app/actions/auth/send-whatsapp-pin.ts`, `verify-whatsapp-pin.ts`, `lib/auth-utils.ts`, `lib/scheduled-jobs.ts`; cross-ref REQ-117, R-040, R-047.
**Behaviour:** Only a keyed hash (HMAC-SHA-256) of the PIN is stored, never the PIN itself. A PIN is invalidated after five wrong attempts, at most five PIN requests per phone are honoured per hour, and a PIN expires after ten minutes. A user created by a PIN request who never verifies is deleted after 24 hours.

- **Given** a stored PIN, **When** the user document is read, **Then** only its hash is present.
- **Given** a phone that has requested five PINs in an hour, **When** it requests a sixth, **Then** the request is refused.
- **Given** an unverified user created 24 hours ago, **When** the scheduled job runs, **Then** the user is deleted.

#### REQ-AUTHC-006 — Customer session, legacy accounts, inbound isolation · **Must** · regression

**Source:** `lib/session.ts`, `app/actions/auth/verify-whatsapp-pin.ts`, `app/api/webhooks/whatsapp/route.ts`; cross-ref REQ-117, R-049, R-050.
**Behaviour:** A verified customer session lasts 90 days and is refreshed on activity; staff sessions keep their existing lifetime. An existing account with no verified phone re-verifies by WhatsApp on first sign-in and the phone is attached (no merge, no delete). An inbound WhatsApp message may create or identify a user but never creates a session.

- **Given** a customer who signed in 60 days ago, **When** they return, **Then** they are still signed in.
- **Given** an email-only account, **When** it first signs in, **Then** it re-verifies by WhatsApp and the phone is attached to that account.
- **Given** an inbound WhatsApp message, **When** the webhook handles it, **Then** no session cookie is set.

#### REQ-AUTHC-007 — WhatsApp-unavailable notice and incident · **Must** · regression

**Source:** `components/shared/auth/login-form.tsx`, `app/actions/auth/send-whatsapp-pin.ts`; cross-ref REQ-117, R-048.
**Behaviour:** When the PIN send fails with `SERVICE_DISABLED`, `MISSING_CREDENTIALS`, `TEMPLATE_NOT_FOUND`, a Meta outage code or Meta error 133010 (account not registered, mapped to its own error code by REQ-142), the customer sees "Online ordering is temporarily unavailable. Please order at the counter or call us." (also on `/checkout` and `/book`) and an Incident is created for the admin alert.

- **Given** WhatsApp is disabled, **When** a customer tries to sign in, **Then** the unavailable notice shows and an Incident exists.

---

#### REQ-AUTHC-008 — Sign-in PIN switched off by an admin · **Must** · regression

**Source:** `app/actions/auth/send-whatsapp-pin.ts`, `lib/whatsapp-send-gate.ts`, `lib/whatsapp-notification-catalogue.ts`; cross-ref REQ-142, REQ-WA-016, REQ-SETTINGS-007, ADR-018.
**Behaviour:** An admin can switch the Sign-in PIN message off in Settings. Switching it off asks for confirmation that repeats "customers cannot sign in" and is audit-logged. While it is off, a PIN request sends nothing, the customer sees that sign-in by WhatsApp is unavailable and to contact staff, and no Incident is raised (it is a deliberate setting, not an outage). The master switch never suppresses the sign-in PIN; only its own switch does. A settings read failure sends the PIN.

- **Given** the Sign-in PIN switch is off, **When** a customer asks for a PIN, **Then** no PIN is sent, the unavailable notice shows and no Incident is created.
- **Given** an admin switches the Sign-in PIN off, **When** they confirm the dialog, **Then** the setting is saved with an audit entry; **When** they cancel, **Then** nothing changes.
- **Given** the master switch is off and the Sign-in PIN switch is on, **When** a customer asks for a PIN, **Then** the PIN is sent.

---

## Feature Area 8 — Admin Authentication & RBAC (AUTHA)

**Fixtures/env:** Seeded `e2e-admin` (admin) and `e2e-superadmin` (super-admin) via `scripts/seed-e2e-admins.ts`; `E2E_*` credentials in `.env.local`. A CSR user for negative gating.

#### REQ-AUTHA-001 — Admin login · **Must** · smoke

**Source:** `app/actions/auth/admin-login.ts`, `services/admin-service.ts:478` (`authenticate`)
**Behaviour:** `/admin/login` takes username + password (bcrypt-verified). Success sets a session and redirects to `/dashboard`. Wrong credentials show "Invalid credentials".

- **Given** valid admin credentials, **When** submitted at `/admin/login`, **Then** the session is set and `/dashboard` loads.

#### REQ-AUTHA-002 — Failed-login lockout · **Should** · regression

**Source:** `services/admin-service.ts:13` (`MAX_FAILED_ATTEMPTS=5`, `LOCKOUT_DURATION_MS=15m`), `:499`

- **Given** 4 prior failures, **When** a 5th wrong password is submitted, **Then** the account locks for 15 minutes and a lockout message shows; a correct password during lockout is still rejected.

#### REQ-AUTHA-003 — Force password change · **Could** · extended

**Source:** `admin-login.ts:78`

- **Given** an admin with `mustChangePassword`, **When** they log in, **Then** they are redirected to `/admin/change-password`.

#### REQ-AUTHA-004 — RBAC route gating · **Must** · smoke

**Source:** `proxy.ts`, `lib/auth-middleware.ts:90` (`requirePermission`), `lib/permissions.ts:13` (`routePermissions`), `interfaces/admin-permissions.interface.ts`; REQ-119
**Behaviour:** `customer` → no dashboard; `admin` → Orders + Kitchen (per default permissions); `super-admin` → all. Staff roles are `csr`, `kitchen`, `manager`, `admin`, `super-admin`, held as a list (REQ-AUTHA-005); every role check is an any-of check over that list through the helpers in `lib/session.ts`, and no code compares `session.role` directly. Granular `IAdminPermissions` gate menu/inventory/rewards/reports/expenses/settings/kitchen routes; missing permission redirects to `/dashboard/forbidden`. `/api/admin/*` requires an admin session; `/api/public/*` requires an API key.

- **Given** a CSR session, **When** they navigate to `/dashboard/settings`, **Then** they are redirected (forbidden), while a super-admin reaches it.
- **Given** no session, **When** calling `/api/admin/*`, **Then** the response is 401/redirect.
- **Given** a customer or guest session, **When** it calls a staff route, server action or API, **Then** it is rejected, and `isAdmin`, `isStaff` and `hasAnyRole` are false for it.
- **Given** the source tree, **When** the guard test runs, **Then** it fails if any file outside the helper module compares `session.role` directly.

#### REQ-AUTHA-005 — Multiple roles per staff account · **Must** · regression

**Source:** `lib/session.ts` (`getRoles`, `hasAnyRole`, `isStaff`, `isAdmin`), `lib/permissions.ts` (role defaults, `routePermissions`), `proxy.ts`, `components/features/admin/dashboard-nav.tsx`; REQ-119
**Behaviour:** A staff account and its session carry `roles` (one or more of `csr`, `kitchen`, `manager`, `admin`, `super-admin`); `role` remains as the highest role for one release. Access is the union of the roles: routes, server actions, navigation items and feature permissions (the union of each role's defaults plus the user's per-user overrides). `isAdmin` means csr or above (`csr`, `manager`, `admin`, `super-admin`) and excludes `kitchen`; `isStaff` means any staff role. A `kitchen`-only member lands on the kitchen display.

- **Given** a staff member with roles `csr` and `kitchen`, **When** they log in, **Then** the navigation shows the items of both roles and they can advance order status.
- **Given** a staff member with only `kitchen`, **When** they open settings, menu or inventory, **Then** they are refused, while orders and kitchen display work.
- **Given** a staff member with only `manager`, **When** they log in, **Then** they have csr access plus reports and incidents, and no settings, menu or inventory.
- **Given** per-user permission overrides, **When** effective permissions are resolved for several roles, **Then** the override wins over the union of role defaults.

#### REQ-AUTHA-006 — Role management · **Must** · regression

**Source:** `services/admin-service.ts` (`createAdmin`, `updateRoles`), `app/actions/admin/admin-management-actions.ts`, `components/features/admin/create-admin-dialog.tsx` and the edit-roles dialog, `services/audit-log-service.ts` (`admin.roles-updated`); REQ-119
**Behaviour:** Roles are chosen with checkboxes when creating or editing a staff member; at least one is required. Only a super-admin can grant or remove `admin` or `super-admin`, and only a super-admin can change the roles of an `admin` or `super-admin` holder. Nobody can change their own roles, and the last super-admin cannot lose that role. These rules are enforced in the server action, not only in the dialog. Every creation or change writes one audit row with actor, target, roles before and after, and the roles added and removed. A role change takes effect at the member's next sign-in (sessions last up to 7 days).

- **Given** an admin who is not a super-admin, **When** they open the role checkboxes, **Then** `admin` and `super-admin` are disabled, and a direct call to grant them is rejected.
- **Given** no role is ticked, **When** the form is submitted, **Then** nothing is saved and a message asks for at least one role.
- **Given** a super-admin changes a member's roles, **When** the change is saved, **Then** one `admin.roles-updated` audit row records actor, target, before, after, added and removed.
- **Given** the only super-admin, **When** anyone tries to remove that role, **Then** it is rejected.

#### REQ-AUTHA-007 — Staff role migration and backward compatibility · **Must** · regression

**Source:** `scripts/migrate-staff-roles.ts`, `lib/session.ts` (`getRoles` fallback), `app/api/public/admins/route.ts`, `scripts/seed-e2e-admins.ts`; REQ-119
**Behaviour:** `scripts/migrate-staff-roles.ts` sets `roles = [role]` for every non-customer user whose `roles` is empty, never changes `role`, is idempotent, and has a dry-run mode. The application is correct before, during and after the migration because a session, user document or API record with only `role` is read as `[role]`. `POST /api/public/admins` accepts `role` or `roles` (`roles` wins if both are sent). Sessions issued before this release keep working until they expire.

- **Given** a pre-migration csr, admin and super-admin, **When** the migration runs twice, **Then** each has `roles = [role]` after the first run and nothing changes on the second.
- **Given** a dry run, **When** the script finishes, **Then** it reports the changes and writes nothing.
- **Given** a session cookie that has only `role: 'csr'`, **When** the member uses the dashboard, **Then** access is the same as before the release.
- **Given** a request to `POST /api/public/admins` with `role: 'csr'`, **When** it succeeds, **Then** the account has `roles = ['csr']`.

#### REQ-AUTHA-008 — Staff alert number with WhatsApp PIN verification and consent · **Must** · regression

**Source:** `models/user-model.ts`, `app/actions/auth/send-whatsapp-pin.ts`, `verify-whatsapp-pin.ts`, `app/actions/admin/admin-management-actions.ts`, `components/features/admin/create-admin-dialog.tsx`; cross-ref REQ-122, REQ-AUTHC-004.
**Behaviour:** Staff users carry `alertPhone`, `alertPhoneVerified`, `alertsEnabled` and `onShift`, separate from a customer `phone`. Admins set the number (unverified) in the create-admin dialog and the admin actions menu, and staff set and verify it on their own account page (`/dashboard/account`, open to every staff role). A number that belongs to a customer account, or is already verified for another staff member, is refused. Verification sends a WhatsApp PIN; on success it stores `alertPhoneVerified = true` and a consent timestamp.

- **Given** a staff member enters an alert number, **When** they verify the WhatsApp PIN, **Then** the number is marked verified and the consent timestamp is stored.
- **Given** an unverified alert number, **Then** it never receives a `staff_alert` and is not recognised as staff by the inbound router.

---

## Feature Area 9 — Admin Dashboard Overview (DASH)

**Fixtures/env:** Authenticated super-admin and admin sessions; some orders for stats.

#### REQ-DASH-001 — Overview stats (super-admin) · **Should** · regression

**Source:** `app/dashboard/page.tsx:53` (`DashboardMetrics`), `:170` (recent orders), `:214` (quick stats); cross-ref REQ-007
**Behaviour:** Super-admin sees today's revenue/orders, monthly revenue, average order value, per-order-type breakdown, recent 10 orders, and quick stats (pending orders, low stock, active customers). Empty states when no data.

- **Given** a super-admin, **When** they open `/dashboard`, **Then** the metric cards, recent orders and quick stats render.

#### REQ-DASH-002 — Admin redirect · **Must** · smoke

**Source:** `app/dashboard/page.tsx:303`

- **Given** an admin (non-super) session, **When** they open `/dashboard`, **Then** they are redirected to `/dashboard/orders`.

#### REQ-DASH-003 — Staff notification model and raise rules · **Must** · regression

**Source:** `models/staff-notification-model.ts`, `services/staff-notification-service.ts` (`raiseForPaidOrder`), `services/order-service.ts` (`markOrderPaid`), `services/support-ticket-service.ts`; cross-ref REQ-122, REQ-143.
**Behaviour:** `StaffNotificationService.raise(type, ref, title)` creates a notification (type order, booking, event, support, refund or system; target roles and users; acknowledgement fields; escalation level) according to the rule for that type. It is called when a customer-origin order becomes paid and when a support ticket is created or receives a customer reply. Staff-created orders raise nothing. A paid customer order raises an alert only while its status is still `pending` or `confirmed`: an order staff have already started, finished or cancelled needs no alert (REQ-143). Booking and refund callers arrive with their own REQs.

- **Given** a customer-origin order in `pending` or `confirmed` becomes paid, **Then** one notification is raised for the order rule's roles.
- **Given** a customer-origin order already in `preparing`, `ready`, `completed` or `cancelled` becomes paid, **Then** no notification is raised.
- **Given** a staff-created order is paid, **Then** no notification is raised.
- **Given** a customer reply on a support ticket, **Then** one support notification is raised.

#### REQ-DASH-004 — Dashboard bell, sound and acknowledge · **Must** · regression

**Source:** `app/dashboard/layout.tsx`, `components/features/admin/staff-notification-bell.tsx`, `lib/socket-emit-helper.ts`, `lib/staff-alerts/staff-alert-rules.ts` (`STAFF_ALERT_ACTIONS`); cross-ref REQ-122, REQ-143.
**Behaviour:** The top bar of every dashboard page (the Kitchen Display included) shows a bell with the user's unread count (any of their roles in `targetRoles`, or their id in `targetUserIds`). A new alert is signalled live over the `staff-notification` socket event (an id and a type only; the content is fetched through an authenticated, role-scoped action, and the list also refreshes every 30 seconds, also while the tab is hidden). The bell is the only place that plays an alert sound, for every alert type; how it rings is REQ-DASH-009. The Kitchen Display flashes a new order card but makes no sound of its own. The bell shows a toast for an alert that is new to that tab and prefixes the tab title with `(n)`. Each unacknowledged alert in the list (and in the needs-attention panel) shows an "Action needed" badge, a one-line action for its type (order: "Start preparing this paid order"; booking: "Confirm or decline this booking request"; event: "Reply to this event request"; support: "Reply to the customer"; refund: "Approve or reject this refund"; system: "Check this system problem") and its title as secondary text. The stored title and the WhatsApp `staff_alert` label are unchanged. The dropdown lists title, age and link, with Acknowledge and Acknowledge all. Opening the linked item, from the bell or directly, acknowledges it. Every acknowledgement emits a `staff-notification` signal, so other devices refresh at once.

- **Given** a csr on the dashboard, **When** a customer order is paid, **Then** the bell count increases, a toast shows and the item links to the order.
- **Given** a kitchen user on `/dashboard/kitchen-display`, **When** a customer order is paid, **Then** the new card flashes, the bell rings, and no other audio element plays.
- **Given** an unacknowledged order alert, **When** the user opens the bell, **Then** it shows "Action needed" and "Start preparing this paid order".
- **Given** an unacknowledged item, **When** the user opens its link, **Then** it is acknowledged.

#### REQ-DASH-005 — Needs-attention panel · **Should** · regression

**Source:** `app/dashboard/page.tsx`, `app/dashboard/orders/page.tsx`; cross-ref REQ-122.
**Behaviour:** The dashboard overview (`/dashboard`, for super-admin) and the orders landing page (`/dashboard/orders`, where csr, manager and admin land) show unacknowledged items visible to the user, oldest first, with the minutes each has waited.

- **Given** an unacknowledged booking-type notification visible to the user, **When** they open the dashboard, **Then** it is listed in Needs attention with its waiting time.

#### REQ-DASH-006 — On-shift toggle · **Should** · regression

**Source:** `app/dashboard/layout.tsx`; cross-ref REQ-122.
**Behaviour:** A toggle in the top bar beside the bell sets the staff member's `onShift` flag, which decides who receives WhatsApp alerts (REQ-WA-014).

- **Given** a staff member, **When** they switch On shift on, **Then** `onShift` is true and they are eligible for WhatsApp alerts.
- **Given** a messaging-health condition (REQ-WA-022: token near expiry, high failure rate, template rejected or paused), **Then** a `system` alert (existing type, admin and super-admin) is raised, de-duplicated per condition (REQ-131).

---

#### REQ-DASH-007 — Support link in the dashboard menu · **Should** · critical

**Source:** `components/features/admin/dashboard-nav.tsx`, `app/dashboard/support/layout.tsx`; cross-ref REQ-064, REQ-130.
**Behaviour:** The dashboard menu has a Support item that opens `/dashboard/support`. It is shown to the roles that can open that page (`csr`, `manager`, `admin`, `super-admin`) and to nobody else; access control stays in the Support layout.

- **Given** a csr, manager, admin or super-admin, **When** they open the dashboard, **Then** the menu shows Support and it opens `/dashboard/support`.
- **Given** a kitchen-only member, **When** they open the dashboard, **Then** the menu does not show Support, and `/dashboard/support` is refused.
- **Given** the user is on `/dashboard/support` or a ticket page, **Then** the Support item is highlighted.

#### REQ-DASH-008 — Admin success and error messages are shown · **Should** · regression

**Source:** `lib/admin-toast.ts`, `components/shared/providers.tsx`; cross-ref REQ-122, #1043.
**Behaviour:** Admin and order components report success, failure and warnings through `lib/admin-toast.ts`, which uses the `use-toast` system the app mounts. A message raised by an admin action is visible on screen.

- **Given** an admin changes their password, revokes an API key or saves notification settings, **When** the action finishes, **Then** a toast with the success or error message is visible.

#### REQ-DASH-009 — Alert sound rings until acknowledged · **Must** · regression

**Source:** `components/features/admin/staff-notification-bell.tsx`, `lib/staff-alerts/alert-ring.ts`, `hooks/use-alert-ring.ts`, `hooks/use-staff-notifications.ts`; cross-ref REQ-143, REQ-SETTINGS-009.
**Behaviour:** While the user has at least one unacknowledged alert, the bell's sound (`/sounds/new-order.mp3`, 7.8 s) repeats until every alert is acknowledged, the user silences it, or the maximum ring time (REQ-SETTINGS-009) has passed in that tab. One audio element per tab plays it, so several alerts never overlap. Alerts already waiting when a page loads ring too. The ring works while the tab is hidden or the window is minimised, once sound has been enabled in that tab. The sound repeats from the audio element's end event, not from timers, and the list keeps polling in the background. When the browser blocks audio, the top bar shows "Alert sound off — click to enable" until the user clicks it or interacts with the page; then a waiting alert starts ringing. While ringing, a Silence button next to the bell stops the sound in that tab without acknowledging anything; a newer alert rings again. The tab title shows 🔔 while ringing. The ring stops within one clip after the last alert is acknowledged, on this device or another. Each open dashboard tab rings. A tab the browser has frozen or discarded, or a closed browser, cannot ring; WhatsApp escalation (REQ-WA-014) remains the backstop.

- **Given** an unacknowledged alert and sound enabled, **When** 10 seconds pass, **Then** the sound is still repeating.
- **Given** two unacknowledged alerts, **Then** only one sound plays at a time.
- **Given** a ringing bell, **When** the user acknowledges the last alert, **Then** the sound stops within one clip.
- **Given** two devices showing the same alert, **When** it is acknowledged on one, **Then** the other stops ringing on the socket signal.
- **Given** an unacknowledged alert when a dashboard page loads, **When** sound is enabled, **Then** it rings.
- **Given** the dashboard tab is hidden and sound was enabled, **When** a new alert is raised, **Then** the tab starts ringing.
- **Given** the browser blocked audio, **When** an alert is waiting, **Then** the sound-off control shows; **When** it is clicked, **Then** the alert rings and the control disappears.
- **Given** a ringing bell, **When** Silence is pressed, **Then** the sound stops and the count is unchanged; **When** a newer alert arrives, **Then** it rings.

#### REQ-DASH-010 — Order alert cleared when the order is processed · **Must** · regression

**Source:** `app/actions/admin/order-management-actions.ts` (`updateOrderStatusAction`, `batchUpdateOrdersAction`, `cancelOrderAction`), `services/staff-notification-service.ts` (`acknowledgeForOrder`, `runEscalation`); cross-ref REQ-143, REQ-WA-014.
**Behaviour:** When staff move an order to `preparing`, `ready`, `completed` or `cancelled` from the Kitchen Display (whole order or per item, REQ-KITCHEN-012), the orders page, a batch action or the cancel dialog, its unacknowledged order alerts are acknowledged after the change is saved. This applies whatever the acting user's roles. `acknowledgedBy` holds the acting user's id, every device stops ringing, and no further WhatsApp escalation is sent. An order moved past `pending`/`confirmed` by any other route (customer cancel, expiry job, payment failure, tab or refund flows) has its alerts acknowledged as `system:order-processed` by the escalation run (every minute), before any WhatsApp is sent for it. A failed status change clears nothing, and the clearing never fails a status change.

- **Given** an order with an open alert, **When** a kitchen user starts it on the Kitchen Display, **Then** the alert disappears from every user's bell and no WhatsApp escalation is sent.
- **Given** an order with an open alert for kitchen and csr, **When** an admin cancels it on the orders page, **Then** the alert is acknowledged.
- **Given** an open alert whose order the customer cancelled, **When** the escalation run happens, **Then** the alert is acknowledged as `system:order-processed` and no WhatsApp is sent.
- **Given** a status change rejected by the transition table, **Then** the alert stays open.

---

## Feature Area 10 — Order Management (ORDMGT)

**Fixtures/env:** Super-admin/admin session (gate: `orderManagement`); orders across statuses, ≥1 unpaid and ≥1 paid.

#### REQ-DASH-011 — Dashboard usable on phones and tablets · **Must** · regression

**Source:** `app/dashboard/layout.tsx`, `components/features/admin/dashboard-nav.tsx` (`DashboardNav`, `DashboardMobileNav`), `components/shared/breadcrumb.tsx`, the dashboard page components; cross-ref REQ-147.
**Behaviour:** From 1024px (`lg`) the sidebar shows as before. Below 1024px (phones and tablets) it is hidden and an "Open navigation" button in the header opens the same links, filtered by the same roles and permissions, in a drawer that closes when a link is chosen. On every dashboard page no content is wider than the screen: rows of actions and filters wrap, grids drop columns on small screens, many-tab lists scroll sideways, and tables scroll inside their own box. The header (menu button, title, on-shift toggle, bell) fits one line at 375px, and the bell's panel fits the screen.

- **Given** a staff user on a 375px phone, **When** they open `/dashboard/finance/expenses`, **Then** the page does not scroll sideways and every action button can be reached.
- **Given** the same phone, **When** they press "Open navigation" and choose Orders, **Then** the orders page opens and the drawer closes.
- **Given** a 1280px screen, **Then** the sidebar is shown and the "Open navigation" button is not.

#### REQ-ORDMGT-001 — Order queue · **Must** · smoke

**Source:** `app/dashboard/orders/page.tsx`, `app/actions/admin/order-management-actions.ts:42` (filters: status, type, date range, search, paymentStatus, reconciled; pagination)

- **Given** seeded orders, **When** an admin opens `/dashboard/orders` and filters by status, **Then** the matching orders and stats cards render and update live on new orders.
- **Given** an unpaid customer order, **When** an admin opens `/dashboard/orders`, **Then** it is listed only under the "Awaiting payment" filter, not in the live queue (REQ-KITCHEN-009, REQ-123).

#### REQ-ORDMGT-002 — Order detail · **Should** · regression

**Source:** `app/dashboard/orders/[orderId]/page.tsx` (header, items, payment, timeline, actions sidebar)

- **Given** an order, **When** the admin opens its detail, **Then** items, payment info, status timeline and action sidebar render; an unknown id 404s.

#### REQ-ORDMGT-003 — Edit order items · **Should** · regression

**Source:** `app/actions/admin/order-edit-actions.ts:33` (unpaid-only :47; available-item check :78; customization validation :103); cross-ref REQ-144.

- **Given** an unpaid order, **When** the admin adds/removes an item, **Then** totals recompute; **Given** a paid order, **When** edit is attempted, **Then** it is blocked with "cannot edit paid orders".
- **Given** an order with per-item kitchen progress (REQ-KITCHEN-012), **When** its items are edited, **Then** each kept item (same menu item and portion) keeps its kitchen state and each new item is "Not started".

#### REQ-ORDMGT-004 — Price override · **Should** · regression

**Source:** `app/actions/payment/payment-actions.ts:129` (admin-only :131); audit at `:256`

- **Given** an admin overriding an item price with a reason, **When** saved, **Then** the subtotal updates and an audit entry records the reason, admin and timestamp; a non-admin override is rejected.

#### REQ-ORDMGT-005 — Cancel order · **Should** · regression

**Source:** `app/actions/admin/order-management-actions.ts`

- **Given** an unpaid order, **When** the admin cancels with a reason, **Then** the order is cancelled, its tab total recalculates, and it is audit-logged; cancelling a paid/settling order is blocked.

> ⚠ **Known defect (#117 P0#2):** cancellation does **not** reverse loyalty — `services/order-service.ts` `cancelOrder()` restores inventory but writes no reversal `PointsTransaction` and does not re-activate `appliedRewards`. Do not assert points/rewards are restored on cancel until this is fixed; see [§4](#4-roadmap--cross-reference-to-issue-117).

#### REQ-ORDMGT-006 — Manual payment · **Should** · regression

**Source:** `app/actions/admin/order-payment-actions.ts:16`

- **Given** an unpaid order, **When** the admin records a manual cash/transfer/card payment, **Then** `paymentStatus` becomes paid and a socket update fires.

#### REQ-ORDMGT-007 — Order completion → inventory deduction chokepoint · **Must** · regression

**Source:** `services/order-service.ts:806` (`completeOrder`), `app/actions/admin/order-management-actions.ts` (`updateOrderStatusAction`); cross-ref REQ-066, REQ-INV-009/010
**Behaviour:** Order completion via kitchen-display Complete-Order action OR admin order-card "Complete" button routes through `OrderService.completeOrder` — the chokepoint is the **only** place inventory deduction occurs on the customer-order path. The chokepoint flips `Order.inventoryDeducted` on success and writes `inventoryDeductedAt` + `inventoryDeductedBy`. On a deduction throw, the order still flips to `completed` (kitchen workflow can't stall), the action returns `deductionFailed: true` + `deductionError: <message>`, and an IncidentEvent is recorded.

- **Given** a confirmed/in-progress order with stock-tracked items, **When** kitchen-display or an admin marks it `completed`, **Then** `completeOrder` calls `deductStockForOrder`, flips `inventoryDeducted: true` on success, and the items' inventory rows decrement (per REQ-INV-009).
- **Given** insufficient stock at the routed sale point, **When** `completeOrder` runs, **Then** `Order.status` still flips to `completed`, `Order.inventoryDeducted` stays `false`, the action result returns `deductionFailed: true`, and an `inventory_deduction_failed` IncidentEvent is recorded (REQ-INV-010).

#### REQ-ORDMGT-008 — Express order progressive category display · **Should** · regression

**Source:** `app/dashboard/orders/express/create-order/page.tsx`, `app/actions/admin/express-actions.ts`; cross-ref REQ-082.
**Behaviour:** Express order item selection uses progressive disclosure: all sellable `kind:'menu-item'` items are visible on landing, grouped by main category then sub-category. Main categories appear as toggle filter buttons; selecting one filters items to that category while preserving the grouped layout. Selecting a sub-category further filters items, shown flat. Search always filters items (not categories), scoped to the selected category or all items if no category is selected. Breadcrumb navigation shows the current category path (All Categories > Main > Sub) with a single back action. The cart/order context is preserved while staff navigate between categories, so one order can include items from multiple mains.

- **Given** a staff member opens `/dashboard/orders/express/create-order`, **When** the page first renders, **Then** all available menu items are shown grouped by main category and sub-category, with main category toggle buttons visible.
- **Given** no main category is selected, **When** staff selects a main category, **Then** items filter to that main category while remaining grouped by sub-category.
- **Given** a selected main category, **When** staff selects a sub-category, **Then** the item grid shows only available menu items whose `mainCategory` and `category` match the current selections, shown flat.
- **Given** any category selection state, **When** staff types into search, **Then** only matching items are shown (search filters items, not categories), scoped to the selected category or all items if no category is selected.
- **Given** staff has already added items to the cart, **When** they navigate back to All Categories or a different main category and add an item from another main, **Then** the existing cart lines remain and the new item is added to the same order context.

#### REQ-ORDMGT-009 — Express create order: order type + customer info · **Must** · regression

**Source:** `app/dashboard/orders/express/create-order/page.tsx`, `app/actions/admin/express-actions.ts`; cross-ref REQ-084.
**Behaviour:** The Express Create Order form includes an order type selector (dine-in, pickup, delivery). When pickup is selected, a preferred pickup time field appears and is required. When delivery is selected, delivery address fields (street, city, state, postal code) appear and are required. Customer information fields (name, email, phone) appear and are required for pickup and delivery orders. `SettingsService.calculateOrderTotals` is called with the correct `orderType` so delivery fees are applied for delivery orders.

- **Given** a staff member opens the express create order form, **When** they select "Pickup", **Then** a pickup time field appears and is required before submission.
- **Given** a staff member opens the express create order form, **When** they select "Delivery", **Then** delivery address fields and customer info fields appear and are required.
- **Given** a delivery express order, **When** the order is submitted, **Then** `calculateOrderTotals` receives `orderType: 'delivery'` and delivery fees are applied.
- **Given** a staff member chooses Pickup, enters a pickup time, name and phone and presses Create Order, **Then** the order is created and stores that time as `pickupDetails.preferredPickupTime`; an unparseable time is rejected and nothing is saved (#1072).

#### REQ-ORDMGT-010 — Admin Order Management section · **Should** · smoke

**Source:** `app/dashboard/orders/page.tsx`; cross-ref REQ-086, REQ-109.
**Behaviour:** The orders dashboard groups staff operational shortcuts into a single "Admin Order Management" section containing Create Tab, Create Order, Close Tab, and Inventory Summary, using a neutral icon (ClipboardList) and a 4-column grid on desktop. The section is visible to any staff role (`csr`, `admin`, `super-admin`) reaching `/dashboard/orders`. There is no separate "Quick Actions" section on this page — it was removed (REQ-109); staff ordering/tab actions live entirely under Admin Order Management, and customers use the existing `/menu` → `/checkout` flow instead (REQ-CHECKOUT-007), which has no tab-opening or add-to-tab affordance.

- **Given** a `csr`, `admin`, or `super-admin` user opens `/dashboard/orders`, **When** the page renders, **Then** a section titled "Admin Order Management" is visible containing cards for Create a new Tab, Create a new Order, Close a Tab, and Inventory Summary.
- **Given** any staff role opens `/dashboard/orders`, **When** the page renders, **Then** no "Quick Actions" heading or its cards (Open a Order, Open a New Tab, Add to Existing Tab) are present anywhere on the page.

#### REQ-ORDMGT-018 — Order-management action parity for `csr` · **Should** · regression

**Source:** `app/actions/admin/express-actions.ts` (`requireAdminSession`), `app/actions/admin/order-management-actions.ts` (`getOrdersAction`, `getOrderDetailsAction`, `updateOrderStatusAction`, `batchUpdateOrdersAction`, `cancelOrderAction`, `deleteOrderAction`, `addOrderNoteAction`, `toggleOrderReconciliationAction`); cross-ref REQ-109.
**Behaviour:** `csr` has the same operational access as `admin`/`super-admin` to order-management actions reachable from `/dashboard/orders`'s Admin Order Management section and the Express flow (`/dashboard/orders/express/*`): creating an order, cancelling an order, deleting an order (soft-delete path — the super-admin-only live-order override from REQ-ORDMGT-013 is unaffected), adding an order note, and toggling reconciliation. Previously these actions rejected `csr` with "Unauthorized" even though the UI was visible to them.

- **Given** a `csr` user, **When** they create an order via the Express flow (`/dashboard/orders/express/create-order`) against an open tab, **Then** the order is added successfully, matching `admin`'s behaviour.
- **Given** a `csr` user, **When** they cancel an unpaid order with a reason, **Then** the order is cancelled and audit-logged, same as REQ-ORDMGT-005 describes for admin.
- **Given** a `csr` user, **When** they soft-delete a cancelled, unpaid order, **Then** it is deleted per REQ-ORDMGT-013's non-override path; a live/paid order still requires the super-admin override exactly as before.

#### REQ-ORDMGT-011 — Price override removed from customer cart · **Must** · regression

**Source:** `components/features/cart/cart-item.tsx`; cross-ref REQ-089.
**Behaviour:** The customer-facing cart no longer renders a price override button, `PriceOverrideDialog`, or forwards `allowManualPriceOverride` from the menu item to the cart line. Price override is staff-only, accessible via admin order management surfaces (Express Create Order and Edit Order Dialog).

- **Given** any user (including admin) viewing the customer cart, **When** a cart line is displayed, **Then** no "Override Price" button, no price override dialog, and no `allowManualPriceOverride` flag is present on the cart line.

#### REQ-ORDMGT-012 — Special instructions in Express Create Order · **Should** · regression

**Source:** `app/dashboard/orders/express/create-order/page.tsx`; cross-ref REQ-089.
**Behaviour:** Staff using Express Create Order can add per-line special instructions (free text, max 200 chars) to each cart line. The instructions are persisted to the order item's `specialInstructions` field on order creation.

- **Given** staff are creating an order in Express Create Order, **When** they view a cart line, **Then** a special instructions textarea is available per line and the text is persisted to the order item's `specialInstructions` field on submission.

#### REQ-ORDMGT-013 — Delete order · **Could** · extended

**Source:** `services/order-service.ts` `deleteOrder()`, `order-management-actions.ts` `deleteOrderAction`, `delete-order-dialog`; cross-ref REQ-096.
**Behaviour:** An order can be soft-deleted (`isDeleted`/`deletedAt`/`deletedBy` set; the document is never removed) and disappears from active list/kitchen surfaces. Any admin can delete an order that is already `cancelled` and not `paymentStatus: 'paid'` with no override. Deleting a live order (not cancelled, or paid) requires a super-admin override.

- **Given** an order with `status: 'cancelled'` and `paymentStatus` not `'paid'`, **When** an admin deletes it, **Then** it is soft-deleted (hidden from active views) with an `order.delete` audit entry, no override required.
- **Given** an order that is not cancelled or has `paymentStatus: 'paid'`, **When** a non-super-admin attempts to delete it, **Then** the action is blocked; **When** a super-admin attempts it, **Then** an override warning is shown before deletion proceeds.

#### REQ-ORDMGT-014 — Delete order: inventory/payment revert choices · **Could** · extended

**Source:** `services/order-service.ts` `deleteOrder()`, `delete-order-dialog`; cross-ref REQ-096.
**Behaviour:** When a super-admin uses the override path to delete a live order, two independent choices are offered: restock inventory, and reverse the payment (mark `refunded`). Either, both, or neither may be selected.

- **Given** a super-admin deleting an order with inventory deducted, **When** they choose to restock inventory, **Then** stock is restored via the same mechanism as order cancellation and the order's status becomes `cancelled` if it wasn't already.
- **Given** a super-admin deleting an order with `paymentStatus: 'paid'`, **When** they choose to reverse the payment, **Then** `paymentStatus` becomes `'refunded'` and the order is excluded from subsequent financial reports for its business date.

#### REQ-ORDMGT-017 — Order completion auto-cash-mark scoped to non-tab orders · **Must** · regression

**Source:** `app/actions/admin/order-management-actions.ts:376-394` (`updateOrderStatusAction`), `services/tab-service.ts` (`addOrderToTab`); cross-ref REQ-108, REQ-132.
**Behaviour:** On transition to `completed`, a non-tab ("pay now"/express/counter) order with **no payment yet** (`paymentStatus` `pending` or `failed`) is automatically marked `paymentStatus: 'paid'`, `paymentMethod: 'cash'`, `paymentReference: CASH-<timestamp>`, `paidAt`, and `businessDate` — no extra staff step. Orders attached to a tab must be excluded from this auto-mark, since a tab order is only paid when the tab itself is closed (`TabService.markTabPaid` / `completeTabPaymentManually`). Exclusion is enforced both by `Order.tabId` being reliably set on attach (`TabService.addOrderToTab` sets it on every attach path, not left to each caller) and by an independent tab-membership check (`TabModel.exists({ orders: order._id })`) so the exclusion doesn't rest on a single field staying in sync.

- **Given** a non-tab order not yet paid, **When** it is marked `completed`, **Then** it is auto-marked `paymentStatus: 'paid'`/`paymentMethod: 'cash'` with a reference and timestamp, with no extra staff action.
- **Given** an order attached to an open tab (via any attach path — customer checkout, express/POS add-to-tab, or the public ordering API), **When** it is marked `completed`, **Then** `paymentStatus` is left unchanged and the tab remains open/unpaid.
- **Given** an order already `paymentStatus: 'paid'`, **When** it is marked `completed`, **Then** the existing payment fields are not overwritten/double-stamped.
- **Given** an order whose `paymentStatus` is `partially_refunded`, `refunded`, `written-off`, `payment_mismatch` or `cancelled`, **When** it is marked `completed`, **Then** its `paymentStatus`, `paymentMethod`, `paymentReference`, `paidAt` and `businessDate` are left exactly as they were (REQ-132, #1118).
- **Given** a partially refunded order paid on an earlier business day, **When** it is completed today, **Then** its `businessDate` stays the original day and it adds nothing to today's revenue.
- **Given** a super-admin deleting an order and choosing neither option, **When** they confirm, **Then** the order is hidden from active views but its `status`/`paymentStatus` are left unchanged.

#### REQ-ORDMGT-015 — Portion picker preview price matches menu-editor calculation · **Must** · regression

**Source:** `components/features/admin/portion-picker-dialog.tsx`, `app/dashboard/orders/express/create-order/page.tsx` (`computeAdjustedPrice`); cross-ref REQ-097.
**Behaviour:** For a menu item with Half Portion (50%) and/or Quarter Portion (25%) enabled, the Express Create Order "Select Portion Size" dialog computes each portion's displayed price as `round(basePrice × fraction) + configuredSurcharge` — the same formula the menu-item editor itself uses to preview the portion price. The percentage discount is applied before the flat surcharge is added; a smaller portion is never shown as more expensive than the full portion unless the configured surcharge alone exceeds the discount.

- **Given** a menu item with Half Portion surcharge ₦1,000 and full price ₦12,000, **When** a staff member opens the portion picker, **Then** the Half Portion price shown is ₦7,000 (`12,000 × 0.5 + 1,000`), matching the menu editor's own displayed "Half Portion Price".
- **Given** the same item, **When** the staff member views the Quarter Portion price, **Then** it is ₦3,500 (`12,000 × 0.25 + 500`), matching the editor.

#### REQ-ORDMGT-016 — Persisted order price includes the configured portion surcharge · **Must** · regression

**Source:** `lib/order-line-totals.ts` (`MenuItemForReconcile`, `reconcileAndValidateOrderLines`), `lib/cart-line-math.ts` (`computeLineTotal`), `app/actions/admin/express-actions.ts`, `app/actions/admin/order-edit-actions.ts`, `app/api/public/orders/route.ts`; cross-ref REQ-097.
**Behaviour:** Every order-creating/editing path that shares the `reconcileAndValidateOrderLines` reconciler (Admin Express Create Order, Admin Order Edit, and the public checkout API) persists a line price/subtotal that includes the menu item's configured `halfPortionSurcharge`/`quarterPortionSurcharge` for the selected portion size, added as a flat amount after the percentage fraction is applied to the base price (the surcharge itself does not scale with the portion fraction — it is the flat fee for choosing the smaller portion). This holds even when the line also carries an admin manual price override: the override replaces the item's base price; the portion surcharge is still added on top.

- **Given** a Half Portion item with a ₦1,000 surcharge, **When** a staff member completes an Express Create Order with that line, **Then** the persisted line price is `round(basePrice × 0.5) + 1,000`, not `basePrice × 0.5` alone.
- **Given** the same item, **When** a staff member edits an existing order to add that line via Admin Order Edit, **Then** the persisted price is computed identically.
- **Given** the same item ordered via the public checkout API, **When** the order is submitted, **Then** the server-recomputed subtotal used for the tamper-check, and the persisted line, both include the surcharge.
- **Given** a Half Portion item with both a configured surcharge and an admin manual price override on the same line, **When** the order is created, **Then** the surcharge is added on top of the overridden base price.

#### REQ-ORDMGT-019 — Order `origin` and `channel` recorded and migrated · **Must** · regression

**Source:** `models/order-model.ts`, `scripts/migrate-order-origin.ts`

- **Given** any new order, **Then** `origin` (`customer`|`staff`) and `channel` are stored; **Given** existing orders, **When** the migration runs (repeatedly), **Then** `createdByRole: customer` orders become `customer`, others `staff`, idempotently, with a dry-run mode.

#### REQ-ORDMGT-020 — Delivery order status steps · **Must** · regression

**Source:** `lib/order-status-transitions.ts` (`allowedNextStatuses`), `app/actions/kitchen/order-status-actions.ts`, `app/actions/admin/order-management-actions.ts` (`updateOrderStatusAction`), `components/features/kitchen/kitchen-order-card.tsx`; cross-ref REQ-ORDER-007, REQ-124, REQ-148.
**Behaviour:** For orders of type `delivery`, a ready order (every item Ready or Completed) can be set to `out-for-delivery` by the optional "Out for delivery" button on the Kitchen Display card (REQ-KITCHEN-013). It sends no customer message and changes no item. An out-for-delivery order completes when its last item is Completed (`out-for-delivery → completed`). "Delivered" is no longer a step staff take; an order already in `delivered` is finished with the one-off Complete on the Kitchen Display. Other order types never offer out-for-delivery and the action refuses it. The dashboard Active tab keeps `out-for-delivery` and `delivered` orders until they are completed.

- **Given** a ready delivery order on the Kitchen Display, **When** staff press "Out for delivery", **Then** its status is `out-for-delivery` and no customer message is logged.
- **Given** a ready pickup or dine-in order, **Then** no out-for-delivery step is offered and the action refuses `out-for-delivery`.
- **Given** an out-for-delivery order, **When** its last item is Completed, **Then** the order is `completed`.

#### REQ-ORDMGT-021 — Order detail shows the customer, never the staff member · **Must** · regression

**Source:** `lib/order-customer.ts`, `app/actions/admin/order-management-actions.ts`, `app/dashboard/orders/[orderId]/page.tsx`; cross-ref #677.
**Behaviour:** Customer Information on an order is the guest details, else the linked customer account, else the dine-in table label, else "Guest". A linked account that is a staff account, or the account that created the order for a staff role, is never shown as the customer.

- **Given** an order rung up by staff with no guest name, **When** an admin opens its detail, **Then** Customer Information shows the table label (or Guest) and no staff name, email or phone.
- **Given** an order placed by a customer account, **Then** the customer's own details are shown.
- **Given** a staff-rung dine-in order with no name at table 5, **Then** the order page shows the table label as the customer, **and** the kitchen and dashboard serving header still reads "Table 5 · No name" (the table label is never read as the person's name; REQ-KITCHEN-010).

---

## Feature Area 11 — Tab Management (TABMGT)

**Fixtures/env:** Super-admin/admin session; open and closed tabs with orders; a tab with partial payments.

#### REQ-ORDMGT-022 — Express create order: Sit-in & Pay Now · **Must** · regression

**Source:** `app/dashboard/orders/express/create-order/page.tsx`, `app/actions/admin/express-actions.ts` (`sitInPayNow`), `lib/sit-in-table.ts`; cross-ref REQ-146, REQ-ORDMGT-009.
**Behaviour:** The Order Type choices include "Sit-in & Pay Now" for a seated customer who pays at once. It needs a table: free text (letters, digits, spaces, punctuation), trimmed, at most 40 characters. The order is saved as `orderType: 'dine-in'` with `dineInDetails.tableNumber`, paid with the chosen method (and tip) exactly as Pay Now, and is never added to a tab. The server rejects a sit-in pay-now request with a blank or too-long table, a tab, or no payment method. The Settings > Order toggles do not apply to staff orders, so this option works whether or not dine-in is enabled for customers. Dine-in without a tab (when no tab is open) still needs no table.

- **Given** staff choose "Sit-in & Pay Now", **When** the table is blank, **Then** Create Order is disabled.
- **Given** table " Patio 3 " and Cash, **When** staff create the order, **Then** it is saved paid, dine-in, table "Patio 3", with no tab.
- **Given** a sit-in pay-now request with no table sent straight to the action, **Then** it is rejected with "Table is required for sit-in orders" and no order is saved.

#### REQ-ORDMGT-023 — Orders are processed only on the Kitchen Display · **Must** · regression

**Source:** `app/actions/admin/order-management-actions.ts` (`updateOrderStatusAction`, `batchUpdateOrdersAction`), `lib/kitchen-processing-context.ts`, `components/features/admin/order-card.tsx`, `components/features/admin/order-actions-sidebar.tsx`, `components/features/admin/order-batch-actions.tsx`; cross-ref REQ-148, ADR-022.
**Behaviour:** Dashboard > Orders and the order detail page do not move an order through its processing steps. They offer no Start Preparing, Mark Ready, Complete, Out for delivery or Delivered control and no "Mark as ..." menu item, and no batch status update. They keep status badges, view details, Cancel, refunds, payment, reconciliation, edit and print. The server enforces this: the client-callable status change refuses `preparing`, `ready`, `out-for-delivery`, `delivered` and `completed` unless it runs as part of a Kitchen Display action; `cancelled` is unaffected. The Kitchen Display actions (items, Out for delivery, completing a legacy delivered order) are the only callers that pass.

- **Given** pending, preparing and ready orders, **When** staff open Dashboard > Orders and an order's detail page, **Then** no processing control is shown and Cancel and details are.
- **Given** a signed-in staff user, **When** the status action is called directly with `preparing`, `ready` or `completed`, **Then** it is refused with "Orders are processed from the Kitchen Display" and the order is unchanged.
- **Given** the same user, **When** the order is cancelled, **Then** it is cancelled as before.

#### REQ-TABMGT-001 — Tab list · **Should** · regression

**Source:** `app/dashboard/orders/tabs/page.tsx` (status filter, 25/page, stats, staff-pot)

- **Given** seeded tabs, **When** the admin filters by status, **Then** matching tabs and totals (total/open/closed) render.
- **Given** written-off tabs exist among the results, **When** the admin does not check the "Written off" filter (REQ-TABMGT-009), **Then** the status-checkbox filtering behaves exactly as before — written-off tabs are neither specially included nor excluded by the `status` checkboxes alone. (REQ-099)

#### REQ-TABMGT-002 — Tab detail + partial payments · **Should** · regression

**Source:** `tabs/[tabId]/page.tsx:82` (partial payments incl. tipAmount/tipPaymentMethod); cross-ref REQ-012/035/036

- **Given** a tab with partial payments, **When** the admin opens it, **Then** each payment's amount, note, type, paidAt and any tip details list.

#### REQ-TABMGT-003 — Admin pay tab · **Should** · regression

**Source:** `admin-pay-tab-dialog`; cross-ref REQ-036

- **Given** an open tab, **When** the admin processes payment choosing a method and an independent tip method, **Then** the tab closes and the tip's method is recorded separately from the payment method.

#### REQ-TABMGT-004 — Delete tab · **Could** · extended

**Source:** `delete-tab-dialog`; `services/tab-service.ts` `deleteTab()`; cross-ref REQ-096.
**Behaviour:** By default, a tab can be deleted only when it is not closed+paid and all linked orders are already cancelled. A super-admin can override both guards. When overriding, two independent choices are offered: restock inventory for each non-cancelled linked order (cancelling those orders), and reverse payment (mark each affected order's `paymentStatus` `'refunded'`). If the tab has one or more `partialPayments` entries, the reverse-payment choice is refused (server-side, not just UI-disabled) since split/partial payments require manual reconciliation.

- **Given** an open, unpaid tab with no non-cancelled orders, **When** the admin deletes it, **Then** it is removed with an audit entry; deleting a closed/paid tab, or a tab with non-cancelled orders, is blocked without override.
- **Given** a super-admin overriding the guards, **When** they choose to restock inventory, **Then** each non-cancelled linked order is cancelled and its stock restored where deducted.
- **Given** a super-admin overriding the guards on a tab with paid orders and no `partialPayments`, **When** they choose to reverse payment, **Then** each affected order's `paymentStatus` becomes `'refunded'`.
- **Given** a tab with one or more `partialPayments` entries, **When** a super-admin attempts the reverse-payment choice, **Then** it is refused and an explanatory note directs them to reconcile the partial payments manually.

#### REQ-TABMGT-005 — Admin tab checkout: manual payment · **Must** · regression

**Source:** `components/features/admin/admin-tab-checkout-form.tsx`; cross-ref REQ-084.
**Behaviour:** When staff close a tab from the dashboard, the admin tab checkout form renders with manual payment options (cash, transfer, card) — not Monnify gateway redirects. The form records the payment method, closes the tab, and marks all attached orders as paid. No Monnify checkout URL is returned.

- **Given** an open tab with orders, **When** staff use the admin tab checkout form, **Then** manual payment method options (cash/transfer/card) are shown.
- **Given** staff select a payment method and submit, **When** the tab is closed, **Then** the tab status moves to `closed`, all attached orders are marked paid, and no Monnify redirect URL is returned.

#### REQ-TABMGT-006 — Tab payment preserves order fulfillment status · **Must** · regression

**Source:** `services/tab-service.ts` (`markTabPaid`, `completeTabPaymentManually`); cross-ref REQ-085.
**Behaviour:** When a tab is closed and payment is processed (either manually or via Monnify gateway), only payment-related fields (`paymentStatus`, `paidAt`, `paymentMethod`, `businessDate`) are updated on the tab's orders. The kitchen/fulfillment `status` field is never modified by tab payment — it is owned by the kitchen display workflow.

- **Given** a dine-in tab with orders in various statuses (pending, preparing, ready, completed), **When** an admin closes the tab with manual payment, **Then** all orders retain their original `status` — none are reset to `confirmed`.
- **Given** a dine-in tab with orders in various statuses, **When** the tab is paid via Monnify gateway webhook, **Then** all orders retain their original `status` — none are reset to `confirmed`.

#### REQ-TABMGT-007 — Dormant tab write-off · **Should** · regression

**Source:** `services/tab-service.ts` `writeOffTab()`; `app/actions/tabs/tab-actions.ts` `writeOffTabAction()`; `write-off-tab-dialog.tsx`; cross-ref REQ-098, REQ-096 (deleteTab precedent), REQ-109 (csr parity).
**Behaviour:** Staff (`csr`/admin/super-admin — REQ-109) can reclassify a dormant or otherwise uncollectible tab as written-off bad debt, distinct from both the existing pay-tab and delete-tab paths. Unlike `deleteTab`, write-off does not refuse tabs with `partialPayments` — that split/partial-payment shape is exactly the case this exists to handle. Write-off requires a reason, sets `Tab.paymentStatus`/every linked `Order.paymentStatus` to `'written-off'`, closes the tab, stamps a `writeOff` record (amount, reason, actor, timestamp) on both, and writes an audit-log entry. It refuses if the tab is already written-off. `deleteTab`'s `superAdminOverride` path, `completeTabPaymentManually`, and `closeTab` are unmodified by this requirement.

- **Given** an open or closed tab that is not already written-off (including one with `partialPayments`), **When** staff (`csr`/admin/super-admin) write it off with a reason, **Then** the tab and every linked order become `paymentStatus: 'written-off'`, the tab closes, a `writeOff` record is stamped on both, and an audit-log entry (`tab.write_off`) is written.
- **Given** a tab already `'written-off'`, **When** write-off is attempted again, **Then** it is refused server-side.
- **Given** an unauthenticated user or a `customer`-role session, **When** they attempt the write-off action (directly or via UI), **Then** it is refused server-side with "Insufficient permissions".
- **Given** a `csr`/admin/super-admin on a tab's detail page, **When** they open the write-off dialog, **Then** a reason is required before submitting; the existing Delete action remains unmodified and available side by side.

#### REQ-TABMGT-009 — Written-off tab list badge + filter · **Should** · regression

**Source:** `dashboard-tabs-list-client.tsx` (badge + action button), `dashboard-tabs-filter.tsx` (filter checkbox); cross-ref REQ-098 (`paymentStatus: 'written-off'`), REQ-099

- **Given** a tab with `paymentStatus === 'written-off'`, **When** the admin views the Tabs Management list, **Then** the tab shows a distinct "Written off" badge instead of the generic status badge, and no "Tab Paid" action button renders.
- **Given** the Tabs Management filter panel, **When** the admin checks the "Written off" checkbox, **Then** the list shows only tabs with `paymentStatus === 'written-off'`, independent of which `status` checkboxes (Open/Settling/Closed) are checked.

#### REQ-TABMGT-008 — Dormant open-tab visibility · **Could** · extended

**Source:** `app/dashboard/orders/tabs/page.tsx`; cross-ref REQ-098, REQ-INV-019.
**Behaviour:** The tabs list page flags any open tab that has been open longer than a configurable dormancy threshold (default 24h, stored via `SystemSettingsModel` following the `business-day-cutoff` key/value/changeHistory pattern). This is a visibility aid only — it never auto-executes a write-off.

- **Given** an open tab whose `openedAt` is older than the configured dormant threshold, **When** a manager/super-admin views `/dashboard/orders/tabs`, **Then** the tab is visibly flagged (and filterable) as dormant.

#### REQ-TABMGT-010 — Tab-management action parity for `csr` · **Should** · regression

**Source:** `app/actions/tabs/tab-actions.ts` (`listOpenTabsAction`, `getDashboardFilteredTabsAction`, `recordPartialPaymentAction`, `completeTabPaymentManuallyAction`, `closeTabAction`, `createAdminTabAction`, `deleteTabAction`, `writeOffTabAction`, `updateTabNameAction`, `toggleTabReconciliationAction`); cross-ref REQ-109.
**Behaviour:** `csr` has the same operational access as `admin`/`super-admin` to every general tab-management action in `tab-actions.ts` — creating a tab (Express flow), recording a partial payment, closing/paying a tab, deleting a tab (non-override path, per REQ-TABMGT-004), writing off a tab (per REQ-TABMGT-007), renaming a tab, and toggling reconciliation. The one exception is `deleteTabAction`'s `superAdminOverride` path, which remains `super-admin`-only, unaffected by this requirement — REQ-TABMGT-004's override behaviour is unchanged.

- **Given** a `csr` user, **When** they create a tab via the Express flow (`/dashboard/orders/express/create-tab`) for a table with no existing open tab, **Then** the tab is created successfully, matching `admin`'s behaviour.
- **Given** a `csr` user, **When** they close and pay an open tab via the Express flow (`/dashboard/orders/express/close-tab`), **Then** the tab closes and payment is recorded successfully.
- **Given** a `csr` or `admin` user (not `super-admin`), **When** they call `deleteTabAction` with `superAdminOverride: true`, **Then** the action is rejected — only `super-admin` may use the override path, exactly as REQ-TABMGT-004 already specifies.

#### REQ-TABMGT-011 — Tabs are staff-only on every server entry point · **Must** · regression

**Source:** `app/actions/tabs/tab-actions.ts`, `app/api/public/tabs/**`

- **Given** a customer session or customer API key, **When** it creates, reads for checkout, joins or adds to a tab (or sends `tabId`/`useTab`), **Then** the server rejects it; **Given** a staff session or staff key, **Then** tab flows behave as before.

---

## Feature Area 12 — Kitchen (KITCHEN)

**Fixtures/env:** Super-admin (full kitchen access) + an admin with/without `kitchenManagement`; ≥1 recipe with `kitchen-ingredient` inputs and a `menu-item` target; ingredient inventory with units. Cross-ref REQ-034 / REQ-037.

#### REQ-KITCHEN-001 — Kitchen display · **Should** · regression

**Source:** `app/dashboard/kitchen-display/page.tsx` (active statuses), `kitchen-order-grid`

- **Given** active orders, **When** kitchen display loads, **Then** order cards with items, instructions and status actions render full-screen and update on `kitchen:new-order`.
- **Given** active orders in several statuses, **When** the kitchen display renders, **Then** the cards are ordered by `createdAt`, oldest first (top left) and newest last, whatever their status; equal times keep a stable order (by id), a new order appears last, and a status change does not move a card (REQ-145, `lib/kitchen-order-sort.ts`). An order stays in this order until it is Completed (REQ-148, REQ-KITCHEN-013).

#### REQ-KITCHEN-002 — Kitchen permission gating · **Must** · regression

**Source:** `app/dashboard/kitchen/layout.tsx` (`requirePermission('kitchenManagement')`); cross-ref REQ-034

- **Given** a CSR/admin without `kitchenManagement`, **When** they open `/dashboard/kitchen`, **Then** they are forbidden; a super-admin sees Recipes + Production.

#### REQ-KITCHEN-003 — Recipe CRUD + validation · **Should** · regression

**Source:** `services/recipe-service.ts:41` (target must be `menu-item` :53; ingredients must be `kitchen-ingredient` :87; unit-dimension match; no duplicates; qty>0)

- **Given** the recipe builder, **When** a recipe is saved with a non-kitchen-ingredient input or a zero quantity, **Then** a validation error blocks it; a valid recipe saves and appears in the list with an active toggle.

#### REQ-KITCHEN-004 — Make a batch · **Should** · regression

**Source:** `app/dashboard/kitchen/production/page.tsx`, `ProductionService`

- **Given** an active recipe, **When** the user makes a batch for a yield quantity, **Then** ingredient inventory is deducted, the target item's stock increases, and a production-history entry is created.

#### REQ-KITCHEN-005 — Void batch · **Could** · extended

**Source:** `production-history` (super-admin-only Void)

- **Given** a production record, **When** a super-admin voids it, **Then** it is marked reversed; the Void control is hidden for non-super-admins.

#### REQ-KITCHEN-006 — Kitchen ingredient CRUD · **Could** · extended

**Source:** cross-ref REQ-037 (`e2e/kitchen/inventory-crud.spec.ts`)

- **Given** the kitchen inventory tab, **When** a super-admin edits or deletes an ingredient, **Then** the change persists and the sellable/kitchen counts update.

#### REQ-KITCHEN-007 — Completed orders do not reappear on kitchen display after tab payment · **Must** · regression

**Source:** `services/tab-service.ts`; cross-ref REQ-085.
**Behaviour:** When a tab is closed and paid, orders that have already reached `completed` status (with `inventoryDeducted: true`) must not regress to an active kitchen display status. This prevents double inventory deduction and duplicate `IncidentEvent` rows.

- **Given** a tab with a completed order (`status: 'completed'`, `inventoryDeducted: true`), **When** the tab is closed and paid, **Then** the completed order does NOT reappear on the kitchen display and no second inventory deduction occurs.

#### REQ-KITCHEN-008 — Payment status indicator on kitchen order card · **Should** · regression

**Source:** `components/features/kitchen/kitchen-order-card.tsx`; cross-ref REQ-085.
**Behaviour:** A small, non-disruptive payment status indicator (icon + text) is shown on the kitchen order card when an order has been paid, so kitchen staff can see payment status without affecting their workflow.

- **Given** kitchen staff view the kitchen display, **When** an order has been paid, **Then** a small payment status indicator (CheckCircle icon + "Paid" text) is visible on the kitchen order card.

#### REQ-KITCHEN-009 — Paid-only kitchen gate · **Must** · regression

**Source:** `services/order-service.ts` (`getActiveOrders`, shared live-queue predicate), `app/dashboard/kitchen/page.tsx`, `app/dashboard/kitchen-display/page.tsx`, `app/actions/admin/order-management-actions.ts`; cross-ref REQ-123, REQ-120.
**Behaviour:** The kitchen, the kitchen display and the dashboard live queues list orders where `origin='staff'` or `paymentStatus='paid'`. An unpaid customer order appears only under the "Awaiting payment" filter on `/dashboard/orders`. A csr tab order (origin staff) appears in the kitchen at once and the tab is settled later.

- **Given** an unpaid customer order, **When** the kitchen display loads, **Then** the order is absent; **Given** an unpaid staff express order, **Then** it is present.
- **Given** a csr adds orders to a tab, **When** the kitchen display loads, **Then** each appears immediately.

#### REQ-KITCHEN-010 — Serving check header · **Must** · regression

**Source:** `lib/serving-label.ts`, `components/features/kitchen/kitchen-order-card.tsx`, `components/features/admin/order-card.tsx`, `components/features/admin/order-queue.tsx`; cross-ref REQ-124.
**Behaviour:** Each order surface shows a large header `Table {n} · {firstName}` for dine-in, `Pickup · {firstName}` and `Delivery · {firstName}` otherwise. First name is the first word of the account name (customer orders) or of the tab `customerName` / order name (staff orders); `No name` when missing. Kitchen cards show first name only (no phone, email or full name); full details stay on `/dashboard/orders/[orderId]`.

- **Given** a dine-in order for "Ada Obi" at table 7, **Then** the kitchen card header reads "Table 7 · Ada" and shows no phone or email.
- **Given** a tab order for tab customer "Tunde" at table 3, **Then** "Table 3 · Tunde"; with no name, "No name".
- **Given** a dine-in order whose table is free text (REQ-146), **Then** a table starting with a digit reads "Table 4B · Ada", and any other table reads as written, "Patio 3 · Ada" (never "Table Patio 3"); a long table wraps inside the card (`formatTableLabel`).

#### REQ-KITCHEN-011 — Delivery details on the kitchen card · **Should** · regression

**Source:** `components/features/kitchen/kitchen-order-card.tsx`; cross-ref REQ-124.
**Behaviour:** A delivery order's kitchen card shows the delivery address and delivery instructions.

- **Given** a delivery order, **When** the kitchen card renders, **Then** the address and instructions are visible.

#### REQ-KITCHEN-012 — Process individual items on the Kitchen Display · **Must** · regression

**Source:** `components/features/kitchen/kitchen-order-card.tsx`, `app/actions/kitchen/order-item-actions.ts`, `lib/order-item-status.ts`, `models/order-model.ts` (`items[].kitchenStatus`); cross-ref REQ-144, REQ-148, REQ-DASH-010.
**Behaviour:** The Kitchen Display is the only place an order is processed (REQ-ORDMGT-023). On an order card each item has a checkbox and a status badge: "Not started", "Preparing", "Ready" or "Completed". Staff tick items and press "Start selected (n)" (items not started become Preparing), then "Ready selected (n)" (Preparing becomes Ready), then "Complete selected (n)" (Ready becomes Completed, meaning the item was handed to the customer). "Select all" ticks every item that has the same status as the first item that is not Completed. Only items in the same status can be selected together: once an item is ticked, items in another status cannot be ticked and say why, and the server refuses a request that mixes statuses or skips a step (for example Not started straight to Completed). Only the selected items change. The card has no order-level Start Preparing, Mark Ready or Complete Order button. The order follows its items (REQ-KITCHEN-013). Item state is stored on the order and shown the same after a reload and on other displays. An action based on an out-of-date view (items edited or advanced elsewhere) is rejected with "This order changed, refresh and try again" and changes nothing. Roles: csr, kitchen, manager, admin, super-admin.

- **Given** a confirmed order with items A, B and C, **When** staff select A and press Start selected, **Then** A shows Preparing, B and C show Not started and the order is `preparing`.
- **Given** A preparing, **When** staff press Ready selected and then Complete selected on A, **Then** A shows Ready and then Completed, B and C are unchanged and the order is not Completed.
- **Given** A is ticked, **Then** items in a different status cannot be ticked and show why; **When** a request mixing statuses or skipping a step is sent to the action, **Then** it is rejected and nothing changes.
- **Given** the kitchen card, **Then** it has no order-level Start Preparing, Mark Ready or Complete Order button.
- **Given** an order created before per-item progress, **When** it is processed per item, **Then** it renders and its items show the order's state (REQ-KITCHEN-013).
- **Given** two Kitchen Displays, **When** an item is started on one, **Then** the other shows it after the update event.
- **Given** a stale card, **When** staff act on an item that was edited away, **Then** the action is rejected and nothing changes.

#### REQ-KITCHEN-013 — An order completes with its last item · **Must** · regression

**Source:** `lib/order-item-status.ts` (`derivedOrderSteps`, `effectiveItemStatuses`), `app/actions/kitchen/order-item-actions.ts`, `app/actions/kitchen/order-status-actions.ts`, `components/features/kitchen/kitchen-order-grid.tsx`; cross-ref REQ-148, REQ-KITCHEN-001, REQ-KITCHEN-012.
**Behaviour:** The order status follows the item statuses: `preparing` when the first item starts, `ready` when every item is Ready or Completed, and `completed` only when the last item is Completed. Ready and Completed are separate steps, each taken by staff; nothing closes an order automatically and there is no order-level Complete button. Each change goes through the one status change, so history, audit log, inventory deduction (once), the cash mark and REQ-DASH-010 apply as before. An order stays on the Kitchen Display, in creation order (REQ-KITCHEN-001), until it is Completed, and then leaves it without a reload. For a delivery order whose items are all Ready or Completed, an optional "Out for delivery" button on the card sets `out-for-delivery`; it sends no customer message, changes no item and the order still completes with its last item. "Delivered" is not a step: completing the last item covers it. Orders saved before this release keep working: an order in `preparing` or `ready` with no item statuses shows its items at that state and can be finished item by item; an order left in `delivered` shows one "Complete" button.

- **Given** three items taken to Completed one at a time, **When** the last is completed, **Then** the order is `completed`, the card leaves the display, and it did not before.
- **Given** every item Ready, **Then** the order is `ready` and still on the display.
- **Given** a delivery order with every item Ready, **When** staff press Out for delivery, **Then** the status is `out-for-delivery`, no customer message is logged and the items are unchanged; **When** its items are completed, **Then** the order is `completed`.
- **Given** a legacy order in `ready` with no item statuses, **When** staff open it, **Then** its items show Ready and Complete selected finishes it.

---

## Feature Area 13 — Menu Management (MENUMGT)

**Fixtures/env:** Super-admin session (gate: `menuManagement`); ≥1 menu item, optionally inventory-tracked with customization inventory links (REQ-030).

#### REQ-MENUMGT-001 — Menu list + stats · **Should** · regression

**Source:** `app/dashboard/menu/page.tsx` (lists only `kind:'menu-item'`; stats total/available/food-vs-drinks)

- **Given** seeded items, **When** the super-admin opens `/dashboard/menu`, **Then** the stats cards and a searchable/filterable table render (kitchen-ingredient stubs excluded).

#### REQ-MENUMGT-002 — Create item · **Should** · regression

**Source:** `app/actions/admin/menu-actions.ts:60`

- **Given** the new-item form, **When** the super-admin saves name/category/price (+ optional `trackInventory`), **Then** a `menu-item` is created and, if tracking, an inventory row is created.

#### REQ-MENUMGT-003 — Edit item + customization inventory links · **Should** · regression

**Source:** `app/dashboard/menu/[itemId]/edit/page.tsx`, `customization-options-builder`; cross-ref REQ-030

- **Given** an item, **When** the super-admin links a customization option to an inventory item with a deduction quantity and saves, **Then** the form persists the link (validated as 24-hex inventoryId + positive deduction).

#### REQ-MENUMGT-004 — Delete/duplicate · **Could** · extended

**Source:** `menu-items-client`

- **Given** an item, **When** the super-admin deletes it, **Then** a confirmation is required and the item leaves the active list.

#### REQ-MENUMGT-005 — Configurable main categories · **Should** · regression

**Source:** `app/dashboard/settings/page.tsx`; `services/main-category-service.ts`; REQ-075.

Pre-REQ-075, `MenuItem.mainCategory` was a hardcoded `'food' | 'drinks'` union. This requirement makes the registry of main categories admin-configurable from `/dashboard/settings`, with reference-counted delete and a server-side rename that cascades across MenuItem rows and the per-main sub-category settings.

- **Given** the super-admin opens `/dashboard/settings`, **When** the Main Categories card renders, **Then** every registry entry shows its label, slug, enabled toggle, and reorder + rename + delete controls.
- **Given** a new label, **When** the admin clicks Add, **Then** a new main category is created with a kebab-case slug derived from the label, `order = max + 1`, `isEnabled: true`, and reserved + duplicate + format guards reject invalid input.
- **Given** an existing slug, **When** the admin renames it through the per-row Rename action, **Then** every `MenuItem.mainCategory` referencing the old slug is rewritten and the sub-category list under `'menu-categories'` is relocated atomically (sequentially; partial failure leaves a discoverable mismatch the admin can re-run rename against).
- **Given** an existing slug that no `MenuItem` references and no sub-category lives under, **When** the admin confirms Delete, **Then** the entry is removed from the registry.
- **Given** ≥1 `MenuItem` references the slug OR ≥1 sub-category lives under it, **When** the admin attempts Delete, **Then** the action errors with the reference counts and the entry is retained.
- **Given** the public envelope contract at `GET /api/public/menu/categories`, **When** any consumer reads it post-REQ-075, **Then** the response shape is `{ mainCategories: [{ slug, label, order, subCategories[] }] }` (BREAKING — supersedes the pre-REQ-075 `{ food: [], drinks: [] }` envelope captured under REQ-API-006).

#### REQ-MENUMGT-006 — Per-main-category report + per-user access control · **Should** · regression

**Source:** `app/dashboard/reports/by-main-category/`; `services/financial-report-service.ts:generateMainCategoryReport`; `lib/permissions.ts:getAllowedMainCategoriesForReports`; REQ-076.

Replicates the Daily Report's revenue / costs / gross-profit / items shape but scoped to one main-category slug at a time, and adds a per-user permission field (`mainCategoryReportAccess`) so admins can be restricted to reporting on specific mains only. The aggregate Daily Report (`/dashboard/reports/daily`) is unchanged.

- **Given** the super-admin opens `/dashboard/reports/by-main-category`, **When** the page renders, **Then** a Main Category dropdown lists every enabled registered main + a date-range picker mirrors the daily-report controls.
- **Given** a selected main + date range, **When** the report renders, **Then** the page shows a revenue items table (name × qty × price × line total), a costs items table (name × qty × costPerUnit × line total), totalRevenue, totalCost, grossProfit, grossProfitMargin (%), itemCount (sum of quantities), and orderCount (distinct orders containing at least one item from this main).
- **Given** a selected main, **When** the operator clicks PDF / Excel / CSV, **Then** a downloaded file named `main-category-report-{slug}-{YYYY-MM-DD}[-{YYYY-MM-DD}].{pdf|xlsx|csv}` contains the same numbers as the on-screen view.
- **Given** an admin user whose `permissions.mainCategoryReportAccess` is `undefined` or `null`, **When** they open the page, **Then** they see all enabled registered mains in the dropdown (back-compat for users created before REQ-076).
- **Given** an admin user whose `permissions.mainCategoryReportAccess` is `['drinks']`, **When** they open the page, **Then** the dropdown shows ONLY "Drinks"; a direct server-action call for a different main slug returns `{ success: false, error: 'Forbidden: not authorized for this main category' }`.
- **Given** an admin user whose `permissions.mainCategoryReportAccess` is `[]`, **When** they navigate to the page, **Then** they are redirected to `/dashboard` with a "no access" indicator.
- **Given** a super-admin, **When** their `permissions.mainCategoryReportAccess` is explicitly `[]`, **Then** they still see all mains (super-admin bypass).
- **Given** the same menu item is sold at more than one price within the selected date range (e.g. a half-portion line and a full-portion line, or a mid-range menu price change), **When** the report renders, **Then** the item's "line total" and the category's totalRevenue equal the sum of each order line's own price × quantity — never a single price (whichever line was encountered first) multiplied by the combined quantity across all lines. The same per-line summation applies to the costs table's costPerUnit/line total (REQ-100).
- **Given** the same menu item is sold at more than one portion size (`portionSize`: full/half/quarter) within the selected date range, **When** the report renders, **Then** each portion size appears as its own revenue/costs row with the correct per-portion unit price/costPerUnit and quantity, never blended into one row with a weighted-average price that doesn't match any actual sale price (REQ-101).
- **Given** the super-admin opens `/dashboard/settings/admins/<adminId>/permissions`, **When** the Main-Category Report Access section renders, **Then** an "Unrestricted" checkbox + a multi-select of registered enabled mains let them set `undefined`, `[]`, or `['food', 'snacks', …]`.

**Honest limitations (documented in the report's footer):** Payments + tips are NOT split per main category (they're order-level and multi-category; payment/tip breakdowns stay on the aggregate Daily Report only). Operating expenses are NOT split per main category. Order count = distinct orders containing at least one item from the selected main; multi-main orders count toward each main's report, so sums don't tie out to the aggregate Daily Report's order count.

#### REQ-MENUMGT-007 — Menu management progressive category display · **Should** · regression

**Source:** `components/features/admin/menu-items-client.tsx`, `components/features/admin/menu-item-form.tsx`, `components/features/admin/menu-item-edit-form.tsx`; cross-ref REQ-082.
**Behaviour:** Admin menu-management item browsing uses progressive disclosure: all menu items are visible on landing, grouped by main category then sub-category. Main categories appear as toggle filter buttons; selecting one filters items to that category while preserving the grouped layout. Selecting a sub-category further filters items, shown flat. Search always filters items (not categories), scoped to the selected category or all items if no category is selected. Breadcrumb navigation shows the current category path. Create and edit forms keep the existing main-category-before-sub-category flow and clear an invalid sub-category value when the selected main category changes.

- **Given** a super-admin opens `/dashboard/menu`, **When** the list renders, **Then** all menu items are shown grouped by main category and sub-category, with main category toggle buttons visible.
- **Given** no main category is selected, **When** the super-admin selects a main category, **Then** items filter to that main category while remaining grouped by sub-category.
- **Given** a selected main category, **When** the super-admin selects a sub-category, **Then** the menu item table shows only sellable items matching both selections, shown flat.
- **Given** any category selection state, **When** the super-admin types into search, **Then** only matching items are shown (search filters items, not categories), scoped to the selected category or all items if no category is selected.
- **Given** the create or edit form has a sub-category selected, **When** the super-admin changes the main category to one that does not contain that sub-category, **Then** the stale sub-category value is cleared before save.

#### REQ-MENUMGT-008 — Price Management: default/show/happy-hour price editing with audited history · **Should** · regression

**Source:** `components/features/admin/price-update-form.tsx`, `components/features/admin/price-history-viewer.tsx`, `services/price-history-service.ts`, `app/actions/admin/price-management-actions.ts`; cross-ref REQ-102, REQ-103.
**Behaviour:** Every menu item carries three selling prices — default (`price`), show (`showPrice`), and happy-hour (`happyHourPrice`) — plus `costPerUnit`. A super-admin, or an admin with `permissions.menuManagement === true`, edits all four together on the menu item edit page's Price Management section. Saving writes one new price-history snapshot row capturing all four values (extending the existing single-row-per-change convention that already covered `price`/`costPerUnit`), and closes the previous snapshot's `effectiveTo`. Amends REQ-102 (2026-09-08, REQ-103): the save gate was previously hard-coded to `role === 'super-admin'`, contradicting the `menuManagement` permission's own UI description ("Manage menu items, categories, and pricing"); it now checks the permission.

- **Given** a super-admin or a `menuManagement`-permitted admin opens `/dashboard/menu/[id]/edit`, **When** they enter new values for default price, show price, happy-hour price, and/or cost-per-unit and save, **Then** the menu item is updated and one new price-history row is created recording all four current values.
- **Given** the price history viewer for an item, **When** it renders past snapshot rows, **Then** each row shows the default/show/happy-hour price and cost that were in effect for that period.
- **Given** a session that is neither super-admin nor holds `permissions.menuManagement === true`, **When** they attempt the update action, **Then** the request is rejected (`You do not have permission to update menu items`).

#### REQ-MENUMGT-009 — "Edit All" bulk page: view/edit price fields, name, categories, availability · **Should** · regression

**Source:** `app/dashboard/menu/edit-all/page.tsx`, `components/features/admin/menu-edit-all-table.tsx`; cross-ref REQ-102, REQ-MENUMGT-008, REQ-103.
**Behaviour:** A single page lists every menu item in a table with editable cost price, default price, show price, happy-hour price, name, main category, category, and an availability toggle, plus two filter selects (main category, then category scoped to the chosen main category) that narrow the visible rows. An "Edit All" link at the top of `/dashboard/menu` (next to "Add Item") opens this page. Saving a row (any field, price or non-price) uses the same permission gate as REQ-MENUMGT-008 — super-admin or an admin with `permissions.menuManagement === true`; price fields use the same audited price-history convention as REQ-MENUMGT-008 (one snapshot row per save); availability toggles save immediately. Amends REQ-102 (2026-09-08, REQ-103): the row-save action was previously hard-coded to `role === 'super-admin'` for the entire row (not just price fields), so a `menuManagement`-permitted admin could open the page but not save any field.

- **Given** a super-admin or a `menuManagement`-permitted admin clicks "Edit All" on `/dashboard/menu`, **When** the page loads, **Then** every menu item appears in a table with all nine editable fields above.
- **Given** the table is showing all items, **When** the admin selects a main category (and optionally a category within it), **Then** only matching items remain visible.
- **Given** a row's price fields are edited and saved, **When** the save completes, **Then** a new price-history snapshot row is created for that item (same as REQ-MENUMGT-008) and the table reflects the saved values without a full page reload.
- **Given** a row's non-price fields (name, category, availability) are edited and saved, **When** the save completes, **Then** the row persists without requiring the price-history side effect.
- **Given** a session that is neither super-admin nor holds `permissions.menuManagement === true`, **When** they attempt a row save (any field), **Then** the request is rejected.

#### REQ-MENUMGT-010 — Pricing Windows: dedicated configuration page · **Should** · regression

**Source:** `app/dashboard/menu/pricing-windows/page.tsx`, `components/features/admin/pricing-windows-form.tsx`, `app/actions/admin/menu-actions.ts` (`updatePricingWindowsAction`); cross-ref REQ-102, REQ-MENUMGT-008, REQ-103. Amends REQ-102 AC2 (2026-09-05): this page replaces an earlier Settings-tab design. Amends again (2026-09-08, REQ-103): the save action moved off the generic `PUT /api/settings` (super-admin-only, and shared with unrelated settings) onto a dedicated server action gated the same way as REQ-MENUMGT-008/-009.
**Behaviour:** A super-admin, or an admin with `permissions.menuManagement === true`, independently enables/configures the "Show Price Window" and/or "Happy Hour Window" (each a single daily enabled + start/end, same convention as Settings' Business Hours) on a dedicated page at `/dashboard/menu/pricing-windows`, reached via a "Pricing Windows" button next to "Edit All" on `/dashboard/menu`. Saving persists both windows via a dedicated server action that can only ever write `showPriceWindow` / `happyHourWindow` — no other `Settings` field is reachable through this path, including Business Hours on `/dashboard/settings`.

- **Given** `/dashboard/menu`, **When** a super-admin or a `menuManagement`-permitted admin clicks "Pricing Windows", **Then** they land on `/dashboard/menu/pricing-windows` showing both the Show Price Window and Happy Hour Window sections.
- **Given** the Pricing Windows page, **When** the admin enables/configures either window and saves, **Then** the change persists and is readable back via `GET /api/settings`, and Business Hours on `/dashboard/settings` is unaffected.
- **Given** `/dashboard/settings`, **When** it renders, **Then** no "Pricing Windows" tab is present — the windows live only on the dedicated page.
- **Given** a session that is neither super-admin nor holds `permissions.menuManagement === true`, **When** they attempt the pricing-windows save action, **Then** the request is rejected and no `Settings` field changes.

#### REQ-MENUMGT-011 — Print New Menu: printable A4 menu · **Should** · regression

**Source:** `app/dashboard/menu/print/page.tsx`, `components/features/admin/menu-print/menu-print-client.tsx`, `components/features/admin/menu-print/menu-print-preview.tsx`, `lib/menu-print/*`, `app/actions/admin/menu-print-actions.ts` (`getPrintableMenuDataAction`); cross-ref REQ-MENUMGT-008/-009 (price fields and fallback), REQ-MENUMGT-005 (main-category registry), REQ-113.
**Behaviour:** A super-admin, or an admin with `permissions.menuManagement === true`, opens `/dashboard/menu/print` via a "Print New Menu" button placed directly before "Edit All" on `/dashboard/menu`. They choose one or more enabled main categories (all checked by default, in registry order), a price type (default `price`, happy-hour `happyHourPrice` or show `showPrice`; an unset value falls back to `price`, as on Edit All), a title (defaults to the price-type label until edited; max 80 characters), 1–3 columns, portrait or landscape A4, a template ("Brand colours" or "Printer-friendly (black & white)") and footer text (max 160 characters; blank prints none). "Generate Menu" re-reads items from the database and renders an on-page preview; "Download PDF" produces an A4 PDF drawn from the same layout as the preview. Only available items of kind `menu-item` are included, grouped by main category, then sub-category (unknown sub-categories under "Other", last), then name; each item shows name and price only, with prices printed as `N4,500` (jsPDF's built-in font cannot render `₦`). Nothing is persisted.

- **Given** a super-admin or a `menuManagement`-permitted admin on `/dashboard/menu`, **When** the page loads, **Then** "Print New Menu" appears directly before "Edit All" and opens `/dashboard/menu/print`.
- **Given** the print page with no main category selected, **When** the admin looks at the controls, **Then** "Generate Menu" is disabled.
- **Given** the title has not been edited, **When** the admin changes the price type, **Then** the title changes to that price type's label; **Given** the admin has edited the title, **When** they change the price type, **Then** the title is kept.
- **Given** selected categories and a price type, **When** the admin clicks "Generate Menu", **Then** the preview shows the logo, the title and only the selected categories' available items, priced per the chosen type, with an unset happy-hour or show price falling back to the default price.
- **Given** a generated preview, **When** the admin clicks "Download PDF", **Then** a file named `wawa-menu-<title-slug>-<YYYY-MM-DD>.pdf` downloads with the same title, items, prices, columns, orientation and template as the preview.
- **Given** a generated preview, **When** the admin changes any setting, **Then** the preview is marked out of date until "Generate Menu" is clicked again, and "Download PDF" still produces the last generated layout.
- **Given** 1, 2 or 3 columns, **When** the menu is generated, **Then** items flow down then across that many columns; main-category headings span the full width; a sub-category heading stays in a column with its first item; long names wrap within their column; no item is split across columns or pages; the logo prints on page 1 only.
- **Given** the "Brand colours" template, **When** the PDF is generated, **Then** headings use `#1a4d2e`, rules and leaders use `#c9a961`, and the colour logo prints on a white page; **Given** "Printer-friendly (black & white)", **Then** only black, grey and white and a greyscale logo are used; changing only the template never changes content, order or pagination.
- **Given** footer text, **When** the menu is generated, **Then** it prints on every page with "Page X of Y" on multi-page menus and never overlaps content; **Given** blank footer text, **Then** no footer text prints.
- **Given** a session that is neither super-admin nor holds `permissions.menuManagement === true`, **When** they open `/dashboard/menu/print` or call the print data action, **Then** the page redirects to `/dashboard/forbidden` and the action returns a permission error without querying menu items.

---

#### REQ-MENUMGT-012 — Switch and edit items that have no stored show or happy hour price · **Should** · regression

**Source:** `app/actions/admin/menu-actions.ts` (`toggleMenuItemAvailabilityAction`, `updateMenuItemAction`), `lib/menu-price-defaults.ts`, `scripts/backfill-menu-show-prices.ts`; cross-ref REQ-MENUMGT-003, REQ-MENUMGT-008, REQ-133.
**Behaviour:** Switching an item available or unavailable changes only its availability flag and never depends on other fields. Saving the item edit form stores `showPrice` and `happyHourPrice` equal to the item's price when either is missing, and never overwrites one that is stored. A backfill script (dry run by default) lists items missing either price and, with `--apply`, sets only the missing ones.

- **Given** a menu item with no stored `showPrice` or `happyHourPrice`, **When** an admin switches it Unavailable and then Available, **Then** each switch succeeds and an audit entry is written.
- **Given** such an item, **When** an admin saves its edit form, **Then** the save succeeds and both prices are stored equal to the item's price.
- **Given** an item with a stored show price, **When** its edit form is saved, **Then** that show price is unchanged.
- **Given** a role other than admin or super-admin, **When** it calls the switch, **Then** it is refused.

---

## Feature Area 14 — Customers (CUST)

**Fixtures/env:** CSR/super-admin session; ≥1 customer with orders.

#### REQ-CUST-001 — Customer list · **Should** · regression

**Source:** `app/dashboard/customers/page.tsx` (gate `requireRole(['csr','super-admin'])`; excludes deleted; 100 most recent)

- **Given** seeded customers, **When** a super-admin opens `/dashboard/customers`, **Then** a table of email/name/role/order count/total spent/verification renders; deleted accounts are excluded.

#### REQ-CUST-002 — Delete + recreate by email · **Could** · extended

**Source:** cross-ref REQ-027 (`e2e/user-deletion-recreation.spec.ts`)

- **Given** a deleted customer, **When** a new account is created with the same email, **Then** creation succeeds without conflict.

---

## Feature Area 15 — Inventory Management (INV)

**Fixtures/env:** Super-admin (snapshots/approvals) + admin (list/recommendations); inventory items with stock/min/max, ≥1 low-stock; a pending snapshot; multi-location items for transfer.

#### REQ-INV-001 — Inventory list with live status · **Should** · regression

**Source:** `app/dashboard/inventory/page.tsx:77` (status computed from currentStock+minimumStock, not cached; low-stock first)

- **Given** items of varying stock, **When** an admin opens `/dashboard/inventory`, **Then** each shows a live in-stock/low/out badge, sorted low-stock first.

#### REQ-INV-002 — Inventory detail · **Should** · regression

**Source:** `inventory/[id]/page.tsx` (history, movements, per-location breakdown)

- **Given** an item, **When** the admin opens its detail, **Then** stock history, movements and (if `trackByLocation`) location breakdown render.

#### REQ-INV-003 — Snapshot submit · **Should** · regression

**Source:** `app/actions/inventory/snapshot-actions.ts:52` (admin/super-admin); cross-ref REQ-018

- **Given** the snapshot form, **When** staff submit counts, **Then** a snapshot with status `pending` is created.
- **Given** staff select a snapshot date in WAT, **When** they submit or re-submit the snapshot, **Then** the persisted date and duplicate check use the shared WAT business-date contract rather than the server timezone.

#### REQ-INV-004 — Snapshot approve/reject · **Should** · regression

**Source:** `snapshot-actions.ts:154` (approve, super-admin :162), `:190` (reject, notes required :202); cross-ref REQ-018

- **Given** a pending snapshot, **When** a super-admin approves it, **Then** status→approved and inventory updates to the counted values; **When** rejecting without notes, **Then** a validation error blocks it.

#### REQ-INV-005 — Restock recommendations · **Could** · extended

**Source:** `restock-recommendation-actions.ts:27`; cross-ref REQ-019/020

- **Given** sales history, **When** an admin requests recommendations with filters/strategy, **Then** a prioritized restock report renders; an invalid date range errors.

#### REQ-INV-006 — Stock transfer · **Could** · extended

**Source:** `inventory/transfer/page.tsx`

- **Given** a location-tracked item, **When** an admin transfers stock between locations, **Then** both locations' counts adjust and a movement is recorded.

#### REQ-INV-007 — Cost-snapshot integrity · **Could** · extended

**Source:** cross-ref REQ-022 (`e2e/cost-snapshot.spec.ts`)

- **Given** an order, **When** it is created, **Then** per-item `costPerUnit` is snapshotted so later cost changes don't retroactively alter historical profit.

#### REQ-INV-008 — Units of measurement · **Could** · extended

**Source:** cross-ref REQ-033 (`e2e/units-of-measurement.spec.ts`)

- **Given** the UoM registry, **When** a super-admin adds a unit, **Then** it appears in inventory/recipe dropdowns and enforces dimension matching.

#### REQ-INV-009 — Sale-point routing for deductions · **Must** · regression

**Source:** `services/inventory-service.ts:48` (`applyOrderStockDelta`), `lib/sale-point-location-backfill.ts` (`deriveSalePointLocation`); cross-ref REQ-066 AC8
**Behaviour:** Inventory deductions on the customer-order path route to the `locations[]` entry whose name matches `Inventory.defaultSalesLocation` (front-of-house, typically `chiller1`/`freezer1`). When `defaultSalesLocation` is unset, a "first non-empty" fallback walks `locations[]`. When it points at a bucket below the deduction quantity, `applyOrderStockDelta` **throws** — the system never auto-spills to other locations (operator stipulation). Refills (positive deltas) always land on `locations[0]` (storeroom).

- **Given** an inventory row with `defaultSalesLocation: 'chiller1'` and chiller1.currentStock ≥ deduction, **When** order completion runs, **Then** chiller1 decrements and other location buckets are untouched.
- **Given** an inventory row whose `defaultSalesLocation` bucket has insufficient stock — even when other locations have plenty, **When** order completion runs, **Then** `applyOrderStockDelta` throws `Insufficient stock at defaultSalesLocation='<loc>': have <n>, need <m>`; the chokepoint catches (REQ-ORDMGT-007).
- **Given** a refill (cancel restore or production yield), **When** the delta is positive, **Then** it lands on `locations[0]` regardless of `defaultSalesLocation`.

#### REQ-INV-010 — IncidentEvent model + recording · **Must** · regression

**Source:** `models/incident-event-model.ts`, `services/incident-event-service.ts` (`recordIncident`, `dedupRecent`); cross-ref REQ-066 AC3
**Behaviour:** `IncidentEvent` documents capture operational failures via two kinds: `inventory_deduction_failed` (entityId=orderId, recorded when the chokepoint catches a deduction throw) and `stale_paid_order` (entityId=orderId, recorded by the visibility scan). Each event carries `summary`, `errorDetails.message`, and timestamps. Dedup windows: 1h for `inventory_deduction_failed`, 24h for `stale_paid_order`.

- **Given** an order completion where `applyOrderStockDelta` throws, **When** the chokepoint catches, **Then** an IncidentEvent kind=`inventory_deduction_failed` is written with `entityId` = orderId and `errorDetails.message` = the throw text.
- **Given** an already-recorded `inventory_deduction_failed` event for the same orderId within the last hour, **When** the reconciliation cron retries and throws again, **Then** `IncidentEventService.dedupRecent` suppresses a duplicate write.

#### REQ-INV-011 — Reconciliation cron + stale-paid scan · **Must** · regression

**Source:** `lib/scheduled-jobs.ts`, `services/inventory-service.ts:reconcileMissedDeductions`, `services/order-service.ts:scanStalePaidOrders`; cross-ref REQ-066 AC4 + AC5
**Behaviour:** A 15-minute scheduled job (1) re-runs `deductStockForOrder` for every Order with `inventoryDeducted: false` — `Order.status` is **never mutated** by the cron (operator stipulation); (2) scans for orders with `paymentStatus === 'paid'` AND `status !== 'completed'/'cancelled'` AND age ≥ 2h, recording `stale_paid_order` IncidentEvents within the 24h dedup window. Stops firing for a given order once `inventoryDeducted` flips true or the order is cancelled.

- **Given** an order with `inventoryDeducted: false` AND deductible stock now exists at the routed location, **When** the cron tick runs, **Then** the retry succeeds, the flag flips to `true`, and no further IncidentEvents fire for that order.
- **Given** a paid order older than 2h whose status is `confirmed` (never completed), **When** the cron tick runs, **Then** a `stale_paid_order` IncidentEvent is recorded once, suppressed for the next 24h.

#### REQ-INV-012 — `/dashboard/incidents` page + deduction-failure toast · **Should** · regression

**Source:** `app/dashboard/incidents/page.tsx`; `components/features/kitchen/kitchen-order-card.tsx`, `components/features/admin/orders/admin-order-card.tsx`, `components/features/admin/orders/order-actions-sidebar.tsx`; cross-ref REQ-066 AC6 + AC9, REQ-SETTINGS-005
**Behaviour:** `/dashboard/incidents` lists IncidentEvents newest-first with kind-filter chips; gated by RBAC csr/admin/super-admin AND the `incidentsAccess` permission. When the order-completion action returns a `warning` (from `deductionFailed: true`), the calling UI surface — kitchen-display, admin order-card, or order-actions-sidebar — shows a destructive-variant toast titled "Completed — inventory not deducted" containing the chokepoint's error message and a pointer to `/dashboard/incidents`.

- **Given** an admin/csr/super-admin with `incidentsAccess: true`, **When** they open `/dashboard/incidents`, **Then** IncidentEvents render newest-first with kind-filter chips and Retry-now buttons on the `inventory_deduction_failed` rows (REQ-INV-013).
- **Given** a deduction failure during completion, **When** the action result returns `warning`, **Then** the UI surface that initiated the completion shows the destructive "Completed — inventory not deducted" toast with the message and the `/dashboard/incidents` pointer.

#### REQ-INV-013 — Retry-now remediation + audit log · **Should** · regression

**Source:** `app/actions/admin/incidents-actions.ts:retryInventoryDeductionAction`, `components/features/admin/incident-retry-button.tsx`; cross-ref REQ-066 AC10
**Behaviour:** The per-row "Retry now" button on `/dashboard/incidents` calls `retryInventoryDeductionAction(orderId)`. The action is **idempotent** — when `Order.inventoryDeducted === true` it returns a no-op success; otherwise it invokes `deductStockForOrder`. On success the order's `inventoryDeducted` flips, the row's badge renders ✓ Deducted on next load, and an `incidents.retry_deduction_succeeded` audit-log entry is written. On still-failing it shows a destructive toast and writes `incidents.retry_deduction_failed`.

- **Given** an `inventory_deduction_failed` row whose underlying order has `inventoryDeducted: false` and stock now exists at the routed location, **When** an admin clicks Retry now, **Then** the deduction succeeds, the row's badge flips to ✓ Deducted, and an audit-log entry `incidents.retry_deduction_succeeded` is written.
- **Given** an already-retried row whose `Order.inventoryDeducted` is already `true`, **When** Retry now is clicked again, **Then** the action exits idempotently with success and no further inventory or audit mutation.

#### REQ-INV-014 — Incidents queue row expansion UX · **Should** · regression

**Source:** `app/dashboard/incidents/page.tsx`, `components/features/admin/incident-row.tsx`; cross-ref REQ-077 AC1
**Behaviour:** Each row on `/dashboard/incidents` is expandable inline via a click on the row or a leading chevron icon. Expansion is keyboard-accessible (Enter/Space) and announces state to assistive technology (`aria-expanded`). Multiple rows can be expanded simultaneously; the kind-filter chips at the top of the page are unaffected.

- **Given** an admin/csr/super-admin on `/dashboard/incidents` with at least one row, **When** they click the row or its chevron, **Then** the row expands inline to reveal a details panel, the chevron rotates to indicate expanded state, and another row can be expanded simultaneously without collapsing the first.
- **Given** keyboard navigation focus on a collapsed incident row, **When** the admin presses Enter or Space, **Then** the row toggles between expanded and collapsed and the screen-reader announces the state change.

#### REQ-INV-015 — Incident details panel: errorDetails + Order snapshot · **Should** · regression

**Source:** `components/features/admin/incident-details-panel.tsx`; cross-ref REQ-077 AC2 + AC3
**Behaviour:** The expanded incident-row panel renders (1) the full `IncidentEventModel.errorDetails` JSON pretty-printed, (2) `createdAt` + `updatedAt` timestamps in ISO + human-relative forms, (3) the `entityId` as a clickable link to `/dashboard/orders/{entityId}`, and (4) for incident kinds whose `entityId` resolves to a valid Order, a snapshot block with `orderNumber`, `status`, `paymentStatus`, `paymentMethod`, `businessDate`, line items (name × quantity × subtotal), `total`, `tipAmount`, `inventoryDeducted` boolean, and `createdAt` / `paidAt` / `completedAt` timestamps.

- **Given** an admin has expanded an `inventory_deduction_failed` row whose `entityId` resolves to a valid Order, **When** the panel renders, **Then** the panel shows the full `errorDetails` object (e.g. `{ message, actorUserId, actorRole }`) pretty-printed in a `<pre>` block, the createdAt timestamp in both ISO + "n minutes ago" forms, the entityId as a link to `/dashboard/orders/{entityId}`, and the Order snapshot block with the projected fields populated.
- **Given** an expanded row whose `entityId` does NOT resolve to an Order, **When** the panel renders, **Then** the Order-snapshot block is omitted (replaced with a single "Linked order not found" line) and the rest of the panel renders normally.

#### REQ-INV-016 — Stale-paid-order incident: status-history trail · **Could** · regression

**Source:** `components/features/admin/incident-details-panel.tsx`; cross-ref REQ-077 AC4
**Behaviour:** When the expanded incident has `kind: 'stale_paid_order'` and the linked Order has a populated `statusHistory` array, the panel renders the history as a chronological list (oldest → newest) showing each entry's status, timestamp, and optional note. This is the contextual data that lets the admin see which transition is stuck.

- **Given** an admin has expanded a `stale_paid_order` incident whose linked Order has `statusHistory: [{status: 'confirmed', timestamp: T1}, {status: 'preparing', timestamp: T2}]`, **When** the panel renders, **Then** the status-history block lists both entries in chronological order with their timestamps and any associated notes.

#### REQ-INV-017 — Incidents URL state: filter + expanded-row hash · **Could** · regression

**Source:** `components/features/admin/incident-row.tsx`; cross-ref REQ-077 AC6
**Behaviour:** The `?kind=` query param continues to drive the kind filter (REQ-INV-012 behaviour). Additionally, expanded-row IDs are encoded in the URL hash as `#open=<id1>,<id2>` (comma-separated ObjectId hex strings). On page load the hash is read and the named rows render as initially expanded. Hash content is validated against the `/^[a-f0-9]+$/` ObjectId pattern; malformed segments are silently ignored.

- **Given** an admin on `/dashboard/incidents?kind=inventory_deduction_failed` who has expanded a row with `_id: 64a1...`, **When** they reload the page (or share the URL `/dashboard/incidents?kind=inventory_deduction_failed#open=64a1...` with another admin), **Then** the kind filter is preserved and the named row renders as initially expanded.

#### REQ-INV-018 — Sellable inventory progressive category display · **Should** · regression

**Source:** `components/features/admin/inventory-items-client.tsx`; cross-ref REQ-082.
**Behaviour:** The sellable inventory management tab uses progressive disclosure: all sellable inventory rows are visible on landing, grouped by main category then sub-category. Main categories appear as toggle filter buttons; selecting one filters inventory rows to that category while preserving the grouped layout. Selecting a sub-category further filters rows, shown flat. Search always filters items (not categories), scoped to the selected category or all rows if no category is selected. Breadcrumb navigation shows the current category path. Kitchen ingredient COGS categories remain a separate taxonomy and are not reclassified by this requirement.

- **Given** an admin opens `/dashboard/inventory` on the sellable inventory tab, **When** the list renders, **Then** all sellable inventory rows are shown grouped by main category and sub-category, with main category toggle buttons visible.
- **Given** no main category is selected, **When** the admin selects a main category, **Then** inventory rows filter to that main category while remaining grouped by sub-category.
- **Given** a selected main and sub-category, **When** the sellable inventory list renders, **Then** only inventory rows whose linked menu item matches both selections are shown, shown flat.
- **Given** any category selection state, **When** the admin types into search, **Then** only matching rows are shown (search filters items, not categories), scoped to the selected category or all rows if no category is selected.
- **Given** the selected main changes, **When** the prior selected sub-category does not belong to the new main, **Then** the stale sub-category filter is cleared without changing inventory records.

#### REQ-INV-019 — Dormant-open-tab incident scan · **Should** · regression

**Source:** `services/tab-service.ts` `scanDormantOpenTabs()`; `models/incident-event-model.ts` (`dormant_open_tab` kind); `lib/scheduled-jobs.ts`; cross-ref REQ-098, REQ-INV-010 (IncidentEvent model), REQ-INV-011 (reconciliation cron pattern).
**Behaviour:** A scheduled scan (mirroring `scanStalePaidOrders`) finds open tabs older than the configured dormant threshold and records a `dormant_open_tab` IncidentEvent for each, deduped per 24h window via the existing `IncidentEventService.dedupRecent` mechanism, so a manager is actively prompted on `/dashboard/incidents` to decide (write off, contact the customer, or keep open) rather than the tab aging silently.

- **Given** an open tab older than the configured dormant threshold with no matching incident recorded in the last 24h, **When** the scheduled scan runs, **Then** a `dormant_open_tab` IncidentEvent is recorded and appears on `/dashboard/incidents`.
- **Given** a dormant tab that already has a `dormant_open_tab` incident recorded within the last 24h, **When** the scan runs again, **Then** no duplicate incident is recorded.

---

## Feature Area 16 — Financial Management (FIN)

**Fixtures/env:** Admin/super-admin session; expense categories configured; a sample Moniepoint XLSX for import; a pending expense group.

#### REQ-FIN-001 — Expense create + list · **Should** · regression

**Source:** `app/actions/finance/expense-actions.ts:17` (create, admin+ :24), `:52` (list by date/filters)

- **Given** the expenses page, **When** an admin adds an expense (category, amount>0, date), **Then** it appears in the list and is audit-logged; amount ≤0 errors.

#### REQ-FIN-002 — Bank statement import · **Should** · regression

**Source:** `app/actions/expenses/csv-import-actions.ts:31` (admin :60; XLSX validate :98; dedupe by reference :109; parse :114)

- **Given** a Moniepoint XLSX, **When** an admin uploads it, **Then** parsed expenses list with duplicates (by reference) flagged/skipped; a non-XLSX or >10MB file is rejected with a message.

#### REQ-FIN-003 — Pending expense groups · **Should** · regression

**Source:** `app/actions/finance/pending-expense-actions.ts:49` (create, admin+ :54), `:76` (update); cross-ref REQ-026/032

- **Given** a multi-line expense group, **When** an admin submits it, **Then** it enters the pending queue; a super-admin approving it confirms the batch and creates expense/ledger records.
- **Given** the pending-expense creation form, **When** an admin submits it, **Then** they must select a payment method — `cash` or `transfer` — at the group level; only cash-method groups, once transferred, reduce Current Cash Position (REQ-REPORT-007). A bank-transfer-method group's transfer confirmation requires a reference; a cash-method group's is optional (relabeled "Handed over by / notes").
- **Given** multiple pending expense groups assigned to the same payment batch, **When** the batch would mix cash-method and transfer-method groups, **Then** `assignBatch`/`confirmTransfer` reject the operation with a clear error — a batch must be payment-method-homogeneous.

#### REQ-FIN-004 — Grouped category dropdown · **Could** · extended

**Source:** `expense-categories-actions.ts`; cross-ref REQ-028

- **Given** the expense form, **When** the category dropdown opens, **Then** options are grouped into Direct Costs and Operating Expenses.

#### REQ-FIN-005 — Staff pot · **Could** · extended

**Source:** cross-ref REQ-015 (`e2e/staff-pot.spec.ts`)

- **Given** staff-pot config, **When** a relevant expense/snapshot is approved, **Then** the staff-pot balance updates accordingly.

#### REQ-FIN-006 — Expense tags · **Should** · regression

**Source:** `services/tag-service.ts`; `components/ui/tag-combobox.tsx`; `models/tag-model.ts`; cross-ref REQ-026 (pending expense groups), REQ-FIN-003

- **Given** the pending-expense creation form, **When** an admin types a new tag name into a line item's tag field and confirms, **Then** a new tag is created (case-insensitive de-duplicated by name) and attached to that line item as a selected badge.
- **Given** the same form, **When** an admin selects an existing tag from the dropdown, **Then** it is attached to that line item without creating a duplicate.
- **Given** a tag with existing expense references, **When** an admin archives it from the tag management list, **Then** it no longer appears in the create-dropdown for new line items, but expenses that already reference it continue to display it correctly (soft-delete — historical references are never invalidated).
- **Given** the expense list, **When** one or more tags are selected in the tag filter, **Then** only expenses carrying at least one of the selected tags are shown.
- **Given** a transferred pending expense group whose line items carried tags, **When** the resulting `Expense` ledger record is viewed, **Then** it retains those tags for filtering.

#### REQ-FIN-007 — Expense edit dialog completeness · **Should** · regression

**Source:** `components/features/finance/edit-expense-dialog.tsx`; `app/actions/finance/expense-actions.ts:154` (`updateExpenseAction`, super-admin only); cross-ref REQ-FIN-001, REQ-034

- **Given** the expense edit dialog, **When** a super-admin opens it for any expense, **Then** `transactionFee`, `receiptReference`, `referenceNumber`, and `linkedInventoryId` are shown as editable fields and persist correctly on save (all four already accepted by `UpdateExpenseDTO`).
- **Given** an expense with an active inventory link, **When** a super-admin changes `linkedInventoryId`/`quantity`/`amount` together via this dialog, **Then** the REQ-034 inventory-link reversal/reapply logic fires correctly.
- **Given** the expense edit dialog, **When** a super-admin opens it, **Then** `pendingGroupId` (if set), `createdBy`, `createdAt`, and `updatedAt` are visible in a read-only info block, never editable.
- **Given** a non-super-admin, **When** they view an expense, **Then** edit access remains unavailable.
- **Given** an already-transferred expense with or without tags attached, **When** a super-admin opens the edit dialog, **Then** they can add a tag (existing or newly created inline) and remove any attached tag — including clearing all tags — and the change persists on save (REQ-104's tag combobox, previously only reachable at pending-expense creation time, not on an already-transferred `Expense` record).

#### REQ-FIN-008 — Cash deposit workflow · **Should** · regression

**Source:** `services/cash-deposit-service.ts`; `app/actions/finance/cash-deposit-actions.ts`; `models/cash-deposit-model.ts`; cross-ref REQ-REPORT-007

**Behaviour:** Moving cash from the till into the company bank account follows the same `pending → approved → transferred` workflow as pending expenses, but as a distinct model — a deposit has no vendor, category, or inventory link, and never creates an `Expense` ledger row (it is not a cost). The reference field is optional (unlike a pending expense's transfer reference for bank-transfer-method groups).

- **Given** the deposits page, **When** an admin creates a deposit (date, amount, optional reference/notes), **Then** it enters the pending queue.
- **Given** a pending deposit, **When** a super-admin approves it, **Then** it moves to approved.
- **Given** an approved deposit, **When** a super-admin confirms the transfer (with or without a reference), **Then** it moves to transferred and Current Cash Position (REQ-REPORT-007) reflects the deduction on that transfer date.
- **Given** a transferred deposit, **When** any report queries `Expense`-derived P&L figures, **Then** the deposit never appears there — deposits and expenses are fully separate collections.

#### REQ-FIN-009 — Expense summary totals follow list filters · **Should** · regression

**Source:** `app/dashboard/finance/expenses/expenses-client.tsx`; `components/features/finance/expense-list.tsx`; cross-ref REQ-FIN-001

**Behaviour:** The Expenses page's three summary cards (Total Direct Costs, Total Operating Expenses, Total Expenses) are computed from the same filtered subset `ExpenseList` renders in its table — search term, expense type, category, and tag filters all narrow both the table and the cards together. Previously the cards were computed via a separate, unfiltered, date-range-only server query, so applying a table filter never changed the displayed totals.

- **Given** the Expenses page with a mix of direct-cost and operating-expense records, **When** an admin applies a filter (search, type, category, or tag) that narrows the visible rows, **Then** the Total Direct Costs, Total Operating Expenses, and Total Expenses cards recompute from exactly the filtered subset shown in the table, not the full unfiltered date range.
- **Given** no filter is applied, **When** the page renders, **Then** the summary cards equal the sum of every row in the selected date range, unchanged from prior behaviour.

#### REQ-FIN-010 — Refunds report · **Should** · regression

**Source:** `app/dashboard/finance/refunds`, `services/refund-report-service.ts`; cross-ref REQ-PAY-011.
**Behaviour:** `/dashboard/finance/refunds` (manager, admin, super-admin) shows, for a date range, refund totals, totals by type (full, partial), counts by status and totals by approver, computed from the `Refund` rows.

- **Given** three processed refunds in the week, **Then** the report total equals their sum and the by-type and by-approver rows add up to it.

---

## Feature Area 17 — Reports & Analytics (REPORT)

**Fixtures/env:** Admin/super-admin session; orders with mixed payment methods spanning ≥2 business days; business-day cutoff configured.

#### REQ-REPORT-001 — Daily report accuracy · **Should** · regression

**Source:** `app/actions/reports/report-actions.ts:11` (admin+ :19); cross-ref REQ-013 (payment accuracy), REQ-014 (reconciliation)

- **Given** a day's orders, **When** an admin generates the daily report, **Then** totals, a payment-method breakdown, discrepancies and a reconciliation summary render and reconcile to the orders.
- **Given** the Main Categories registry contains ordered categories, **When** an admin generates a Daily or date-range financial report, **Then** revenue, COGS, gross-profit, charts, and exports show each configured category distinctly in registry order; a historical order whose sale-time slug is no longer configured is explicitly labelled as unmapped rather than merged into another category.
- **Given** the same menu item is sold at more than one price within the selected date/range (e.g. a half-portion line and a full-portion line, or a mid-range menu price change), **When** the Daily or date-range report renders that item's category breakdown, **Then** the item's "line total" and the category's total revenue equal the sum of each order line's own price × quantity — never a single price (whichever line was encountered first) multiplied by the combined quantity across all lines. The same per-line summation applies to the costs table's costPerUnit/line total (REQ-100).
- **Given** the same menu item is sold at more than one portion size (`portionSize`: full/half/quarter) within the selected date/range, **When** the Daily or date-range report renders that item's revenue/costs rows, **Then** each portion size appears as its own row (e.g. "Peppered Meat" and "Peppered Meat (Half)"), each with the correct per-portion unit price/costPerUnit and quantity — portion sizes are never blended into one row with a weighted-average price that doesn't match any actual sale price (REQ-101). A mid-window menu price change on a _single_ portion size still sums into one row per REQ-100's per-line summation above; only a distinct `portionSize` splits the row.

#### REQ-REPORT-002 — Business-day cutoff · **Should** · regression

**Source:** cross-ref REQ-025 (`e2e/business-day-cutoff.spec.ts`)

- **Given** an order created before the configured cutoff, **When** the daily report groups orders, **Then** it is attributed to the prior business day.
- **Given** paid orders spanning a configured WAT cutoff, **When** an admin selects the same range in Daily, profitability, and per-main-category reports, **Then** each report uses the same business-day attribution.
- **Given** an admin selects Today, Yesterday, Last 7 Days, or a custom date range in the Daily Report, **When** the report is generated before or after the configured cutoff, **Then** the selected labels resolve to inclusive business-date labels consistently, with Today and Yesterday adjacent, Last 7 Days containing exactly seven labels, and custom-range totals matching the equivalent single-business-date reports.

#### REQ-REPORT-003 — Profitability report · **Could** · extended

**Source:** `app/actions/admin/profitability-analytics-actions.ts:15`

- **Given** orders with cost data, **When** an admin runs the profitability report for a range, **Then** per-item/category revenue−COGS−overhead breakdown renders.
- **Given** an order item captured at sale time, **When** its menu item is later moved to a different category, **Then** profitability and per-main-category reports retain the sale-time category attribution; legacy rows without that snapshot are visibly identified as fallback data rather than presented as historical fact.
- **Given** an admin selects a category and business-date range, **When** the profitability report renders, **Then** the summary, item, category, order-type, and daily figures are consistently scoped and the category breakdown is populated.

#### REQ-REPORT-004 — Export · **Could** · extended

**Source:** `report-actions.ts`

- **Given** a generated report, **When** the admin exports PDF/Excel/CSV, **Then** a file downloads with the same dynamic category labels and figures as the on-screen report.

#### REQ-REPORT-005 — Revenue consistency · **Should** · regression

**Source:** `e2e/dashboard-revenue.spec.ts`

- **Given** the same date, **When** comparing the dashboard overview revenue with the daily report, **Then** the figures agree.

#### REQ-REPORT-006 — Written-off (bad debt) report section · **Should** · regression

**Source:** `services/financial-report-service.ts`; cross-ref REQ-098.
**Behaviour:** Written-off orders (`paymentStatus: 'written-off'`) are already excluded from `totalRevenue`/`orderCount` with no query change, since the existing revenue queries filter strictly on `paymentStatus: 'paid'`. This requirement adds an explicit "Written off (bad debt)" section to the daily/period report output — count and total amount, sourced from written-off orders within the reported business-date range — so a write-off-driven revenue reduction is visible and explained on the report itself rather than a silent, unexplained drop.

- **Given** a report range containing one or more written-off orders, **When** an admin generates the daily or period report, **Then** a "Written off (bad debt)" section shows the count and total amount of those orders, and they remain excluded from `totalRevenue`/`orderCount`.
- **Given** a report range containing no written-off orders, **When** an admin generates the report, **Then** the "Written off (bad debt)" section shows zero/count, not omitted entirely — so its absence is never ambiguous with "not implemented."

#### REQ-REPORT-007 — Current Cash Position section + dedicated page · **Should** · regression

**Source:** `services/cash-position-service.ts`; `components/features/reports/cash-position-section.tsx`; `app/dashboard/finance/cash-position/`; `models/cash-position-adjustment-model.ts`; cross-ref REQ-FIN-003 (payment method), REQ-FIN-008 (cash deposits)

**Behaviour:** "Current Cash Position" is a live, real-time figure — the till balance as of right now — computed as opening position (carried forward from a super-admin-entered opening balance) + cash sales in − cash-method transferred expenses out − transferred cash deposits out + any adjustments recorded today = current position. It is deliberately **decoupled from any report's selected date/range**: the Daily Report's date picker never changes what this figure shows, since a section titled "Current" means now, not "as of whatever period is selected" (amended post-UAT — see `compliance/plans/REQ-106/implementation-plan.md` § "Requirements gap accepted (amended post-UAT, iteration 2)"). Computed on demand from source collections (no persisted running counter), mirroring how `paymentBreakdown`/`tipsBreakdown`/`operatingExpenses` are already computed fresh per request. Cash tips are excluded — only sale revenue (`paymentBreakdown.cash`) counts as cash in. A dedicated `/dashboard/finance/cash-position` page shows the same live balance plus a full audit ledger.

- **Given** the Daily Report, **When** it renders, **Then** a "Current Cash Position" section is always shown — including a defined empty state ("Opening balance not yet set") before any opening balance has been recorded, never omitted entirely.
- **Given** the Daily Report is viewed for any date or range (past, present, or a multi-day span), **When** the Current Cash Position section renders, **Then** it always shows the live position as of now, never the closing position or accumulated movement of whichever date/range the rest of the report is scoped to.
- **Given** a cash-method pending expense group is approved and transferred, **When** the current position is computed, **Then** it reflects the deduction from that transfer's date onward.
- **Given** a transfer-method pending expense group is approved and transferred, **When** the current position is computed, **Then** it is unaffected — only cash-method expenses touch the till.
- **Given** a super-admin, **When** they record a cash position adjustment (the initial opening balance or a later correction), **Then** the position updates immediately (including on the same business day it was recorded) and the adjustment appears in an audit-trail list showing who, when, the amount, and an optional reason.
- **Given** no opening balance has ever been set, **When** the Current Cash Position is computed, **Then** it explicitly states the position is not yet tracked, never a misleading ₦0.
- **Given** the need to verify how the current figure was derived, **When** an admin/super-admin opens the dedicated Cash Position page, **Then** they see the live balance, total cash sales in since opening, and a reverse-chronological, itemized list of every transferred cash-method expense, transferred cash deposit, and manual adjustment composing it (cash sales are shown as a single rolled-up total, not itemized per sale — that detail belongs to the Daily/Range Report's own revenue breakdown).
- **Given** the Cash Position page's ledger contains more entries than fit on one page, **When** it renders, **Then** the entries are paginated with Previous/Next controls and a "Page X of Y (N total)" indicator; the controls never render when there are zero entries, and navigating pages never errors (amended post-UAT — see `compliance/plans/REQ-106/implementation-plan.md` § "Requirements gap accepted (amended post-UAT, iteration 3)").

#### REQ-REPORT-008 — Daily report: unpaid items and unallocated payments · **Must** · critical

**Source:** `services/financial-report-service.ts`, `components/features/reports/profit-section.tsx`; cross-ref REQ-139 (#990)

- **Given** items consumed but not yet paid (on open tabs or standalone orders), **When** the Daily Report renders, **Then** under Total Revenue "Unpaid menu items" appear as separate lines by main category, not added into received revenue, and their cost is in Cost of Goods Sold in the "– X Costs" lines with unpaid cost distinguishable.
- **Given** unpaid items exist, **Then** an unpaid list shows order number, tab (blank for standalone orders), item, quantity, amount and main category, each linking to its order/tab, and Net profit shows a note of how much relates to unpaid items.
- **Given** payments with no item allocation, **Then** they appear on a separate "Unallocated payments" line with a link, so the report reconciles to Total Revenue.

#### REQ-REPORT-009 — Daily report: revenue from prior days · **Must** · critical

**Source:** `services/financial-report-service.ts`, `components/features/reports/revenue-section.tsx`; cross-ref REQ-139 (#990)

- **Given** items sold on an earlier business day and paid by a partial payment on the report's day, **When** the Daily Report renders, **Then** the P&L shows one line per tab (or per order not on a tab) with a link and the amount, no individual items, a sub-total, and the sub-total is added into that day's Total Revenue.
- **Given** the Revenue section, **Then** a "Revenue from prior days" group by main category lists each item with item, price, quantity and total, and its total equals the P&L sub-total.
- **Given** a tab with items sold on different days, **Then** only earlier-day items paid on the report day are in the cross-day line; same-day items count as same-day revenue or unpaid; every item appears in exactly one bucket.
- **Given** a date-range report or Excel/CSV export, **Then** the same figures are shown, with the order/tab number in its own column in the export.

---

## Feature Area 18 — Rewards Configuration (REWMGT)

**Fixtures/env:** Admin/super-admin session (gate: `rewardsAndLoyalty`); for free-item rules a target menu item. **No E2E spec currently exists for this area** (see [Appendix A](#appendix-a--assumptions--ambiguities)).

#### REQ-REWMGT-001 — Reward rule CRUD · **Should** · regression

**Source:** `app/actions/admin/reward-rules-actions.ts:95` (create, `requireAdmin` :100; Zod schema :33; rewardType enum :54; campaign dates :56)
**Behaviour:** Create/edit a rule with name, spend threshold, reward type (discount-percentage/discount-fixed/free-item/loyalty-points), reward value, probability, validity days, optional campaign dates and `maxRedemptionsPerUser`. New rules default active.

- **Given** the rule form, **When** a super-admin saves a valid transaction rule, **Then** it appears active in the rules list; an end date ≤ start date, or a free-item rule without a target item, errors.

#### REQ-REWMGT-002 — Social (Instagram) rule · **Could** · extended

**Source:** `reward-rules-actions.ts:42` (`triggerType` incl. `social_instagram`), `:43` (`socialConfig`: hashtag, minViews, postsRequired, windowDays); cross-ref REQ-046

- **Given** a social rule, **When** optional social fields are left blank and Period Type untouched, **Then** it still saves; a `0` posts-required cadence is rejected naming `socialConfig.postsRequired`.

#### REQ-REWMGT-003 — Issued rewards · **Could** · extended

**Source:** `issued-rewards-actions.ts`, `app/dashboard/rewards/issued/page.tsx`

- **Given** issued rewards, **When** an admin filters by status/type and exports CSV, **Then** the filtered set lists and exports; manual issue/expire act on a record.

#### REQ-REWMGT-004 — Templates · **Could** · extended

**Source:** `app/dashboard/rewards/templates/page.tsx:111`

- **Given** a non-free-item template, **When** the admin clicks "Use Template", **Then** a rule is created from it; free-item templates prompt manual setup rather than creating a rule.

---

## Feature Area 19 — Settings & Configuration (SETTINGS)

**Fixtures/env:** Super-admin session; existing Settings/SystemSettings; for admin CRUD a spare username.

#### REQ-SETTINGS-001 — Fees/delivery/hours config · **Should** · regression

**Source:** `app/dashboard/settings/page.tsx`, `SettingsForm`, `app/api/settings/route.ts`.

- **Given** the settings hub, **When** a super-admin changes service fee % / delivery toggles / business hours and saves, **Then** the change persists and is reflected in checkout and the public settings endpoint.

#### REQ-SETTINGS-002 — Admin management · **Should** · regression

**Source:** `app/actions/admin/admin-management-actions.ts:11` (create, `requireSuperAdmin` :21), `:79` (reset password); roles are created and edited per REQ-AUTHA-006 (REQ-119)

- **Given** the admins page, **When** a super-admin creates an admin with a role + permissions, **Then** that admin can log in; a duplicate username errors; password reset returns a one-time temp password.
- **Given** the admins page, **When** a super-admin edits a member's roles, **Then** the change is saved with an audit row (REQ-AUTHA-006); an admin who is not a super-admin cannot grant `admin` or `super-admin`.

#### REQ-SETTINGS-003 — API keys · **Should** · regression

**Source:** `app/dashboard/settings/api-keys/page.tsx` (`requireSuperAdmin`), `services/api-key-service.ts:54`

- **Given** the API-keys page, **When** a super-admin creates a key with chosen scopes, **Then** the key string is shown once and stored hashed; revoking it disables future use.

#### REQ-SETTINGS-004 — Data-deletion requests · **Could** · extended

**Source:** `app/dashboard/settings/data-requests/`; cross-ref REQ-027

- **Given** a pending deletion request, **When** a super-admin approves it, **Then** the customer's `accountStatus` becomes `deleted` and it is audit-logged.

#### REQ-SETTINGS-005 — `incidentsAccess` admin permission · **Should** · regression

**Source:** `interfaces/admin-permissions.interface.ts` (`IAdminPermissions.incidentsAccess`), `components/features/admin/dashboard-nav.tsx`, `components/features/admin/permissions-editor.tsx`; cross-ref REQ-066 AC10, REQ-INV-012
**Behaviour:** `IAdminPermissions` includes `incidentsAccess: boolean`. The three role presets (`DEFAULT_ADMIN_PERMISSIONS`, `CSR_DEFAULT_PERMISSIONS`, `SUPER_ADMIN_PERMISSIONS`) default it to `true`. The three read sites (admin-login + permissions-editor + dashboard-nav) **soft-default** to `true` when the key is missing on a User document — legacy users without the field still see the nav link, no data backfill required. The field gates the "Incidents" main-nav item.

- **Given** a newly-created admin with the default preset, **When** they log in, **Then** the dashboard nav includes the "Incidents" link and `/dashboard/incidents` is reachable.
- **Given** a User document predating REQ-066 (the `incidentsAccess` key is missing), **When** the user logs in, **Then** the soft-default of `true` applies and the nav link still appears (no schema migration was run).
- **Given** a super-admin who toggles `incidentsAccess: false` for a specific admin via the permissions editor, **When** that admin reloads, **Then** the "Incidents" nav link is hidden and direct access to `/dashboard/incidents` is denied.

#### REQ-SETTINGS-006 — Staff alert rules · **Should** · regression

**Source:** `components/features/admin/notification-settings-form.tsx`, `app/dashboard/settings/*`, `services/system-settings-service.ts`; cross-ref REQ-122.
**Behaviour:** Settings, Notifications, "Staff alerts" stores per notification type the in-app roles, WhatsApp delay, WhatsApp roles, escalation delay, escalation roles, named users and quiet hours (in-app only during quiet hours), with defaults: order (kitchen and csr in-app, WhatsApp on-shift csr at 5 minutes, escalate to manager at 10), booking and event (csr and admin in-app, on-shift csr at 10, admin at 30), support (csr in-app, on-shift csr at 10, admin at 30), refund (manager in-app, manager at 10, super-admin at 60).

- **Given** no changes, **Then** the defaults above apply.
- **Given** an admin sets the booking WhatsApp delay to 15 minutes, **Then** the escalation job uses 15.

#### REQ-SETTINGS-007 — WhatsApp message switches · **Must** · regression

**Source:** `components/features/admin/whatsapp-notification-switches.tsx`, `app/actions/admin/notification-settings-actions.ts`, `services/system-settings-service.ts`; cross-ref REQ-125, REQ-WA-016.
**Behaviour:** Settings, Notifications, "WhatsApp messages" shows a master switch and one switch per notification group. Each shows its purpose, why it matters and the consequences of switching it off. Sign-in PIN, Order cancelled and Refund processed each have a switch like the others (REQ-142). Switching off the sign-in PIN, staff alerts, payment reminders, order status updates, order cancelled or refund processed asks for confirmation that repeats the consequences; for the sign-in PIN it states that customers cannot sign in. Admin and super-admin only; every change is audit-logged (who, key, before, after). Suppressed sends are filterable in the notification log.

- **Given** an admin opens the section, **Then** every switch, including Sign-in PIN, Order cancelled and Refund processed, shows purpose, importance and consequences, and none is locked.
- **Given** an admin switches off payment reminders, **When** they confirm the dialog, **Then** the setting is saved and an audit entry exists.
- **Given** a csr, kitchen or customer session, **When** they call the settings action, **Then** it is rejected.

---

#### REQ-SETTINGS-008 — WhatsApp as an admin notification channel · **Should** · regression

**Source:** `components/features/admin/notification-settings-form.tsx`, `services/system-settings-service.ts`, `lib/scheduled-jobs.ts`; cross-ref REQ-SETTINGS-007, REQ-WA-022, REQ-131.
**Behaviour:** Notification settings has an "Admin WhatsApp" switch (off by default). When on, the daily incident summary and incident alerts are also sent to each admin's verified alert number through the existing `staff_alert` template. Admins are users whose roles include admin or super-admin, or, for an account with no roles list, whose legacy role is one of them. The WhatsApp copy of the summary is sent at most once in 20 hours, even when the server restarts. Super-admin only, like the rest of Notification settings; changes to this switch are audit-logged.

- **Given** the switch is on, **When** the daily incident summary or an incident alert is sent, **Then** an admin with a verified alert number also receives it on WhatsApp.
- **Given** the switch is off, **Then** no admin WhatsApp message is sent for those events.
- **Given** an admin with no verified alert number, **Then** they are skipped and the other channels are unaffected.
- **Given** the summary was sent on WhatsApp 1 hour ago, **When** the server restarts and the summary job runs, **Then** no second WhatsApp summary is sent.
- **Given** an admin account with only the legacy `role: admin`, **Then** it receives the summary like an account with `roles: [admin]`.
- **Given** a csr or customer session, **When** they call the settings action, **Then** it is rejected.

#### REQ-SETTINGS-009 — Maximum ring time for the staff alert sound · **Should** · regression

**Source:** `components/features/admin/alert-sound-settings-form.tsx`, `app/actions/staff-notifications/staff-notification-actions.ts`, `services/staff-notification-service.ts` (SystemSettings key `staff-alert-sound`); cross-ref REQ-143, REQ-DASH-009.
**Behaviour:** Settings has a "Maximum ring time" (whole minutes, 0 to 120; default 0, meaning ring until acknowledged). When it is above 0, a ring that has lasted that long in a tab stops by itself and the alerts stay unacknowledged; a newer alert starts a new ring. Invalid values are rejected with a message and not saved. Every change keeps history (value, user, time). Only admin and super-admin can read or change it through the settings actions; every staff role receives the value with their notification list. The help text states that a frozen or closed browser tab cannot ring.

- **Given** no setting saved, **Then** the ring lasts until acknowledged.
- **Given** an admin saves 2 minutes, **When** an alert stays unacknowledged for more than 2 minutes in a tab, **Then** that tab stops ringing and the count is unchanged.
- **Given** an admin enters 121, -1 or 1.5, **Then** it is rejected and the stored value is unchanged.
- **Given** a csr or kitchen session, **When** they call the settings save action, **Then** it is rejected.

---

## Feature Area 20 — Audit Logs (AUDIT)

**Fixtures/env:** Super-admin session; perform an auditable action (e.g. price override) to generate an entry.

#### REQ-AUDIT-001 — Admin actions are logged · **Should** · regression

**Source:** `app/dashboard/audit-logs/page.tsx`, `AuditLogService.getLogs`
**Behaviour:** Admin actions (create/update/delete/approve/cancel across user/menu/order/inventory/expense/reward/settings/tab) write `userId/userEmail/userRole/action/resource/resourceId/details/ipAddress/createdAt`, visible in the audit-logs table (newest first, action-coloured).

- **Given** an admin performs a price override, **When** they open `/dashboard/audit-logs`, **Then** a matching entry appears with the actor, action and timestamp.
- **Given** a staff member with no email (an email is optional for staff) processes an order, **When** the change is written to the audit log, **Then** the entry records a non-empty identity (email, then name, then phone, then `user:<id>`) and the change completes without an error. (REQ-143 AC14)

---

## Feature Area 21 — Public REST API (API)

**Fixtures/env:** An API key with known scopes (create via settings or seed); run API tests **serially** to stay under 30 req/min. Response envelope from `lib/api-response.ts`.

#### REQ-API-001 — Auth required · **Must** · smoke

**Source:** `lib/api-key-validator.ts:39` (`authenticateRequest`); cross-ref REQ-007 (`requirements-verification.spec.ts:610`)

- **Given** a protected endpoint (e.g. `GET /api/public/orders`), **When** called without a key, **Then** 401 `{success:false,error:"Unauthorized…"}`.

#### REQ-API-002 — Scope enforcement · **Must** · smoke

**Source:** `api-key-validator.ts` (`requiredScopes.every…`)

- **Given** a key lacking `orders:write`, **When** it POSTs `/api/public/orders`, **Then** 403 forbidden.

#### REQ-API-003 — Response envelope · **Must** · regression

**Source:** `lib/api-response.ts:9`

- **Given** any successful public call, **When** it returns, **Then** the body is `{success:true,data,meta:{…,timestamp}}` (with pagination meta on lists).

#### REQ-API-004 — Health unauthenticated · **Should** · smoke

**Source:** `app/api/public/health/route.ts`

- **Given** no key, **When** calling `GET /api/public/health`, **Then** 200 with `{status,service,version,uptime}`.

#### REQ-API-005 — Rate limiting · **Should** · regression

**Source:** `lib/rate-limiter.ts:82` (`moderate` 30/min for `/api/public/*`)

- **Given** >30 requests/min from one client, **When** the limit is exceeded, **Then** 429 with a `Retry-After` header.

#### REQ-API-006 — Per-group contracts · **Should** · regression

**Source:** `app/api/public/**` (menu, orders, tabs, payments, inventory, customers, rewards, sales, settings, audit-logs, admins)
**Behaviour:** Each group enforces its scope and validates inputs (400 on missing/invalid fields, 404 on unknown id). E.g. `GET /api/public/menu` paginates (default 25, max 100) with `mainCategory`/`category`/`q`; `POST /api/public/orders` validates the order body.

- **Given** `menu:read`, **When** calling `GET /api/public/menu?limit=10`, **Then** 200 with ≤10 items and pagination meta.
- **Given** `menu:read` (REQ-075, BREAKING), **When** calling `GET /api/public/menu/categories`, **Then** 200 with envelope `{ success, data: { mainCategories: [{ slug, label, order, subCategories[] }] }, meta: { timestamp } }`. This supersedes the pre-REQ-075 envelope `{ success, data: { drinks: string[], food: string[] }, meta }` exposed under REQ-071 and is intentionally not back-compatible; clients pinned to the old shape must migrate when REQ-075 ships.

#### REQ-API-007 — Customer-scoped keys bound to a user; server totals on order create · **Must** · regression

**Source:** `app/api/public/orders/route.ts`, `models/api-key-model.ts`

- **Given** a customer-role API key bound to a `userId`, **When** it posts an order, **Then** the order is created through `createCustomerOrder` for that user with channel `public_api` and client-supplied totals are ignored; **Given** a key with no role or an unbound customer key, **Then** order writes are refused; a staff-role key keeps the staff path.

#### REQ-API-008 — Public API: a signed-in session holds the scopes of its role · **Must** · regression

**Source:** `lib/api-key-validator.ts`, `lib/api-response.ts`, `constants/api-key-scopes.ts`; cross-ref REQ-120, #1022.
**Behaviour:** When a public API call carries no API key, the signed-in session is checked against the route's required scopes using the scopes of the session's roles (the same table API keys of those roles use, plus a session-only manager entry: the csr scopes and `inventory:read` and `analytics:read`). A session with several roles holds the union of their scopes. A session whose roles lack a required scope gets 403; a role with no scope table (kitchen) holds none. A route that requires no scopes accepts any signed-in session.

- **Given** a signed-in customer, **When** they call a route needing `settings:write`, `menu:write`, `inventory:write`, `customers:write` or `tabs:write`, **Then** the answer is 403 and nothing changes.
- **Given** a super-admin session, **When** it calls `PATCH /api/public/settings`, **Then** it is allowed; **Given** an admin or csr session, **Then** it is refused.
- **Given** a manager session, **When** it calls a route needing `inventory:read` or `tabs:write`, **Then** it is allowed; **When** it needs `menu:write` or `settings:write`, **Then** it gets 403.
- **Given** a customer, **When** they read the menu or their orders, **Then** the call works.

---

## Feature Area 22 — Real-time (Socket.IO) (RT)

**Fixtures/env:** Running app server (Socket.IO in-process at `/api/socket`); two clients (kitchen subscriber + order subscriber).

#### REQ-RT-001 — Order status broadcast · **Could** · extended

**Source:** `lib/socket-server.ts:108` (`emitOrderStatusUpdate` → `order-${orderId}`), `hooks/use-order-socket.ts`

- **Given** a client joined to an order room, **When** the order status changes server-side, **Then** the client receives an `order-status-update` event with the new status.

#### REQ-RT-002 — New-order broadcast to kitchen · **Could** · extended

**Source:** `lib/socket-server.ts:134` (`emitNewOrder` → `kitchen-display`)

- **Given** a kitchen-display subscriber, **When** a new order is created, **Then** it receives a `kitchen:new-order` event with order summary.

#### REQ-RT-003 — Order-updated payload carries top-level status · **Must** · regression

**Source:** `lib/socket-emit-helper.ts` (`emitOrderUpdatedEvent`), `components/features/kitchen/kitchen-order-grid.tsx`, `components/features/admin/order-queue.tsx`; cross-ref REQ-083.
**Behaviour:** The `order:updated` socket payload carries a top-level `status` field (not only nested in `updates.status`). The kitchen display grid uses this top-level status to update the order in-place. When an order transitions to a terminal status (completed, cancelled), the order is removed from the kitchen display store rather than updated — preventing a `router.refresh()` race that previously reverted the status to its pre-terminal value. The admin order queue subscribes to `order:updated` events for real-time status synchronisation.

- **Given** an order in a non-terminal status on the kitchen display, **When** a `order:updated` event arrives, **Then** the grid updates the order's status in-place using the top-level `status` field without a full page reload.
- **Given** an order marked completed or cancelled, **When** the `order:updated` event arrives, **Then** the order is removed from the kitchen display store immediately and does not reappear.
- **Given** the admin order queue page is open, **When** an order's status changes server-side, **Then** the queue updates in real-time via socket subscription without a manual refresh.

---

## Feature Area 23 — Payments & Webhooks (PAY)

**Fixtures/env:** Monnify stubbed at the boundary; ability to POST a correctly-signed (and a wrongly-signed) webhook payload; an order in pending payment.

#### REQ-PAY-001 — Payment init · **Should** · regression

**Source:** `app/api/public/payments/route.ts` (scope `payments:write`)

- **Given** a pending order, **When** payment is initialized, **Then** the response returns a checkout URL + `paymentReference` and the provider.

#### REQ-PAY-002 — Monnify webhook · **Should** · regression

**Source:** `app/api/webhooks/monnify/route.ts:24` (`validateWebhookSignature`)

- **Given** a valid Monnify webhook for an order, **When** received with a correct hash, **Then** the order's `paymentStatus`/`transactionReference`/`paidAt` update and an audit entry is written.

> ⚠ **Resolved (#117 P0#1):** webhook handlers now have an idempotency guard via `lib/webhook-idempotency.ts` `recordWebhookEvent()` — replayed events are deduplicated and do not re-deduct inventory or re-grant points/rewards. See REQ-PAY-002.

#### REQ-PAY-003 — Reject invalid signature · **Must** · regression

**Source:** `app/api/webhooks/{monnify,whatsapp,paystack}/route.ts` (HMAC; WhatsApp `x-hub-signature-256` :8)

- **Given** a webhook with a bad signature, **When** received, **Then** it is rejected and no order changes.
- (REQ-123: the Paystack signature is verified over the raw request body, see REQ-PAY-007.)

#### REQ-PAY-004 — Tab partial payments · **Should** · regression

**Source:** `tabs/[tabId]/page.tsx`; cross-ref REQ-012

- **Given** an open tab, **When** a partial payment is recorded, **Then** the remaining balance reduces and the payment lists on the tab.

#### REQ-PAY-005 — Customer orders always pay through Paystack · **Must** · regression

**Source:** `services/payment-service.ts`, `services/paystack-service.ts`, `app/actions/payment/payment-actions.ts`; cross-ref REQ-123, REQ-CHECKOUT-010.
**Behaviour:** An order with `origin='customer'` is initialised with Paystack whatever the `activeProvider` setting says, and the order stores `paymentProvider='paystack'`. Staff, tab and express orders keep the existing provider routing. `verifyPayment` verifies an order with the provider stored on it.

- **Given** `activeProvider` is Monnify, **When** a customer order is initialised, **Then** the Paystack hosted checkout URL is returned and `paymentProvider='paystack'` is stored.
- **Given** a staff-created order, **When** payment is initialised, **Then** the provider is chosen exactly as before.

#### REQ-PAY-006 — Stable Paystack reference and checkout URL · **Must** · regression

**Source:** `app/actions/payment/payment-actions.ts`, `models/order-model.ts` (`paymentReference`, `checkoutUrl`, `paystackAccessCode`); cross-ref REQ-123.
**Behaviour:** The Paystack transaction is created once per order; `paymentReference`, `checkoutUrl` and the access code are stored. A repeated `initializePayment` for an unpaid order returns the same URL and does not call Paystack again, unless Paystack reports the transaction expired or abandoned, in which case it is re-initialised. When the account has no email, the placeholder `<phone>@customers.wawagardenbar.com` is sent, because Paystack requires an email.

- **Given** an unpaid customer order, **When** `initializePayment` is called twice, **Then** the same `paymentReference` and `checkoutUrl` are returned and Paystack is called once.
- **Given** an account with no email, **When** the transaction is created, **Then** Paystack receives `<phone>@customers.wawagardenbar.com`.

#### REQ-PAY-007 — Paystack webhook: raw-body signature, lookup before dedup, amount check · **Must** · regression

**Source:** `app/api/webhooks/paystack/route.ts`, `lib/webhook-idempotency.ts`; cross-ref REQ-049, REQ-PAY-003, REQ-123.
**Behaviour:** The handler reads the raw body and verifies `x-paystack-signature` as HMAC-SHA512 over that body (constant-time compare) before parsing it. It finds the order (or tab) by reference first; an unknown reference returns 404 and writes no dedup row, so Paystack retries. For an order, the webhook `amount` (kobo) must equal `round(total*100)`; otherwise the order is marked `payment_mismatch`, an Incident is created and the order is not confirmed. Only then is the dedup row written and the payment processed (REQ-PAY-008). A replay changes nothing.

- **Given** a valid `charge.success` for a customer order, **When** it is received, **Then** the order is paid and confirmed once.
- **Given** a replay of the same event, **When** it is received, **Then** nothing is processed twice.
- **Given** an amount that differs from the order total, **When** it is received, **Then** the order is `payment_mismatch`, an Incident exists and the order is not confirmed.
- **Given** an unknown reference, **When** it is received, **Then** the response is 404 and no dedup row exists.

#### REQ-PAY-008 — One idempotent `markOrderPaid` · **Must** · regression

**Source:** `services/order-service.ts` (`markOrderPaid`), `app/actions/payment/payment-actions.ts` (`verifyPayment`), `app/api/webhooks/paystack/route.ts`; cross-ref REQ-122, REQ-WA-002, REQ-123.
**Behaviour:** `markOrderPaid(orderId, source)` is the only path that marks a customer order paid; the Paystack webhook, `verifyPayment` (redirect return) and `OrderService.updatePaymentStatus('paid')` all use it. It atomically sets `paymentStatus='paid'`, `status='confirmed'`, `paidAt` and `businessDate`, and only the call that wins the update awards rewards, raises the staff alert, emits the kitchen new-order event and sends the customer `order_confirmation` then `receipt` through `NotificationService.send`. Later calls are no-ops.

- **Given** a verified payment, **When** the webhook and the redirect both mark the order paid, **Then** the kitchen event is emitted once and `order_confirmation` and `receipt` are each logged once.
- **Given** the customer returns from Paystack, **When** `/orders/[orderId]` loads, **Then** one confirmation view shows the live status with no redirect chain.

#### REQ-PAY-009 — Unpaid customer orders expire after 30 minutes · **Must** · regression

**Source:** `lib/scheduled-jobs.ts`; cross-ref REQ-123.
**Behaviour:** A scheduled job finds customer orders still unpaid 30 minutes after creation. For each it first asks Paystack; if the transaction succeeded it runs `markOrderPaid`, otherwise it sets `status='cancelled'` and `cancelReason='payment_timeout'`. No kitchen event and no customer message is sent. Staff orders and paid orders are never touched. The job can be switched off with `ENABLE_UNPAID_ORDER_EXPIRY=false`.

- **Given** a customer order unpaid after 30 minutes, **When** the job runs, **Then** it is cancelled with `payment_timeout`.
- **Given** a customer order that Paystack reports as paid, **When** the job runs, **Then** it is marked paid and not cancelled.

#### REQ-PAY-010 — One `payment_link` message for an abandoned payment · **Should** · regression

**Source:** `lib/scheduled-jobs.ts`, `lib/whatsapp-template-params.ts` (`paymentLinkParams`), `docs/whatsapp-templates/payment_link.json`; cross-ref REQ-WA-002, REQ-123.
**Behaviour:** A customer order still unpaid 5 minutes after creation, and not yet expired, gets exactly one `payment_link` template message carrying the first name, the amount, the minutes left before expiry and the stable Paystack access code for the "Pay now" button. `paymentLinkSentAt` records the send. The message follows the consent gate in REQ-WA-002 and is held as `held_template_pending` until the template is approved on the environment.

- **Given** no payment 5 minutes after checkout, **When** the job runs, **Then** one `payment_link` is logged with the stable URL.
- **Given** the link was already sent, **When** the job runs again, **Then** nothing more is sent.

#### REQ-PAY-011 — Paystack refund client, ledger and webhooks · **Must** · critical

**Source:** `services/paystack-service.ts` (`createRefund`), `models/refund-model.ts`, `services/refund-service.ts`, `app/api/webhooks/paystack/route.ts`, `lib/webhook-idempotency.ts`; cross-ref REQ-PAY-007, REQ-049.
**Behaviour:** `PaystackService.createRefund` calls Paystack `POST /refund` with the order's transaction reference (amount omitted for a full refund, in kobo for a partial one). Each request stores a `Refund` row (`pending`). The Paystack webhook, after the raw-body signature check and a de-duplication row, handles `refund.processed` (row `processed`, order `refunded` or `partially_refunded`) and `refund.failed` (row `failed`, staff alerted). A refund for an unpaid order, or more than paid minus already refunded, is refused.

- **Given** a paid Paystack order, **When** a full refund is requested, **Then** one `Refund` row `pending` exists and Paystack receives the transaction reference without an amount.
- **Given** `refund.processed` for that reference, **Then** the row is `processed`, the order is `refunded` and the same event delivered again changes nothing.
- **Given** `refund.failed`, **Then** the row is `failed`, the order stays `paid` and staff are alerted.
- **Given** a refund larger than the unrefunded balance, **Then** it is refused and nothing is sent to Paystack.

#### REQ-PAY-012 — Customer cancel before preparation: automatic full refund · **Must** · critical

**Source:** `services/refund-service.ts`, `services/order-service.ts` (`cancelOrder`), `app/actions/communication/communication-actions.ts`, order page cancel button; cross-ref REQ-PAY-008.
**Behaviour:** A signed-in customer may cancel their own paid order while its status is `pending` or `confirmed`. The order is cancelled once (inventory and reward points reversed by the existing cancel) and a full refund to the original payment is requested in the same operation. A second tap or a parallel request does not create a second refund. The old path that marked an order `refunded` without moving money is removed.

- **Given** a paid `confirmed` order, **When** the owner cancels, **Then** the order is `cancelled`, stock and points are reversed and one full `Refund` is requested.
- **Given** the cancel is submitted twice, **Then** exactly one refund exists.
- **Given** another customer's order, **Then** the cancel is refused.

#### REQ-PAY-013 — Cancel after preparation becomes a refund request · **Must** · critical

**Source:** `services/refund-service.ts`, `models/support-ticket-model.ts` (`refund` category), `app/dashboard/support/*`; cross-ref REQ-WA-011.
**Behaviour:** When a paid order is past `confirmed` the customer's cancel creates a support ticket with `category='refund'` linked to the order and no money moves. The customer is told it went to the manager. A manager, admin or super-admin approves (full or a partial amount) or rejects it with a reason; approval requests the refund, rejection messages the customer.

- **Given** a paid `preparing` order, **When** the customer cancels, **Then** a refund-request ticket exists, the order is unchanged and no `Refund` row exists.
- **Given** a refund request, **When** a manager approves a partial amount, **Then** a partial `Refund` is requested and the order becomes `partially_refunded` once Paystack confirms.
- **Given** a refund request, **When** a manager rejects it, **Then** the ticket is closed with the reason and the customer is messaged.

#### REQ-PAY-014 — Refunds are staff-gated · **Must** · critical

**Source:** `app/actions/admin/refund-actions.ts`, `lib/roles.ts` (`hasAnyRole`), `app/dashboard/orders/[orderId]`.
**Behaviour:** The order-detail Refund action (full or partial amount with a reason) and the Approve/Reject buttons are offered, and enforced server-side, only to `manager`, `admin` and `super-admin`. A `csr`, kitchen user, or customer session is refused. The old message "Cannot cancel paid orders. Please process a refund instead" links to the Refund action for Paystack orders; staff-created, tab, cash and manual-payment orders are unchanged.

- **Given** a `csr` without a manager role, **Then** no Refund or Approve control is shown and the server action refuses.
- **Given** a manager on a paid Paystack order, **When** they refund ₦2,000 with a reason, **Then** a partial `Refund` is requested and an audit-log entry records the actor and reason.
- **Given** a customer session calling a refund action, **Then** it is refused.

#### REQ-PAY-015 — Partial payments select the items they cover · **Must** · critical

**Source:** `services/tab-service.ts` (`recordPartialPayment`), `services/order-service.ts`, `components/features/admin/tabs/admin-pay-tab-dialog.tsx`; cross-ref REQ-139 (#990), REQ-PAY-004

- **Given** staff open the partial-payment dialog on a tab, **When** it renders, **Then** each still-unpaid item line has an unchecked checkbox; items covered by an earlier partial payment show as already paid and cannot be ticked.
- **Given** staff tick items, **When** the selection changes, **Then** the payment total is calculated automatically from the ticked items' amounts (price after discount, plus the item's share of `serviceFee` when the order has one); it is not typed in.
- **Given** a partial payment with no item ticked, or an amount that differs from the sum of the ticked items, **When** it is submitted, **Then** it is rejected with a specific inline error (a mismatch shows the expected total).
- **Given** every remaining unpaid item is ticked, **When** the payment is submitted, **Then** it settles the rest of the tab/order.

#### REQ-PAY-016 — Partial payments on a single order · **Must** · critical

**Source:** `services/order-service.ts`, `app/actions/payment/payment-actions.ts`; cross-ref REQ-139 (#990)

- **Given** an unpaid order that is not on a tab, **When** staff choose partial payment, **Then** the same item selection, auto-calculated total, validation and already-paid rules as REQ-PAY-015 apply and the order records the payment.

#### REQ-PAY-017 — Payment item allocation is persisted · **Must** · critical

**Source:** `models/tab-model.ts`, `models/order-model.ts`; cross-ref REQ-139 (#990)

- **Given** a partial payment is saved, **When** the record is read back, **Then** the payment row lists the items/quantities it covers and each order line carries its paid/unpaid state.
- **Given** a partial payment recorded before this change (no allocation), **When** it is read, **Then** it stays valid and is shown as "unallocated".

---

## Feature Area 24 — Security (SEC)

**Fixtures/env:** None beyond a running server (mostly unauthenticated assertions; covered today by `requirements-verification.spec.ts`).

#### REQ-SEC-001 — Security headers · **Must** · smoke

**Source:** `next.config.ts:5` (X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, CSP; HSTS in prod)

- **Given** any response, **When** inspected, **Then** X-Frame-Options=DENY, X-Content-Type-Options=nosniff and Referrer-Policy are present.

#### REQ-SEC-002 — Session cookie flags · **Should** · regression

**Source:** `lib/session.ts:18` (httpOnly, secure in prod, sameSite=lax, 7-day)

- **Given** a logged-in session, **When** the cookie is inspected, **Then** it is httpOnly and sameSite=lax (and Secure in production).

#### REQ-SEC-003 — CORS hardening · **Should** · regression

**Source:** `lib/cors.ts`; cross-ref REQ-047

- **Given** a cross-origin preflight, **When** the origin is not allow-listed, **Then** no `Access-Control-Allow-Origin` is echoed; a wildcard origin is never combined with credentials.

#### REQ-SEC-004 — Auth rate limit · **Should** · regression

**Source:** `lib/rate-limiter.ts` (`strict` 30/min for `/api/auth/*`), `lib/client-ip.ts`, `proxy.ts`; cross-ref #1042.
**Behaviour:** The limit is per trusted client address: the last `x-forwarded-for` entry the proxy appends (`TRUSTED_PROXY_HOPS`, default 1). `x-real-ip` and earlier entries are ignored.

- **Given** `/api/auth/*`, **When** the 31st request from one address hits within 60s, **Then** 429 with Retry-After.
- **Given** a client that sets `x-real-ip` or a leading `x-forwarded-for` entry to new values on each call, **Then** it is still counted against the trusted address.

---

## Feature Area 25 — Data Management & Privacy (PRIVACY)

**Fixtures/env:** None for the public pages; a customer + a deletion request for REQ-PRIVACY-002.

#### REQ-PRIVACY-001 — Public legal/privacy pages · **Should** · smoke

**Source:** `app/(public)/privacy`, `app/(public)/data-deletion`

- **Given** any visitor, **When** they open `/privacy` and `/data-deletion`, **Then** both load without authentication.

#### REQ-PRIVACY-002 — Data deletion request approval · **Could** · extended

**Source:** `app/(public)/data-deletion`, `settings/data-requests/`; cross-ref REQ-027

- **Given** a submitted deletion request, **When** a super-admin approves it, **Then** the user record is deleted and the customer's data is removed or anonymised as REQ-PRIVACY-005 describes (updated by REQ-131: approval previously deleted only the user record).

#### REQ-PRIVACY-003 — `/terms` public legal page · **Should** · smoke

**Source:** `app/(public)/terms`; cross-ref REQ-PRIVACY-001 (sibling public legal page, same route group/layout pattern)

- **Given** any visitor (authenticated or not), **When** they open `/terms`, **Then** the Terms of Service page loads without authentication, following the same `MainLayout`/`prose` styling as `/privacy`.

---

#### REQ-PRIVACY-004 — Data export covers the WhatsApp programme's data · **Must** · critical

**Source:** `app/api/user/export/route.ts`, `lib/customer-data-scope.ts`; cross-ref REQ-065, REQ-131.
**Behaviour:** The signed-in customer's export includes their bookings and refunds as well as the existing collections, and includes inbound messages and support tickets matched by the customer's verified phone as well as by user id. The phone is matched in every stored form of the same number (`+234…` on the account, `234…` as Meta stores a sender, `0…` as staff type it). Matching uses only the signed-in user's own id and verified phone.

- **Given** a customer with messages, a ticket, a booking, a refund and notification logs, **When** they export their data, **Then** every one of them appears in the file.
- **Given** an inbound message sent from the customer's verified phone before they had an account link, **When** they export, **Then** it appears.
- **Given** a message stored with the sender `2348011111111` and an account phone `+2348011111111`, **When** the customer exports, **Then** the message appears.
- **Given** another customer's records, **When** the first customer exports, **Then** none of them appear.
- **Given** no session, **Then** the export is refused (401).

---

#### REQ-PRIVACY-005 — Deletion removes or anonymises customer data · **Must** · critical

**Source:** `services/data-deletion-service.ts`, `app/dashboard/settings/data-requests/actions.ts`; cross-ref REQ-PRIVACY-002, REQ-131.
**Behaviour:** When a super-admin approves a deletion request, the customer's messages, notification logs, support tickets, bookings, rewards, points and any verified alert number are deleted. Orders, payments, tabs and refunds are kept for accounting with the person removed: the user reference, the guest name, phone and email, the order and item notes, the review, the delivery street and instructions, the table label, the bank account name and number on payments and the refund reason. Rows matched by phone are matched in every stored form of the number (REQ-PRIVACY-004). Refunds are unlinked from the customer's tickets before the tickets are deleted, so a retry after a partial failure still finds them. A customer with a verified phone is sent a confirmation on WhatsApp (the `support_reply` template) before the account is erased; a customer with an email also gets the email. The user record is deleted last. The action is audit-logged with counts per collection and no personal data.

- **Given** an approved deletion for a customer with messages, tickets, bookings and an order, **Then** the messages, tickets and bookings are gone and the order remains with no user reference and no guest contact details.
- **Given** an approved deletion, **Then** kept orders, payments and refunds hold no notes, review, table label, bank account name or number, or refund reason.
- **Given** a customer with a verified phone, **When** the deletion is approved, **Then** a WhatsApp confirmation is sent to that phone before the account is erased; **Given** an unverified phone, **Then** none is sent.
- **Given** a deletion, **Then** another customer's records are untouched.
- **Given** the action is run twice, **Then** the second run changes nothing and reports success.
- **Given** a non-super-admin, **When** they call the action, **Then** it is rejected.

---

#### REQ-PRIVACY-006 — Twelve-month retention of message content · **Must** · critical

**Source:** `services/messaging-retention-service.ts`, `lib/scheduled-jobs.ts`; cross-ref REQ-131.
**Behaviour:** A daily job clears `IncomingMessage.body` and `NotificationLog.templateParams` on rows older than 12 months and stamps `contentPurgedAt`. Rows, statuses, template keys and timestamps stay so counts and history remain. The job runs only when `ENABLE_RETENTION_PURGE` is on, processes in batches and is idempotent.

- **Given** an inbound message and a notification log 13 months old, **When** the job runs, **Then** their content is cleared, `contentPurgedAt` is set and the rows remain.
- **Given** rows 11 months old, **Then** they are untouched.
- **Given** the job runs a second time, **Then** nothing changes.
- **Given** `ENABLE_RETENTION_PURGE` is off, **Then** the job changes nothing.

---

## Feature Area 27 — WhatsApp Comms (WA)

**Fixtures/env:** Ability to read issued PINs (DB seed/test hook) since WhatsApp delivery is stubbed at the boundary; a customer with `whatsappTransactional: true` and `whatsappMarketing: false` (defaults); an order for transactional template tests.

#### REQ-WA-001 — OTP delivery via WhatsApp · **Must** · regression

**Source:** `lib/notification-templates.ts` (`verification_pin` → `authentication`), `services/notification-service.ts`; cross-ref REQ-053/054.
**Behaviour:** The `verification_pin` template is categorized as `authentication` in `TEMPLATE_CATEGORIES`. The `NotificationService.send()` orchestrator skips the consent check entirely for `authentication`-category templates (Meta exempts AUTHENTICATION templates from consent). When a PIN is issued, the WhatsApp attempt is made without gating on `whatsappTransactional` or `whatsappMarketing`. The `verification_pin` template is an AUTHENTICATION template with a Copy-code URL button, so the code is sent both as the body parameter and as the button parameter (`sub_type: url`, `index: "0"`); omitting the button parameter makes Meta reject the send with `#131008` (REQ-116).

- **Given** a user requests a PIN, **When** `NotificationService.send` dispatches the `verification_pin` template, **Then** the WhatsApp attempt is made without checking any consent flag (authentication category is exempt).
- **Given** a user with `whatsappTransactional: false`, **When** a PIN is issued, **Then** the WhatsApp OTP attempt still fires because authentication templates bypass the consent gate.
- **Given** a user requests a WhatsApp PIN, **When** `verification_pin` is sent, **Then** the payload has one body parameter and one URL-button parameter at index 0, both carrying the code.

#### REQ-WA-002 — Transactional WhatsApp templates · **Should** · regression

**Source:** `lib/notification-templates.ts` (`order_confirmation`, `order_status_update_v2`, `receipt`, `payment_link`, `payment_confirmation`, `bank_transfer_details` → `transactional`), `services/notification-service.ts`; cross-ref REQ-054/062.
**Behaviour:** (REQ-142: the first `order_status_update` template is retired and nothing sends it; only `order_status_update_v2` is sent.) (REQ-124: `order_status_update_v2` is sent from `notifyOrderStatus` with a Track order URL button carrying the signed tracking token — see REQ-ORDER-007/008.) (REQ-123: `order_confirmation`, `receipt` and `payment_link` are sent from `markOrderPaid` and the payment-link job, and their JSON, `TEMPLATE_CATEGORIES` entry and param builder are covered by the template contract test; a template not yet approved on the environment is held as `held_template_pending`.) Transactional templates (order confirmation, status update, receipt, payment link, payment confirmation, bank transfer details) are categorized as `transactional` in `TEMPLATE_CATEGORIES`. The orchestrator gates the WhatsApp attempt on `whatsappTransactional === true` (default true, captured at first PIN verification per REQ-053). If the user has not opted in to transactional WhatsApp, the notification falls through to email.

- **Given** a user with `whatsappTransactional: true`, **When** an order confirmation is sent, **Then** the WhatsApp `order_confirmation` template is attempted.
- **Given** a user with `whatsappTransactional: false`, **When** an order confirmation is sent, **Then** the WhatsApp attempt is skipped and the notification falls through to email.
- **Given** a payment confirmation event, **When** `NotificationService.send` dispatches the `payment_confirmation` template, **Then** the `whatsappTransactional` consent flag is checked before the WhatsApp attempt.

#### REQ-WA-003 — Support reply via WhatsApp · **Should** · regression

**Source:** `lib/notification-templates.ts` (`support_reply` → `transactional`), `services/notification-service.ts`; cross-ref REQ-064.
**Behaviour:** The `support_reply` template is categorized as `transactional`. When staff reply to a support ticket, `NotificationService.send` attempts the WhatsApp `support_reply` template gated on `whatsappTransactional`. Outbound `support_reply` WhatsApp sends fall through to email until Meta approves the template (WA-1 thread). The ticket is the source of truth regardless of delivery channel.

- **Given** a staff reply to a support ticket, **When** the customer's last inbound message is within 24 hours, **Then** a free-form text is sent (REQ-WA-012); otherwise `NotificationService.send` dispatches `support_reply`, the `whatsappTransactional` consent flag is checked and the WhatsApp attempt is made if opted in.
- **Given** Meta has not yet approved the `support_reply` template, **When** the WhatsApp attempt fails, **Then** the notification falls through to email and the ticket reply is still recorded.

#### REQ-WA-004 — Marketing WhatsApp templates with consent gate · **Should** · regression

**Source:** `lib/notification-templates.ts` (`reward_earned`, `reward_expiring_soon` → `marketing`), `services/notification-service.ts`; cross-ref REQ-063.
**Behaviour:** Marketing templates (reward earned, reward expiring soon) are categorized as `marketing` in `TEMPLATE_CATEGORIES`. The orchestrator gates the WhatsApp attempt on `whatsappMarketing === true` (default false, requires explicit opt-in per REQ-063). If the user has not opted in to marketing WhatsApp, the notification falls through to email if `emailMarketing === true`, or is skipped entirely.

- **Given** a user with `whatsappMarketing: true`, **When** a reward is earned, **Then** the WhatsApp `reward_earned` template is attempted.
- **Given** a user with `whatsappMarketing: false` (default), **When** a reward is earned, **Then** the WhatsApp attempt is skipped and the notification falls through to email (if `emailMarketing: true`) or is not sent.
- **Given** a user with `whatsappMarketing: false`, **When** a reward is expiring soon, **Then** the WhatsApp `reward_expiring_soon` template is not attempted.

#### REQ-WA-005 — Inbound WhatsApp message handling · **Should** · regression

**Source:** `services/whatsapp-inbound-service.ts`, `app/api/webhooks/whatsapp/route.ts`, `lib/whatsapp.ts`; cross-ref REQ-056.
**Behaviour:** (REQ-142: the Chat with Staff quick reply is recognised by its payload id `chat_with_staff`, never by its title, so a button title without an emoji routes the same way.) (REQ-122: a message from a verified staff alert number is not treated as a customer, see REQ-WA-015.) Inbound WhatsApp messages are received via the webhook at `/api/webhooks/whatsapp` and routed through `WhatsAppInboundService.handle`. The service classifies the sender's customer state (`new`, `signing_up`, `active`, `dormant`) and the message intent (`opt_out`, `chat_with_staff`, `support_text`). STOP/opt-out messages matching `/^\s*(stop|unsubscribe|opt[-\s]?out)\s*$/i` clear `whatsappMarketing` only; `whatsappTransactional` stays on because order messages are part of the service (REQ-116, REQ-WA-010). Each inbound message is stored in `IncomingMessage` (unique `messageId`) before any classification or side effect; a duplicate-key error stops processing, so Meta retries produce one welcome and one ticket. Every `entry[]` and `changes[]` of a payload is processed. More than 20 inbound messages from one phone in 10 minutes are stored but create no further side effects. A failed outbound reply with a retryable error is retried up to 3 times (1 s, 5 s, 30 s) and then raises an `Incident`. New/signing-up users receive a `welcome_new_user` template with parameters [today's opening time, closing time] (`h:mm a`, from business-hours settings); dormant users receive `welcome_back` with [first name, fallback `there`]. `actionTaken` records `<template>_sent` only when the send succeeded, otherwise `<template>_failed:<errorCode>`. Sender phones are matched using the canonical format (REQ-WA-008); a recovery-detected mismatch is classified `phone_mismatch` (REQ-WA-007). Active users are queued for staff. Support-text intents create a `SupportTicket` with `source: whatsapp`. An `IncomingMessage` audit record is persisted for every inbound message.

- **Given** an inbound WhatsApp message from an unknown phone number, **When** `WhatsAppInboundService.handle` processes it, **Then** a new `User` row is auto-created and a `welcome_new_user` template is sent.
- **Given** an inbound message matching the STOP opt-out pattern, **When** the service processes it, **Then** `whatsappMarketing` is set to false, `whatsappTransactional` is unchanged and a free-form STOP confirmation is sent within the 24h customer-service window (REQ-WA-010).
- **Given** an inbound support-text message from an active user with no open ticket, **When** the service processes it, **Then** a `SupportTicket` is created with `source: whatsapp` and the message body as the ticket subject; **Given** the user already has an open ticket, **Then** the message is appended to it as a customer reply (REQ-WA-011).
- **Given** any inbound message, **When** the service processes it, **Then** an `IncomingMessage` audit record is persisted.
- **Given** an inbound message asking to order or about order status, **Then** it is answered per REQ-WA-017 and REQ-WA-018 in every customer state.

#### REQ-WA-006 — Consent model: transactional default on, marketing default off · **Must** · regression

**Source:** `services/notification-service.ts`, `lib/notification-templates.ts`; cross-ref REQ-053/063.
**Behaviour:** The WhatsApp consent model has two independent flags: `whatsappTransactional` (default `true`, captured at first PIN verification per REQ-053) and `whatsappMarketing` (default `false`, requires explicit opt-in per REQ-063). `NotificationService.send()` reads the template's category from `TEMPLATE_CATEGORIES` and checks the corresponding consent flag before attempting the WhatsApp send. Authentication-category templates bypass the consent check entirely. The `communicationPreferencesUpdatedAt` timestamp is stamped on any consent change. STOP and START replies change `whatsappMarketing` only (REQ-WA-010).

- **Given** a new user completing first PIN verification, **When** the consent flags are persisted, **Then** `whatsappTransactional` defaults to `true` and `whatsappMarketing` defaults to `false`.
- **Given** a `transactional`-category template, **When** `NotificationService.send` is called, **Then** the `whatsappTransactional` flag is checked; if false, the WhatsApp attempt is skipped.
- **Given** a `marketing`-category template, **When** `NotificationService.send` is called, **Then** the `whatsappMarketing` flag is checked; if false, the WhatsApp attempt is skipped.
- **Given** an `authentication`-category template, **When** `NotificationService.send` is called, **Then** no consent flag is checked and the WhatsApp attempt proceeds unconditionally.

#### REQ-WA-007 — Account-recovery detection for inbound WhatsApp messages · **Should** · regression

**Source:** `services/whatsapp-inbound-service.ts`, `models/incoming-message-model.ts`, `lib/whatsapp-inbound-templates.ts`; cross-ref REQ-WA-005, REQ-056.
**Behaviour:** When an inbound WhatsApp message comes from a phone number not on file (the baseline `new`-state case covered by REQ-WA-005), the service additionally scans the message body for an identifying token — an email address or an order number matching the `WG` + 10-digit format — before falling back to the ordinary new-customer path. If the token resolves to an existing `User` whose phone number differs from the inbound sender's, the message is classified `phone_mismatch` instead of `new`, the ordinary auto-create step is skipped, and the `account_recovery` template is sent directly to the inbound sender (via `WhatsAppService.sendMessage`, not `NotificationService.send`, since the recipient is the inbound sender rather than the matched account's phone). If the token resolves to an account whose phone matches the sender's (no actual mismatch), or if no identifying token is present at all, the message falls through to REQ-WA-005's ordinary `new`-state handling unchanged. Detection only fires on a proactively-included identifier in the first message body — a bare greeting from an unrecognized number is indistinguishable from a genuinely new customer and still receives `welcome_new_user`. The `account_recovery` template's own `YES`/`NEW` reply prompt is not handled by any code; a future handler for that reply must require a second factor (e.g. re-verification via PIN to the original phone) before granting any account access, since email/order-number knowledge alone is forgeable.

- **Given** a customer with an existing, verified account (phone A, email on file), **When** they text the WhatsApp number from an unrecognized phone B and include that email in the message body, **Then** the `account_recovery` template is sent to phone B, and the persisted `IncomingMessage` row records `classifiedState: 'phone_mismatch'`, `actionTaken: 'sent_account_recovery'`, and `userId` equal to the existing account's id.
- **Given** the same scenario but the identifying token is a matching order number (`WG` + 10 digits) instead of an email, **When** the service processes the message, **Then** the same `account_recovery` outcome occurs.
- **Given** the message body contains an email or order number that resolves to an account whose phone number is the _same_ as the inbound sender's, **When** the service processes the message, **Then** it is classified `new` (not `phone_mismatch`) and handled per REQ-WA-005's ordinary new-customer path — no false-positive mismatch.
- **Given** a brand-new phone number with no identifying email or order number in the message body, **When** the service processes it, **Then** it is classified `new` and handled per REQ-WA-005 unchanged (regression — this REQ introduces no behaviour change for that case).

---

#### REQ-WA-008 — Canonical E.164 phone format for WhatsApp identity lookups · **Must** · regression

**Source:** `lib/auth-utils.ts` (`normalizePhone`, `sanitizePhone`), `services/whatsapp-inbound-service.ts`, `app/actions/auth/send-whatsapp-pin.ts`, `verify-whatsapp-pin.ts`, `scripts/migrate-normalize-phones.ts`; cross-ref REQ-WA-005, REQ-AUTHC-001, REQ-115.
**Behaviour:** Phone numbers are stored and compared in E.164 with a leading `+` (default country NG). `normalizePhone` converts `234…`, `0…` and `+234…` to `+234…`. Meta's inbound `from` (no `+`) and web-entered numbers therefore resolve to the same `User`. The migration script normalises stored `users.phone` values and reports duplicates; it never merges accounts.

- **Given** a user saved as `+2348012345678`, **When** an inbound WhatsApp message arrives from `2348012345678`, **Then** the sender is classified as an existing customer and no second `User` is created.
- **Given** the numbers `08012345678`, `2348012345678` and `+2348012345678`, **When** `normalizePhone` runs, **Then** each returns `+2348012345678`.
- **Given** two stored users whose phones normalise to the same value, **When** the migration script runs, **Then** it lists them in a duplicate report and changes neither account.

#### REQ-WA-009 — Webhook authenticity: fail closed, safe signature compare, no secret logging · **Must** · regression

**Source:** `app/api/webhooks/whatsapp/route.ts`; cross-ref REQ-WA-005, REQ-116.
**Behaviour:** The WhatsApp webhook validates Meta's `x-hub-signature-256` HMAC-SHA256 over the raw request body. If `WHATSAPP_APP_SECRET` is not configured the endpoint fails closed and processes nothing. A missing, malformed, wrong-prefix or wrong-length signature is rejected with 403 without throwing. The verify token and signature values are never logged.

- **Given** `WHATSAPP_APP_SECRET` is unset, **When** Meta posts an event, **Then** the response is 503, one error is logged and no `IncomingMessage` is stored.
- **Given** a signature that is missing, lacks the `sha256=` prefix or has the wrong length, **When** Meta posts an event, **Then** the response is 403 and the process does not crash.
- **Given** any GET verification or POST, **When** the handler logs, **Then** neither the verify token nor a signature value appears in the log output.

#### REQ-WA-010 — WhatsApp marketing opt-in (START) and marketing-only opt-out (STOP) · **Must** · regression

**Source:** `services/whatsapp-inbound-service.ts`; cross-ref REQ-WA-005, REQ-WA-006, REQ-116.
**Behaviour:** An inbound STOP message sets `whatsappMarketing=false` and leaves `whatsappTransactional` unchanged, and the customer is told they will still receive messages about orders and bookings. An inbound START message (`/^\s*(start|subscribe|opt[-\s]?in)\s*$/i`) sets `whatsappMarketing=true`, stamps `communicationPreferencesUpdatedAt`, records the consent source as `whatsapp_inbound`, and confirms the subscription.

- **Given** a customer opted in to marketing, **When** they send STOP, **Then** marketing is off, transactional is unchanged and the confirmation text is sent.
- **Given** an opted-out customer, **When** they send START, **Then** marketing is on with source `whatsapp_inbound` and the subscription confirmation is sent.

#### REQ-WA-011 — Support conversation threading · **Should** · regression

**Source:** `services/support-ticket-service.ts`, `services/whatsapp-inbound-service.ts`; cross-ref REQ-118, REQ-WA-005.
**Behaviour:** An inbound WhatsApp message from a phone with an open ticket (status not resolved or closed) is appended to that ticket as a customer reply. A new ticket is created only when none is open. A resolved ticket is reopened if the customer replies within 72 hours.

- **Given** an open ticket, **When** the customer sends two more messages, **Then** the same ticket holds three customer messages.
- **Given** a ticket resolved 48 hours ago, **When** the customer replies, **Then** the ticket is reopened.
- **Given** a ticket resolved 5 days ago, **When** the customer replies, **Then** a new ticket is created.

#### REQ-WA-012 — Window-aware support reply · **Should** · regression

**Source:** `services/support-ticket-service.ts`, `app/dashboard/support/*`; cross-ref REQ-118, REQ-WA-003.
**Behaviour:** When staff reply, the server computes the time since the customer's last inbound message. Within 24 hours the reply is a free-form text; otherwise it is sent with the `support_reply` template (header: ticket number; body: first name, subject, reply). The reply box shows "Free message" or "Template message: the customer hasn't messaged in 24h".

- **Given** the customer messaged one hour ago, **When** staff reply, **Then** a free-form text is sent.
- **Given** the customer last messaged two days ago, **When** staff reply, **Then** `support_reply` is sent with the correct parameters.

#### REQ-WA-013 — Human handoff SLA · **Should** · regression

**Source:** `services/support-ticket-service.ts`, `app/dashboard/support/*`, `services/whatsapp-inbound-service.ts`; cross-ref REQ-118.
**Behaviour:** The `chat_with_staff` quick reply marks the customer's ticket `urgent` with `slaDueAt` fifteen minutes ahead. The support queue sorts by SLA and highlights overdue tickets.

- **Given** the customer taps "Chat with staff", **When** the message is processed, **Then** the ticket is urgent with an SLA fifteen minutes ahead and appears first in the queue.
- **Given** an urgent ticket past its SLA, **When** staff open the queue, **Then** it is highlighted as overdue.

#### REQ-WA-014 — Staff alert escalation by WhatsApp · **Must** · regression

**Source:** `lib/scheduled-jobs.ts`, `services/staff-notification-service.ts`, `lib/whatsapp.ts`; cross-ref REQ-122, ADR-011.
**Behaviour:** A job runs every minute. For each unacknowledged staff notification past its type's `whatsappAfterMinutes`, it sends the `staff_alert` template once to on-shift users with a verified alert number who hold any of the type's `whatsappRoles`; if nobody is on shift it goes straight to the `escalateRoles`. Past `escalateAfterMinutes` it sends once to the `escalateRoles`. Each level is sent once, a user with several roles gets one message per level, quiet hours keep alerts in-app only, and opening or acknowledging the item stops escalation. Staff alert delivery uses the staff member's own recorded consent (REQ-AUTHA-008), not the customer consent flags of REQ-WA-006.

- **Given** an order unacknowledged for 5 minutes and an on-shift csr with a verified number, **Then** one `staff_alert` is logged to that csr; **Given** 10 minutes, **Then** one to each manager.
- **Given** nobody on shift, **Then** the first WhatsApp alert goes to the escalation roles.
- **Given** a user with the csr and manager roles, **Then** they receive one message per level, not two.
- **Given** the item is opened, **Then** escalation stops and `acknowledgedBy` and `acknowledgedAt` are recorded.

#### REQ-WA-015 — Verified staff numbers are not customers · **Must** · regression

**Source:** `services/whatsapp-inbound-service.ts`; cross-ref REQ-122, REQ-WA-005.
**Behaviour:** An inbound message from a verified staff `alertPhone` is not classified as a customer: no welcome, no ticket and no account is created. The reply is the fixed text "Thanks, please open the dashboard to handle alerts."

- **Given** a verified staff alert number messages the business, **When** the inbound router processes it, **Then** no ticket, welcome or customer account is created and the fixed reply is sent.

#### REQ-WA-016 — Admin switches for WhatsApp notifications · **Must** · regression

**Source:** `lib/whatsapp.ts`, `lib/whatsapp-notification-catalogue.ts`, `services/notification-service.ts`, `services/system-settings-service.ts`; cross-ref REQ-125, REQ-WA-006, REQ-SETTINGS-007.
**Behaviour:** Every WhatsApp template send (`WhatsAppService.sendMessage`) and every free-form support reply through `NotificationService.send` is checked against the admin switches. A switched-off notification, or any notification while the master switch is off, is not sent: the call returns `SUPPRESSED_ADMIN_DISABLED`, a `NotificationLog` row records `suppressed_admin_disabled`, and the calling flow completes. The sign-in PIN, order cancelled and refund processed messages have switches like every other message (REQ-142, ADR-018). The master switch never suppresses the sign-in PIN, only the PIN's own switch does. Replies to a message the customer just sent (STOP/START confirmations, order link, status acknowledgement) are not gated. A settings read failure sends the message.

- **Given** the master switch is off, **When** staff change an order status, **Then** the status changes, no WhatsApp message is sent and a suppressed `NotificationLog` row exists.
- **Given** a single notification is switched off, **When** its trigger fires, **Then** only that notification is suppressed and others are sent.
- **Given** the master switch is off and the Sign-in PIN switch is on, **When** a customer requests a sign-in PIN, **Then** the PIN is still sent.
- **Given** the Order cancelled or Refund processed switch is off, **When** the message would be sent, **Then** it is suppressed and a `suppressed_admin_disabled` `NotificationLog` row exists; with the switch on it is sent.
- **Given** no switch has ever been saved, **Then** every notification is sent as before.

#### REQ-WA-017 — "Order" gets the menu link · **Should** · regression

**Source:** `services/whatsapp-inbound-service.ts`, `models/incoming-message-model.ts`; cross-ref REQ-126, REQ-WA-005.
**Behaviour:** All customer orders are made in the app. An inbound message matching order, menu, food or drink (or the welcome "Order" quick reply) in any customer state gets a free-form reply with the current environment's `/menu` URL. No ticket is created and no ordering takes place in WhatsApp.

- **Given** a customer in any state texts "order", **When** the message is processed, **Then** a reply containing the environment's `/menu` link is sent and no support ticket is created.
- **Given** a message that matches both an order and a status pattern ("where is my order"), **Then** it is treated as a status enquiry (REQ-WA-018).

#### REQ-WA-018 — Order-status enquiry raises an urgent ticket · **Must** · regression

**Source:** `services/whatsapp-inbound-service.ts`, `services/support-ticket-service.ts`, `services/staff-notification-service.ts`; cross-ref REQ-126, REQ-WA-013.
**Behaviour:** A message asking about order status ("status", "where is my order", or an order number `WG` plus ten digits) opens an urgent support ticket (or raises the open one to urgent, appending the message) with the REQ-WA-013 SLA, alerts staff through the support alert rule as an order status enquiry, and sends the customer a short acknowledgement. The reply never contains order status or order data, and an order number belonging to another phone reveals nothing.

- **Given** a customer texts "status", **Then** an urgent ticket exists, staff are alerted, and the reply is an acknowledgement with no order data.
- **Given** the customer already has an open ticket, **When** they text "where is my order", **Then** that ticket becomes urgent and no second ticket is created.
- **Given** a customer texts another customer's order number, **Then** the reply and ticket reveal nothing about that order.

#### REQ-WA-019 — Cancel by WhatsApp and refund messages · **Must** · critical

**Source:** `services/whatsapp-inbound-service.ts`, `services/refund-notifier.ts`, `lib/notification-templates.ts`, `docs/whatsapp-templates/order_cancelled.json`, `docs/whatsapp-templates/refund_processed.json`; cross-ref REQ-WA-012, REQ-WA-017.
**Behaviour:** A message matching `cancel` from a number that equals a customer order's phone cancels that customer's single cancellable order (several: the reply lists order numbers and asks for one; the order is always looked up from the sender's own number). The customer receives `order_cancelled` on cancellation, `refund_processed` when Paystack confirms, and a rejection message when a manager rejects (free-form inside the 24-hour window, `support_reply` outside). A template not yet approved on the environment is logged `held_template_pending`. `order_cancelled` and `refund_processed` can be switched off in Settings (REQ-142, REQ-SETTINGS-007); a switched-off message is suppressed and logged `suppressed_admin_disabled`.

- **Given** a customer with one paid `confirmed` order texts "cancel", **Then** the order is cancelled, a full refund is requested and `order_cancelled` is logged.
- **Given** a customer texts "cancel #<another customer's order>", **Then** nothing is cancelled and the reply reveals nothing about that order.
- **Given** `refund.processed` arrives, **Then** `refund_processed` is logged.
- **Given** the Refund processed switch is off and `refund.processed` arrives, **Then** the message is suppressed and `suppressed_admin_disabled` is logged; the refund itself is unaffected.

#### REQ-WA-020 — Booking intent and booking templates · **Must** · critical

**Source:** `services/whatsapp-inbound-service.ts`, `lib/notification-templates.ts`, `lib/whatsapp-template-params.ts`, `docs/whatsapp-templates/booking_received.json`, `docs/whatsapp-templates/booking_update.json`; cross-ref REQ-WA-017, REQ-BOOK-002.
**Behaviour:** A short message (up to 10 words) containing a booking word (book, booking, reserve, reservation, table, event, party, birthday) gets a free-form reply with the environment's `/book` link; a longer message that merely mentions one, or a message about an existing booking ("my booking", "my reservation", a question, a change), stays support text. Order, cancel, status and opt-out intents keep priority. `booking_received` and `booking_update` are UTILITY templates submitted to each WhatsApp account; until an environment's copy is APPROVED the message is logged `held_template_pending`. The welcome templates' "Book an Event" button points at `/book` and is submitted once `/book` is live.

- **Given** a customer texts "I want to book a table", **Then** the reply contains the `/book` link and no order is started.
- **Given** a customer sends a long complaint that mentions a table, **Then** it is support text and opens a ticket, not a booking reply.
- **Given** a customer texts "a question about my booking", **Then** it is support text and opens a ticket, not a booking reply.
- **Given** a customer texts "cancel" or an order number, **Then** the cancel or status intent applies, not the booking reply.
- **Given** the environment's `booking_received` copy is not approved, **When** a booking is saved, **Then** the booking is kept and the message is logged `held_template_pending`.

---

#### REQ-WA-021 — Messaging health page · **Must** · critical

**Source:** `app/dashboard/settings/messaging/*`, `services/messaging-health-service.ts`; cross-ref REQ-WA-016, REQ-131.
**Behaviour:** Admins and super-admins open `/dashboard/settings/messaging` (an admin also needs the Settings section's own permission). It shows, for the last 7 and 30 days, sent, delivered, read and failed counts by template; template rejections; 24-hour-window misses; messages held awaiting template approval; and the current Meta status of each template for this environment (read from the Meta API with the configured account, cached briefly). It shows counts and names only, never message bodies. If Meta cannot be reached the status shows as unavailable.

- **Given** failed sends for a template, **When** an admin opens the page, **Then** they appear under that template for the matching period.
- **Given** held messages, **Then** the page lists how many are awaiting template approval.
- **Given** the Meta API is unreachable, **Then** the page loads and shows template status as unavailable.
- **Given** a csr, kitchen or customer session, **When** they open the page, **Then** access is refused.

---

#### REQ-WA-022 — Token, failure-rate and template-status alerts · **Must** · critical

**Source:** `services/messaging-health-service.ts`, `lib/whatsapp.ts`, `lib/scheduled-jobs.ts`, `lib/staff-alerts/staff-alert-rules.ts`; cross-ref REQ-DASH-003, REQ-WA-021, REQ-131.
**Behaviour:** Every 10 minutes the scheduler checks the WhatsApp token and the send failure rate; the webhook handles `message_template_status_update`. An Incident and one `system` staff alert to admins are raised when the token is within 7 days of expiry or invalid, when more than 10% of at least 10 sends in one hour failed, or when a template becomes REJECTED or PAUSED. Each condition raises once per breach and never blocks the webhook or the scheduler.

- **Given** a signed `message_template_status_update` with status REJECTED, **Then** one Incident and one admin alert are created, and a repeat of the same event creates no second one.
- **Given** 3 failed of 20 sends in the last hour, **Then** an alert is raised; **Given** 1 failed of 5, **Then** none is raised.
- **Given** the token expires in 6 days, **Then** an alert is raised.
- **Given** Meta answers the token check with OAuth error 190 (an expired or revoked token, HTTP 400), **Then** the token reads invalid and an alert is raised.
- **Given** an unsigned template-status request, **Then** it is rejected and nothing is raised.

---

## Feature Area 28 — Contact / Support (CONTACT)

Closes the "`/contact` page" gap listed under Appendix A / Feature Area 26's "Planned areas not yet in the SRS" note — the page existed (REQ-062) but had no SRS item until this REQ.

#### REQ-CONTACT-001 — Centralized contact information · **Should** · smoke

**Source:** `app/(customer)/contact/page.tsx`; cross-ref `app/(public)/privacy/page.tsx`, `app/(public)/terms/page.tsx`

- **Given** any visitor, **When** they open `/contact`, **Then** exactly two contact methods are shown — WhatsApp and email — with no business-hours listing and no support-ticket form on the page.
- **Given** any visitor, **When** they open `/privacy` or `/terms` and view its "Contact Us" section, **Then** it links to `/contact` instead of listing its own separate contact details, so contact information has one source of truth.

#### REQ-CONTACT-002 — Footer business address and social handles · **Should** · smoke

**Source:** `components/shared/navigation/footer.tsx`

- **Given** any visitor, **When** they view the site footer, **Then** the business's physical address is shown, and the only social links present are Instagram and TikTok.

---

## Feature Area 29 — Bookings (BOOK)

Table and event booking requests (WA-13, REQ-129). A booking is an enquiry: no payment, no table allocation. Customers submit at `/book` after the WhatsApp PIN sign-in; staff handle requests in `/dashboard/bookings`.

#### REQ-BOOK-001 — Booking form at /book · **Must** · critical

**Source:** `app/(customer)/book/page.tsx`, `app/actions/booking/*`, `services/booking-service.ts`, `models/booking-model.ts`; cross-ref REQ-AUTHC, REQ-129.
**Behaviour:** `/book` is public and linked as "Book" from the header and footer. The visitor chooses Table (name, phone, date, time, guests, special requests) or Event (also purpose, DJ yes/no, end time). Name and phone are prefilled from the signed-in account and the phone is locked to the verified number. Submitting without a session opens the WhatsApp PIN form and saves the booking after verification without re-entering details. The phone is always taken from the session, never from the form. Validation: the start is not in the past (business time zone), an event end is after its start, guests 1–500; at most 5 bookings per phone per business day. An event outside business hours is allowed and flagged for staff.

- **Given** any visitor, **When** they click Book, **Then** `/book` offers Table and Event, and each shows only its own fields.
- **Given** a signed-in customer, **Then** name and phone are prefilled and the phone cannot be edited.
- **Given** no session and valid details, **When** the visitor submits, **Then** the PIN form opens and the booking is saved after verification with the entered details kept.
- **Given** a date in the past, an event end before its start, or guests outside 1–500, **Then** the booking is refused with an inline message under each wrong field, all shown together, and a visitor with no session sees them before the PIN form opens.
- **Given** a phone that already made 5 bookings today, **When** it submits a sixth, **Then** it is refused and nothing is saved.

#### REQ-BOOK-002 — Confirmation and customer message · **Must** · critical

**Source:** `app/(customer)/book/*`, `services/booking-service.ts`, `lib/notification-templates.ts`; cross-ref REQ-WA-020.
**Behaviour:** After a booking is saved the customer sees a confirmation with the booking number ("BK-0001") and "Thanks, {first name}. We've received your request and will get back to you shortly to discuss your needs." A `booking_received` message is sent through the notification service (consent and admin-switch gates apply) and logged in `NotificationLog`.

- **Given** a saved booking, **Then** the confirmation shows the booking number and the "get back to you shortly" text.
- **Given** a saved booking, **Then** a `booking_received` row exists in `NotificationLog` (`held_template_pending` while the environment's copy is not approved).

#### REQ-BOOK-003 — Staff Bookings page · **Must** · critical

**Source:** `app/dashboard/bookings/*`, `app/actions/booking/*`, `services/booking-service.ts`, `services/staff-notification-service.ts`, `lib/socket-emit-helper.ts`; cross-ref REQ-DASH-003, REQ-064.
**Behaviour:** `csr`, `manager`, `admin` and `super-admin` see `/dashboard/bookings` (a "Bookings" menu item): a list filtered by type, status and date range and sorted by date, a date-grouped calendar view to spot clashes, and a detail page with every captured field, status (new, contacted, confirmed, declined, completed, cancelled), assignee, internal notes and replies (free-form inside 24 hours of the customer's last message, `booking_update` outside it). Confirm and Decline send `booking_update`. Every status change, assignment and reply is written to the audit log. Each new booking raises one staff alert (`booking` or `event`) linking to its detail page; a failed alert never fails the customer's submission. Other roles cannot open the pages or call the actions.

- **Given** a new booking, **Then** it appears in the list with status New and a staff alert exists.
- **Given** staff confirm it, **Then** the status is Confirmed, a `booking_update` message is logged and an audit entry exists.
- **Given** a kitchen-only member or a customer, **Then** the Bookings pages and actions are refused.
- **Given** a booking whose alert could not be raised, **Then** the customer still sees the confirmation.

#### REQ-BOOK-004 — My bookings · **Should** · regression

**Source:** `app/(customer)/profile/bookings/*`; cross-ref REQ-PROFILE.
**Behaviour:** A signed-in customer sees their own bookings at `/profile/bookings` with status, and a read-only detail at `/profile/bookings/{id}` (the target of the `booking_update` button). Another customer's booking returns not found.

- **Given** a customer with bookings, **Then** the list shows their bookings with status and no one else's.
- **Given** a booking id that belongs to another customer, **Then** the page is not found.

---

## Feature Area 26 — Won't (this cycle)

Excluded from the E2E suite this cycle, with rationale:

- **Paystack checkout flow** — infrastructure exists but is not wired into the checkout UI (`docs/REQUIREMENTS.md §9`). No observable user path to test.
- **Planned reports** — Weekly/Monthly/Expense/Sales reports are marked 🔜 Planned (`docs/REQUIREMENTS.md §16`). Not implemented.
- **Live SMS/Email/WhatsApp delivery** — third-party delivery is stubbed; we assert PIN issuance and error handling, not carrier delivery.
- **Socket.IO transport internals** — we assert observable broadcast events (REQ-RT-\*) but not reconnection/transport edge cases.

---

## Appendix A — Assumptions & Ambiguities

1. **Reward configuration has no E2E coverage.** No `e2e/*reward*` spec exists (PR #135, the intended reward-rule form spec, was never merged). REQ-REWMGT-\* are written from code; they are prime candidates for the follow-up regression-pack issue.
2. **Customer profile, customer rewards, home, and the menu→cart customer journey** are only covered indirectly; treat REQ-PROFILE/REQ-REWARDC/REQ-HOME/REQ-MENU as new coverage targets.
3. **Public API coverage is shallow.** `requirements-verification.spec.ts` checks health + ~15 endpoints for 401/403/429 only; per-group contract tests (REQ-API-006) are largely unwritten.
4. **Line numbers are indicative** and were captured at authoring time; the file + symbol are authoritative.
5. **Guest-to-registered conversion** is described in `docs/REQUIREMENTS.md §24` but the explicit linking flow was not located in code — flagged as a behaviour to confirm before writing REQ for it.
6. **CSR role** appears in code (`e2e/csr-uat.spec.ts`, `requireRole(['csr',…])`) but is not enumerated in `docs/REQUIREMENTS.md`'s RBAC table; RBAC requirements here include CSR as observed in code.
7. **`/dashboard/kitchen` vs `/dashboard/kitchen-display`** are distinct (management hub vs live display); both documented separately.

---

## Appendix B — E2E Test Environment

### B.1 External dependencies & how to handle them

| Dependency          | Handling                                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| MongoDB             | Real local instance (:27017); seed before runs.                                                                      |
| Admin/CSR users     | `npx tsx scripts/seed-e2e-admins.ts`; credentials in `.env.local` (`E2E_ADMIN_*`, `E2E_SUPER_ADMIN_*`, `E2E_CSR_*`). |
| Menu/inventory data | `scripts/seed-menu.ts`, `seed-food-menu.ts`, `seed-drinks-menu.ts`, `seed-inventory.ts`.                             |
| Monnify/Paystack    | Stub at the API boundary; drive webhooks by POSTing signed payloads. Never call live.                                |
| SMS/Email/WhatsApp  | Stub delivery; read the issued PIN from DB/seed for login tests.                                                     |
| Socket.IO           | In-process; assert observable events.                                                                                |

### B.2 Required fixtures (by area)

- **MENU/CHECKOUT** — seeded categories + items (incl. one with customizations + portions, one out-of-stock), configured Settings (fees, delivery tiers, tax, minimum order).
- **AUTHA/dashboard areas** — seeded admin, super-admin, CSR; storageState via `auth.setup.ts`.
- **ORDMGT/TABMGT/REPORT** — orders across statuses/payment methods spanning ≥2 business days; open + closed tabs; a tab with partial payments.
- **KITCHEN** — recipe with kitchen-ingredient inputs + menu-item target; ingredient inventory with units.
- **INV/FIN** — low-stock items, a pending snapshot, expense categories, a sample Moniepoint XLSX.
- **API** — an API key per scope under test.

### B.3 Suggested mocking strategy

- Mock payment providers and messaging at the network boundary (route interception or a test double service), keeping MongoDB and Socket.IO real.
- For webhook tests, generate the provider signature with the test secret so both valid- and invalid-signature paths are exercised.
- Use `e2e/helpers/evidence.ts` for per-AC evidence screenshots where compliance evidence is required.

---

## 3. E2E Testing Stack

### 3.1 Framework & version

**Playwright** (`@playwright/test`), Chromium (`Desktop Chrome`). Config: `playwright.config.ts`. Tests in `e2e/`. Unit/service tests use **Vitest** under `__tests__/`.

### 3.2 Configuration (`playwright.config.ts`)

- `testDir: ./e2e`, `fullyParallel: true`, `baseURL` = `BASE_URL` or `http://localhost:3000`.
- CI: `retries: 2`, `workers: 1`. Reporters: HTML (`playwright-report/`), JSON (`compliance/evidence/REQ-007/e2e-results.json`), list. `screenshot: 'on'`.
- `webServer` runs `npm run dev` unless `BASE_URL` is set (so tests can target a deployed UAT URL).
- **Projects:** `chromium` (unauthenticated, `requirements-verification.spec.ts`), `auth-setup` (logs in + saves `storageState` to `.auth/*.json`), and ~23 authenticated projects each depending on `auth-setup` (one per feature spec).

### 3.3 Layout & conventions

- **One project per feature spec**, gated behind `auth-setup` for authenticated flows.
- **Auth-skip guard:** `auth.setup.ts` saves empty state if credentials are missing/login fails; authenticated specs verify the session in `beforeEach` and **skip gracefully** rather than fail when unseeded.
- **Naming:** `e2e/<feature>.spec.ts` or `e2e/<area>/<feature>.spec.ts` (e.g. `kitchen/`, `orders/`, `finance/`, `settings/`).
- **Evidence:** `e2e/helpers/evidence.ts` captures per-AC screenshots to `compliance/evidence/REQ-XXX/`.
- API tests run **serially** to stay under the 30 req/min limit.

### 3.4 Running

```bash
npm run dev                                   # or rely on webServer
npx tsx scripts/seed-e2e-admins.ts            # seed admin/super-admin/CSR (+ menu/inventory seeds)
npx playwright test --project=smoke           # fast critical-path subset (CI per-push gate)
npx playwright test --project=regression      # full suite (PR→main + nightly)
npx playwright test e2e/kitchen/...spec.ts    # one spec by path
npx playwright test -g "REQ-034"              # by title/REQ id
BASE_URL=https://wawagardenbar-app-uat.up.railway.app npx playwright test --project=regression   # against UAT
```

**CI gating (current reality):** `ci.yml` Gate 4 seeds the test DB and runs **`--project=smoke`** on every develop push and PR (fast gate). The project-owned **`.github/workflows/e2e-regression.yml`** runs the full **`--project=regression`** suite on PRs to `main` and nightly. Seeding + E2E credentials are wired via `sdlc-config.json` (`e2e_setup_command` / `e2e_env`, regenerated into `ci.yml` — requires devaudit ≥ 0.1.16). In CI a missing/failed login **fails** the run (no silent skips); locally it skips gracefully when admins aren't seeded.

### 3.5 Recommended additions (conventions for new tests authored from this SRS)

- Name new specs by area prefix (e.g. `e2e/rewards/reward-rule-form.spec.ts` for REQ-REWMGT-\*), register a Playwright project depending on `auth-setup`, and keep the auth-skip guard.
- Map each test to its `REQ-<AREA>-NNN` ID in a comment/title so traceability back to this SRS (and onward to `compliance/RTM.md`) is mechanical.
- Prioritize by Suite: cover **Must/smoke** first (auth, menu→cart→checkout→order, RBAC, API auth, security headers), then **Should/regression**, then **Could/extended**.
- Prefer seeding state via scripts/DB over driving long UI prerequisites.

---

## 4. Roadmap & cross-reference to issue #117

[Issue #117](https://github.com/metasession-dev/wawagardenbar-app/issues/117) is the prioritized **customer-facing backlog** (WhatsApp-first comms, Instagram campaigns, P0 correctness bugs, P1–P4 features). It and this SRS play different roles, managed as follows.

**Management model.** This SRS documents **implemented, observable** behaviour — the basis for E2E tests. #117 is the **forward backlog** of mostly-unbuilt work. They join through the repo's existing pipeline: a #117 item is scoped into a `REQ-XXX` change request → gets an `RTM.md` row → and, when it ships, its SRS requirement is **added or upgraded** (new feature areas get new sections; bug-fix items update the affected requirement and clear its known-gap note), citing the implementing `REQ-XXX` in the Source line. The SRS is **not** a place to pre-list unbuilt work — that would create untestable "requirements" and duplicate the backlog. (Note #117 is itself partly stale, e.g. its "no customer points surface" item is already built — REQ-REWARDC-001/002 — which is why the SRS, not the backlog, is the source of truth for current behaviour.)

**Known gaps / defects in documented behaviour.** Items where the SRS describes behaviour that is currently a stub or carries a known bug — test authors should not assert these until the linked #117 item ships:

| SRS requirement                                | #117 item | Nature                                                               |
| ---------------------------------------------- | --------- | -------------------------------------------------------------------- |
| REQ-ORDER-001 (receipt download button)        | P1#7      | Stub — dead button, no handler                                       |
| REQ-CHECKOUT-009 / REQ-ORDER-004 (tab rewards) | P0#4      | Stub — `tab-service.ts:256` returns `eligibleRewards: []`            |
| REQ-ORDMGT-005 (cancel order)                  | P0#2      | Defect — points/rewards not reversed on cancel                       |
| (reward expiry enforcement)                    | P0#3      | Defect — `RewardsService.expireOldRewards()` has no scheduled caller |

**Planned areas not yet in the SRS.** These enter the SRS as new requirements/areas only when built (each is a #117 band): Instagram engagement campaigns (IG), order reviews, support tickets/queue, real provider-side refunds, reservations/table booking, self-service data export, cookie consent, the reorder action, business-hours gate at checkout, max-delivery-distance validation, and the pickup-time slot picker. (The `/contact` page itself is now covered — REQ-CONTACT-001/002, Feature Area 28.)

---

_End of document._
