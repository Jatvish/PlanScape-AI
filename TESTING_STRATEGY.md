# PlanScape AI — Testing Strategy

## Testing Philosophy
The project makes strong spatial claims, so deterministic math and validation deserve more testing than visual snapshot churn. Prefer small domain tests that isolate geometry logic.

The source-opening follow-up covers visible raw-text code/type/page matching, labelled schedule columns and explicit units, fractions, unknown/conflicting/illegible values, source preservation, scoped copying and page guards. Calibrated jamb drafts compare drawn/reference widths and retain bounds/height/overlap validation before explicit confirmation. Synthetic Codex component QA checks copy/draft/lifetime behavior and narrow layout; it is not a live extractor accuracy result or user acceptance. See `docs/SOURCE_OPENING_SUGGESTIONS.md` and pending MC-34 through MC-37.

Dedicated schedule-page tests cover explicit occurrence links, nominal/aperture confirmation, type/code/page guards, within-schedule and plan-text conflicts, scoped draft invalidation, source-bound optional project metadata, malformed/foreign/dangling notes, legacy restoration and unchanged structural review. Seven visually transcribed Missouri S&T public schedule rows check explicit imperial conversions, unprinted sills and the original PDF hash without asserting aperture sizes or model accuracy. Schedule images remain session-only and independent of plan calibration. See `docs/OPENING_SCHEDULE_REVIEW.md` and pending MC-38 through MC-42.

## Frontend / Geometry Tests

Multi-storey coverage shares a synthetic `two-floor.building.json` across frontend/backend tests. It checks strict/numeric/finite document boundaries, immutable local plans and alignment, preserved wall-relative openings, scoped IDs, level clearance, adjacent connections, stair/landing/guard containment including concave notches, wall/room/stairwell conflicts, exact hole areas, winding, determinism and safe aligned-level spawns. Actual Rapier character-controller tests climb and descend straight and L/U stairs in all four cardinal directions, both turns, through their intermediate landings; raycasts verify the U gap/L notch retain floor and guards block the capsule. Corresponding Pydantic tests enforce the same shape/alignment boundaries, numeric fields, omitted-field compatibility and guarded stair separation. Actual frontend downloaded JSON also passes backend validation. Agent UI checks do not close MC-54 through MC-64. See `docs/MULTI_STOREY_STAIRS.md`.

Reviewed simple outline coverage includes both windings, corners/bounds, finite coordinates, short/collinear/repeated edges, accepted angled boundaries and bounded deterministic curve samples, self-crossings, shape-preserving translation/resize and adjoining-edge coordinate edits. Backend tests check source-room replacement identity, immutable proposals/reviews, actual interior overlap versus an empty notch, shared-wall deduplication, preview/promotion parity, required-opening relinks, unknown-unit blocking and the HTTP schema boundary. Frontend tests check saved/foreign/duplicate links, floor triangulation area and empty-notch containment, floor-infill exclusion, interior label/fixture points, decorative false-ceiling guards and discoverable controls. Synthetic inputs do not assert real-plan accuracy. User acceptance remains MC-43 through MC-47; see `docs/ROOM_POLYGON_REVIEW.md`.
Use Vitest.

Initial-load regression auditing (10 October) also uses `node --test scripts/build-load-report.test.mjs` and `npm run audit:loading` after a production build. It follows static manifest imports through shared dependencies/cycles, rejects eager optional workspace/physics entries and enforces the measured startup budget. Production browser checks preserve draft lifetime, saved projects and walk entry, but do not constitute device/FPS or human acceptance. See `docs/PERFORMANCE_LOADING.md` and pending MC-113–116.

Static rendering regressions cover cached shadow refresh/teardown, bounded light-set equality and post-render feedback. The local `/scripts/render-benchmark.html` uses actual apartment components, unchanged Golden geometry and synthetic furnishings to compare continuous/per-frame shadows with demand/cached shadows. Confirm edits, async model completion, lighting and First person separately; MC-117–120 require human acceptance. See `docs/PERFORMANCE_RENDERING.md`.

