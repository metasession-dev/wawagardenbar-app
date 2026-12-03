---
adr_id: 'ADR-016'
status: 'Accepted'
date: '2026-11-30'
authored_by: 'adr-author (Claude) draft for operator to edit'
related_reqs: ['REQ-131']
supersedes: []
superseded_by: null
---

# ADR-016: Customer data deletion, anonymisation and retention

## Status

**Accepted** (2026-11-30, operator approved the REQ-131 plan that references it)

## Context

The WhatsApp programme (WA-01 to WA-13) added customer data in several collections: inbound messages, notification logs, support tickets, bookings and refunds, on top of orders, payments, tabs, rewards and points. The export route (REQ-065) misses bookings, refunds and messages that have no `userId`; the deletion action (`approveDeletionRequestAction`) deletes only the user record and leaves everything else pointing at a user that no longer exists, including guest names, phones and emails on orders. Message content has no retention limit. REQ-131 (SRS REQ-PRIVACY-004, REQ-PRIVACY-005, REQ-PRIVACY-006) requires export and deletion to cover all of it and content to be purged after 12 months, while financial records must stay available for accounting.

## Decision

- **One definition of "a customer's data".** `lib/customer-data-scope.ts` lists the collections and how each is matched (user id, and the user's verified phone where a row can exist without a `userId`). Export and deletion both use it, so they cannot drift apart.
- **Delete content, anonymise money.** Deletion removes inbound messages, notification logs, support tickets, bookings, rewards, points and the user's verified alert number. It keeps orders, payments, tabs and refunds, clearing the user reference and the guest name, phone and email. The user record is deleted last, and the audit entry records counts per collection, not personal data.
- **Retention clears content, keeps rows.** A daily job clears `IncomingMessage.body` and `NotificationLog.templateParams` older than 12 months and stamps `contentPurgedAt`. Rows, statuses, template keys and timestamps stay, so counts and the messaging-health history survive. It runs in batches, is idempotent, and only runs when `ENABLE_RETENTION_PURGE` is on.

## Consequences

- **Good:** export and deletion stay consistent; no orphaned personal data; accounting records survive; the health page keeps its history.
- **Bad:** a purge or a deletion cannot be undone; anonymised orders can no longer be tied to a person (reporting by customer after deletion is lost); matching by phone is a second way to select rows, so a wrong match would touch another customer's data (mitigated by using only the verified phone of the user concerned and by tests).
- **Neutral / tradeoffs:** deletion stays a per-request super-admin action, not automatic; the retention period (12 months) is fixed in code until a later REQ makes it a setting.

## Alternatives considered

- **Alternative 1: hard-delete orders and payments with the user** — ruled out because accounting and tax records must be kept.
- **Alternative 2: delete retained rows after 12 months** — ruled out because the messaging-health history and delivery counts would be lost; clearing content achieves the privacy aim.
- **Alternative 3: soft delete only (flag the user `deleted`)** — ruled out because it leaves the personal data in place; the existing SRS wording (REQ-PRIVACY-002) described this, and REQ-131 replaces it.

## Cross-references

- Implementation plan: `compliance/plans/REQ-131/implementation-plan.md`
- SRS items: REQ-PRIVACY-002 (updated), REQ-PRIVACY-004, REQ-PRIVACY-005, REQ-PRIVACY-006, REQ-WA-021 (reads the retained rows)
- Risk register: entries for incomplete or over-broad deletion, and for the retention job, are drafted by `risk-register-keeper` for REQ-131
- Supersedes / superseded-by: none (extends ADR-014's treatment of WhatsApp data, ADR-015's refund ledger)
