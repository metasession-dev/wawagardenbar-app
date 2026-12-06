# UAT Briefing — REQ-139: Item-level partial payments and Daily Report unpaid / prior-day sections

**Release:** REQ-139
**Risk:** HIGH
**Prepared:** 2026-12-06
**Build under test:** filled in when UAT starts

## 1. Background

Wawa Garden Bar is a restaurant and bar. Staff take orders at tables, keep tabs open for groups and take payment at the till. The owner reads the Daily Report to see revenue, cost and profit for each business day. Until now a partial payment on a tab was just an amount typed in, so the report could not tell which items were paid, and items sold on one day but paid on another were hard to read. This change lets staff say which items a payment covers, and makes the Daily Report show unpaid items and earlier-day receipts clearly.

## 2. What changed, and what did not

**Changed:**

- Taking a partial payment on a tab: staff tick the menu items the payment is for (none are pre-ticked). The payment total is worked out from the ticked items. Items already paid show "Already paid" and cannot be ticked again.
- Taking a partial payment on a single order (not on a tab) works the same way.
- Ticking every remaining unpaid item settles the whole tab or order instead of recording a partial payment.
- Daily Report: unpaid menu items are listed by category (with order and tab links); sales from earlier days paid today appear as one linked line per tab or order, with a sub-total included in Total Revenue; payments taken before items were recorded appear on their own "Unallocated payments" line.
- Half and quarter portions now carry half and a quarter of the full cost.

**Did not change (do not report as defects):**

- Full-payment and card checkout flows.
- Customer ordering, refunds and write-offs.
- Payments taken before this release stay as they were: they have no item allocation and show as "unallocated".

## 3. Scope

| In scope                                                                                                    | Out of scope                                                                         |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Partial payment on a tab and on a single order; Daily Report P&L and Revenue sections; Excel and CSV export | Customer checkout, refunds, per-item quantity splitting, clean-up of old test orders |

**Known limits:** a payment cannot cover part of one line's quantity (tick the whole line). The 30 Oct 2026 tab `WGB06682196` has payments recorded before this release, so they show as "unallocated" until an allocation is made.

## 4. Environment

| Item             | Value                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| URL              | https://wawagardenbar-uat.ostendo.io/                                                                 |
| Environment name | UAT                                                                                                   |
| Browser / device | Current Chrome on a laptop; one pass on a phone-sized window for the payment dialogs                  |
| Data state       | UAT holds test orders and tabs; create your own tab and order for these steps and do not touch others |

## 5. Accounts and prerequisites

| Role  | Account               | What it can do                       | How credentials are delivered |
| ----- | --------------------- | ------------------------------------ | ----------------------------- |
| Admin | the UAT admin account | take payments, open the Daily Report | out of band, by the operator  |

**Prerequisites the operator completes first** (initial each in the execution record): the build is deployed to UAT; the admin account works; at least three menu items are available for ordering.

## 6. Tester rules

- Follow `uat-test-procedure.md` step by step. Do not improvise unless a step says to.
- Record what actually happened, not what you expected. A step that does not behave exactly as written is a FAIL.
- Take the screenshot named in the step. Use the file name given.
- If a step marked "stop if fails" fails, stop and tell the operator.
- Do not change data outside the tab and order you create for this test.
- The tester must not be the person who wrote the change (see the independence declaration in the execution record).

## 7. Entry and exit criteria

**Entry (all true before starting):** the build under test is deployed to the environment above; the operator preparation checklist in the execution record is initialled; the tester has the admin account.

**Exit:** every step has a recorded result; every FAIL or BLOCKED has a defect entry; the recommendation and both signatures in the execution record are filled in.

## 8. Glossary

| Term                | Meaning                                                                    |
| ------------------- | -------------------------------------------------------------------------- |
| Tab                 | an open bill for a table or group, with orders added over time             |
| Partial payment     | a payment for some of the items on a tab or order, leaving the rest unpaid |
| Unpaid menu items   | items sold but not yet paid for                                            |
| Prior-day receipts  | money received today for items sold on an earlier business day             |
| Unallocated payment | a payment taken before the system recorded which items it covered          |
