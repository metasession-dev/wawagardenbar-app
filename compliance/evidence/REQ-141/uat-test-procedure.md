# UAT Test Procedure — REQ-141: Express delivery orders save

**Briefing:** `uat-briefing.md` (read it first)
**Record results in:** `uat-execution-record.md`

## Steps

| Step | AC  | SRS item       | Account   | Precondition                    | Action (click by click)                                                                                                                                                                                     | Expected result (exact)                                                                                                  | Evidence file                          | Stop if fails |
| ---- | --- | -------------- | --------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | ------------- |
| 1    | AC1 | REQ-ORDMGT-009 | CSR/admin | Signed out                      | Open the UAT URL, sign in as the staff account, open Orders, choose Create Order (Express)                                                                                                                  | The Express Create Order page loads with the menu                                                                        | REQ-141-AC1-express-page.png           | Y             |
| 2    | AC1 | REQ-ORDMGT-009 | CSR/admin | Express page open               | Add one menu item, press Checkout, choose Delivery, enter street "12 UAT Street", city "Lagos", state "Lagos", customer name "UAT Delivery", phone "08012345678", leave payment as Cash, press Create Order | An "Order Created" message shows, the page returns to Orders, and no "Order validation failed" message appears           | REQ-141-AC1-delivery-order-created.png | Y             |
| 3    | AC2 | REQ-ORDMGT-009 | CSR/admin | Step 2 done                     | Repeat step 2 with instructions "Blue gate" and a different customer name, then open the new order from Orders                                                                                              | The order opens and shows the delivery address "12 UAT Street, Lagos, Lagos" and the instructions containing "Blue gate" | REQ-141-AC2-delivery-details.png       | N             |
| 4    | AC3 | REQ-ORDMGT-009 | CSR/admin | Express page open with one item | Press Checkout, choose Pickup, enter a customer name and phone, choose a pickup time, Cash, press Create Order                                                                                              | The order is created and the page returns to Orders, as before                                                           | REQ-141-AC3-pickup-order.png           | N             |

## ACs not testable by a human

An AC covered only by automated tests or inspection is listed here with the reason, never left out.

| AC   | Reason it cannot be tested by a person   | Where it is covered instead |
| ---- | ---------------------------------------- | --------------------------- |
| none | All ACs are exercised in the steps above | n/a                         |
