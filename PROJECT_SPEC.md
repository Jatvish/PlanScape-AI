# PlanScape AI — Project Specification

## Product Vision
PlanScape AI converts a floor plan, blueprint, or apartment layout into a physically scaled, traversable 3D environment. A user uploads a plan, the system interprets the building structure, converts it into a normalized measurement-aware representation, validates that representation, and deterministically generates a 3D model. The user can then enter first-person mode and walk through the building with game-like controls.

The long-term product adds realistic materials, lighting, furniture, room-specific interior styles, and AI-assisted interior editing.

## Core User Experience
1. User uploads a PNG, JPG, or PDF floor plan.
2. The plan is preprocessed into a clear image representation.
3. The interpretation pipeline identifies scale evidence, walls, wall thicknesses, rooms, dimensions, doors, windows, and openings.
4. The system produces a normalized floor-plan JSON document.
5. Validation detects impossible or uncertain geometry.
6. The 3D engine consumes only validated structured data and generates the building deterministically.
7. The user sees an overview/debug mode and can enter a first-person walkthrough.
8. Later, the user can request edits such as "make bedroom 2 Japanese minimalist" or "add warm lighting". AI proposes structured changes; the engine validates placement and renders them.

## Non-Negotiable Architectural Principle
AI interprets the plan. AI does not directly generate the authoritative 3D building.

The authoritative pipeline is:

`Plan -> Interpretation -> Normalized Schema -> Validation -> Deterministic Geometry -> Renderer`

The same normalized JSON must always generate the same structural geometry.

## Measurement Accuracy
- Canonical physical units: millimetres.
- Renderer scale: 1000 mm = 1 Three.js world unit = 1 metre.
- If the source plan contains explicit dimensions or a trustworthy scale marker, use that evidence.
- If a dimension cannot be established, represent uncertainty. Never invent dimensions merely to make the scene look complete.
- The system should eventually support a correction/calibration interface where the user can define one known length and resolve scale.
- "Exact" means exact relative to the interpreted and confirmed structured measurements, not magical recovery of missing information from an ambiguous image.

## MVP Success Criterion
Given a normalized sample apartment JSON, the application must deterministically generate a correctly scaled 3D structure and allow a user to walk through it with first-person controls and collisions.

The first real AI milestone is achieved when a supported, dimensioned floor plan can move through the full pipeline and generate a plausibly correct, inspectable 3D walkthrough with uncertainty surfaced rather than hidden.

## Initial Scope
### Included
- React/TypeScript frontend
- Three.js via React Three Fiber
- Deterministic walls, floors, and ceilings from structured JSON
- Doors/windows/openings in the schema and geometry pipeline
- First-person movement, mouse look, gravity, collision
- Debug grid, coordinates, geometry inspection
- FastAPI backend
- Image/PDF floor-plan ingestion
- conservative PDFium/Pillow preprocessing with recorded transforms
- OpenAI vision-capable model for structured interpretation
- Structured schema validation
- Geometry validation and diagnostic errors

### Explicitly Deferred
- Authentication
- Billing
- Team collaboration
- Marketplace
- AR/VR
- Mobile-native apps
- Full BIM/IFC parity
- Automatic structural engineering claims
- Furniture generation before core structural reliability
- Photorealism before spatial correctness

## Long-Term Features
- PBR material library
- HDRI/environment lighting
- Realistic sunlight and artificial lighting
- Interactive doors and switches
- Furniture asset library
- AI interior designer using structured object-placement proposals
- Collision-aware furniture placement
- Room-style presets
- Natural-language edits
- Before/after variants
- Saved projects and shareable walkthrough links
- Export to glTF/GLB and potentially Unreal-compatible pipelines

## Target Demo
An interviewer or user uploads a dimensioned apartment plan, waits for processing, sees extraction diagnostics, enters the resulting 3D apartment, and walks through it using WASD and mouse look.

## Phase 4A Milestone

Phase 4A stops after architectural evidence extraction and review. A PDF, PNG, or JPEG can be validated, converted into ordered vision-ready pages, interpreted through an isolated provider, validated as strict `ArchitecturalEvidence`, and compared with a manually authored visible-evidence benchmark. This output preserves raw labels, dimensions, codes, candidates, confidence, and uncertainty; it cannot be passed directly to Three.js or Rapier and does not claim that an uploaded plan has been reconstructed.

Real OpenAI extraction is an optional local/manual path requiring separate OpenAI API credentials and billing. A ChatGPT subscription is not an API credential. Automated verification uses deterministic fixtures and never calls an external model.

## Phase 4B Milestone

Phase 4B consumes validated `ArchitecturalEvidence 1.0` through deterministic reconciliation and produces a strict, inspectable `ReconstructionProposal 1.0`. The proposal can be incomplete: units, identities, dimensions, placements, constraints, wall candidates, circulation hypotheses, openings, parent-wall rankings, adjacency results, diagnostics, alternatives, and field-level provenance all remain reviewable.

Raw image coordinates are not treated as exact metric plan coordinates. The Golden-only vertical slice uses printed dimension constraints and approximate normalized regions to place a defensible five-room subset relative to a scored anchor. Unsupported spaces remain unresolved. Frozen Golden coordinates are available only to the separate evaluator after generation and never to the reconciler.

Human decisions are a separate `ReconstructionReview` overlay. Only a review with explicit proposal acceptance, accepted estimates, resolved required openings, valid room/wall topology, and zero blocking diagnostics may create a new session-only normalized `FloorPlan` candidate and candidate manifest. Evidence, proposal, Sample, and Golden remain unchanged. Phase 4B does not claim general-plan reconstruction or first-person acceptance for uploaded candidates.

## Manual AI Evidence Import Milestone

The concierge MVP allows an authorized operator to analyze rendered plan pages in a separate consumer AI session using a compact PlanScape prompt and then import `SimpleArchitecturalEvidence`. This external contract contains observations only: source, units, room labels and printed dimensions, opening observations, adjacencies, annotations, and warnings. It does not expose canonical IDs, confidence, page regions, merge metadata, timestamps, or provider implementation fields.

Simple JSON is validated first and then mapped deterministically into unchanged `ArchitecturalEvidence 1.0`. The mapper owns stable IDs, conservative default confidence, `manual_json` provenance, empty/null canonical fields, and explicit warnings for unavailable page geometry or unresolved repeated labels. The resulting canonical object passes through the existing strict validation, evidence review, reconstruction proposal, review overlay, and promotion gates. Direct canonical import remains available only as **Import Internal ArchitecturalEvidence (Advanced)**.
