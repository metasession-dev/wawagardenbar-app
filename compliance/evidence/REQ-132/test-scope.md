---
title: 'Test scope — REQ-132'
requirement_id: 'REQ-132'
risk_class: 'HIGH'
---

# Test scope — REQ-132

Extracted from `compliance/plans/REQ-132/implementation-plan.md` §1.

| AC  | Summary                                                                                                               | SRS-ID                             | Verification       |
| --- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------ |
| AC1 | Completing a refunded, partially refunded, written-off, mismatched or cancelled order leaves its payment fields as is | REQ-ORDMGT-017                     | unit + e2e         |
| AC2 | Completing a `pending` or `failed` non-tab order marks it cash paid (existing)                                        | REQ-ORDMGT-017                     | unit + e2e         |
| AC3 | An already paid order and a tab order keep their payment fields (existing)                                            | REQ-ORDMGT-017                     | unit + e2e         |
| AC4 | A partially refunded order completed on a later day keeps its original business date                                  | REQ-ORDMGT-017                     | unit + e2e         |
| AC5 | Read-only script lists orders overwritten as cash that have processed refunds in the ledger                           | `@srs-deferred` (operator tooling) | unit (the matcher) |
