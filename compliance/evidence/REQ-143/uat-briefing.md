# UAT Briefing — REQ-143: Staff alert sound rings until acknowledged, and kitchen item processing (bundle with REQ-144)

**Release:** REQ-143 (core), bundled with REQ-144
**Risk:** MEDIUM
**Prepared:** 2026-12-22
**Build under test:** filled in when UAT starts (see the execution record)

## 1. Background

Wawa Garden Bar is a restaurant and bar. Customers order and pay online; staff use a dashboard to see and prepare orders. The dashboard has a bell that tells staff something needs doing, such as a newly paid order, and a Kitchen Display screen where the kitchen works through orders. Two changes ship together: the bell now keeps ringing until someone acknowledges the alert (before, it rang once and went quiet), and the kitchen can now start and finish individual items of an order instead of the whole order at once.

## 2. What changed, and what did not

**Changed:**

- The bell sound is now the only alert sound. It repeats until every alert is acknowledged, silenced or timed out, including when the browser tab is in the background.
- A "Silence" button next to the bell stops the sound in that browser without acknowledging the alerts.
- If the browser blocks sound, the top bar shows "Alert sound off — click to enable".
- Settings has a "Maximum ring time" (whole minutes, 0 to 120; 0 means ring until acknowledged).
- Alerts in the bell list show an "Action needed" badge and an action line, for example "Start preparing this paid order".
- An alert clears by itself when its order is processed or cancelled.
- On the Kitchen Display each order item has a checkbox and a status badge (Not started, Preparing, Ready) and the buttons "Start selected (n)" and "Ready selected (n)". The order status follows the items.

**Did not change (do not report as defects):**

- The Orders page. Its buttons process the whole order as before; the only difference is that the staff alert clears when you process an order there.
- The order-level buttons on Kitchen Display cards (Start Preparing, Mark Ready, Complete Order).
- The wording of WhatsApp messages to staff and customers, and of the alert titles.
- The Kitchen Display still flashes a new order card; it makes no sound of its own.

## 3. Scope

| In scope                                                                             | Out of scope                                      |
| ------------------------------------------------------------------------------------ | ------------------------------------------------- |
| The bell: ringing, silence, enable-sound control, acknowledge, action badge and line | WhatsApp delivery and escalation messages         |
| Settings: Maximum ring time                                                          | Payment providers and taking a real payment       |
| Kitchen Display: per-item select, start, ready; the order status following           | Reports, inventory and the customer tracking page |
| Orders page: whole-order processing still works and clears the alert                 | Mobile browsers                                   |

**Known limits:** a browser tab that the operating system has frozen or discarded cannot ring; the bell rings when the tab is next active. Alerts are only raised for paid customer orders.

## 4. Environment

| Item             | Value                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| URL              | https://wawagardenbar-uat.ostendo.io/                                                                                                                 |
| Environment name | UAT                                                                                                                                                   |
| Browser / device | Desktop Chromium or Chrome, with sound on; a second browser or device for the two-screen steps                                                        |
| Data state       | UAT test data. Orders created for this run are safe to process and cancel. The Maximum ring time setting is safe to change; the steps restore it to 0 |

## 5. Accounts and prerequisites

| Role                   | Account                                                               | What it can do                                                                                                     | How credentials are delivered                                                                  |
| ---------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Kitchen                | the UAT kitchen test user (`UAT_TEST_KITCHEN_USERNAME` / `_PASSWORD`) | Open the Kitchen Display and process orders. This account has no email address, which is what AC14 (step 35) tests | the agent reads it from the operator's gitignored `.env.uat.local`; never copied into evidence |
| Customer service (csr) | the UAT csr test user (`UAT_TEST_CSR_USERNAME` / `_PASSWORD`)         | See the bell and the Orders page                                                                                   | same: `.env.uat.local`                                                                         |
| Admin                  | the UAT admin test user (`UAT_TEST_ADMIN_USERNAME` / `_PASSWORD`)     | Open Settings and change the Maximum ring time                                                                     | same: `.env.uat.local`                                                                         |
| Test customer          | the UAT test customer, phone from `UAT_CUSTOMER_PHONE`                | Places the paid test orders; receives the WhatsApp status messages                                                 | same: `.env.uat.local`; payment uses the UAT Paystack test keys in that file                   |

