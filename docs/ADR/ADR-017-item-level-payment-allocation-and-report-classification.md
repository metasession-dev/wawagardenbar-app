---
adr_id: 'ADR-017'
status: 'Accepted'
date: '2026-12-06'
authored_by: 'agent (adr-author) — operator to edit and accept'
related_reqs: ['REQ-139']
supersedes: []
superseded_by: null
---

# ADR-017: Item-level payment allocation and report classification

## Status

**Accepted** (operator approved the plan on 2026-12-06)

## Context

Daily Report revenue is built from orders with `paymentStatus: 'paid'`, and tab orders only become `paid` when the tab closes. Partial payments on a tab (`tab.partialPayments`) record an amount but not which items they cover, so the report cannot say which consumed items are unpaid, or that a payment today settles a sale from an earlier day (issue #990, REQ-139). Partial payments also do not exist for standalone orders. Reporting by inference from amounts or timing was rejected by the operator.

## Decision

Record the allocation at payment time and have the report read it directly:

1. Each order line gains paid state (`paidAt`, `paymentRef` pointing at the payment row). Each partial-payment row (on tabs, and a new equivalent on orders) stores the line identifiers and quantities it covers.
2. One shared helper derives each line's payable amount in integer kobo (price after discount, plus a proportional share of `serviceFee` when present, largest-remainder rounding so lines sum exactly to the order total) and validates a payment: at least one unpaid line selected, amount equals the sum of selected line amounts, no line paid twice. The server recomputes; the client total is display only. The write uses an atomic conditional update so a line cannot be allocated twice.
3. The report classifies every order line into exactly one bucket for the report day: sold-and-paid, sold-unpaid, or paid-for-earlier-sale (by the line's sold business day versus the payment's business day), plus a separate "unallocated" bucket for legacy payments with no allocation. Report revenue is no longer derived only from order status.
4. Half/quarter portion cost is computed (full `costPerUnit` × portion fraction) at snapshot time and in the report fallback; no setting.

## Consequences

- **Good:** the report can show unpaid items, cross-day receipts and reconcile to Total Revenue without inference; a payment always relates to specific items; double-allocation is prevented server-side.
- **Bad:** schema additions on orders and tabs; report logic gets a classification layer (HIGH-risk financial code); legacy payments stay "unallocated" until/unless backfilled.
- **Neutral / tradeoffs:** a line is paid or unpaid as a whole (no per-line quantity split in this REQ); kobo-exact allocation adds a small amount of rounding logic.

## Alternatives considered

- **Infer coverage from payment amounts and timing:** ruled out by the operator; ambiguous and unauditable.
- **Mark whole orders (not items) as paid via partial payments:** too coarse; a tab's open order is the problem case.
- **Separate allocation collection:** more joins in the report for no benefit; embedded fields on the existing payment row and order line keep reads simple.
- **Configured portion cost:** rejected by the operator in favour of a computed rule.

## Cross-references

- Implementation plan: `compliance/plans/REQ-139/implementation-plan.md`
- SRS items: REQ-PAY-015, REQ-PAY-016, REQ-PAY-017, REQ-REPORT-008, REQ-REPORT-009, REQ-ORDER-009
- Risk register: see the REQ-139 entries added by `risk-register-keeper`
- Related: ADR-015 (refund ledger and idempotent refunds — refund caps must keep using order totals)
