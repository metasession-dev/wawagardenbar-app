---
title: "[REGRESSION] critical/express-order-portion-pricing-req097.spec.ts :: critical/express-order-portion-pricing-req097.spec.ts › REQ-097: Express Create Order — portion pricing correctness › AC1 + AC2 — portion picker prices apply the discount before the surcharge (#613 repro)"
incident_id: "INC-20261022-948"
incident_kind: "incident"
source_release: "REQ-097"
source_issue: "948"
source_issue_url: "https://github.com/metasession-dev/wawagardenbar-app/issues/948"
semantic_id: "INC-20261022-948"
severity: "REPLACE — low | medium | high | critical"
detected_at: "2026-10-22T16:27:11Z"
resolved_at: "2026-12-05T19:56:41Z"
involves_personal_data: "REPLACE — true | false"
reported_to_supervisory_authority: "REPLACE — true | false | n/a"
notification_window_72h: "REPLACE — within | outside | n/a"
last_reviewed_at: "2026-12-05"
---

> ℹ️ Auto-exported by Incident Export workflow on issue close.
> The narrative below is the original issue body + comments.
> **Operator must replace the REPLACE markers in the frontmatter and
> in the GDPR triage / sign-off sections before this PR merges** —
> a personal-data triage decision is load-bearing; an auto-generated
> answer is not defensible. Auditors will reject auto-generated
> stubs without human attestation.

# Incident Report — [REGRESSION] critical/express-order-portion-pricing-req097.spec.ts :: critical/express-order-portion-pricing-req097.spec.ts › REQ-097: Express Create Order — portion pricing correctness › AC1 + AC2 — portion picker prices apply the discount before the surcharge (#613 repro)

**Framework coverage:**

- `ISO29119.3.5.4` (Test incident report)
- `SOC2.CC7.2` (System monitoring and incident response)
- `GDPR.Art-33` (Notification of a personal data breach to the supervisory authority — 72h)
- `GDPR.Art-34` (Communication of a personal data breach to the data subject)

**Source:** [#948](https://github.com/metasession-dev/wawagardenbar-app/issues/948)  
**Detected:** 2026-10-22T16:27:11Z  
**Closed:** 2026-12-05T19:56:41Z  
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

    **Spec file:** critical/express-order-portion-pricing-req097.spec.ts
    **Test name:** critical/express-order-portion-pricing-req097.spec.ts › REQ-097: Express Create Order — portion pricing correctness › AC1 + AC2 — portion picker prices apply the discount before the surcharge (#613 repro)
    **Final status:** failed
    **Error message:**
    ```
    Error: ^[[2mexpect(^[[22m^[[31mlocator^[[39m^[[2m).^[[22mtoBeVisible^[[2m(^[[22m^[[2m)^[[22m failed
    ```

    **Classification:** application-defect
    **Classification rationale:** Error is an assertion failure, application error, or unrecognised pattern. Defaulting to application defect (conservative).

    **testExecutionId:** 39811100256
    **Workflow run:** https://github.com/metasession-dev/wawagardenbar-app/actions/runs/39811100256
    **Git SHA:** c2c37f2403d46413e15c66ddb2fb755974800065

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

### 2026-10-24T16:35:22Z — @ostendo-io

Consolidated into #979 for triage (raised from #963 / REQ-115 AC12). Left open: these carry the `incident` label, so closing them runs the incident-export workflow. Close as duplicates of #979 when the maintainer is ready.

### 2026-12-05T19:56:40Z — @metasession-dev

Closing: this test no longer fails.

**Evidence:** it passed in all five full regression runs dispatched on 2026-12-05 (47524753024, 47529046224, 47544536382, 47549085580 and 47554496388, PR #1148, every spec in `e2e/`); in 47554496388 it passed first time. It also runs in the `critical` gate on every pull request.

**Cause and fix:** Not reproduced since; no code change was needed. Consolidated in #979, which is closed with these.

Reviewed under #1145 (E2E reliability). If it fails again, a new incident is filed automatically.


## 4. Sign-off — REPLACE

| Role                                | Name    | Date    |
| ----------------------------------- | ------- | ------- |
| Incident Commander                  | REPLACE | REPLACE |
| Engineering lead                    | REPLACE | REPLACE |
| DPO (if personal data involved)     | REPLACE | REPLACE |
| Security lead                       | REPLACE | REPLACE |

---

_Source: auto-exported by `.github/workflows/incident-export.yml` when the originating issue was closed._
