# Security Evidence Summary — REQ-131

**Date:** 2026-11-30
**Risk class:** HIGH

| Control                     | Result            | Evidence                                                                                                                                                                          |
| --------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dependency audit            | PASS              | `npm audit --omit=dev --audit-level=high`: no high or critical findings (11 moderate, none from this REQ: `package.json` and the lock file are unchanged)                         |
| SAST                        | PASS (local) / CI | `npx tsc --noEmit`: 0 errors. `npm run lint`: 0 errors. `semgrep` is not installed locally; CI Quality Gates runs it on the PR                                                    |
| Cross-customer export       | PASS              | The export selects by the signed-in user's id and verified phone only; another customer's bookings, messages, tickets, logs, orders and refunds never appear (unit, e2e)          |
| Deletion scope              | PASS              | Content deleted, money records anonymised, user deleted last, another customer untouched, idempotent, super-admin only; audit entry holds counts and no personal data (unit, e2e) |
| Retention                   | PASS              | Content older than 12 months cleared, newer untouched, second run changes nothing; off unless `ENABLE_RETENTION_PURGE=true` (unit, e2e)                                           |
| Who sees the health page    | PASS              | Admin and super-admin only, plus the Settings permission; csr, kitchen and customer sessions refused (e2e)                                                                        |
| No content or secrets shown | PASS              | The health page and alerts carry counts and template names only; the token is never logged, returned or rendered (unit, e2e)                                                      |
| Template-status webhook     | PASS              | Unsigned and wrongly signed requests are rejected before any parsing and raise nothing; a repeated event raises once (e2e)                                                        |
| Admin WhatsApp setting      | PASS              | Super-admin only; a change is audit-logged; off by default and sends nothing when off (unit, e2e)                                                                                 |
| New dependencies / services | PASS              | None. New optional environment variables `WHATSAPP_APP_ID` and `ENABLE_RETENTION_PURGE`; two Meta Graph API reads (template list, token check) with an 8 second timeout           |

## Data handling

This REQ changes how personal data is exported, deleted and retained (ADR-016). Purposes, lawful bases, recipients and retention are in the draft RoPA and DPIA (`compliance/governance/ropa.md`, `dpia.md`), which the operator completes and uploads through the portal.

## Post-deploy controls

- Revert the merge to roll back; the new fields, models and setting are additive. A purge or deletion that already ran cannot be undone, which is why the purge is off by default.
- Operator: set `WHATSAPP_APP_ID` on UAT and production (token expiry check); subscribe the Meta app to the `message_template_status_update` field on both accounts; turn `ENABLE_RETENTION_PURGE` on per environment only after checking the UAT run; complete and upload the RoPA and DPIA.
- Operator: submit the five held production templates (`booking_received`, `booking_update`, `order_cancelled`, `refund_processed`, `order_status_update_v2`) and the welcome templates, as already recorded.