Required early tests:
- `mmToWorld(1000) === 1`
- `mmToWorld(5000) === 5`
- horizontal wall length/midpoint/rotation
- vertical wall length/midpoint/rotation
- diagonal wall transform
- zero-length wall rejection
- ceiling-height fallback
- room polygon input validation

When openings are implemented:
- opening fits exactly at wall boundary
- negative offset rejected
- opening beyond wall length rejected
- overlapping openings diagnosed
- window vertical interval exceeds wall height rejected
- zero-sill doors remain backward compatible
- non-zero-sill windows create lower sill and upper header solids
- high-sill vents preserve their vertical range
- multiple separated door/window/vent openings sort deterministically
- horizontal, vertical, and diagonal wall orientation is preserved
- non-finite values, duplicate global IDs, missing walls, negative sills, and impossible sill-plus-height ranges are rejected
- zero-size solids are omitted
- repeated input produces identical opening transforms and solids

Golden Phase 3A regressions additionally pin the 27 rooms/spaces, 54 canonical walls, 25 doors, 7 support polygons, continuous environment descriptor, 10 spatial spawns, exact room dimensions, door topology, and zero-defect floor diagnostics. Inventory tests require every `IMPLEMENTED` window and vent to exist once in the normalized fixture with an existing canonical parent wall and evidence entry. Renderer/collider parity is architectural: both consumers receive the same pure `wallLayout.solids` descriptors, never separately calculated holes.

Golden Phase 3B regressions additionally require:

- all four PDF-supported balcony/sit-out/utility accesses to reference canonical walls and have no positive-volume overlap with any generated wall solid;
- deterministic, finite, positive assembly boxes for every accepted window, vent, hinged door, and SLD opening;
- frames/grilles contained by their accepted apertures and every SLD retaining a positive clear interval;
- the 16-edge exterior-space inventory to contain exactly four explicit exposed edges and to exclude all access edges from safety generation;
- exposed curbs to retain their canonical wall footprints at the documented estimated height;
- every safety descriptor to produce both visible railing boxes and exactly one matching fixed boundary transform;
- structural counts and repeated segmentation output to remain unchanged after visual descriptor generation.

## Backend Tests
Use Pytest.

Phase 4A tests cover:

- PDF, PNG, and JPEG extension/MIME/signature acceptance;
- unsupported, mismatched, empty, oversized, and corrupt uploads;
- deterministic ordered multi-page PDFium rendering, aspect ratio, and preprocessing metadata;
- strict Pydantic confidence, enum, dimension-pair, unknown-value, ID, and reference validation;
- deterministic generic and Golden mock extraction, malformed output, provider failure, and timeout/error mapping;
- conservative multi-page namespacing, duplicate candidates, unit disagreement, and merge warnings;
- explicit-only stable JSON persistence;
- health, extraction, and Golden evaluation HTTP contracts;
- independent room, dimension, opening-code, window, vent, and adjacency metrics;
- explicit label aliases plus ordered, rotated, and mismatching dimension comparison.

Phase 4B backend tests additionally cover:

- exact mm/cm/m and supported feet/inches conversion, unresolved unknown-unit blocking, and canonical-mm promotion;
- conservative identity aliases and repeated generic DRESS/TOILET-style labels;
- exact/unordered dimensions, image-aspect orientation, and conflicting associated dimensions;
- deterministic anchor scoring, placement, alternatives, explicit constraints, and termination;
- canonical shared-wall deduplication plus zero/tiny/reversed/overlap/near-parallel/gap/junction diagnostics;
- opening code retention, null-by-default dimensions, parent-wall ranking, adjacency reconciliation, and required-opening blocking;
- strict unknown/non-finite rejection, explicit statuses, immutable review overlays, required-candidate safety, opening bounds, and guarded promotion;
- human room-placement completeness, editable footprint dimensions, incomplete-room tracing, deterministic missing-space IDs, quarter-turn dimension orientation, overlap blocking, reviewed wall generation, wall-relative structural-opening bounds, and reviewed preview/promotion parity;
- Golden benchmark isolation, translation-invariant placement, independent metrics, API success/failure contracts, and stable deterministic output.

