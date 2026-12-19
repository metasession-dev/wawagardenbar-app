# UAT Briefing — REQ-142: WhatsApp remediation and switches for sign-in PIN, order cancelled and refund processed

**Release:** REQ-142
**Risk:** HIGH
**Prepared:** 2026-12-19
**Build under test:** 32519cae1f3ebd002cef7df9dc800686377a9e0f (filled in again when UAT starts)

## 1. Background

Wawa Garden Bar takes orders online; customers sign in with a PIN sent on WhatsApp. Admins can switch individual WhatsApp messages on or off in Settings. Until now three messages (sign-in PIN, order cancelled, refund processed) were locked on; the operator asked for switches for them too, and for fixes found after the production WhatsApp number was re-registered.

## 2. What changed, and what did not

**Changed:**

- Settings, Notifications, "WhatsApp messages": Sign-in PIN, Order cancelled and Refund processed now each have a switch with purpose, why and what-if-off text. Nothing is locked, so the "Always on" section is gone.
- Switching Sign-in PIN, Order cancelled or Refund processed off asks for confirmation first; the PIN dialog says customers cannot sign in.
- The master switch ("All WhatsApp messages") no longer disables the Sign-in PIN switch and never stops the PIN.
- Behind the scenes (not visible in the UI): the welcome Chat with Staff button is routed by id, the first order status template is retired, and a Meta "account not registered" error gets its own code.

**Did not change (do not report as defects):**

- Other WhatsApp switches and their wording.
- WhatsApp sending is switched off on UAT, so no real message is received.
- Welcome templates are not submitted to Meta yet.

## 3. Scope

| In scope                                                         | Out of scope                                    |
| ---------------------------------------------------------------- | ----------------------------------------------- |
| The WhatsApp messages settings card and its confirmation dialogs | Receiving real WhatsApp messages                |
| The master switch leaving the PIN switch enabled                 | Meta template approval, sender number, webhooks |

**Known limits:** the sign-in "unavailable" notice with a switched-off PIN is proved by automated tests; on UAT WhatsApp sends are off, so the run checks the settings page only.

## 4. Environment

| Item             | Value                                                                    |
| ---------------- | ------------------------------------------------------------------------ |
| URL              | https://wawagardenbar-uat.ostendo.io/                                    |
| Environment name | UAT                                                                      |
| Browser / device | Desktop Chromium                                                         |
| Data state       | The WhatsApp switch settings are safe to change; each step restores them |

## 5. Accounts and prerequisites

| Role        | Account             | What it can do                        | How credentials are delivered   |
| ----------- | ------------------- | ------------------------------------- | ------------------------------- |
| Super-admin | the UAT super-admin | Open Settings and change the switches | out of band, never in this file |

**Prerequisites the operator completes first** (initial each in the execution record): the build above is deployed to UAT.

## 6. Tester rules

- Follow `uat-test-procedure.md` step by step. Do not improvise unless a step says to.
- Record what actually happened, not what you expected. A step that does not behave exactly as written is a FAIL.
- Take the screenshot named in the step. Use the file name given.
- If a step marked "stop if fails" fails, stop and tell the operator.
- Do not change data outside the accounts listed above. Leave every switch ON at the end.
- The tester must not be the person who wrote the change (see the independence declaration in the execution record).

## 7. Entry and exit criteria

**Entry (all true before starting):** the build under test is deployed to the environment above; the operator preparation checklist in the execution record is initialled; the tester has the accounts above.

**Exit:** every step has a recorded result; every FAIL or BLOCKED has a defect entry; the recommendation and both signatures in the execution record are filled in.

## 8. Glossary

| Term          | Meaning                                                   |
| ------------- | --------------------------------------------------------- |
| Master switch | The "All WhatsApp messages" switch at the top of the card |
| PIN           | The code a customer receives on WhatsApp to sign in       |
