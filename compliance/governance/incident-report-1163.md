---
title: "[REGRESSION] critical/partial-payments.spec.ts :: critical/partial-payments.spec.ts › REQ-012: Tab Details Page — Partial Payment Display › tab details page loads with tab summary"
incident_id: "INC-20261206-1163"
incident_kind: "incident"
source_release: "REQ-012"
source_issue: "1163"
source_issue_url: "https://github.com/metasession-dev/wawagardenbar-app/issues/1163"
semantic_id: "INC-20261206-1163"
severity: "REPLACE — low | medium | high | critical"
detected_at: "2026-12-06T23:05:14Z"
resolved_at: "2026-12-14T10:23:47Z"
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

# Incident Report — [REGRESSION] critical/partial-payments.spec.ts :: critical/partial-payments.spec.ts › REQ-012: Tab Details Page — Partial Payment Display › tab details page loads with tab summary

**Framework coverage:**

- `ISO29119.3.5.4` (Test incident report)
- `SOC2.CC7.2` (System monitoring and incident response)
- `GDPR.Art-33` (Notification of a personal data breach to the supervisory authority — 72h)
- `GDPR.Art-34` (Communication of a personal data breach to the data subject)

**Source:** [#1163](https://github.com/metasession-dev/wawagardenbar-app/issues/1163)  
**Detected:** 2026-12-06T23:05:14Z  
**Closed:** 2026-12-14T10:23:47Z  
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

    **Spec file:** critical/partial-payments.spec.ts
    **Test name:** critical/partial-payments.spec.ts › REQ-012: Tab Details Page — Partial Payment Display › tab details page loads with tab summary
    **Final status:** failed
    **Error message:**
    ```
    Error: ^[[2mexpect(^[[22m^[[31mlocator^[[39m^[[2m).^[[22mtoBeVisible^[[2m(^[[22m^[[2m)^[[22m failed
    ```

    **Classification:** application-defect
    **Classification rationale:** Error is an assertion failure, application error, or unrecognised pattern. Defaulting to application defect (conservative).

    **testExecutionId:** 47710798172
    **Workflow run:** https://github.com/metasession-dev/wawagardenbar-app/actions/runs/47710798172
    **Git SHA:** dd7f5aedd5a600193e96eb51ff700478cebf65e8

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

### 2026-12-07T06:48:53Z — @github-actions

Additional failure detected in workflow run https://github.com/metasession-dev/wawagardenbar-app/actions/runs/47761760288 (SHA c0d4f8ed537a530f76a615741a8336b28b69f601). Spec: critical/partial-payments.spec.ts. Classification: application-defect. Rationale: Error is an assertion failure, application error, or unrecognised pattern. Defaulting to application defect (conservative).

### 2026-12-07T09:19:15Z — @github-actions

Additional failure detected in workflow run https://github.com/metasession-dev/wawagardenbar-app/actions/runs/47783269721 (SHA fe5d69310c2680eb67e62f8f56db99cb06a240af). Spec: critical/partial-payments.spec.ts. Classification: application-defect. Rationale: Error is an assertion failure, application error, or unrecognised pattern. Defaulting to application defect (conservative).

### 2026-12-07T10:30:36Z — @github-actions

Additional failure detected in workflow run https://github.com/metasession-dev/wawagardenbar-app/actions/runs/47795103807 (SHA fab56d5e2b28626dbb3447e405c297c8072cd7ac). Spec: critical/partial-payments.spec.ts. Classification: application-defect. Rationale: Error is an assertion failure, application error, or unrecognised pattern. Defaulting to application defect (conservative).

### 2026-12-14T10:23:47Z — @metasession-dev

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
