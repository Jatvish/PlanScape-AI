# PlanScape AI — Normalized Floor Plan Schema

This document describes the canonical intermediate representation. Millimetres are the canonical unit.

## Design Goals
- deterministic geometry input
- versioned format
- explicit references
- uncertainty can be surfaced
- independent of any model provider or renderer

## Conceptual JSON

```json
{
  "version": "1.0",
  "units": "mm",
  "building": {
    "name": "Sample Apartment",
    "defaultCeilingHeight": 3000
  },
  "source": {
    "kind": "fixture",
    "scaleStatus": "confirmed"
  },
  "walls": [
    {
      "id": "wall_001",
      "start": [0, 0],
      "end": [5000, 0],
      "thickness": 150,
      "height": 3000
    }
  ],
  "rooms": [
    {
      "id": "room_living",
      "name": "Living Room",
      "polygon": [[0, 0], [5000, 0], [5000, 6000], [0, 6000]],
      "floorElevation": 0,
      "ceilingHeight": 3000
    }
  ],
  "doors": [
    {
      "id": "door_001",
      "code": "D1",
      "wallId": "wall_001",
      "offset": 2000,
      "width": 900,
      "height": 2100,
      "sillHeight": 0
    }
  ],
  "wallOpenings": [],
  "windows": [
    {
      "id": "window_001",
      "code": "W1",
      "wallId": "wall_001",
      "offset": 3500,
      "width": 1200,
      "height": 1200,
      "sillHeight": 900
    }
  ],
  "vents": [
    {
      "id": "vent_001",
      "code": "V1",
      "wallId": "wall_001",
      "offset": 4250,
      "width": 450,
      "height": 450,
      "sillHeight": 2100
    }
  ],
  "diagnostics": []
}
```

## Required Top-Level Fields
- `version`: schema version string
- `units`: initially only `mm`
- `building`
- `source`
- `walls`
- `rooms`
- `doors`
- `wallOpenings`
- `windows`
- `vents`
- `diagnostics`

## Point
A floor-plan point is `[x, y]` in millimetres.

## Building
- `name: string`
- `defaultCeilingHeight: positive number in mm`

## Source
Suggested fields:
- `kind: "fixture" | "image" | "pdf"`
- `scaleStatus: "confirmed" | "calibrated" | "estimated" | "unknown"`
- optional source filename and page index
- optional scale evidence description

Never convert `unknown` scale into an apparently exact building without a diagnostic or user calibration step.

## Wall
- `id: unique string`
- `start: Point`
- `end: Point`
- `thickness: positive mm`
- `height: positive mm`

A wall must have non-zero length.

## Room
- `id: unique string`
- `name: string`
- `polygon: at least 3 Points`
- `floorElevation: mm`
- optional `ceilingHeight`; otherwise use building default

Initial implementation may support only simple non-self-intersecting polygons. Document unsupported polygon cases.

## Structural Wall Opening

Doors, windows, and vents share one wall-relative geometry contract:

- `id: globally unique string across doors, wall openings, windows, and vents`
- optional `code: architectural schedule/source code such as D1, W1, or V1`
- `wallId: existing wall ID`
- `offset: distance in mm from wall start along the wall centerline to the opening start`
- `width: positive mm`
- `height: positive mm`
- `sillHeight: non-negative mm`

The horizontal interval `[offset, offset + width]` must lie within the Euclidean wall length. The vertical interval is `[sillHeight, sillHeight + height]`; the sill must be below wall height and the entire interval must fit within the wall.

Phase 3A deliberately rejects every horizontal overlap between openings on one wall, including vertically disjoint overlaps. This conservative restriction keeps deterministic segmentation unambiguous until a later schema/geometry version explicitly supports stacked apertures.

## Door
- `id: unique string`
- `sillHeight: normally 0`

Existing `Door` data remains backward compatible. Traversable doors use a zero sill, which produces no lower wall solid.

## Window
Same wall-relative placement system as doors:
- `id`
- `wallId`
- `offset`
- `width`
- `height`
- `sillHeight`

Windows normally use a non-zero sill and therefore retain both lower sill wall and upper header wall solids.

## Wall Opening

A wall opening uses the same wall-relative geometry contract as a door, but is
an explicit empty pass-through rather than a door asset. It normally has a zero
sill. It is segmented from the visible wall and physics collider identically,
so it is traversable when its reviewed height and width provide clearance.

## Vent

Same wall-relative placement system as doors and windows. Vents normally use a high non-zero sill. Phase 3A models only the structural rectangular aperture, not grilles, fans, ducts, or equipment.

## Diagnostics
Diagnostics should be structured, for example:

```json
{
  "severity": "warning",
  "code": "SCALE_UNCERTAIN",
  "message": "No trustworthy explicit scale was found.",
  "entityId": null
}
```

Recommended severities:
- `info`
- `warning`
- `error`

## Type Ownership
Create strict TypeScript domain types for the frontend/geometry engine and equivalent Pydantic models for the backend. Keep semantics aligned. A generated shared schema can be considered later, but do not over-engineer Phase 1.

## Reconstruction Boundary

`ArchitecturalEvidence`, `ReconstructionProposal`, `ReconstructionReview`, `CandidateManifest`, and `FloorPlan` have different responsibilities and must not be collapsed into one schema:

- `ArchitecturalEvidence 1.0` reports visible/inferred source evidence and uncertainty. It has no authoritative plan geometry.
- `ReconstructionProposal 1.0` carries resolved, alternative, and unresolved fields; normalized image regions; provisional coordinate constraints; candidate geometry; diagnostics; and field provenance. Unknown fields are forbidden and non-finite numeric values are rejected.
- `ReconstructionReview 1.0` records human accept/reject/select/override decisions as an overlay. Numeric room-placement overrides use `xMm`, `yMm`, and `rotationDegrees` (`0`, `90`, `180`, or `270`) on a room candidate. It can also carry explicitly measured rectangular room additions, wall-relative opening additions, individual wall additions, and exterior-edge classifications. They are human-reviewed coordinates and structure, not extracted evidence, and never edit evidence or proposal in place.
- `CandidateManifest 1.0` records proposal/review identity, accepted assumptions, excluded candidate IDs, source filename, confidence, promotion timestamp, and reviewed exterior-edge semantics without polluting canonical geometry entities.
- `FloorPlan 1.0` remains the accepted renderer/physics source of truth in canonical millimetres.

Each proposed semantic or numeric field can retain its own provenance: source evidence IDs, derivation kind, confidence, concise audit summary, assumption IDs, human-override state, and warnings. Concise audit summaries explain deterministic derivation without storing hidden reasoning traces.

Promotion creates rectangles only for resolved Phase 4B room candidates and canonical wall centerlines in millimetres. A dimensioned but unplaced import may become resolved only through a complete, finite, non-negative reviewed placement; quarter-turn orientation determines which printed side maps to plan X. Positive room overlap and invalid rotations block promotion. Opening numeric fields may not be inferred from schedule codes. Required opening offset, width, height, sill, and parent wall must be resolved and validated before promotion.
