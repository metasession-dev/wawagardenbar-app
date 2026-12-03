---
title: 'Test scope — REQ-133'
requirement_id: 'REQ-133'
risk_class: 'MEDIUM'
---

# Test scope — REQ-133

Extracted from `compliance/plans/REQ-133/implementation-plan.md` §1.

| AC  | Summary                                                                                               | SRS-ID                             | Verification       |
| --- | ----------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------ |
| AC1 | An item with no stored show or happy hour price can be switched Unavailable and back                  | REQ-MENUMGT-012                    | unit + e2e         |
| AC2 | Saving that item's edit form succeeds and stores both prices equal to the price; a stored price stays | REQ-MENUMGT-012, REQ-MENUMGT-003   | unit + e2e         |
| AC3 | An item with both prices behaves as before                                                            | REQ-MENUMGT-012                    | unit + e2e         |
| AC4 | Backfill script lists items missing a price; `--apply` sets only the missing ones; idempotent         | `@srs-deferred` (operator tooling) | unit (the planner) |
