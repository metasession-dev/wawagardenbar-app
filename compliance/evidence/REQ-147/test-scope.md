---
title: 'Test scope — REQ-147'
requirement_id: 'REQ-147'
risk_class: 'MEDIUM'
---

# Test scope — REQ-147

Extracted from `compliance/plans/REQ-147/implementation-plan.md` §1.

| AC   | Summary                                                            | SRS-ID                   | Verification | Technique                |
| ---- | ------------------------------------------------------------------ | ------------------------ | ------------ | ------------------------ |
| AC1  | ?mainCategory= filters items; unknown slug lists all               | REQ-MENU-002 (updated)   | unit + e2e   | equivalence partitioning |
| AC2  | Search box sets ?search=; Clear removes it                         | REQ-MENU-002 (updated)   | unit + e2e   | equivalence partitioning |
| AC3  | At 375px search and pills visible, first item in view              | REQ-MENU-009 (new)       | e2e          | boundary values          |
| AC4  | Sub-chip row appears for a chosen main category; All hides it      | REQ-MENU-009 (new)       | e2e          | state transition         |
| AC5  | Old ?category= link selects its parent pill and chip               | REQ-MENU-009 (new)       | unit + e2e   | error guessing           |
| AC6  | Category bar stays visible while scrolling                         | REQ-MENU-009 (new)       | e2e          | risk-based               |
| AC7  | Compact rows below 640px, cards from 640px; test ids kept          | REQ-MENU-009 (new)       | e2e          | boundary values          |
| AC8  | Dialog Add to Cart visible without scrolling; category label       | REQ-MENU-003 (updated)   | e2e          | risk-based               |
| AC9  | Dashboard drawer below md; sidebar from md                         | REQ-DASH-011 (new)       | e2e          | state transition         |
| AC10 | No sideways overflow on the listed dashboard pages at 375/768/1280 | REQ-DASH-011 (new)       | e2e          | boundary values          |
| AC11 | Header fits one line at 375px; bell panel fits the screen          | REQ-DASH-011 (new)       | e2e          | boundary values          |
| AC12 | Desktop dashboard and existing menu flows unchanged                | REQ-MENU-001 (unchanged) | e2e          | risk-based               |
