# PlanScape AI — Architecture

Optional storey interiors (8 October) are a separate decoration document in source-plan coordinates, never architectural evidence. Building composition owns persistence/history; it adapts the existing studio and layers without mounting the apartment project lifecycle. Parent transforms and local picking preserve alignment/elevation. Floor-finish triangulation retains the structural stair holes. Validation checks room/wall references, furniture bounds, stair/landing clearance and stair-room false ceilings. Decoration changes retain the structural geometry cache and the existing player; current-floor lamp rendering is budgeted. See `docs/PER_FLOOR_INTERIORS.md`.

## High-Level Pipeline

The user-selected multi-storey extension (7–8 October 2026) composes accepted local `FloorPlan 1.0` documents into `PlanScapeBuilding 1.0`, with explicit storey elevations, optional quarter-turn alignment and straight/L/U stair connections. Source plans stay local and immutable; alignment derives building coordinates for validation, rendering, physics, camera bounds and safe starts. A pure stair layout describes both flights, intermediate landing and exact union opening, retaining the U gap/L notch. It runs after plan acceptance in a focused structural workspace; ingestion, interpretation, reconstruction review and promotion remain unchanged. Strict building boundaries precede deterministic step/guard descriptors and floor/ceiling triangulation with stairwell holes. Rendering and physics consume the same boxes and surface indices. The existing apartment viewer/interior overlays remain available independently. See `docs/MULTI_STOREY_STAIRS.md`.

```text
Upload PNG/JPG/PDF
        |
        v
Plan Ingestion + PDF Rasterization
        |
        v
Conservative PDFium/Pillow Preprocessing
        |
        v
Per-page Vision Interpretation
        |
        v
ArchitecturalEvidence JSON + Uncertainty
        |
        v
Evidence Validation / Visible-Evidence Benchmark
        |
        |  Phase 4A ends here
        v
Deterministic Evidence Reconciliation
        |
        v
ReconstructionProposal 1.0 + Diagnostics + Provenance
        |
        v
Separate Human Review Overlay
        |
        v
Guarded Promotion (zero blockers + explicit acceptance)
        |
        v
New Normalized FloorPlan Candidate + Manifest
        |
        v
FloorPlan Schema Validation
        |
        v
Geometry Validation / Diagnostics
        |
        v
Deterministic Geometry Engine
        |
        v
React Three Fiber Scene
        |
        +--> Debug / Overview Mode
        |
        +--> First-Person Walkthrough + Physics
```

## Recommended Stack

### Frontend
- React
- TypeScript
- Vite
- Three.js
- `@react-three/fiber`
- `@react-three/drei`
- `@react-three/rapier`
- Zod for client-side runtime validation where useful

### Backend
- Python 3.12+
- FastAPI
- Pydantic
- Pillow
- PDFium through `pypdfium2` for in-process ordered multi-page rasterization
- OpenAI API for vision interpretation and structured output

### Testing
- Vitest for TypeScript units
- React Testing Library only for UI behavior that benefits from DOM tests
- Pytest for backend/schema/validation tests
- Geometry math tested outside the React rendering tree where possible

## Suggested Repository Layout

```text
planscape-ai/
  AGENTS.md
  PROJECT_SPEC.md
  ARCHITECTURE.md
  FLOOR_PLAN_SCHEMA.md
  IMPLEMENTATION_PLAN.md
  TESTING_STRATEGY.md
  README.md
  CODEX_FIRST_PROMPT.txt

  apps/
    web/
      src/
        app/
        components/
        scene/
        controls/
        debug/
        domain/
        fixtures/
        geometry/
        validation/
    api/
      app/
        api/
        domain/
        ingestion/
        preprocessing/
        interpretation/
        validation/
        services/
      tests/

  packages/
    # Optional later if shared generated schema/types justify a package.
```

Do not force a monorepo tool unless it provides clear value. A simple npm workspace is acceptable if needed.

## Domain Boundaries

### Ingestion
Accepts source files. Produces normalized page images and metadata. It knows nothing about Three.js.

