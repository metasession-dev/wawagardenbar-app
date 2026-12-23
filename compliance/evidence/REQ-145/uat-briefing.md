# UAT Briefing — REQ-145: Kitchen Display oldest first; Sit-in & Pay Now; responsive menu and dashboard (bundle with REQ-146, REQ-147)

**Release:** REQ-145 (core), bundled with REQ-146 and REQ-147
**Risk:** MEDIUM
**Prepared:** 2026-12-23
**Build under test:** filled in when UAT starts (see the execution record)

## 1. Background

Wawa Garden Bar is a restaurant and bar. Customers order online from a menu page; staff run the place from a dashboard (orders, the kitchen screen, finance, settings). Many staff and customers use phones. This release fixes three things: the kitchen screen should list orders in the order they must be made, staff need a quick "sit-in and pay now" order with a table, and the menu page and the dashboard should work on a phone.

## 2. What changed, and what did not

**Changed:**

- The Kitchen Display lists orders oldest first (oldest at the top), whatever their status.
- Staff "Create Order" has a fifth order type, "Sit-in & Pay Now", with a required "Table / seat" box (any text, up to 40 characters). It saves a paid dine-in order with that table and no tab.
- A table that starts with a digit reads "Table 12 · Ada" on the Kitchen Display and Dashboard > Orders; any other text reads as written ("Patio 3 · Ada").
- On /menu: the main-category buttons now filter the list; one sticky bar holds a search box, the main categories and the subcategory chips; on phones items are compact rows; the item dialog keeps the total and Add to Cart in view.
- On the dashboard: below 1024px wide the sidebar becomes a drawer opened from an "Open navigation" button, and dashboard pages no longer run off the side of the screen.

**Did not change (do not report as defects):**

- Customer ordering, checkout and payment; the order-type switches in Settings > Order still apply to customers only.
- The Dine-in (tab), Pickup, Delivery and Pay Now staff flows.
- On a screen 1024px or wider the dashboard looks as before.

## 3. Scope

| In scope                                                                                                                                         | Out of scope                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Kitchen Display order; express Sit-in & Pay Now; the table label; /menu bar, rows and dialog; dashboard drawer and the pages listed in the steps | Payment providers, WhatsApp messages, reports' numbers |

**Known limits:** a phone is simulated by a 375px wide browser window; real-device touch behaviour is not tested. The agent cannot make orders appear on the Kitchen Display by customer checkout without the Paystack test card; steps that need a second order say how it is made.

## 4. Environment

| Item             | Value                                                                                |
| ---------------- | ------------------------------------------------------------------------------------ |
| URL              | https://wawagardenbar-uat.ostendo.io/                                                |
| Environment name | UAT                                                                                  |
| Browser / device | Desktop Chromium or Chrome; window set to 375, 768 and 1280px wide as each step says |
| Data state       | UAT test data. Orders created for this run are safe to process and cancel            |

## 5. Accounts and prerequisites

| Role                   | Account                                                           | What it can do                                            | How credentials are delivered                                                                  |
| ---------------------- | ----------------------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Customer service (csr) | the UAT csr test user (`UAT_TEST_CSR_USERNAME` / `_PASSWORD`)     | Create express orders, see Orders and the Kitchen Display | the agent reads it from the operator's gitignored `.env.uat.local`; never copied into evidence |
| Admin                  | the UAT admin test user (`UAT_TEST_ADMIN_USERNAME` / `_PASSWORD`) | Open every dashboard page in the steps                    | same: `.env.uat.local`                                                                         |
| Visitor                | none                                                              | Browse /menu                                              | not needed                                                                                     |

**Prerequisites the operator completes first** (initial each in the execution record): the build above is deployed to UAT; the csr and admin test users exist; the menu has at least one main category with a subcategory and items.

## 6. Tester rules

- Follow `uat-test-procedure.md` step by step. Do not improvise unless a step says to.
- Record what actually happened, not what you expected. A step that does not behave exactly as written is a FAIL.
- Take the screenshot named in the step. Use the file name given.
- If a step marked "stop if fails" fails, stop and tell the operator.
- Do not change data outside the accounts listed above.
- The tester must not be the person who wrote the change (see the independence declaration in the execution record).

## 7. Entry and exit criteria

**Entry (all true before starting):** the build under test is deployed to the environment above; the operator preparation checklist in the execution record is initialled; the tester has the accounts above.

**Exit:** every step has a recorded result; every FAIL or BLOCKED has a defect entry; the recommendation and both signatures in the execution record are filled in.

## 8. Glossary

| Term                        | Meaning                                                     |
| --------------------------- | ----------------------------------------------------------- |
| Kitchen Display             | The full-screen kitchen page at /dashboard/kitchen-display  |
| Sit-in & Pay Now            | A staff order for a seated customer who pays at once        |
| Main category / subcategory | The two menu levels, for example Drinks and Beer            |
| Drawer                      | The sidebar shown as a panel from the left on small screens |

## 9. Accepted limits of an agent-executed run

1. The run uses browser windows resized to 375, 768 and 1280px, not real devices.
2. Orders for the Kitchen Display steps are created through express "Sit-in & Pay Now" and Pay Now, which are paid at once, so no customer payment is needed.
