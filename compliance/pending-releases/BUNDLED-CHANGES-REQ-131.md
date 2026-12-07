## Bundled Changes

- **Core tracked release:** `REQ-131`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-131.json`
- **Manifest hash:** `sha256:9557aa08d5151a73d64dfafef8b199a61402ebeff197961a81b6ab8a3597ab64`
- **Absorbed predecessor releases:** REQ-139
- **Co-tracked bundle members:** REQ-132 REQ-133 REQ-134 REQ-135 REQ-136 REQ-137 REQ-138
- **Absorbed non-release work:** housekeeping commits since `origin/main`
- **Why bundled here:** Explicit predecessor release tickets and non-release work are consolidated under approval envelope `REQ-131`.
- **Evidence impact:** Evidence ownership remains on the source releases; the bundle manifest provides lineage and inherited visibility only.
- **Reviewer impact:** Approval scope includes the core tracked release plus the explicit predecessor releases and non-release work listed below.
- **Security / risk impact:** No additional security/risk impact identified automatically; reviewer must confirm in the canonical release artifacts.
- **Reference:** commit range `origin/main..HEAD`

### Explicit Constituent Releases

- `REQ-139` (predecessor/superseded) — Item-level partial payments and Daily Report unpaid / prior-day sections (#990)

### Absorbed Non-Release Work

- `bcd557a6` test: reset seeded tab ids when a worker re-enters partial-payments.spec
- `478612fb` test: warm the API routes the E2E tests call directly
- `4512c358` test: fix three order-dependent waits in the regression serial part
- `79bd58e0` test: wait for the Paystack refund id before sending the refund webhook
- `2d212152` test: keep WhatsApp booking-intent senders apart across workers
- `5b3101f1` test: run inventory-crud and pending-expenses in the serial part
- `67982f55` test: unique seeded order numbers, expense-link in the serial part
- `98e26196` test: give each nightly regression shard 20 minutes instead of 15
- `8c9b97d2` test: run four more shared-state specs in the regression serial part
- `ec098a07` test: run the nightly regression with 2 Playwright workers
- `77a7b0b9` test: keep the REQ-122 staff notification tests in one worker
- `57600384` test: give the switch-restore hook room for the cache wait
- `40c7ca27` test: wait out the WhatsApp switch cache after restoring switches
- `450120c1` test: keep the REQ-084 admin tab checkout tests in one worker
- `86f82610` test: run the notification-settings specs in the critical chain
- `347e2fb4` test: keep the critical aggregate chain at one worker
- `7afd27fc` test: run smoke and critical with 2 Playwright workers in CI
- `889a1ee3` ci: skip Quality Gates for docs, DevAudit metadata and issue templates
- `19945a7d` ci: turn off report-only authenticated E2E in Quality Gates
- `ae7dbc3d` chore(deps): bump mongoose, dompurify and ws for new high advisories
- `07af94b0` chore: sync SDLC templates from DevAudit 2.0.0

### Co-Tracked Bundle Members

Declared co-primary at Phase 1 planning time (devaudit-installer#736) — not absorbed predecessors, each keeps fully isolated per-REQ evidence:

- `REQ-132` (co-tracked/bundled) — Completing a partially refunded order keeps its payment record (#1118)
- `REQ-133` (co-tracked/bundled) — Menu items without show and happy hour prices can be switched and edited (#1119)
- `REQ-134` (co-tracked/bundled) — Checkout keeps the customer's order type, the cookie banner never hides Pay, the free-delivery message uses settings (#1076, #1044, #1052)
- `REQ-135` (co-tracked/bundled) — Express Pickup orders save the pickup time; admin toasts are shown (#1072, #1043)
- `REQ-136` (co-tracked/bundled) — Public API checks the signed-in session's role scopes (#1022)
- `REQ-137` (co-tracked/bundled) — Auth rate limit keys on the trusted proxy address, 30 a minute (#1042)
- `REQ-138` (co-tracked/bundled) — Order detail shows the customer, never the staff member (#677)
