# UAT Test Procedure — REQ-142: Switches for sign-in PIN, order cancelled and refund processed

**Briefing:** `uat-briefing.md` (read it first)
**Record results in:** `uat-execution-record.md`

## Steps

| Step | AC  | SRS item         | Account     | Precondition  | Action (click by click)                                                                                   | Expected result (exact)                                                                                                                                                                                                     | Evidence file                            | Stop if fails |
| ---- | --- | ---------------- | ----------- | ------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------- |
| 1    | AC5 | REQ-SETTINGS-007 | Super-admin | Signed out    | Open the UAT URL, sign in, open Settings, Notifications                                                   | The "WhatsApp messages" card shows; "Sign-in PIN", "Order cancelled" and "Refund processed" each have a switch and the texts "What it is for", "Why it matters" and "If you switch it off"; there is no "Always on" section | REQ-142-AC5-switches-no-locked.png       | Y             |
| 2    | AC6 | REQ-AUTHC-008    | Super-admin | Step 1 done   | Press the Sign-in PIN switch                                                                              | A dialog asks to confirm and its text includes "Customers cannot sign in"                                                                                                                                                   | REQ-142-AC6-pin-off-confirm.png          | Y             |
| 3    | AC6 | REQ-AUTHC-008    | Super-admin | Dialog open   | Press "Keep it on"                                                                                        | The dialog closes and the Sign-in PIN switch is still on                                                                                                                                                                    | REQ-142-AC6-pin-kept-on.png              | N             |
| 4    | AC5 | REQ-SETTINGS-007 | Super-admin | Settings open | Press the Order cancelled switch, then "Keep it on"; press the Refund processed switch, then "Keep it on" | Each press shows a confirmation dialog that repeats the "if off" text; both switches stay on                                                                                                                                | REQ-142-AC5-cancelled-refund-confirm.png | N             |
| 5    | AC8 | REQ-WA-016       | Super-admin | Settings open | Press the master switch "All WhatsApp messages", confirm "Switch it off"                                  | The off banner shows; every other switch is disabled; the Sign-in PIN switch is still on and enabled                                                                                                                        | REQ-142-AC8-master-off-pin-enabled.png   | N             |
| 6    | AC8 | REQ-WA-016       | Super-admin | Master off    | Press the master switch to turn it back on                                                                | The banner disappears and all switches are on and enabled                                                                                                                                                                   | REQ-142-AC8-master-restored.png          | N             |

## ACs not testable by a human

| AC  | Reason it cannot be tested by a person                             | Where it is covered instead                                              |
| --- | ------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| AC1 | Needs a real WhatsApp reply to the welcome message                 | Unit tests `whatsapp-inbound-service.classify.test.ts`                   |
| AC2 | The retired template has no UI                                     | Unit test `whatsapp-order-status-v1-retired.test.ts`                     |
| AC3 | Needs a Meta 133010 response                                       | Unit tests `whatsapp-error-mapping.test.ts`, `send-whatsapp-pin.test.ts` |
| AC4 | Template files and docs                                            | Contract test `whatsapp-template-contract.test.ts`                       |
| AC7 | A cancelled or refunded order sends nothing on UAT (sends are off) | Unit tests `whatsapp-send-gate.test.ts`                                  |
