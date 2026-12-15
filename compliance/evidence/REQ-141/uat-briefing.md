# UAT Briefing — REQ-141: Express delivery orders save

**Release:** REQ-141
**Risk:** LOW
**Prepared:** 2026-12-15
**Build under test:** filled in when UAT starts (the git SHA deployed to UAT; it must include `develop` at `e88bdeeb` or later)

## 1. Background

Wawa Garden Bar is a restaurant and bar web app: customers order online, and staff run orders, tabs, inventory and menus from a dashboard. Staff can create an order on a customer's behalf with Express Create Order, including Delivery orders taken over the phone. Delivery orders could not be saved: the form stayed open with an error. This change fixes that.

## 2. What changed, and what did not

**Changed:**

- Express Create Order now saves Delivery orders, storing the street, city, state, postal code (if given) and the delivery instructions with the landmark.

**Did not change (do not report as defects):**

- Pickup, Dine-in and Pay Now Express orders, prices, menu content and permissions.
- The form has no Country field: the country is always Nigeria.

## 3. Scope

| In scope                                                       | Out of scope                                         |
| -------------------------------------------------------------- | ---------------------------------------------------- |
| Express Delivery order with Cash; Express Pickup still working | Customer checkout, WhatsApp messages, online payment |

**Known limits:** UAT data is test data. The WhatsApp sender may be rate-limited and is not part of this test.

## 4. Environment

| Item             | Value                                                                      |
| ---------------- | -------------------------------------------------------------------------- |
| URL              | https://wawagardenbar-uat.ostendo.io/                                      |
| Environment name | UAT                                                                        |
| Browser / device | Current Chrome on a desktop                                                |
| Data state       | UAT has test menu items and orders; it is safe to create test orders there |

## 5. Accounts and prerequisites

| Role      | Account                          | What it can do                     | How credentials are delivered                            |
| --------- | -------------------------------- | ---------------------------------- | -------------------------------------------------------- |
| CSR/admin | The UAT staff (csr) test account | Create Express orders, view Orders | Out of band, by the operator; never written in this file |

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

| Term           | Meaning                                                   |
| -------------- | --------------------------------------------------------- |
| Express order  | A staff-created order from Orders, Create Order (Express) |
| Delivery order | An order that is sent to a customer address               |
