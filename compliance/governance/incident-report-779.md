---
title: "[BUG] Current Cash Position does not reflect a same-day adjustment until the next business day"
incident_id: "INC-20260915-779"
incident_kind: "incident"
source_release: "REQ-106"
source_issue: "779"
source_issue_url: "https://github.com/metasession-dev/wawagardenbar-app/issues/779"
semantic_id: "INC-20260915-779"
severity: "REPLACE — low | medium | high | critical"
detected_at: "2026-09-15T16:33:37Z"
resolved_at: "2026-12-14T10:25:17Z"
involves_personal_data: "REPLACE — true | false"
reported_to_supervisory_authority: "REPLACE — true | false | n/a"
notification_window_72h: "REPLACE — within | outside | n/a"
last_reviewed_at: "2026-12-14"
---

> ℹ️ Auto-exported by Incident Export workflow on issue close.
> The narrative below is the original issue body + comments.
> **Operator must replace the REPLACE markers in the frontmatter and
> in the GDPR triage / sign-off sections before this PR merges** —
> a personal-data triage decision is load-bearing; an auto-generated
> answer is not defensible. Auditors will reject auto-generated
> stubs without human attestation.

# Incident Report — [BUG] Current Cash Position does not reflect a same-day adjustment until the next business day

**Framework coverage:**

- `ISO29119.3.5.4` (Test incident report)
- `SOC2.CC7.2` (System monitoring and incident response)
- `GDPR.Art-33` (Notification of a personal data breach to the supervisory authority — 72h)
- `GDPR.Art-34` (Communication of a personal data breach to the data subject)

**Source:** [#779](https://github.com/metasession-dev/wawagardenbar-app/issues/779)  
**Detected:** 2026-09-15T16:33:37Z  
**Closed:** 2026-12-14T10:25:17Z  
**Reporter:** @metasession-dev  
**Assignees:** _unassigned_  
**Labels:** `bug`, `incident`, `application-defect`

## 1. Personal data scope (GDPR triage) — REPLACE

| Question | Answer |
| --- | --- |
| Did the incident involve personal data? | REPLACE — Y / N |
| If Y: estimated number of data subjects affected | REPLACE |
| If Y: categories of personal data involved | REPLACE |
| If Y: likely consequences for data subjects | REPLACE |
| Notify supervisory authority (Art. 33)? | REPLACE — required if Y and risk to rights/freedoms |
| Notify data subjects (Art. 34)? | REPLACE — required if high risk to rights/freedoms |
| 72-hour notification window | REPLACE — within / outside / n/a |

## 2. Narrative (from the GitHub issue)

## UAT-found defect — Current Cash Position did not reflect a same-day adjustment

**Requirement:** REQ-106
**Surface:** `services/cash-position-service.ts`, `components/features/reports/cash-position-section.tsx`

**What's broken:** During UAT of the bundled release PR (#771), a super-admin used "Adjust Position" on the Daily Report's Current Cash Position section, entered a new amount, and saved successfully — but the UI kept displaying the pre-existing (stale) amount instead of the newly entered one.

**Root cause:** `CashPositionService.getCashPositionForDate`/`getCashPositionForRange`'s closing-position formula (`opening + cashIn − cashOutExpenses − cashOutDeposits`) never summed `CashPositionAdjustment` entries whose `effectiveDate` falls *within* the currently-viewed business day. Same-day corrections were silently excluded from the displayed closing figure — they only appeared starting the *following* business day's report, once folded into "opening." The original AC6 e2e test (`e2e/finance/cash-tags-and-edit.spec.ts`) only asserted the summary card became *visible* after saving, never that the closing figure's value actually changed, which is why this shipped past CI.

**Expected vs actual:** Expected: entering a new position via "Adjust Position"/"Set Opening Balance" immediately updates the displayed closing figure for the period being viewed. Actual: the closing figure stayed at the pre-adjustment value until the next business day's report.

**Fix:** Added `CashPositionService.getAdjustmentsForRange`, summed into the closing calculation as a new `adjustments` field on `CashPositionSummary`; surfaced as a `± Adjustments` line in `CashPositionSection`. Strengthened the e2e AC6 assertion to check the closing figure's displayed numeric value, not just card visibility. Added a unit regression test (`__tests__/services/cash-position-service.test.ts`) pinning same-day-adjustment inclusion.

**Environment:** UAT deployment, reported 2026-09-15, during UAT review of PR #771 (REQ-104/105/106 bundle).

**Affected surface — risk class:** MEDIUM — user-visible feature defect on a financial reporting surface, no security/data-integrity risk (the underlying ledger data was always correct; only the displayed aggregate was stale).

**Known workaround:** Wait until the next business day's report, where the correction is folded into "opening" — not acceptable for same-day reconciliation, hence the fix.

### Framework attribution

This defect, once closed with the `incident` label, will be auto-exported as `incident_report` evidence and attribute to:

- [x] `ISO29119.3.5.4` (baseline — every incident_report)
- [x] `SOC2.CC7.2` — ops impact: a financial reporting surface silently displaying stale data is an ops/data-integrity concern
- [ ] `GDPR.Art-33` — personal data scope: no
- [ ] `GDPR.Art-34` — data-subject notification required: no
- [ ] `EUAIA.Art-9 / Art-14 / Art-15` — AI failure: no

### SDLC prep

- [x] I confirm this is NOT a security vulnerability.
- [x] I've searched existing issues and this isn't a duplicate.


## 3. Timeline (from issue comments)

### 2026-12-14T10:25:17Z — @metasession-dev

Closing: `CashPositionService` now sums same-period adjustments into the closing position (`getAdjustmentsForRange`; closing = opening + cashIn − cashOutExpenses − cashOutDeposits + adjustments, `services/cash-position-service.ts`), so a same-day adjustment shows immediately. Verified in the code on develop; I did not re-run the UAT scenario. Reopen if it still shows a stale amount.


## 4. Sign-off — REPLACE

| Role                                | Name    | Date    |
| ----------------------------------- | ------- | ------- |
| Incident Commander                  | REPLACE | REPLACE |
| Engineering lead                    | REPLACE | REPLACE |
| DPO (if personal data involved)     | REPLACE | REPLACE |
| Security lead                       | REPLACE | REPLACE |

---

_Source: auto-exported by `.github/workflows/incident-export.yml` when the originating issue was closed._
