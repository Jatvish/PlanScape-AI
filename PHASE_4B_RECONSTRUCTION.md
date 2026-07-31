# Phase 4B — Reconstruction Proposal Baseline

## Status and frozen inputs

Phase 4B starts from the accepted Phase 4A evidence boundary and the accepted Golden structural/traversal baseline. Before Phase 4B edits, automated baselines were:

- frontend: 29 Vitest files, 147 tests;
- backend: 34 Pytest tests;
- Golden fixture: 27 rooms/spaces, 54 canonical walls, 25 doors, 8 windows, 5 vents;
- Golden structural support: 38 structural openings, 1 open boundary, 7 traversal supports, 4 exterior-safety descriptors/colliders;
- Phase 3B presentation: 119 opening-assembly boxes and 28 railing boxes.

The accepted `apps/web/src/fixtures/goldenApartment.ts` coordinates, walls, rooms, openings, and evidence ledger are not reconstruction input and were not changed. The Phase 4B Golden benchmark is evaluation-only.

## Layered architecture

```text
uploaded source
  -> ArchitecturalEvidence 1.0 (visible/inferred evidence, no final geometry)
  -> ReconstructionProposal 1.0 (deterministic candidates + provenance)
  -> ReconstructionReview 1.0 (separate human-decision overlay)
  -> guarded promotion
  -> new FloorPlan 1.0 candidate + CandidateManifest 1.0
  -> existing deterministic geometry engine
```

These layers are intentionally separate. AI evidence is not final geometry. A proposal is not accepted geometry. Review does not mutate evidence or proposal. Promotion never overwrites Sample or Golden.

The current service is request-contained and has no database. The UI holds the promoted candidate only for the current page session; stable JSON export is explicit.

## ReconstructionProposal 1.0

The Pydantic proposal boundary forbids unknown fields and rejects non-finite numbers. It contains:

- metadata: stable proposal ID, algorithm/schema versions, source filename, and deterministic source extraction timestamp;
- source-evidence summary;
- unit reconciliation;
- proposal coordinate system and provisional axis constraints;
- room candidates with identities, unordered dimensions, selected orientation, placements, alternatives, and status;
- circulation candidates without automatic polygons;
- explicit spatial constraints and violation values;
- canonical wall candidates and wall diagnostics;
- opening candidates, ranked parent walls, and nullable numeric fields;
- reconciled adjacency results;
- structured `INFO`, `WARNING`, `ERROR`, and `BLOCKING` diagnostics;
- `DRAFT`, `PARTIALLY_RESOLVED`, `REVIEW_REQUIRED`, `VALIDATED`, `REJECTED`, and `PROMOTABLE` statuses.

The proposal schema is not reused as the normalized `FloorPlan` schema. Proposal fields may be ambiguous or unresolved; accepted `FloorPlan` fields may not.

## Field-level provenance

Each reconstructed semantic or numeric field can independently record:

- `sourceEvidenceIds`;
- derivation kind: `DIRECT_EVIDENCE`, `NORMALIZED_TEXT`, `DERIVED_FROM_DIMENSION`, `DERIVED_FROM_ALIGNMENT`, `DERIVED_FROM_ADJACENCY`, `DERIVED_FROM_OPENING`, `ESTIMATED`, `HUMAN_CONFIRMED`, `HUMAN_OVERRIDDEN`, or `UNRESOLVED`;
- confidence in `[0, 1]`;
- a concise audit summary;
- assumption IDs;
- human override status;
- warnings.

Audit summaries explain reproducible derivation without storing private or hidden reasoning traces. Human override provenance is kept in the review overlay and candidate manifest rather than rewritten into source evidence.

## Unit reconciliation

The primary detected unit is selected deterministically. Explicit metric conversion factors are:

- `mm -> mm`: `1`;
- `cm -> mm`: `10`;
- `m -> mm`: `1000`.

The candidate `FloorPlan` is always millimetres. Supported explicit `ft_in` notation is parsed deterministically and converted using exactly 304.8 millimetres per foot while preserving the source text. Unknown units and unsupported or ambiguous dimension syntax remain unresolved and produce a blocking diagnostic. Secondary imperial equivalents do not override a high-confidence primary metric unit. Numeric room sizes alone do not establish plan placement; normalized image regions or human-reviewed coordinates remain required before promotion.

## Room identity and dimension reconciliation

Room proposal IDs derive from page-namespaced evidence IDs. All raw labels remain attached. A documented, conservative alias function normalizes variants such as `BED ROOM-1` and `BEDROOM 1`, but evidence entities remain separate. Repeated generic labels such as `DRESS`, `TOILET`, `BALCONY`, and `LOBBY` are never merged merely because their text is equal. `possibleDuplicateOf`, alternative identities, and warnings remain reviewable.