Phase 4B frontend tests preserve all existing geometry tests and exercise proposal summaries, provenance/status presentation helpers, safe preview filtering, separate review construction, stable JSON ordering, source-image calibration math, explicit drawing registration and inverse mapping, second-length disagreement/tiny-span guards, opening-coverage counts keyed by source candidate ID, exact feet/inches conversion, architectural fraction formatting, clamped drag placement, quarter-turn footprint sizing, deterministic room-placement decisions, reviewed preview parsing, and regression immutability of Sample/Golden. Browser automation is intentionally excluded; the full manual workflow is documented in `PHASE_4B_RECONSTRUCTION.md` and `docs/RECONSTRUCTION_ACCURACY_QA.md`.

Run Ruff and strict mypy over both `app` and `tests` before Pytest.

## AI Integration Tests
Do not require live paid API calls in the default test suite.

Use:
- mocked model responses
- versioned `PageEvidencePayload` JSON fixtures
- contract tests around parsing/model-service boundaries

Optional manual/evaluation scripts may call the API when explicitly requested.

The default provider is `mock`. Automated verification must not set a real API key, make a paid request, or bless live model output as a Golden benchmark. The Golden manifest is manually authored from accepted visible evidence; it is not captured model output.

## End-to-End Evaluation Dataset
Create a small legal-to-use set of representative plans:
1. simple rectangular one-bedroom plan with explicit dimensions
2. apartment with internal walls and multiple rooms
3. plan with doors/windows
4. plan with ambiguous/missing scale
5. non-orthogonal wall case
6. noisy scan

For each plan, maintain expected structural facts where known: selected wall lengths, room extents, opening widths, and scale evidence.

## Accuracy Metrics Later
Potential metrics:
- wall endpoint error in mm after calibration
- wall-length absolute/percentage error
- room polygon IoU in plan space
- dimension extraction accuracy
- door/window detection precision and recall
- opening placement error
- invalid-geometry rate after interpretation
- percentage of plans requiring manual calibration

Do not publish an "accuracy" number without a documented evaluation set and measurement method.

Phase 4A reports category-specific recall, false-positive candidates, exact/rotated dimension matches, and median absolute dimension error. It intentionally has no aggregate score. Reconstruction-coordinate, wall-thickness, opening-size, and opening-offset estimates are excluded from this visible-evidence benchmark.

Phase 4B has a separate evaluation-only five-room Golden reconstruction benchmark. It reports ordered/rotated dimensions, median/max translation-aligned centroid error, median edge error, relative ordering, adjacency recall/false positives, canonical/shared wall defects, opening identity/parent topology, reachability, unresolved counts, and blocking counts. The new six-case `reconstruction_accuracy.json` fixture is synthetic review-contract coverage, not an extractor-accuracy benchmark. It intentionally has no aggregate score, and benchmark coordinates may never enter reconstruction input.

## Offline Source-Plan Evaluation

The source-verified offline catalog in `apps/api/app/benchmarks/plan_evaluation_cases.json` contains the actual Vue PDF and public-domain USDA 7137/7213 PDFs. `python -m app.evaluation.plan_suite --suite` verifies source hashes/page counts and compares accepted printed facts against an explicit Vue mock or source-bound public manual transcriptions. Tests cover source/capture mismatch, provider disclosure, duplicate-source rejection, identity/page/entity integrity, immutable inputs, sparse room truth, unscored missing inventories, length identity/ambiguity and conversion of explicit mm/cm/m/decimal-feet units. Printed exterior lengths cannot supply interior room sizes. Pair equality tolerates only floating-point residue within one millionth of a millimetre. Unknown units never inherit a factor, and known pairs cannot clear unknown plan-scale blockers. Nullable empty-reference metrics show Not scored in frontend helpers, including older zero-count cached metrics. Repeated-label matching and derived-fixture comparisons do not establish instance location or surveyed accuracy. Independent live-model results, broader source styles and surveyed geometry remain required. Current validation is 270 backend / 571 frontend tests, Ruff/mypy and frontend lint/type/build. See `docs/REAL_PLAN_EVALUATION.md` and MC-28 through MC-33.