### Preprocessing
Phase 4A performs reliable EXIF orientation normalization, RGB/PNG normalization, and aspect-preserving downscaling only when required. It records original and processed dimensions and retains original representations in request memory. Thresholding, cropping, deskewing, and contrast changes are deferred until an evidence-backed need justifies them.

### Interpretation
Uses vision/model reasoning to produce strict source-visible `ArchitecturalEvidence` plus confidence, evidence basis, and uncertainty metadata. Phase 4A never produces final global coordinates, walls, room polygons, parent-wall assignments, or a normalized `FloorPlan`.

### Schema Validation
Pydantic validates the versioned evidence boundary, ranges, enums, per-page IDs, and page-local references. A separate strict `ReconstructionProposal 1.0` boundary carries unresolved/alternative values, explicit spatial constraints, diagnostics, and field provenance; it is deliberately not the final `FloorPlan` schema. `ReconstructionReview 1.0` is a separate overlay. Guarded promotion validates the effective reviewed values and creates a new `FloorPlan` candidate plus manifest without mutating evidence, proposal, Sample, or Golden.

### Reconstruction and Review
Phase 4B reconstruction is deterministic Python code. It reconciles explicit metric units, normalizes identities conservatively, retains repeated generic labels as distinct candidates, reconciles unordered dimension pairs, and selects an anchor by confidence, evidence availability, area, adjacency degree, and image centrality. It uses normalized image regions only with documented room-dimension scale constraints; raw pixels are never claimed to be globally exact millimetres.

Automatically placed Phase 4B rooms are rectangles. Every dimension and placement field has independent provenance. Explicit constraints represent dimensions, adjacency/opening relationships, relative ordering, and non-overlap. Ambiguous adjacent rooms receive deterministic alternatives; unsupported rooms and circulation candidates remain unresolved.

Human review can separately supply a simple right-angle `polygonMm` on a room addition and optionally link it to an existing room candidate through `sourceRoomCandidateId`. This preserves the source room's identity while replacing its rectangular footprint in the effective review only. An internal reviewed-room subtype feeds actual boundary spans to the existing wall generator; overlap and adjacency use polygon interiors and edges. Preview/promotion share this derivation and emit the existing canonical room polygon format. Source observations and automatic proposal generation do not acquire polygon inference. Validation rejects crossings/touches, angled edges, holes and inconsistent bounds; required openings must be reviewed against the changed wall spans. See `docs/ROOM_POLYGON_REVIEW.md`.

Canonical walls derive from room boundaries. One shared physical span is emitted once, exterior remainders are segmented around it, and estimated wall defaults are marked rather than presented as source evidence. Opening candidates retain code/kind and associated-room evidence, rank parent walls deterministically, and leave numeric fields null unless evidence or human review supplies them. The reconciler does not import or load the Golden reconstruction benchmark.

The review service applies decisions ephemerally for validation and promotion. Acceptance, candidate rejection, numeric override, alternative selection, unresolved marking, and estimate acceptance are modeled decisions. When imported evidence has dimensions but no defensible global placement, the local spatial-review UI lets a human calibrate a blueprint image with one known distance and record axis-aligned room `xMm`, `yMm`, and `rotationDegrees` overrides, or supply a validated right-angle outline. The reviewer can also add an explicit measured wall segment and classify an exterior wall as structural, connected, access-bearing, or exposed. The source image stays in the browser; only review decisions cross the API boundary. The backend validates completeness, allowed rotations, overlap, wall conflicts, opening bounds, and exterior-edge/access consistency before preview or promotion. The original proposal is never edited. Required entities cannot be silently rejected to force promotion.

### Geometry Validation
Checks domain constraints: zero-length walls, malformed polygons, disconnected references, overlapping openings, opening offsets, impossible dimensions, and similar issues.

### Geometry Engine
Pure or near-pure TypeScript functions transform validated domain objects into render-ready geometric parameters. React components consume those outputs. Geometry should not depend on AI responses.

