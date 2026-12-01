## Bundled Changes

- **Core tracked release:** `REQ-131`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-131.json`
- **Manifest hash:** `sha256:a94dc991602db73a37000d762bab0c8cbe1f61b01fc5735521d6d634504d9fc5`
- **Absorbed predecessor releases:** None
- **Co-tracked bundle members:** REQ-132 REQ-133 REQ-134 REQ-135 REQ-136 REQ-137 REQ-138
- **Absorbed non-release work:** None
- **Why bundled here:** Explicit predecessor release tickets and non-release work are consolidated under approval envelope `REQ-131`.
- **Evidence impact:** Evidence ownership remains on the source releases; the bundle manifest provides lineage and inherited visibility only.
- **Reviewer impact:** Approval scope includes the core tracked release plus the explicit predecessor releases and non-release work listed below.
- **Security / risk impact:** No additional security/risk impact identified automatically; reviewer must confirm in the canonical release artifacts.
- **Reference:** commit range `origin/main..HEAD`

### Explicit Constituent Releases

- None

### Absorbed Non-Release Work

- None

### Co-Tracked Bundle Members

Declared co-primary at Phase 1 planning time (devaudit-installer#736) — not absorbed predecessors, each keeps fully isolated per-REQ evidence:

- `REQ-132` (co-tracked/bundled) — Completing a partially refunded order keeps its payment record (#1118)
- `REQ-133` (co-tracked/bundled) — Menu items without show and happy hour prices can be switched and edited (#1119)
- `REQ-134` (co-tracked/bundled) — Checkout keeps the customer's order type, the cookie banner never hides Pay, the free-delivery message uses settings (#1076, #1044, #1052)
- `REQ-135` (co-tracked/bundled) — Express Pickup orders save the pickup time; admin toasts are shown (#1072, #1043)
- `REQ-136` (co-tracked/bundled) — Public API checks the signed-in session's role scopes (#1022)
- `REQ-137` (co-tracked/bundled) — Auth rate limit keys on the trusted proxy address, 30 a minute (#1042)
- `REQ-138` (co-tracked/bundled) — Order detail shows the customer, never the staff member (#677)
