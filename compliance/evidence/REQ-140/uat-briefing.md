# UAT Briefing — REQ-140: Mongoose 9 / MongoDB driver 7 upgrade

**Release:** REQ-140
**Risk:** MEDIUM
**Prepared:** 2026-12-14
**Build under test:** filled in when UAT starts (the git SHA deployed to UAT)

## 1. Background

Wawa Garden Bar is a restaurant and bar web app: customers order online, and staff run orders, tabs, inventory and menus from a dashboard. This change upgrades the database library under the whole app to remove a critical security advisory. It should be invisible to users; UAT confirms that the everyday staff flows that save data still work.

## 2. What changed, and what did not

**Changed:**

- The database library and driver were upgraded; the rules that run when an inventory item, order, user or tab is saved were re-written for the new version.

**Did not change (do not report as defects):**

- Screens, wording, prices, menu content and permissions. Anything that looks different is a defect; anything that looks the same is expected.
- Known unrelated items: the Express delivery order address bug (#1135) is fixed separately.

## 3. Scope

| In scope                                                                           | Out of scope                                          |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Staff sign-in, Orders list, Express order with a tip, Tabs, Inventory stock status | Customer ordering, WhatsApp messaging, payments setup |

**Known limits:** UAT data is test data. The WhatsApp sender may be rate-limited and is not part of this test.

## 4. Environment

| Item             | Value                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| URL              | https://wawagardenbar-uat.ostendo.io/                                                          |
| Environment name | UAT                                                                                            |
| Browser / device | Current Chrome on a desktop                                                                    |
| Data state       | UAT has test menu items, inventory and orders; it is safe to create test orders and tabs there |

## 5. Accounts and prerequisites

| Role      | Account                          | What it can do                                         | How credentials are delivered                            |
| --------- | -------------------------------- | ------------------------------------------------------ | -------------------------------------------------------- |
| CSR/admin | The UAT staff (csr) test account | Create Express orders, view Orders, Tabs and Inventory | Out of band, by the operator; never written in this file |

**Prerequisites the operator completes first** (initial each in the execution record): the build under test is deployed to UAT; the staff test account can sign in.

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

| Term          | Meaning                                                           |
| ------------- | ----------------------------------------------------------------- |
| Express order | A staff-created order from Orders, Create Order (Express)         |
| Tab           | A running bill for a table that is paid in parts                  |
| Stock status  | In stock, low stock or out of stock, shown on each Inventory item |