Structural wall apertures use one pure geometry-boundary descriptor for `door`, `window`, and `vent`. Normalized domain collections remain distinct for semantics, while the segmenter combines them, validates global identifiers and wall references, sorts by wall offset and ID, and derives deterministic full-height side, lower-sill, and upper-header boxes. No CSG is used. Phase 3A rejects all horizontal opening overlap on one wall, including vertically disjoint overlap.

`segmentFloorPlanWalls` is the only structural subtraction boundary. Its `wallLayout.solids` array is passed unchanged to both visible wall meshes and fixed Rapier cuboid colliders. Doorway transforms are a door-only subset used for floor thresholds; windows and vents never create thresholds.

Phase 3B adds a separate pure presentation derivation after structural segmentation:

```text
accepted opening transforms -> architectural assembly descriptors -> visual meshes only
explicit exposed-edge inventory -> safety descriptor -> visual rails + fixed Rapier boundary collider
```

Window frames/glazing, vent grilles, static hinged leaves, and static sliding panels never alter `wallLayout.solids` and receive no independent colliders. The four Golden safety barriers are the sole Phase 3B collision addition; each follows one explicitly classified exposed edge and is derived from the same descriptor as its visible railing. Access-bearing and building-connected edges are excluded before descriptor generation.

### Renderer

Optional UI and walkthrough modules are lazy presentation boundaries (10 October). App retains apartment/project state; requested evidence review stays mounted while hidden to retain session-only drafts/source images. Both editors share the lazy studio, and overview avoids initializing Rapier until walk entry. The walkthrough consumes the same deterministic collider descriptors and validated spawn; canonical geometry and reconstruction are unchanged. Build-manifest auditing measures all eager shared dependencies. See `docs/PERFORMANCE_LOADING.md`.
Displays geometry, materials, cameras, lights, debug layers, and UI. A safe Phase 4B preview adapter creates an overview-only `FloorPlan` subset from finite resolved entities. For a human spatial review, the backend derives the preview and promoted candidate from the same effective review decisions and wall generator, preventing preview/promotion geometry drift. Rectangular `roomAdditions`, wall-relative `openingAdditions`, individual `wallAdditions`, and exterior-edge classifications remain explicit review data rather than extracted evidence. Accepted openings enter the canonical FloorPlan arrays, which guarantees renderer/collider parity through the existing shared wall segmentation. Reviewed exposed edges lower the canonical candidate wall to their explicit curb height; the same exterior-safety descriptor then produces both visible rails and the fixed safety collider up to the reviewed railing height. Only the promoted candidate enters the normal plan selector. Candidate first-person mode requires at least one validated structural door and a runtime spatial spawn that passes floor containment and wall-clearance validation.

### Physics / Walkthrough
Controls player capsule/body, gravity, collision, spawn location, mouse look, and movement.

## Coordinate System

Small construction seams are handled by `geometry/surfaceSeams.ts`, without modifying normalized source measurements. `segmentFloorPlanWalls` includes bounded orthogonal junction seals in its shared renderer/collider output; every seal is checked against structural apertures. Rectangular decorative ceilings fit only to nearby continuous, ceiling-height wall faces. Canonical floor-coverage audits exclude these vertical seals. The 40 mm tolerance and 2 mm overlap are construction-fit parameters, not inferred blueprint dimensions; unsupported larger/diagonal gaps remain review work. See `docs/SURFACE_SEAMS.md`.

Define and document this once in code.

Recommended:
- Floor-plan point `[x, y]` is measured in millimetres.
- `x` maps to Three.js world X.
- floor-plan `y` maps to Three.js world Z.
- elevation maps to Three.js world Y.
- 1000 mm maps to 1 world unit.

Wall segment from `(x1, y1)` to `(x2, y2)`:
- midpoint determines world position
- Euclidean segment length determines wall length
- wall height and thickness convert from mm to metres
- `atan2(dy, dx)` determines Y-axis rotation with a documented base-box orientation

