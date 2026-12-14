---
title: "[REGRESSION] critical/partial-payment-item-selection.spec.ts :: critical/partial-payment-item-selection.spec.ts › [REQ-139] item-level partial payments on a tab › [REQ-139][AC4] submitting with no item ticked shows an inline error"
incident_id: "INC-20261207-1168"
incident_kind: "incident"
source_release: "REQ-139"
source_issue: "1168"
source_issue_url: "https://github.com/metasession-dev/wawagardenbar-app/issues/1168"
semantic_id: "INC-20261207-1168"
severity: "REPLACE — low | medium | high | critical"
detected_at: "2026-12-07T11:12:17Z"
resolved_at: "2026-12-14T10:23:45Z"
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

# Incident Report — [REGRESSION] critical/partial-payment-item-selection.spec.ts :: critical/partial-payment-item-selection.spec.ts › [REQ-139] item-level partial payments on a tab › [REQ-139][AC4] submitting with no item ticked shows an inline error

**Framework coverage:**

- `ISO29119.3.5.4` (Test incident report)
- `SOC2.CC7.2` (System monitoring and incident response)
- `GDPR.Art-33` (Notification of a personal data breach to the supervisory authority — 72h)
- `GDPR.Art-34` (Communication of a personal data breach to the data subject)

**Source:** [#1168](https://github.com/metasession-dev/wawagardenbar-app/issues/1168)  
**Detected:** 2026-12-07T11:12:17Z  
**Closed:** 2026-12-14T10:23:45Z  
**Reporter:** @app/github-actions  
**Assignees:** _unassigned_  
**Labels:** `incident`, `application-defect`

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

    ## E2E Regression Failure — application-defect

    **Spec file:** critical/partial-payment-item-selection.spec.ts
    **Test name:** critical/partial-payment-item-selection.spec.ts › [REQ-139] item-level partial payments on a tab › [REQ-139][AC4] submitting with no item ticked shows an inline error
    **Final status:** failed
    **Error message:**
    ```
    Error: ^[[2mexpect(^[[22m^[[31mlocator^[[39m^[[2m).^[[22mtoContainText^[[2m(^[[22m^[[32mexpected^[[39m^[[2m)^[[22m failed
    ```

    **Classification:** application-defect
    **Classification rationale:** Error is an assertion failure, application error, or unrecognised pattern. Defaulting to application defect (conservative).

    **testExecutionId:** 47801164580
    **Workflow run:** https://github.com/metasession-dev/wawagardenbar-app/actions/runs/47801164580
    **Git SHA:** dbc1c90fcd48d6161ad8b265e0de67c389c3c570

    This regression was detected and classified by the autonomous E2E Regression CI run. A human should confirm the classification, adjust severity if needed, and close once fixed. The `incident` label ensures an `incident_report` will be generated on close.

    ### Framework attribution

    This defect, once closed with the `incident` label, will be auto-exported as `incident_report` evidence and attribute to:

    - [x] `ISO29119.3.5.4` (baseline — every incident_report)
    - [ ] `SOC2.CC7.2` — ops impact: <!-- devaudit-installer#899: this is a CI-caught, pre-merge regression — contained by definition, not a live incident. Tick only if you confirm this actually reached production or caused a real monitoring/incident-response event; touching production-adjacent code is not itself ops impact. -->
    - [ ] `GDPR.Art-33` — personal data scope: <REPLACE — yes/no>
    - [ ] `GDPR.Art-34` — data-subject notification required: <REPLACE — yes/no>
    - [ ] `EUAIA.Art-9 / Art-14 / Art-15` — AI failure: <REPLACE — yes/no, which article(s)>

    Once closed, the `incident-export.yml` workflow exports the body of this issue to `compliance/governance/incident-report-<N>.md`.

## 3. Timeline (from issue comments)

### 2026-12-14T10:23:45Z — @metasession-dev

Closing: this failure was seen on an earlier commit. `E2E Regression` on develop has passed on every run since (2026-12-08 through 2026-12-13, e.g. run 49136934194), so it is not reproducing on current code. Reopen if it recurs.


## 4. Sign-off — REPLACE

| Role                                | Name    | Date    |
| ----------------------------------- | ------- | ------- |
| Incident Commander                  | REPLACE | REPLACE |
| Engineering lead                    | REPLACE | REPLACE |
| DPO (if personal data involved)     | REPLACE | REPLACE |
| Security lead                       | REPLACE | REPLACE |

---

_Source: auto-exported by `.github/workflows/incident-export.yml` when the originating issue was closed._
