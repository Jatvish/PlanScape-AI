# PlanScape AI — Normalized Floor Plan Schema

## Multi-storey composition — 7–8 October 2026

The optional building workflow uses a separate `PlanScapeBuilding 1.0` document with `units: "mm"`, `name`, `storeys` and `stairs`. Each storey has `id`, `name`, explicit `elevationMm` and its existing local `FloorPlan 1.0` under `plan`; the original FloorPlan contract remains the canonical horizontal structure. World elevation is the storey's vertical translation. The first version requires every local room floor to be zero.

A storey may additionally contain `interiors: { furnitureItems, wallFinishes, floorFinishes, ceilings }`. Omit the whole field in older building files; null and malformed references are rejected. These arrays reuse the existing apartment decoration types, with furniture/fixture IDs unique within their floor and room/wall references local to its saved plan. Dimensions, fixture mounting points and furniture elevations remain local millimetres; alignment/elevation only transform rendering/picking. Furniture has `playerCollision: false`. No decoration is structural evidence and the canonical FloorPlan/version remains unchanged. Source project imports remain structural copies. See `docs/PER_FLOOR_INTERIORS.md` for validation and limits.

A straight stair has `id`, `name`, `lowerStoreyId`, `upperStoreyId`, bottom-centre `origin: [x,y]`, cardinal `direction` (0 climbs +Y, 90 +X, 180 −Y, 270 −X), `widthMm`, `runMm` and integer `risers`. Its rise is derived only from explicit floor elevations. Connections, landings, clear space, wall/room/stairwell conflicts and supported riser/tread sizes are validated before geometry. Renderer/collider surfaces share deterministic upper-floor/lower-ceiling cutouts. See `docs/MULTI_STOREY_STAIRS.md` for limits and corresponding TypeScript/Pydantic models. No storey/stair geometry is added to vision evidence or automatic reconstruction proposals.

Optional storey `alignment: { offsetMm: [x,y], rotationDegrees: 0 | 90 | 180 | 270 }` rotates about the original plan origin, then translates; +90 maps `[x,y]` to `[-y,x]`. Missing alignment is identity. The saved `plan`, source evidence, opening offsets and dimensions remain unchanged; derived room polygons and wall endpoints use building coordinates. Derived coordinates must stay within ±100,000 mm.

Optional stair `layout` is `straight`, `L` or `U`; omission preserves legacy straight behavior. L/U require `turn: left | right`, `firstFlightRisers`, `landingDepthMm` and `secondRunMm`; `runMm` is the first-flight run and `risers` the total. Each flight has at least two risers and a 250 mm minimum tread; all risers share the explicit elevation-derived rise. Landing depth is at least the width (and 900 mm). U additionally requires `flightGapMm` between 150 and 3000; L rejects it. Straight rejects all turning-only fields. Missing/unknown dimensions are never supplied by parsing. Stair origins are building coordinates and do not follow a floor alignment edit automatically. Landings and guards are included in conflict checks; actual union cutouts retain unoccupied concave areas.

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
- `ReconstructionReview 1.0` records human accept/reject/select/override decisions as an overlay. Numeric room-placement overrides use `xMm`, `yMm`, and `rotationDegrees` (`0`, `90`, `180`, or `270`) on a room candidate. It can also carry explicitly measured rectangular or reviewed simple polygon room additions, wall-relative opening additions, individual wall additions, and exterior-edge classifications. They are human-reviewed coordinates and structure, not extracted evidence, and never edit evidence or proposal in place.
- `CandidateManifest 1.0` records proposal/review identity, accepted assumptions, excluded candidate IDs, source filename, confidence, promotion timestamp, and reviewed exterior-edge semantics without polluting canonical geometry entities.
- `FloorPlan 1.0` remains the accepted renderer/physics source of truth in canonical millimetres.

Each proposed semantic or numeric field can retain its own provenance: source evidence IDs, derivation kind, confidence, concise audit summary, assumption IDs, human-override state, and warnings. Concise audit summaries explain deterministic derivation without storing hidden reasoning traces.

Automatically generated Phase 4B room candidates remain rectangular. Human `roomAdditions` can also carry an optional simple `polygonMm` and optional `sourceRoomCandidateId` to replace one existing room while preserving its ID/label. The polygon needs 3–64 distinct, finite non-negative mm corners, edges at least 50 mm long, no self-crossings/touches and bounds matching its existing x/y/width/depth fields. Angled edges are supported; drawn curves become deterministic short straight segments. Holes and multiple contours are not supported. The canonical `FloorPlan 1.0` room polygon contract is unchanged.

A dimensioned but unplaced import may become resolved only through a complete, finite, non-negative reviewed placement; quarter-turn orientation determines which printed side maps to plan X. A validated human outline can separately resolve a source room's footprint without altering its source dimension evidence. Positive interior room overlap and invalid rotations block promotion; bounding-box overlap alone does not reject a room placed in a concave notch. Opening numeric fields may not be inferred from schedule codes. Required opening offset, width, height, sill, and parent wall must be resolved and validated before promotion; an outline review requires explicitly relinking required openings to the reviewed wall spans.
