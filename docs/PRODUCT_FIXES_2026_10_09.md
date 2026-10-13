# Product fixes — 9 October 2026

Completed the user's screenshot-based fix list while retaining existing architecture, automatic reconstruction, canonical millimetres, schema versions, earlier assets and saved kind IDs. Multi-storey remains separate and is explicitly set aside as optional Beta.

## UI and navigation

- A collapsed **Multi-storey Beta** entry uses a light badge and a contrasting launch button. It opens the preserved building workspace; apartment editing remains in the main viewer.
- **Stairs / lifts** is a visible studio tab beside Flooring. Five static models use the existing exact preview, place/drag/edit/history/save path. These visual models do not connect floors or implement lift movement/traversal.
- Removed the large action/shortcut banner from the design catalogue. The compact object editor and all keyboard commands remain. Back to editing interiors stays beside the studio header.
- Opening suggestion buttons have content-height rows, wrapping and minimum height instead of shrinking inside the scrolling grid. Long labels/status no longer collide.
- **Back to plan editing** appears inside the proposal preview and at the top of the promoted candidate's main controls. Both retain review state and return to the drawing. The main route waits for a restored review to mount before scrolling. Its ordinary Upload action reads **Edit plan / doors & windows** when source review is available. Candidate labels round display-only dimensions to 0.1 mm; canonical numbers remain intact.

## New designs and bedding

| Design | Complete pose, W × D × H, mm | Triangles | Material draws |
|---|---:|---:|---:|
| Floating walnut straight stair | 1000 × 2934 × 2753 | 11,800 | 2 |
| Stone quarter-turn stair | 2379 × 2342 × 2692 | 10,060 | 3 |
| Walnut and steel spiral stair | 1606 × 1606 × 2820 | 8,636 | 3 |
| Bronze framed glass lift | 1500 × 1534 × 2400 | 8,520 | 5 |
| Brushed steel open lift | 1500 × 1634 × 2400 | 8,520 | 5 |
| Linen L sofa, left chaise | 3003 × 1835 × 980 | 36,024 | 3 |
| Linen L sofa, right chaise | 3003 × 1835 × 980 | 36,024 | 3 |

These are original CC0 decorative designs, not verified retail or stair-installation specifications. The stairs have individual treads, joined support/handrail systems and an actual landing/radial geometry. Cabins have framed panels, flooring, handrails, split static doors and controls. L sofas have independent sculpted/creased cushions, piping, loose accent pillows, an extended chaise and supported feet; their two layouts are separate models. Existing local licensed PBR maps are shared.

Detailed beds receive subtle linear-RGB blanket tint (0.84, 0.85, 0.87), keeping separate pillows white. Whole connected source duvets retain positions, UVs and topology; private derived geometry/material copies are cached and shared across previews/placements without mutating the GLTF cache or older packages. The existing Cloud bed's separate fabric cover receives the same subtle adjustment. Basic beds use lighter pillows and dimmer bedding, with pillows on both bunk levels and the canopy bed.

The seven packages add **3.07 MiB**. All **460 earlier locked asset files remain byte-identical**; there are now **474 locked files, 180.51 MiB** total. Complete bounds are measured from baked geometry, including hardware/rails. Regeneration reproduced all 14 new package hashes. Licensing/locks/audit are updated. Regeneration uses:

```powershell
cd C:\Projects\planscape-ai\apps\web
node --experimental-strip-types scripts/build-studio-access-models.mjs --measure
node --experimental-strip-types scripts/build-studio-access-models.mjs
```

## Drawing and import fixes

The separate Drawing aligned panel and its anchor-origin confirmation are removed. One known source length is still required for physical scale; traced coordinates use the image's corner as origin. Existing saved geometry does not shift, and no dimensions are inferred without this explicit calibration.