Printed room dimensions are treated as an unordered physical pair. Values convert to millimetres using the selected unit. The annotation alone does not establish plan-axis width/depth. When a room has an approximate normalized region, the ordered and 90-degree alternatives are compared to its aspect ratio and the closest orientation is selected with an explicit warning. Without a region, the physical pair remains known but plan-axis orientation and placement remain unresolved. Conflicting associated dimension evidence leaves selected axes unresolved and exposes alternatives.

## Coordinate system, anchor, and placement

Proposal coordinates use:

- image space: normalized page coordinates;
- provisional plan unit: millimetres when resolved;
- X axis: image right;
- Y axis: image down;
- origin: top-left of a deterministically selected anchor room.

The proposal origin is not the frozen Golden origin. Anchor scoring uses confidence, presence of both a region and dimension pair, room area, adjacency degree, and image centrality, with stable ID tie-breaking. It does not inspect room names and does not load Golden coordinates.

For reconstructable rooms, the reconciler computes independent provisional X and Y scale constraints as medians of selected metric room sides divided by approximate normalized-region spans. These constraints are explicitly provisional; the algorithm does not claim that the raw image has one exact global pixel-to-mm scale. Placement is the region top-left delta from the anchor multiplied by the respective median constraint, with deterministic rounding.

Rooms without a defensible region remain unresolved. If an unresolved room is adjacent to a region-bearing room, right/below/left/above alternatives are generated in a stable order; no random optimizer or heavy solver is used. The current strong Golden mock therefore reconstructs five rooms and leaves twenty room candidates unresolved.

## Spatial constraints

Constraints are first-class inspectable records, not hidden placement conditions. Phase 4B emits:

- hard room-dimension constraints;
- hard/soft adjacency or opening-connection constraints according to confidence;
- hard pairwise no-overlap constraints for placed rooms;
- soft relative horizontal-ordering constraints from normalized image regions.

The schema supports left/right/above/below and edge-alignment kinds for future review/propagation. Each constraint has entity IDs, strength, confidence, status, optional violation millimetres, and provenance. Low-confidence adjacency does not distort geometry merely to become satisfied.

## Circulation candidates

An `OPEN_CONNECTION` can create an unresolved circulation hypothesis containing associated rooms and provenance. It never creates a final floor polygon and never fills every gap. This prevents both arbitrary voids and universal-floor masking of missing labels.

## Canonical wall segmentation

Only required, resolved rectangular rooms feed wall generation. For each rectangle:

1. create top, bottom, left, and right boundary intervals;
2. compare parallel boundaries from different rooms;
3. treat boundaries within 250 mm with at least a 50 mm longitudinal overlap as a shared physical span;
4. emit the shared span once at the midpoint between the evidence-derived boundaries;
5. mark the shared interval consumed on both source boundaries;
6. subtract consumed intervals from each original boundary;
7. emit remaining exterior fragments at least 50 mm long;
8. canonicalize exact keyed duplicates and sort deterministically.

This prevents layered room-perimeter walls and gives one centerline for a shared physical wall. Wall thickness `150 mm` and height `3000 mm` are documented `ESTIMATED` defaults, never PDF-exact values. Both assumptions must be explicitly accepted before promotion.

Wall diagnostics cover zero-length walls, tiny fragments, forward/reversed duplicates, collinear overlap, near-parallel double spans, small collinear endpoint gaps, and high-degree junctions. Python validates proposal candidates; after promotion the existing TypeScript wall/opening segmentation remains the renderer/physics boundary. This is a documented JSON-contract boundary rather than an attempt to run frontend geometry from Python.

## Openings and adjacency

Opening evidence preserves code, kind, source IDs, confidence, associated rooms, probable adjacency pairs, and warnings. D1/W1/V1-style schedule codes never imply offset, width, height, or sill. Those numeric fields remain null unless explicit evidence or a human review supplies them.

Parent-wall candidates are ranked deterministically:

- `0.98`: a shared wall separates both associated rooms;
- `0.75`: a wall includes every explicitly associated room;
- `0.45`: a wall is incident to only one associated room.

A parent is selected only when the top candidate is uniquely stronger and at least `0.9`; otherwise it remains unresolved. Opening D1 between the reconstructed Drawing/Foyer and Living rooms is required for the current vertical slice and intentionally blocks promotion until its numeric fields are reviewed.

