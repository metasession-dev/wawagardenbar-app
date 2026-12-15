# UAT Test Procedure — REQ-140: Mongoose 9 / MongoDB driver 7 upgrade

**Briefing:** `uat-briefing.md` (read it first)
**Record results in:** `uat-execution-record.md`

## Steps

| Step | AC  | SRS item         | Account   | Precondition                               | Action (click by click)                                                                                                                                                         | Expected result (exact)                                                                                                  | Evidence file                     | Stop if fails |
| ---- | --- | ---------------- | --------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | ------------- |
| 1    | AC2 | REQ-ORDMGT-020   | CSR/admin | Signed out                                 | Open the UAT URL, sign in as the staff account, open Orders in the dashboard                                                                                                    | The Orders list loads with orders listed and no error message                                                            | REQ-140-AC2-orders-list.png       | Y             |
| 2    | AC2 | REQ-CHECKOUT-006 | CSR/admin | One menu item with stock, on Orders        | Choose Create Order (Express), add one item, Checkout, choose Pickup or Dine-in, enter a customer name and phone, set a tip of 200 with payment method Cash, press Create Order | The order is created, the page returns to Orders, and the new order shows with the tip recorded and a first status entry | REQ-140-AC2-express-tip-order.png | N             |
| 3    | AC2 | REQ-CHECKOUT-006 | CSR/admin | Express checkout open with one item        | Enter a tip of 200 and leave the tip payment method empty (if the form allows it), press Create Order                                                                           | No order is created and an error says the tip payment method is required                                                 | REQ-140-AC2-tip-needs-method.png  | N             |
| 4    | AC2 | REQ-TABMGT-002   | CSR/admin | An open tab with an unpaid item            | Open the tab, record a partial payment with a tip of 100, then a second with a tip of 50                                                                                        | The tab shows a total tip of 150                                                                                         | REQ-140-AC2-tab-tip-total.png     | N             |
| 5    | AC2 | REQ-INV-001      | CSR/admin | An inventory item with a known stock level | Open Inventory, open the item, edit its stock to 0 and save                                                                                                                     | The item shows status out of stock after saving; setting it back above its minimum shows in stock                        | REQ-140-AC2-inventory-status.png  | N             |

## ACs not testable by a human

An AC covered only by automated tests or inspection is listed here with the reason, never left out.

| AC  | Reason it cannot be tested by a person                       | Where it is covered instead                               |
| --- | ------------------------------------------------------------ | --------------------------------------------------------- |
| AC1 | It is a dependency-audit result, not a screen                | CI Quality Gates: Dependency Audit; `security-summary.md` |
| AC3 | It is a build, type-check and unit-test result, not a screen | CI Quality Gates; `test-execution-summary.md`             |
