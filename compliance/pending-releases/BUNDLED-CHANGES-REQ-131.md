## Bundled Changes

- **Core tracked release:** `REQ-131`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-131.json`
- **Manifest hash:** `sha256:193d66c76f5168b5545117d3642fbb6aeeb5254ce1a57b606b81638064ef537a`
- **Absorbed predecessor releases:** None
- **Co-tracked bundle members:** REQ-132 REQ-133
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
