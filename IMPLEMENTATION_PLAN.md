# PlanScape AI — Implementation Plan

## Phase 1 — Deterministic 3D Structural Engine
Goal: prove that normalized JSON can become a correctly scaled inspectable 3D building.

Deliverables:
- React + TypeScript + Vite application
- React Three Fiber scene
- strict floor-plan domain types
- sample apartment fixture
- mm-to-world conversion utility
- deterministic wall placement from segment data
- floor generation from room polygons
- ceiling generation
- perspective camera
- basic scene lighting
- orbit controls for debugging
- debug grid and coordinate axes
- unit tests for conversion and wall transform math
- build/typecheck/test scripts and README instructions

Do not add AI, upload, physics, furniture, auth, or a database.

Exit criteria: `npm` checks pass and the sample apartment renders at correct scale.

## Phase 2 — First-Person Walkthrough and Physics
Goal: make the generated building traversable like a game.

Deliverables:
- Rapier physics
- player capsule/body
- WASD movement
- mouse look / pointer lock
- gravity
- wall/floor collision
- safe spawn-point strategy
- switch between overview/debug and first-person modes
- collision/debug visualization where useful

Exit criteria: player can walk through the fixture without passing through structural walls or falling through floors.

## Phase 3 — Structural Openings
Goal: correctly represent doors, windows, and wall openings.

Deliverables:
- validate wall-relative opening placement
- generate wall solids around openings rather than visually covering them
- door opening geometry
- window opening geometry
- tests for offsets, boundaries, overlap, and vertical intervals
- optional simple door/window placeholder meshes

Exit criteria: openings are physically traversable/visible as appropriate and remain dimensionally consistent.

## Phase 4 — Backend and Plan Ingestion
Goal: accept real plan files and produce normalized image inputs.

Deliverables:
- FastAPI application
- health endpoint
- upload endpoint for PNG/JPG/PDF
- file size/type validation
- PDF page rasterization
- image normalization
- OpenCV preprocessing experiments: grayscale, thresholding, deskew, crop/denoise where justified
- diagnostic artifact metadata
- tests for supported/invalid uploads

Exit criteria: a supported plan can be uploaded and converted to interpretation-ready page images.

### Phase 4B — Reconstruction Proposal and Guarded Candidate Promotion

Delivered as a conservative Golden-only vertical slice:

- strict `ReconstructionProposal 1.0` separate from evidence and final `FloorPlan`;
- field-level provenance, alternatives, explicit unresolved values, diagnostics, and statuses;
- metric unit, room identity/dimension, anchor/placement, constraint, wall, opening, parent-wall, and adjacency reconciliation;
- deterministic five-room Golden subset with unsupported rooms/circulation left unresolved;
- separate immutable `ReconstructionReview` overlay and zero-blocker promotion gate;
- new session-only candidate `FloorPlan` and separate manifest; frozen Sample/Golden unchanged;
- evaluation-only translation-aligned Golden proposal benchmark;
- proposal review UI, safe overview-only preview, stable exports, and separate CANDIDATE selection.

Exit criteria: deterministic mock evidence creates a stable reviewable proposal, blockers prevent unsafe promotion, a fully reviewed mock can create a new schema-valid candidate, and no Golden benchmark coordinate participates in reconstruction.

## Phase 5 — Vision Interpretation
Goal: turn a supported dimensioned plan into candidate normalized floor-plan JSON.

Deliverables:
- OpenAI API integration behind a service boundary
- `.env.example`
- structured output aligned to the canonical schema or a candidate extraction schema
- extraction prompt/versioning
- confidence/uncertainty metadata
- preserve source evidence descriptions
- fixtures/mocked tests that do not require paid API calls
- first experiment on representative plans

Important: never claim dimensions are confirmed when they were estimated.

Exit criteria: the backend produces schema-valid candidate data for representative floor plans and clearly surfaces uncertainty.

## Phase 6 — Geometry Reconciliation and Validation
Goal: prevent invalid model output from becoming trusted geometry.

Deliverables:
- duplicate ID checks
- wall length and thickness checks
- room polygon checks
- wall intersection diagnostics
- door/window wall-reference checks
- opening interval checks
- vertical opening checks
- overlapping opening checks
- scale status enforcement
- structured diagnostics
- targeted correction/re-extraction hooks for future use

Exit criteria: known invalid fixtures are rejected or marked with precise diagnostics; validated data can safely reach the geometry engine.

## Phase 7 — End-to-End Blueprint to Walkthrough MVP
Goal: connect the real pipeline.

Deliverables:
- upload UI
- processing state
- API integration
- extracted-plan inspection summary
- diagnostics display
- scene generation from validated API output
- first-person entry
- graceful failure and retry
- representative end-to-end tests

Exit criteria: a supported, dimensioned floor plan can be uploaded and converted into an inspectable, traversable 3D structure.

## Phase 8 — Visual Realism
Goal: improve presentation without compromising scale.

Potential work:
- PBR material system
- texture scale based on real dimensions
- sunlight/environment lighting
- HDRI
- soft shadows
- glass
- realistic doors
- tone mapping and carefully chosen post-processing
- performance profiling

Exit criteria: demo is visually compelling and remains dimensionally unchanged.

## Phase 9 — AI Interior Designer
Goal: allow natural-language room design through structured, validated proposals.

Pipeline:
`User request -> AI placement proposal -> asset resolution -> spatial validator -> renderer`

Deliverables:
- asset metadata with dimensions and anchor/orientation rules
- room-aware placement schema
- collision and clearance validation
- style requests
- add/remove/replace operations
- structured lighting proposals
- undo/redo and design variants

AI proposes. The engine validates and renders.

## User-selected extension — Multi-storey structure (7 October 2026)

First version delivered: accepted local plans composed at explicit storey elevations, strict building/stair models, floor add/import/edit/view/remove, adjacent straight-stair authoring, deterministic actual step/guard geometry and shared upper-floor/lower-ceiling voids, continuous capsule ascent/descent, safe selected-level starts, local/portable building saves and session Undo/Redo. A labelled synthetic two-floor fixture exercises the workflow without supplying source measurements. Existing reconstruction and apartment interiors remain unchanged. See `docs/MULTI_STOREY_STAIRS.md`; MC-54 through MC-59 remain pending user acceptance.

Second phase delivered (8 October): explicit source-preserving floor offsets/quarter-turn rotation, accepted-coordinate top-view overlay, L/U flight/landing authoring, mirrored/cardinal route union openings, protected landing/upper exits and matching actual step physics. Legacy files retain straight/identity behavior. Dimensions remain explicit; guarded room/wall/stair conflicts reject invalid changes. New user acceptance remains MC-60 through MC-64. Next recommended development phase: per-floor interior editing and persistence in the building workspace.

Third phase delivered (8 October): independent per-floor furniture, wall/floor finishes and ceiling features saved in optional building metadata, with reused studio controls, transformed local interaction, stair-aware validation/cutouts, grouped history, current-floor lighting and walkthrough editing after Esc. MC-65–69 remain open. Next recommended development: production loading/code splitting for the studio previews and building workspace. See `docs/PER_FLOOR_INTERIORS.md`.