## Manual Demo Checklist

- reopen the supplied Golden project at 12 ft and check the Drawing / Foyer wall-end and ceiling seams; bounded seals must preserve door/window/vent/pass-through clearance, rendering/collider parity and unchanged canonical dimensions
- exercise gaps above 40 mm, diagonal joints, low walls and partially supported ceiling edges; unsupported repairs must not be applied automatically
- app loads fixture without console errors
- debug scale is visibly consistent with dimensions
- walls join plausibly
- floors and ceilings align
- first-person spawn is valid
- player cannot pass through closed walls
- intended door openings are traversable
- windows retain visible/collidable sill and header wall
- vents appear at their documented elevated range
- structural opening debug labels match door/window/vent codes when enabled
- resize works
- loading/error states are understandable

## Manual AI Evidence Import Tests

Backend coverage includes strict `SimpleArchitecturalEvidence` parsing; unknown-field, enum, dimension-pair, non-finite, and unsafe-syntax rejection; deterministic IDs; label/dimension preservation; narrow imperial parsing for primes, separators, and visible fractions; exact feet-to-millimetre conversion; exact-label reference resolution; ambiguity warnings; canonical default and metadata population; canonical revalidation; raw/canonical hashes; proposal generation from mapped evidence; no provider invocation; and a compact prompt without an internal schema export. Existing advanced canonical-import tests remain unchanged.

Manual syntax-normalization regressions cover byte-stable clean JSON, BOM and single-fence removal, limited commentary extraction, trailing commas, smart syntax delimiters, architectural inch marks, lone visible quote symbols, combined defects, exact raw preservation, original/normalized checksums, schema validation after repair, and proposal generation. Multiple objects, truncated JSON, ambiguous quotation, schema-invalid content, and numeric-string coercion remain rejected.

Frontend coverage includes the primary **Paste ChatGPT JSON** workflow, compact prompt actions, structured simple-validation presentation, clipboard fallback, mapped success/provenance labels, and adaptation into the existing proposal flow. The canonical importer is tested separately as the advanced option. Full regression checks preserve Sample, Golden, provider indicators, evidence presentation, geometry, reconstruction, and rendering behavior.

Manual import HTTP smoke checks use synthetic or deterministic evidence JSON. Browser automation and live paid model calls are intentionally excluded.

Per-floor interior coverage (8 October) checks unchanged source plans/structural meshes, identical IDs on different floors, legacy omitted metadata, malformed/duplicate references, rotated footprint/height and concave/wall/stair/landing conflicts, room reassignment and lamp settings, alignment inverse transforms, decoration-only structural-cache stability, and exact straight/L/U floor-finish void area. Typed backend boundaries reject numeric coercion, invalid dimensions/light settings/references and spatial conflicts. Actual decorated downloads are checked through the backend and reopened in the UI; transformed drags/history, floor paint/layouts, fixtures, released-cursor walk editing and responsive overlap are checked in Codex. MC-65–69 remain pending human confirmation.

9 October extensions additionally check three-corner API acceptance, diagonal shared-wall splitting/overlap and exact preview/promotion boundaries; wall-face-bounded floor supports with enclosed interior gaps; fractional/hyphenated inch-mark normalization and compact prompt metadata; all new stair/lift/L-sofa bounds/save records and every detailed bed's contrast without source-buffer mutation. See `PRODUCT_FIXES_2026_10_09.md` and pending MC-96–104.

Third-person coverage (10 October) adds 27 regressions for strict/legacy saved person settings, mm scale/capsule/eye and fall recovery, ceiling/header start rejection, actual Rapier camera-sphere/player exclusion, doorway and lower-ceiling edge blocking at different heights, travel sampling across mismatched render/physics rates, real GLB bounds/hashes/independent bones and StrictMode idle replay. Full baseline is 1,208 frontend / 417 backend tests with six Node loading-audit tests. Actual Codex UI checked height/units, same-position camera switching and low-ceiling rejection; embedded pointer-lock rejection leaves full mouse/WASD walking manual in MC-121–125. See `docs/THIRD_PERSON_WALKTHROUGH.md`.