Adjacency proposals compare extracted relationships with canonical shared-wall pairs and report `SATISFIED`, `VIOLATED`, `UNRESOLVED`, or `REJECTED`. Geometry is not moved to satisfy weak model output.

## Validation and statuses

Proposal validation checks canonical units, globally unique proposal IDs, finite values, resolved required room dimensions/placements, hard non-overlap/relationship constraints, wall defects, opening parent references, opening numeric completeness, and unresolved counts. A base proposal can validly be `REVIEW_REQUIRED`; incompleteness is not silently converted into geometry.

Review validation additionally requires:

- review/proposal identity match;
- unique decisions and known targets;
- valid non-negative numeric overrides;
- `ReviewStatus.ACCEPTED` and an `ACCEPT_PROPOSAL` decision;
- explicit acceptance of estimated wall defaults;
- no rejected required candidate;
- every required opening parent and numeric field resolved;
- positive opening width/height;
- `offset + width <= parent wall length`;
- `sill + height <= parent wall height`.

`PROMOTABLE` means zero `BLOCKING` review diagnostics. Promotion failures return HTTP 409 and structured `PROPOSAL_NOT_PROMOTABLE` details. Blocking entities are never silently dropped.

## Review overlay and future editing

`ReconstructionReview 1.0` has its own ID, proposal ID, status, reviewer, timestamp, and decisions. Supported decision kinds are explicit proposal acceptance, candidate rejection, alternative selection, numeric override, mark unresolved, and estimate acceptance. Phase 4B UI exposes the minimal opening overrides, optional non-required opening rejection, wall-estimate acceptance, and proposal acceptance.

For dimensioned evidence without normalized image regions, the human spatial editor accepts a local PNG/JPEG/WebP blueprint. The reviewer enters one known distance either in millimetres or as separate feet/inches values, clicks its two endpoints, chooses each room's quarter-turn orientation, and clicks the room's top-left footprint corner. Placed rectangles support pointer-captured dragging; transient positions render locally and only the final position is committed to the review on pointer release. The browser deterministically converts those interactions into canonical `xMm`, `yMm`, and `rotationDegrees` review decisions. The source image is never uploaded by this editor and is not persisted. The backend requires every non-rejected dimensioned room to have all three values, rejects unsupported rotations and positive footprint overlap, and regenerates walls from the effective reviewed rooms.

The raw evidence, original proposal, review, and promoted candidate remain separate artifacts. Spatial coordinates live only in the review overlay until guarded promotion. This preserves undo/reset and provenance without mutating the imported evidence. The editor supports click-to-place/reposition and direct X/Y correction; freeform drag, arbitrary-angle rotation, and polygon editing remain deferred.

## Promotion output

Promotion creates a new `FloorPlan 1.0` in millimetres:

- each required resolved room becomes a four-point rectangle preserving its proposed footprint;
- canonical wall candidate endpoints, accepted thickness, and accepted height become normalized walls;
- required reviewed openings become normalized door/window/vent entries;
- source scale status is `estimated`, with a truthful scale-evidence description;
- no unresolved/non-required entity is silently promoted.

The separate `CandidateManifest 1.0` records candidate/proposal/review IDs, promotion time, confidence, explicitly excluded candidate IDs, accepted assumption IDs, and source evidence filename. The candidate is session-only in the frontend and appears as `CANDIDATE` alongside, not in place of, `SAMPLE` and `GOLDEN`. Phase 4B candidate preview remains overview-only.

## Golden reconstruction benchmark

`apps/api/app/benchmarks/golden_reconstruction_subset.json` contains evaluation targets only for Drawing/Foyer, Living, Dining, Kitchen, and Master Bedroom. It records expected dimensions, locations, four important adjacency/shared-wall pairs, and the D1 Drawing/Foyer–Living opening expectation.

`app.services.reconstruction` does not import the benchmark or evaluator. A boundary test replaces the benchmark loader with an exception and confirms proposal generation still succeeds. The evaluator loads the benchmark only after a proposal exists.

Placement evaluation applies deterministic median translation alignment across matched room top-left positions. The proposal remains unchanged. Independent results include:

- ordered, rotated, mismatching dimensions and median absolute error;
- translation vector, median/max centroid error, and median edge error;
- relative X/Y ordering;
- adjacency recall and false positives;
- total/shared walls, expected shared-pair recall, duplicate/near-parallel/zero counts;
- opening code/kind/connected-pair/parent match and unresolved required count;
- reachable expected rooms, unresolved rooms, and blocking diagnostics.

There is no aggregate accuracy score.

## Backend endpoints