Under Existing room to place, choose **Custom shape — straight or curved lines**. Straight edges are free; a curve takes its bend/control point followed by its endpoint. Quadratic curves are sampled deterministically into at most 16 segments per edge and at most 64 corners overall. The UI shows the draft, allows corner undo/cancel and applies only after closing by first-corner click or **Close shape & apply room**. Pending curves, repeated/collinear points, self-crossings/touches, non-finite/negative coordinates, zero area or sub-50-mm edges reject. The backend accepts 3–64 simple polygon corners; reviewed diagonal edges split/deduplicate exact shared spans. Automatic proposal rectangles remain unchanged. The existing canonical polygon triangulation/wall aperture/physics system handles the resulting straight segments. Holes/multiple contours and true analytic curved walls are not added. Room boundary changes require openings to be reviewed against refreshed walls.

Candidate floor seam quads now stop at true wall faces/endpoints instead of adding 300 mm side/150 mm end overhang. The grid includes wall footprints to retain enclosed interior gap support without outside ledges. Angled/curved boundaries use their actual polygon floor plus exact wall footprints; uncertain axis-grid infill is skipped. Source room dimensions and protected Sample/Golden fixtures do not change.

The compact ChatGPT extraction prompt is **v2**, with explicit prime punctuation for spaced/hyphenated/decimal/fractional inches, preservation of digits/units and JSON parsing guidance. Syntax repair recognizes those narrow unambiguous patterns and inch-only pairs, while valid quoted strings remain unchanged and ambiguous broken quotation still rejects. It shows its applied repair. No new provider/paid call was made, and an actual ChatGPT response to the user's plan still requires their acceptance check.

## Validation and evidence

- `npm run typecheck`, `npm run lint`, `npm test -- --reporter=dot`: **1076 tests / 86 files passed**. `npm run build` passed; the existing large-chunk warning remains a separate performance backlog item.
- Backend `python -m pytest -o addopts='' tests -q`: **417 passed**. `ruff check app tests` and `mypy app` passed. The existing Starlette/httpx deprecation is unrelated.
- Regression coverage loads all seven native models for complete bounds/budget/finite vertices/save records and both chaise sides; every detailed bed for contrast, unchanged source buffers/bounds and shared immutable derived resources; closed angled/curved samples, API triangle acceptance, exact preview/promotion walls and shared diagonal spans/overlap; enclosed floor gaps/exterior bounds; fractional/hyphenated inch repair and prompt metadata/contract.
- Browser checked the actual new studio tab/header with no catalogue banner, all seven model perspective renders and three bed appearances, the long opening label in the 1280 px side panel, real malformed-JSON import with its repair notice, a closed straight/curved synthetic outline, disabled apply during an incomplete curve, prepared walls, preview, promotion, both return routes and retained source-room/review decisions. After code refresh/reopen, the main return landed at drawing top (DOM top 0); saved outline remains, and the image requires reattachment as documented. Synthetic input is not a source accuracy benchmark.
- Screenshots: `artifacts/interiors/studio-access/`. User acceptance is **MC-96–104**, still pending. **MC-95** records only their explicitly confirmed Ctrl+C, Ctrl+V, Ctrl+Z and Delete, dated 9 October; wider scenarios remain pending.
- Earlier working-tree changes were retained. No commit/push or external service changes. Temporary agent preview/API are stopped at completion; the user's pre-existing 5173/8000 servers are left running.

Main changed files: App/ProposalReviewPanel/InteriorsPanel/styles and RoomLabels; studioAccessCollection/builder/packages/locks/credits/audit; DetailedFurnitureModel/FurnitureLayer/beddingContrast; SpatialRoomPlacementEditor/reviewedRoomPolygons/candidateFloorInfill; backend reviewed polygon/spans/reconstruction helpers and prompt/normalizer; focused tests, manual list/backlog/handoff/schema/architecture/testing notes.

## Exact next recommended development

Kitchen cabinetry, worktops and sinks: separate detailed base/wall/pantry cabinets, drawer units, islands, counters and sink/tap designs. Keep every existing choice and use the shared studio/placement pipeline. Multi-storey Beta remains optional and deferred. The user's manual acceptance proceeds independently.