## AI Integration Principle
Use a vision-capable OpenAI model with schema-constrained structured output. The model returns architectural evidence and uncertainty, not authoritative geometry. Never execute arbitrary model-generated code.

Phase 4A calls the Responses API through one `VisionProvider` adapter. Each page is extracted independently into `PageEvidencePayload`; deterministic code namespaces IDs, retains uncertain duplicates as separate records, selects the highest-confidence unit candidate, and emits merge warnings. The OpenAI adapter uses image input, Pydantic structured parsing, environment-provided credentials, and `store=False`. The deterministic mock adapter is the default for tests and local offline work.

The extraction prompt distinguishes `VISIBLE_TEXT`, `VISIBLE_SYMBOL`, and `VISIBLE_GEOMETRY` from `INFERRED_RELATIONSHIP`. It explicitly forbids global coordinates, walls, room polygons, normalized `FloorPlan` output, and dimensions inferred from schedule codes. Unknown or ambiguous evidence is valid output.

Use a staged strategy later:
1. detect plan-level metadata and scale evidence
2. identify rooms and dimension annotations
3. identify wall centerlines/boundaries
4. identify doors/windows/openings
5. reconcile relationships and references
6. validate and request targeted correction/re-extraction for invalid regions

One-shot extraction may be implemented as an MVP experiment, but the architecture must not assume it is always reliable.

## Manual evidence branch

The primary concierge branch joins the pipeline at the same validated evidence boundary as automated providers:

`Customer plan -> operator-rendered page images -> separate AI chat -> SimpleArchitecturalEvidence JSON -> strict simple validation -> deterministic canonical mapper -> unchanged ArchitecturalEvidence 1.0 validation -> existing evidence review -> existing ReconstructionProposal/Review -> promoted FloorPlan candidate`

`SimpleArchitecturalEvidence` is an external observation contract. It has source/unit observations, raw room labels and printed dimensions, door/sliding-door/window/vent observations, label-based adjacency candidates, annotations, and warnings. It intentionally has no canonical IDs, confidence, page indices/regions, evidence basis, normalization, duplicate tracking, provider metadata, merge strategy, or timestamps.

The mapper generates stable order-based IDs, assigns documented conservative confidence defaults, sets `manual_json` provenance, fills canonical empty/null fields, and creates one explicitly marked placeholder source page because `ArchitecturalEvidence 1.0` requires page metadata. Exact room-label references are resolved only when unique; missing or repeated labels produce warnings and are never guessed. A narrow deterministic parser may convert explicit feet/inches strings into numeric source-unit values while preserving the raw text; it supports Unicode/ASCII primes, `x`/`X`/`×`, and visible quarter/half/three-quarter-inch fractions. The mapper never estimates scale, placement, or geometry. Mapping is deterministic except for its recorded import timestamp.

The compact 40–80 line operator prompt describes the simple field names and includes one concise shape example. It does not export a Pydantic or JSON Schema. The exact raw string, original/normalized/canonical SHA-256 values, applied lexical-repair identifiers, mapped canonical evidence, and import metadata remain separate from later proposal and review objects. **Import Internal ArchitecturalEvidence (Advanced)** preserves the former direct canonical boundary. Mock, OpenAI, Gemini, and local Qwen retain their existing provider architecture and automated extraction route.

### 9 October reviewed tracing and apartment design extension

The drawing editor now anchors traces to the source-image corner after one confirmed printed scale, without a separate alignment panel. Human-reviewed simple polygons may include angled edges and bounded quadratic curve samples. Only closed validated polygons enter the existing review overlay. Diagonal shared spans are split/deduplicated deterministically alongside the existing axis-aligned generator; automatic evidence/proposals remain unchanged. Candidate floor seam supports stop at true wall footprints, and grid infill remains conservative for non-orthogonal boundaries. Static apartment stair/lift designs reuse furniture IDs/placement/materials; structural multi-storey remains a separate optional Beta document/workspace. See `docs/PRODUCT_FIXES_2026_10_09.md`.