- `POST /api/plans/reconstruction-proposals`
  - request: `{ "evidence": ArchitecturalEvidence 1.0 }`
  - response: `ReconstructionProposal 1.0`
- `POST /api/plans/reconstruction-proposals/evaluate-golden`
  - request: `ReconstructionProposal 1.0`
  - response: independent Golden proposal metrics
- `POST /api/plans/reconstruction-proposals/review`
  - request: `{ "proposal", "review" }`
  - response: effective status, applied decision IDs, promotion readiness, diagnostics
- `POST /api/plans/reconstruction-proposals/review-preview`
  - request: `{ "proposal", "review" }`
  - response: an overview-only candidate-shaped `FloorPlan` derived from the current review, or HTTP 409 when reviewed geometry is incomplete/invalid
- `POST /api/plans/reconstruction-proposals/promote`
  - request: `{ "proposal", "review" }`
  - response: `{ "candidate", "manifest" }`, or HTTP 409 structured blockers

No endpoint persists source, evidence, proposal, review, or candidate unless the existing explicit Phase 4A evidence save is requested.

## Frontend workflow

After Phase 4A extraction, **Generate reconstruction proposal** calls the proposal endpoint. The developer workspace presents:

- unit, anchor, status, resolved/unresolved counts, wall/opening counts, and blockers;
- room identity, dimensions, placement, status, confidence, and field provenance;
- canonical wall coordinates, classification, source rooms, estimated thickness/height;
- opening code/kind, required state, ranked/selected parent, and nullable dimensions;
- constraint counts and structured diagnostics;
- independent Golden proposal evaluation;
- a warning-labelled unvalidated overview preview;
- a local blueprint calibration and rectangular room-placement editor when global placement evidence is absent;
- explicit review controls and review-validation result;
- guarded promotion and stable proposal/review/candidate/manifest JSON exports.

The safe preview adapter accepts only finite resolved rooms, non-zero walls with positive thickness/height, and fully resolved valid openings. For spatial-review proposals, preview calls the backend so the same reviewed-room and wall derivation used by promotion supplies the renderer. It excludes unresolved or invalid entities before the existing renderer sees them. It does not enable first-person mode.

## Human spatial calibration procedure

1. Generate a reconstruction proposal after validating the imported evidence.
2. In **Human spatial calibration**, choose a high-resolution image of the same blueprint page. Convert PDFs to PNG/JPEG first.
3. Choose **Feet and inches** or **Millimetres**, then enter a printed source length. Imperial imports default to feet/inches, and room rows show architectural units, canonical millimetres, and the preserved source measurement. The default is the first resolved room side; verify it against the plan.
4. Click the two exact endpoints of that printed length. Confirm a finite `mm per source pixel` result.
5. For each dimensioned room, choose whether side A or side B runs along plan X, then click the top-left interior footprint corner. Drag the rectangle for continuous adjustment and use the X/Y inputs for precise correction.
6. Confirm every intended dimensioned room is placed and that translucent footprints match the source without positive overlap. Explicitly reject an unsupported candidate rather than inventing its location.
7. Open **Reviewed 3D preview**. An incomplete or overlapping layout returns a clear blocker instead of empty geometry.
8. Accept the documented wall defaults and the reviewed proposal, then validate the review overlay.
9. Promote only when the result reports zero blockers. The candidate remains overview-only.

Current limitations are deliberate: calibration assumes a single undistorted scale for both image axes; only rectangular rooms and quarter-turn orientations are supported; the editor does not infer corridors, irregular polygons, wall thickness, or opening locations; and generic door/window observations without defensible parent-wall geometry are not promoted. A visually plausible arrangement is a human-reviewed placement, not a claim that the AI measured or located it.

## Automated verification commands

Frontend, from `apps/web`:

```powershell
npm install
npm run typecheck
npm test
npm run lint
npm audit --audit-level=high
npm run build
```

Backend, from `apps/api`:

```powershell
.venv\Scripts\python.exe -m pip install -e ".[dev]"
.venv\Scripts\ruff.exe check app tests
.venv\Scripts\mypy.exe app tests
.venv\Scripts\python.exe -m pytest -q
```

Automated verification uses `PLANSCAPE_VISION_PROVIDER=mock` and never calls OpenAI. Browser automation is intentionally not used.

## Manual Golden Phase 4B procedure

