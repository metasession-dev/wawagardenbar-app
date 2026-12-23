---
title: 'Test scope — REQ-143'
requirement_id: 'REQ-143'
risk_class: 'MEDIUM'
---

# Test scope — REQ-143

Extracted from `compliance/plans/REQ-143/implementation-plan.md` §1.

| AC   | Summary                                                                                    | SRS-ID                     | Verification | Technique                                                |
| ---- | ------------------------------------------------------------------------------------------ | -------------------------- | ------------ | -------------------------------------------------------- |
| AC1  | Bell rings for a paid order on the Kitchen Display; the grid makes no sound                | REQ-DASH-004               | unit + e2e   | risk-based                                               |
| AC2  | Sound repeats until the last alert is acknowledged; one ring for several alerts            | REQ-DASH-009               | unit + e2e   | state transition                                         |
| AC3  | Acknowledging on another device stops this ring without the poll                           | REQ-DASH-009               | unit + e2e   | state transition                                         |
| AC4  | An alert waiting at page load rings                                                        | REQ-DASH-009               | unit + e2e   | error guessing                                           |
| AC5  | A hidden tab starts and keeps ringing                                                      | REQ-DASH-009               | unit + e2e   | error guessing                                           |
| AC6  | Blocked audio shows an enable control; a click starts the ring                             | REQ-DASH-009               | unit + e2e   | decision table                                           |
| AC7  | Silence stops the sound, keeps alerts; a newer alert rings again                           | REQ-DASH-009               | unit + e2e   | state transition                                         |
| AC8  | Maximum ring time setting (0 to 120, history, rejected values, admin only, ring times out) | REQ-SETTINGS-009           | unit + e2e   | boundary values                                          |
| AC9  | Action needed badge, action line and title for every alert type                            | REQ-DASH-004               | unit + e2e   | equivalence partitioning                                 |
| AC10 | No alert for an order already past pending/confirmed                                       | REQ-DASH-003               | unit + e2e   | decision table                                           |
| AC11 | Processing or cancelling an order acknowledges its alert for every role                    | REQ-DASH-010               | unit + e2e   | state transition                                         |
| AC12 | Escalation backstop clears alerts of orders moved by other routes                          | REQ-DASH-010               | unit + e2e   | error guessing                                           |
| AC13 | Orders page behaves as before apart from the alert clearing                                | REQ-ORDMGT-001 (unchanged) | unit + e2e   | risk-based                                               |
| AC14 | Staff without an email can process orders; audit entry has a non-empty identity            | REQ-AUDIT-001              | unit + e2e   | equivalence partitioning                                 |
| AC8  | Maximum ring time setting (0 to 120, history, rejected values, admin only, ring times out) | added                      | unit + e2e   | Maximum ring time setting                                |
| AC10 | No alert for an order already past pending/confirmed                                       | updated                    | unit + e2e   | No alert for an order already past `pending`/`confirmed` |
| AC13 | Orders page behaves as before apart from the alert clearing                                | unchanged                  | unit + e2e   | Trace only                                               |
| AC14 | Staff without an email can process orders; audit entry has a non-empty identity            | updated                    | unit + e2e   | Audit identity for staff with no email                   |
