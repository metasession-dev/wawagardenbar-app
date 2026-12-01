---
title: 'Test scope — REQ-131'
requirement_id: 'REQ-131'
risk_class: 'HIGH'
---

# Test scope — REQ-131

Extracted from `compliance/plans/REQ-131/implementation-plan.md` §1.

| AC  | Summary                                                                                                                                                                               | SRS-ID                                | Verification          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------- |
| AC1 | Export covers bookings, refunds and phone-matched messages and tickets (any stored phone form); deletion removes or anonymises per collection, clears free text, confirms on WhatsApp | REQ-PRIVACY-004, REQ-PRIVACY-005      | unit + e2e            |
| AC2 | 12-month retention job clears message and template content, keeps rows and counts, idempotent                                                                                         | REQ-PRIVACY-006                       | unit + e2e            |
| AC3 | `/dashboard/settings/messaging` admin health page: by template, 7 and 30 days, rejections, window misses, held, Meta status                                                           | REQ-WA-021                            | unit + e2e            |
| AC4 | Token expiry or invalid, failure rate above 10% in an hour, template REJECTED or PAUSED: one Incident and one admin `staff_alert`                                                     | REQ-WA-022, REQ-DASH-003              | unit + e2e            |
| AC5 | WhatsApp as an admin notification channel (daily summary at most once a day, and incidents; roles or legacy role)                                                                     | REQ-SETTINGS-008                      | unit + e2e            |
| AC6 | `docs/operations/RUNBOOK-WHATSAPP.md`                                                                                                                                                 | `@srs-deferred` (documentation)       | doc review            |
| AC7 | RoPA and DPIA updated for WhatsApp-only identity and booking data                                                                                                                     | `@srs-deferred` (governance document) | doc review + sign-off |
