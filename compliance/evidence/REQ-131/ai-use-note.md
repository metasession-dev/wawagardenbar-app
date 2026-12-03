# AI use note — REQ-131

**Tool:** Claude Code (Anthropic), driving the `sdlc-implementer` skill
**Model:** Claude Sonnet 5.5 (claude-sonnet-5-5)
**Session:** ac8e55aa-87eb-4514-bb27-6e5c6509a6c1
**Commits:** the commits of this REQ carrying the `Sdlc-Implementer-Sentinel:` trailer, `4f661b4e` onward
**Human reviewer:** the operator who approves the release (william@ostendo.io)

AI wrote the plan, SRS items, ADR-016 draft, risk entries, the implementation, the unit and e2e tests, the runbook, the draft RoPA and DPIA, and this evidence under the operator's direction (the operator asked for #976 to be implemented and approved the plan and decisions D1 to D10 on 2026-11-30). The RoPA and DPIA are drafts: the controller details, retention periods marked REPLACE, risk acceptance and sign-offs are the operator's. The operator decides the sign-offs and approves the release.

## Bundled Release Context

- **Core tracked release:** `REQ-131` (this REQ is the core)
- **Absorbed predecessor releases:** None
- **Absorbed non-release work:** None; see `compliance/pending-releases/BUNDLED-CHANGES-REQ-131.md`
- **Why bundled here:** REQ-133 (#1119, MEDIUM, menu items that cannot be switched unavailable) and REQ-132 (#1118, HIGH) are fixes the operator asked to ship in this release; REQ-132 is a fix found during the REQ-131 UAT (completing a partially refunded order overwrote its payment record). The operator asked on 2026-11-30 that it ship in this release; REQ-131 had not been submitted for UAT review, so the bundle is declared before approval.
- **Evidence impact:** each REQ keeps its own evidence directory; the UAT pack is on REQ-131 and gains steps for REQ-132.
- **Reviewer impact:** approval covers REQ-131 and its co-tracked members REQ-132 and REQ-133 (the bundle runs at HIGH).
- **Security / risk impact:** see `security-summary.md`, R-88 to R-91 and, for the members, R-92 and R-93 in `compliance/risk-register.md`.
- **Reference:** commit range `origin/main..HEAD`
