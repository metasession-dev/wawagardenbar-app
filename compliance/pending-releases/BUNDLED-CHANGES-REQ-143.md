## Bundled Changes

- **Core tracked release:** `REQ-143`
- **Bundle manifest:** `BUNDLED-CHANGES-REQ-143.json`
- **Manifest hash:** `sha256:361ecffffce5b3fece68a6266cbd22d612e60fb1786139f5e2d66f5f09eefdff`
- **Absorbed predecessor releases:** None
- **Co-tracked bundle members:** REQ-144
- **Absorbed non-release work:** housekeeping commits since `origin/main`
- **Why bundled here:** Explicit predecessor release tickets and non-release work are consolidated under approval envelope `REQ-143`.
- **Evidence impact:** Evidence ownership remains on the source releases; the bundle manifest provides lineage and inherited visibility only.
- **Reviewer impact:** Approval scope includes the core tracked release plus the explicit predecessor releases and non-release work listed below.
- **Security / risk impact:** No additional security/risk impact identified automatically; reviewer must confirm in the canonical release artifacts.
- **Reference:** commit range `origin/main..HEAD`

### Explicit Constituent Releases

- None

### Absorbed Non-Release Work

- `48e10023` docs: record the welcome template submissions (production and UAT)
- `7a7002ce` docs: reword welcome_new_user so the body does not end with a placeholder

### Co-Tracked Bundle Members

Declared co-primary at Phase 1 planning time (devaudit-installer#736) — not absorbed predecessors, each keeps fully isolated per-REQ evidence:

- `REQ-144` (co-tracked/bundled) — Bundled REQ REQ-144
