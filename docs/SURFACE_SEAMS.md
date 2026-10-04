# Bounded wall and ceiling seam repair

## Cause found in the supplied Golden project

Drawing / Foyer ends at plan Y = 5490 mm. The inside face of the nearby horizontal wall starts at Y = 5520 mm, leaving 30 mm between the room footprint and wall. The perpendicular east wall also ends at 5490 mm. The saved 3657.6 mm (12 ft) height is consistent; it does not cause this seam.

## Focused repair

- `geometry/surfaceSeams.ts` adds deterministic junction boxes only between perpendicular, axis-aligned wall ends and nearby existing wall solids, within a 40 mm construction tolerance.
- Junction boxes use the same segmented-solid output as wall rendering and physics. They cannot overlap any door, window, vent or wall-opening aperture. Height is limited to the intersection of the adjacent solids.
- Rectangular ceiling and false-ceiling footprints extend to nearby wall faces, with 2 mm overlap, only when those walls continuously cover the complete room edge and reach the ceiling plane.
- Endpoint wall finishes continue across junction boxes. Interior paint regions are not expanded.
- Source room polygons, wall coordinates, dimensions, openings and saved project files remain unchanged. The tolerance is a construction-fit rule, not a claim of new blueprint measurements.
- Canonical floor-coverage audits exclude junction boxes: a small vertical seal must not conceal a missing slab or count as source floor evidence.

## Verification

`surfaceSeams.test.ts` covers determinism, direction/order reversal, large and diagonal gaps, aperture clearance, low walls, continuous ceiling support, raised floors, irregular rooms, endpoint paint and the supplied Golden configuration at 12 ft. Six small Golden junction gaps are sealed, including the 30 mm Drawing / Foyer corner.

Frontend lint, type checking, all 439 tests and production build pass. The supplied file was imported successfully into the live viewer. Overview and first-person rendering work; automated first-person mouse-look is blocked by the embedded browser's Pointer Lock restriction, so final corner/ceiling appearance still needs user confirmation in Chrome/Edge.

User acceptance, 2026-10-04: the user confirmed the reported gaps are fixed. This completes acceptance of this specific seam repair, not the broader structural/balcony production review.

Backend regression suite: 199 tests pass; backend code is unchanged. Existing build warnings remain: a large frontend bundle and the Starlette/httpx test-client deprecation.

Changed files: `apps/web/src/geometry/surfaceSeams.ts`, `surfaceSeams.test.ts`, `wallSegmentation.ts`, `wallDiagnostics.ts`; `apps/web/src/scene/BuildingStructure.tsx`; `apps/web/src/interiors/CeilingLayer.tsx`, `wallFinishGeometry.ts`; `apps/web/src/validation/goldenUncoveredRegionDiagnostics.ts`; `ARCHITECTURE.md`, `TESTING_STRATEGY.md`, `docs/NEXT_TASKS.md` and this document. Live import screenshot: `artifacts/interiors/golden-seam-repair.png`.

## Limits and next phase

Gaps above 40 mm, diagonal joints, partially supported ceiling edges and non-rectangular ceiling fitting remain unchanged and require explicit structural review. No reconstruction pipeline, floor support, source schema or backend changes are included. Next: manually cross-check the repaired Golden corner, intentional openings and balcony safety on representative uploaded plans, before continuing room-realism acceptance.
