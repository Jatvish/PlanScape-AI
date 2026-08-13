# PlanScape Next Tasks

This is the shared, version-controlled working backlog. It is intentionally ordered: structural correctness and safe traversal come before visual decoration. Completed tasks move to the history section; this file is reviewed and shown after each completed task.

## Next up

- [ ] **Manual structural-review cross-check** - revisit candidate wall authoring and balcony/exterior-edge classification against several uploaded plans before relying on it for broader production use. Verify the reviewed curb, railing, access-opening, and collider result visually and against source measurements.

- [ ] **Room geometry beyond rectangles** - support reviewed simple room polygons and non-rectangular exterior footprints. Continue to reject self-intersections and ambiguous geometry; do not invent measurements or placement from AI observations.

- [ ] **Interior asset-library quality pass** - replace selected procedural placeholder models with a small curated set of licensed/attributed 3D assets or more detailed authored models. Keep editable bounding dimensions separate from visual mesh dimensions and preserve non-colliding furniture MVP behaviour.

- [ ] **Interior editing usability pass** - save/reopen all interior, wall-finish, and ceiling decisions reliably; add undo/redo where useful; improve selection feedback and placement controls without changing the canonical floor-plan schema.

- [ ] **Plan import/reconstruction accuracy QA** - expand deterministic validation and review diagnostics for scale, room placement, walls, openings, exterior edges, and floor coverage. Add representative plan fixtures before enabling broader production use.

- [ ] **Multi-storey and stairs model** - add explicit storeys, vertical connections, stairs, and level-aware navigation. This requires a schema extension and should follow the single-level structural review work.

- [ ] **Project persistence for hosting** - retain the current local project-file workflow as an export/import format, then add a backend database and object storage only when authentication, collaboration, or hosted persistence is required.

- [ ] **Production hardening** - performance budgets, asset loading/code splitting, error reporting, security review, accessibility, backups, and deployment configuration.

## Recently completed

- [x] Candidate save/open project workflow, including separately stored furniture/interior state.
- [x] Candidate room placement and room-size editing in millimetres and feet/inches.
- [x] Human-reviewed opening placement from the calibrated blueprint, including deterministic wall-relative offsets and renderer/collider parity.
- [x] Candidate balcony, terrace, and exterior-edge review, including explicit exposed-edge curbs, descriptor-driven rails, and matching safety colliders.
- [x] Candidate structural-wall authoring with human-reviewed millimetre endpoints, thickness, height, role, and conflict validation.
- [x] Ceiling editor vertical slice: room-targeted false-ceiling features, fans, and chandeliers as decorative layers.
- [x] Premium ceiling catalogue parity pass: four distinct false ceilings, four fans, and four chandeliers share the exact same 3D model between catalogue preview and placed scene output.
- [x] Interior door design editor: visual finish selection for validated doors only.
- [x] Floor finishes editor: room-scoped decorative floor material overlays with project save/open support.
- [x] Basic furniture, decor, wall-finish, and room-focus editing workflows.
- [x] Adjustable global wall/ceiling height, with 3000 mm (about 10 ft) as the current default.
- [x] Initial premium furniture, appliance, bathroom-fixture, recliner, wardrobe, television, and relief wood-finish catalogues.
- [x] Golden-only exposed-edge railing/collider baseline (Phase 3B).

## Notes

- Canonical dimensions remain millimetres; the renderer uses 1000 mm = 1 world unit = 1 metre.
- AI evidence remains observations only. Geometry, walls, openings, balconies, railings, colliders, and placement remain deterministic code plus explicit human review.
- A future balcony task must not automatically remove walls or add a railing merely because the AI labelled a space as a balcony.