1. Start FastAPI with the default mock provider.
2. Start the React frontend.
3. Open **Upload Plan**.
4. Upload `docs/references/vue_exact_measurements.pdf`.
5. Extract evidence using mock mode first.
6. Inspect evidence and confirm the expected Golden evidence counts.
7. Choose **Generate reconstruction proposal**.
8. Confirm the proposal ID/status is separate from Golden.
9. Inspect selected unit `mm` and conversion factor `1`.
10. Inspect resolved and unresolved room counts.
11. Inspect Drawing/Foyer dimensions.
12. Inspect Living dimensions.
13. Inspect Dining dimensions.
14. Inspect Kitchen dimensions.
15. Inspect Master Bedroom dimensions.
16. Inspect proposed room placement and the proposal-local anchor.
17. Inspect room dimension and placement provenance.
18. Inspect proposed canonical walls and shared/exterior classifications.
19. Inspect wall diagnostics and estimated thickness/height warnings.
20. Inspect opening candidates and confirm schedule codes did not create dimensions.
21. Inspect unresolved or ranked parent walls.
22. Inspect satisfied, violated, and unresolved constraints.
23. Run **Golden proposal evaluation**.
24. Inspect translation-aligned room centroid/edge metrics.
25. Inspect adjacency recall and false positives.
26. Inspect canonical/shared wall metrics and defect counts.
27. Inspect D1 identity, connected-room, and parent-wall metrics.
28. Return to the viewer and confirm Golden counts/behavior were not modified.
29. Open **Unvalidated proposal preview**.
30. Confirm unresolved rooms/openings are excluded and the warning remains visible.
31. Enter the required D1 review overrides: for example offset `200`, width `900`, height `2100`, sill `0` millimetres.
32. Confirm raw evidence and displayed original proposal fields remain unchanged.
33. Before accepting wall estimates/proposal, validate the review or try promotion and confirm promotion stays disabled/fails with blockers.
34. Confirm the structured review diagnostics explain every blocker.
35. Resolve required values and accept the documented wall defaults.
36. Explicitly accept the reviewed proposal and validate the overlay.
37. Confirm status `PROMOTABLE`, then promote to a new candidate.
38. Return to the viewer and select **CANDIDATE** separately from **SAMPLE** and **GOLDEN**.
39. Inspect the candidate in Overview; confirm first-person is disabled for this Phase 4B candidate.
40. Select Golden and smoke-test its accepted overview/walkthrough behavior unchanged.
41. Export proposal, review, candidate, and manifest JSON; confirm stable readable formatting.
42. Inspect FastAPI/Vite logs and the browser console for runtime errors.

Repeat with real OpenAI evidence only after the deterministic mock workflow is accepted and only when separate API credentials/billing are intentionally configured.

## Known limitations

- Reconstruction is a Golden-only five-room rectangular vertical slice, not a general solver.
- Normalized regions in the mock are approximate visual evidence bounds; X/Y scale constraints are provisional and independent.
- Arbitrary/concave/non-orthogonal room polygons, multi-storey plans, wall thickness evidence, curved walls, and structural columns are not reconstructed.
- Circulation candidates have no automatic polygons.
- Opening dimensions are human overrides unless direct source evidence is added later; code schedules are not interpreted.
- Only one strongly ranked required D1 opening is promoted in the current mock vertical slice.
- Python proposal validation and TypeScript normalized geometry validation are separate implementations joined by a tested strict JSON contract.
- Candidate state is not persisted across refreshes.
- Candidate preview is overview-only; physics, spawn selection, and first-person topology acceptance are deferred.
- No full visual floor-plan editor, undo UI, targeted re-extraction, live OpenAI verification, database, authentication, furniture, or billing exists.

## Recommended Phase 4C task

Implement a provenance-aware 2D reconstruction correction workspace for the five-room candidate: draw normalized evidence regions and proposed rectangles together; allow explicit room orientation/position and opening parent/offset/size corrections as new `ReconstructionReview` decisions; re-run constraints/validation after every overlay change; and add deterministic persistence/import of evidence, proposal, review, candidate, and manifest JSON. Keep Golden frozen, keep benchmark data evaluation-only, and do not enable candidate first-person mode until the corrected topology and collider/opening parity pass explicit acceptance.

## Manual evidence compatibility

Strictly validated `manual_json` evidence enters the exact same proposal, evaluation, review, preview, and guarded promotion endpoints as provider evidence. The frontend adapter changes only the response envelope; it does not copy or transform evidence fields and does not duplicate reconciliation. The imported raw JSON and import metadata remain separate exportable artifacts, while `ReconstructionProposal` and `ReconstructionReview` remain later immutable layers.

The proposal generator makes no additional trust claim for manual evidence. Unknowns, unsupported geometry, unresolved openings, estimates, diagnostics, acceptance requirements, and promotion blockers apply unchanged. See `MANUAL_AI_EVIDENCE_WORKFLOW.md` for the operator procedure.
