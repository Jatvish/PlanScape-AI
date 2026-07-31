# Golden Architectural Baseline Freeze

Frozen after Phase 3B manual acceptance and before Phase 4A ingestion/evidence work. The accepted Golden fixture is ground truth for regression testing; Phase 4A evidence extraction must not rewrite or tune it.

## Accepted structural state

- 27 normalized room/space polygons: 25 dimensioned spaces and 2 circulation spaces
- 54 canonical walls
- 25 normalized schema door/opening records
- 8 normalized structural windows
- 5 normalized structural vents
- 38 total segmented structural openings
- 1 separately represented wall-free `OPEN_BOUNDARY`
- 7 traversal-support polygons
- 1 `NON_AUTHORITATIVE_ENVIRONMENT_GROUND` descriptor and fixed collider
- 4 exposed-edge safety descriptors and 4 matching fixed safety colliders
- 119 opening-assembly visual boxes
  - 16 hinged door leaves
  - 12 sliding-frame boxes and 6 sliding panels
  - 37 window-frame boxes and 8 glazing panes
  - 20 vent-frame boxes and 20 vent slats
- 28 exposed-edge railing visual boxes
- 27 Vitest files / 141 tests passing

## Environment-ground configuration

- architectural bounds: x `-1805..13875` mm, plan y `-125..18735` mm
- finite environment bounds: x `-11805..23875` mm, plan y `-10125..28735` mm
- margin: 10000 mm
- thickness: 100 mm
- top elevation: -5 mm
- classification: `NON_AUTHORITATIVE_ENVIRONMENT_GROUND`
- spawn allowed: false

## Accepted scale and mapping

- Canonical domain unit: millimetres.
- `1000 mm = 1 Three.js world unit = 1 metre`.
- Plan `x` maps to world `X`.
- Plan `y` maps to world `Z`.
- Elevation and height map to world `Y`.
- Golden plan origin: north-west interior corner of Bed Room 1.

## Accepted Golden validation output

```json
{
  "rooms": 27,
  "walls": 54,
  "doors": 25,
  "windows": 8,
  "vents": 5,
  "implementedOpenings": 26,
  "ambiguousOpenings": 1,
  "unsupportedOpenings": 0,
  "implementedWindows": 8,
  "implementedVents": 5,
  "unreachableSpaces": 3,
  "exactEvidenceEntries": 39,
  "derivedEvidenceEntries": 20,
  "estimatedEvidenceEntries": 189,
  "estimatedFloorSupportEvidenceEntries": 2
}
```

The accepted diagnostics additionally report zero suspected opening-adjacency seams, zero floor-to-wall seam defects, zero ambiguous/missing connected floor regions, 24 continuous internal traversal connections, and 2 supported exterior transitions.

## Phase 4A benchmark rule

The Golden evidence benchmark evaluates only source-visible labels, printed dimensions, units, opening codes/symbols, and adjacency evidence. It deliberately excludes reconstructed coordinates, wall thicknesses/heights, door offsets/sizes, estimated window schedules, assembly dimensions, physics support geometry, and other reconstruction estimates.