**Prerequisites the operator completes first** (initial each in the execution record): the build above is deployed to UAT; the test users above exist; the UAT payment sandbox accepts the Paystack test card, so the agent can place and pay test orders (each "places and pays" step needs a fresh paid order with at least two items). The agent sets up and restores the test accounts itself (see "Pre-run setup" and "Post-run restore" in `uat-test-procedure.md`); the operator's only part is relaying what arrives on the customer phone (the sign-in PIN and the WhatsApp status messages). Steps 30 to 32 would need a second phone for a staff alert number, and there is none (see accepted limit 8), so they are recorded as BLOCKED by design. The agent logs each order it creates under "Actions taken by the agent" in the execution record.

## 6. Tester rules

This UAT is executed by the agent (`uat.mode: auto`); there is no manual run. A human reviews the execution record and signs.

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

| Term            | Meaning                                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alert           | A staff notification, for example "New order" for a paid customer order. It stays unacknowledged until someone acknowledges it or the order is processed |
| Acknowledge     | Mark an alert as dealt with from the bell list. The sound stops when the last alert is acknowledged                                                      |
| Silence         | Stop the sound in this browser only; the alerts stay unacknowledged                                                                                      |
| Kitchen Display | The full-screen page at /dashboard/kitchen-display showing active orders as cards                                                                        |
| Item status     | Not started, Preparing or Ready, shown per item on a Kitchen Display card                                                                                |
| Bundle          | Two changes (REQ-143 and REQ-144) tested and approved together in one UAT                                                                                |

## 9. Accepted limits of the agent-executed UAT

These are known limits of running UAT by an agent on the shared UAT environment. They are stated here so the reviewer and operator accept them knowingly; the operator said on 2026-12-22 that all UAT runs in auto mode and the limits are to be recorded and accepted. Nothing here is a sign-off.

1. **No hearing.** The agent cannot hear sound. Where a step says the sound plays or stops, the agent reads the bell's `data-ring-state` (`idle`, `ringing`, `silenced`, `timed-out`, `blocked`) and the state of the single audio element (`paused` and its play count). A browser that is silent for another reason (volume, output device) is not detected.
2. **No real hidden or frozen tab.** The hidden-tab step emulates a hidden page and watches the polling. A real browser throttling, freezing or discarding a background tab is not tested by anyone.
3. **The e2e specs do not run on UAT.** The new Playwright specs seed and read data through a direct database connection and are designed for an ephemeral, seeded database. They run on the release PR critical-tier gate in CI. UAT covers the same behaviour through the UI only, so the following are proved by those specs and unit tests, not on UAT: the escalation backstop (REQ-143 AC12), the raise guard for an already-processed order (AC10), the stale-item refusal (REQ-144 AC10), legacy orders without item status (AC7) and edit carry-over (AC11).
4. **WhatsApp is observed only as counts.** WhatsApp works on UAT, but the agent can see messages only as per-template sent counts on Settings, Messaging (message text is never shown), and only if the operator has prepared the accounts below. Other traffic on UAT while a step waits (about 7 minutes for the escalation steps) can move the counts, so the agent records the counts before and after and notes any other order or alert it saw. The agent does not read a phone, so what the recipient sees is not checked. The number of customer status messages is not asserted by any e2e test; the e2e specs prove one status change per status through the order's status history.
5. **Two screens are two browser contexts**, not two physical devices.
6. **Gaps against the issue scenarios** are listed per scenario in each `e2e-scope-decision.md`: REQ-144 scenario 14 (edit dialog) has no e2e; the Orders page has no visual baseline; four existing specs (`whatsapp-order-tracking`, both inventory delta specs and `inventory-deduction-checkout`) could not be given a valid local result and run on the release PR gate.
7. **Test orders stay in UAT.** The agent's orders are processed or cancelled by the steps; they are not deleted.
8. **Staff WhatsApp for an unprocessed or processed alert is not checked on UAT (steps 30 to 32 BLOCKED by design).** A staff alert number cannot be the customer's phone, and no second phone is available. So UAT does not show that an unprocessed order alert sends the `staff_alert` WhatsApp after 5 minutes while a processed one does not. What stands in its place: the e2e specs prove the alert is acknowledged by `system:order-processed` and not escalated through the escalation job, but they do not assert the WhatsApp log (REQ-143 scenario 21), and unit tests cover the escalation rules. The operator accepted this on 2026-12-22.
