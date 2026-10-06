# PlanScape AI — Testing Strategy

## Testing Philosophy
The project makes strong spatial claims, so deterministic math and validation deserve more testing than visual snapshot churn. Prefer small domain tests that isolate geometry logic.

## Frontend / Geometry Tests
Use Vitest.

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
