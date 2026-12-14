---
title: "[bug] E11000 on users.email_1 — user-creation paths missing E11000 guard (REQ-027 scope-gap)"
incident_id: "INC-20260608-335"
incident_kind: "incident"
source_release: "REQ-027"
source_issue: "335"
source_issue_url: "https://github.com/metasession-dev/wawagardenbar-app/issues/335"
semantic_id: "INC-20260608-335"
severity: "REPLACE — low | medium | high | critical"
detected_at: "2026-06-08T23:45:26Z"
resolved_at: "2026-12-14T11:31:50Z"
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

# Incident Report — [bug] E11000 on users.email_1 — user-creation paths missing E11000 guard (REQ-027 scope-gap)

**Framework coverage:**

- `ISO29119.3.5.4` (Test incident report)
- `SOC2.CC7.2` (System monitoring and incident response)
- `GDPR.Art-33` (Notification of a personal data breach to the supervisory authority — 72h)
- `GDPR.Art-34` (Communication of a personal data breach to the data subject)

**Source:** [#335](https://github.com/metasession-dev/wawagardenbar-app/issues/335)  
**Detected:** 2026-06-08T23:45:26Z  
**Closed:** 2026-12-14T11:31:50Z  
**Reporter:** @ostendo-io  
**Assignees:** _unassigned_  
**Labels:** `incident`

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

## Symptom

Production logs show:

```
E11000 duplicate key error collection: wawagardenbar.users index: email_1 dup key: { email: "adekunle@gmail.com" }
```

The collection is `wawagardenbar` (prod), not `wawagardenbar_uat`. The error indicates a `UserModel.save()` or `UserModel.create()` call hit the email_1 unique index on a value that already exists in the collection.

Operator's instinct ("I thought this bug was fixed ages ago") is correct for the case REQ-027 covered — but a sibling case slipped through.

## What REQ-027 actually delivered (RELEASED)

REQ-027 added **mangle-on-soft-delete** at two paths:

- `services/admin-service.ts:403-411` (admin delete)
- `app/actions/admin/user-actions.ts:150-158` (user/customer delete)

Both replace `email` with `del_<uid>@deleted` so the unique index frees up for re-registration.

That fix scope: **"the email was used by a soft-deleted user, and the user now wants to re-register."** Verified working.

## What it did NOT cover

REQ-027 was scoped to deleted-user reuse. It does NOT guard the user-creation paths. **All four below are unguarded against E11000 on email_1**:

### Path 1 — `app/actions/auth/send-email-pin.ts:72-83`

```ts
if (userByPhone) {
  targetUser = userByPhone;
  targetUser.email = emailLower;  // ← if any OTHER active user has emailLower, save() throws E11000
}
```

The `userByEmail` lookup right above this excludes `accountStatus: 'deleted'`. If a soft-deleted row with the un-mangled email still exists (e.g. pre-REQ-027 data, no backfill), the lookup misses it but the unique index doesn't.

### Path 2 — `app/actions/auth/send-email-pin.ts:78`

```ts
// "Should not happen if sendPinAction was called first, but handle it gracefully"
console.log('No user found by phone, creating new one');
targetUser = await UserModel.create({
  phone: sanitizedPhone,
  email: emailLower,        // ← no try/catch on E11000
  phoneVerified: false,
  isGuest: false,
});
```

### Path 3 — `app/actions/auth/send-pin.ts:42` + `send-whatsapp-pin.ts:44`

Same pattern — `UserModel.create()` without checking for existing email or catching E11000. These are the REQ-074 PIN-flow paths.

### Path 4 — `services/profile-service.ts:364`

```ts
user = await User.create({ ... });
```

Need to read full context — may have a similar gap.

## Most likely current culprit in prod

If the email "adekunle@gmail.com" is a common-name customer email, my bet is one of:

- **Race**: two concurrent email-PIN attempts for the same email, both pass the `userByEmail` check, both call save/create. Likelihood: HIGH for active users with the same email registering twice in quick succession.
- **Legacy data**: pre-REQ-027 soft-deleted user with un-mangled email still occupying the unique index. The `accountStatus: { $ne: 'deleted' }` lookup misses them. Likelihood: HIGH if REQ-027 didn't backfill existing deleted rows.

A read-only diagnostic query on prod would confirm:

```js
db.users.countDocuments({
  accountStatus: 'deleted',
  email: { $not: /^del_/, $ne: null }
})
```

If > 0, REQ-027 didn't backfill and Path 1/2 are hitting legacy un-mangled rows.

## Steps to reproduce (synthetic, on UAT)

1. Seed a user with `email: 'test@example.com', phone: 'P1'` and soft-delete them **without** running REQ-027's mangle (i.e. manually set `accountStatus: 'deleted'` keeping email un-mangled — simulates legacy pre-REQ-027 data)
2. Trigger email-PIN login with a NEW phone P2 + the same email `test@example.com`
3. Code lookup `userByEmail` with `accountStatus: { $ne: 'deleted' }` returns null
4. Code path enters "No user found by phone, creating new one" or "use the phone user and assign email"
5. **E11000** on `save()` / `create()` because the deleted row still occupies email_1

## Expected vs actual

**Expected**: graceful error to the customer ("Email is associated with a deleted account; contact support") OR auto-recover by mangling the deleted row + retrying the insert.

**Actual**: action throws E11000 to the user-facing toast. Customer sees an opaque error and cannot log in.

## Proposed fixes

**Fix 1 — Loud catch + handle**:

Each `UserModel.save()` and `UserModel.create()` in the user-creation paths gets a try/catch on E11000. On catch:
- If a soft-deleted row exists with the same email, mangle it inline (backfill on demand) + retry the insert.
- Otherwise return a clear error to the caller.

**Fix 2 — Backfill script**:

`scripts/backfill-mangle-deleted-users.ts` — find all `accountStatus: 'deleted'` rows with non-mangled email/phone/username and apply the same `del_<uid>` rewrite. Idempotent; safe to run multiple times. Run once against prod after operator authorisation.

**Fix 3 — Schema migration (optional)**:

Make the email unique index *partial* on `accountStatus !== 'deleted'`. This sidesteps the issue entirely — soft-deleted rows don't count against the index. More invasive; can land later if Fix 1+2 don't fully close the gap.

## Recommended approach

Land Fix 1 + Fix 2 together as a single REQ. Fix 1 closes the future bug; Fix 2 backfills the legacy state so the bug stops surfacing on existing data.

## Acceptance criteria

- [ ] Each of the 4 paths above (send-email-pin × 2, send-pin, send-whatsapp-pin) catches E11000 on email_1 and either auto-recovers (via inline mangle) or returns a user-friendly error
- [ ] `scripts/backfill-mangle-deleted-users.ts` is idempotent and reports `{ mangled, alreadyMangled }` counts
- [ ] Unit test: parameterised across the 4 paths × (a) deleted-row collides on email, (b) active-row collides on email
- [ ] Backfill script runs against UAT, then operator runs it against prod with confirmation
- [ ] Post-fix: zero E11000 entries on `email_1` in prod logs for a 7-day soak

## Risk classification

**MEDIUM** — fixes a production data-integrity bug affecting customer login. Mitigation: changes are defensive (try/catch + idempotent backfill); rollback by reverting the PR.

## Cross-references

- REQ-027 (RELEASED) — the in-scope fix for mangle-on-soft-delete; this issue is the scope-gap follow-up
- REQ-074 ([#292](https://github.com/metasession-dev/wawagardenbar-app/issues/292)) — added the PIN-flow paths (Path 3) that are unguarded
- `services/admin-service.ts:403-411` — mangle pattern to reuse
- `app/actions/admin/user-actions.ts:150-158` — mangle pattern to reuse

### Framework attribution

This defect, once closed with the `incident` label, will be auto-exported as `incident_report` evidence and attribute to:

- [x] `ISO29119.3.5.4` (baseline — every incident_report)
- [x] `SOC2.CC7.2` — ops impact: yes — customers hitting this cannot log in; opaque error toast surfaced to customer-facing PIN flow
- [ ] `GDPR.Art-33` — personal data scope: no — bug is on the unique-index write path, not on data access/exposure
- [ ] `GDPR.Art-34` — data-subject notification required: no
- [ ] `EUAIA.Art-9 / Art-14 / Art-15` — AI failure: no

Once closed, the `incident-export.yml` workflow exports this issue's body to `compliance/governance/incident-report-<N>.md`, auto-files a PR with the GDPR triage + sign-off sections to fill in. Merge that PR → `compliance-evidence.yml` uploads as `incident_report`.

🤖 Filed from operator-reported prod symptom during REQ-076 close-out, after grepping the 4 unguarded user-creation paths

## 3. Timeline (from issue comments)

### 2026-12-14T11:31:49Z — @metasession-dev

Closing at the operator's request. I did not find an E11000 guard on the user-creation paths, so the duplicate-key error on `users.email_1` could still occur. Reopen if it appears in production logs again.


## 4. Sign-off — REPLACE

| Role                                | Name    | Date    |
| ----------------------------------- | ------- | ------- |
| Incident Commander                  | REPLACE | REPLACE |
| Engineering lead                    | REPLACE | REPLACE |
| DPO (if personal data involved)     | REPLACE | REPLACE |
| Security lead                       | REPLACE | REPLACE |

---

_Source: auto-exported by `.github/workflows/incident-export.yml` when the originating issue was closed._
