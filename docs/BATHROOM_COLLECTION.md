# Bathroom collection — 9 October 2026

The existing Bathroom fixtures group is now visibly labelled **Bathroom** under Interior studio → Furniture. It contains **38 choices**: all 15 earlier fixtures, the existing water heater moved from Appliances, and **22 separate original bathroom designs**. Earlier furniture, IDs, saved bounds/elevations, internal grouping order, preview/placement/editor and structural/reconstruction systems remain. All **416 previous locked files** remain byte-identical.

## Designs and measured bounds

Bounds are millimetres measured from the complete authored static mesh, including open mirror door, accessories and hoses. They are decorative mesh dimensions, not manufacturer specifications or source-plan facts. Elevation is an editable starting base height above the selected floor. It does not snap the fixture to a wall or worktop.

| Design / stable kind | Width × depth × height (mm) | Starting base (mm) | Triangles / material draws |
| --- | --- | --- | --- |
| Ceramic close-coupled toilet / `bath_floor_wc` | 452 × 633 × 970 | 0 | 7,700 / 2 |
| Floating ceramic toilet and flush panel / `bath_wall_wc` | 520 × 635 × 955 | 200 | 7,468 / 4 |
| Ceramic floor bidet / `bath_bidet` | 436 × 581 × 586 | 0 | 6,292 / 3 |
| Reeded walnut inset-basin vanity / `bath_single_vanity` | 918 × 561 × 1096 | 0 | 34,444 / 5 |
| Floating walnut twin-vessel vanity / `bath_double_vanity` | 1632 × 593 × 678 | 400 | 16,476 / 6 |
| Fluted stone pedestal washbasin / `bath_pedestal_basin` | 596 × 494 × 1108 | 0 | 13,780 / 3 |
| Cream roll-top clawfoot bath / `bath_clawfoot_tub` | 780 × 1660 × 619 | 0 | 11,784 / 3 |
| Fluted oval stone bath / `bath_fluted_tub` | 813 × 1720 × 572 | 0 | 76,232 / 3 |
| Bronze framed corner shower enclosure / `bath_shower_enclosure` | 1050 × 1063 × 2013 | 0 | 12,528 / 5 |
| Bronze rainfall and hand-shower column / `bath_shower_column` | 294 × 489 × 1662 | 650 | 17,980 / 3 |
| Freestanding bronze bath filler / `bath_tub_filler` | 295 × 390 × 1010 | 0 | 6,332 / 3 |
| Bronze framed round bathroom mirror / `bath_round_mirror` | 818 × 77 × 818 | 1150 | 2,008 / 3 |
| Open mirror-door bathroom cabinet / `bath_mirror_storage` | 690 × 784 × 790 | 1150 | 10,860 / 5 |
| Walnut bathroom linen tower / `bath_storage_tower` | 500 × 429 × 1680 | 0 | 10,176 / 3 |
| Steel ladder towel warmer / `bath_towel_warmer` | 572 × 150 × 998 | 500 | 8,256 / 3 |
| Bronze towel shelf and rail / `bath_towel_shelf` | 652 × 330 × 647 | 1100 | 6,936 / 2 |
| Bronze toilet-roll holder / `bath_paper_holder` | 227 × 149 × 183 | 620 | 1,500 / 3 |
| Ceramic toilet-brush set / `bath_brush_holder` | 130 × 130 × 555 | 0 | 4,016 / 3 |
| Stone tray and bathroom countertop set / `bath_countertop_set` | 424 × 194 × 250 | 900 | 7,092 / 5 |
| Woven bathroom laundry hamper / `bath_woven_hamper` | 544 × 364 × 521 | 0 | 66,744 / 2 |
| Cotton ribbed bathroom mat / `bath_cotton_mat` | 760 × 490 × 23 | 0 | 11,328 / 2 |
| Bronze bidet hand-spray kit / `bath_bidet_spray` | 262 × 91 × 498 | 450 | 4,960 / 3 |

## Construction and grouping

- Real hollow WC/bidet/basin/bath shells, an open toilet-seat ring, a stone counter aperture and cabinet perimeter supports keep the inset sink cavity clear. The shower has a recessed tray, framed transparent panels, static glazed door, attached handle/hinges and slatted drain.
- Separate drawer fronts, reeded timber, shaped pedestal/bath flutes, joined pulls, supported towels/toiletries, continuous drapes, hollow roll/core, fitted brush cover, open four-sided hamper weave and raised cotton ribs give the types distinct construction. Wall fittings have brackets/flanges, joined columns/mixers/arms and hoses; faucets have open tube outlets.
- Reuses unchanged credited timber, cotton, brushed-metal and continuous Marble021 stone maps. Ceramic/sage surfaces have modest clearcoat; timber has restrained clearcoat. Glass uses authored transparency and environment response. Mirrors reflect the environment rather than the live room. Original model packages are CC0-1.0; no new download, dependency, paid service or duplicate texture.
- Keeps the internal Bathroom fixtures key and original family order; a small label helper gives visible tabs and accessible group names the shorter Bathroom name. Only the water heater changes grouping, retaining its existing kind, model, default zero elevation and 500 × 500 × 850 mm bounds. User-saved heights remain explicit. Other generic storage/laundry pieces keep their previous groups.
- New fixtures start at the measured floor anchor plus their stated elevation. Set Elevation, position and rotation to your actual wall/counter location. Automatic mounting, plumbing, animated doors, dispensing, heating, water, appliance operation and furniture collisions are not introduced.
- Each model uses 2–6 material draws and 1,500–76,232 triangles. New packages add **9.61 MiB**, tested below 10 MiB; complete retained library is **177.44 MiB**. Aggregate budget moves from 169 to 178 MiB for the measured addition. This measures asset cost, not device/FPS performance.

## Changed files

- apps/web/src/interiors/bathroomCollection.ts and bathroomCollection.test.ts: 22 metadata entries and 33 actual-mesh/grouping/mount/save regressions.
- apps/web/scripts/build-bathroom-models.mjs: scoped deterministic offline original geometry authoring/export, with --measure and --asset=kind[,kind]; prior model packages remain read-only.
- apps/web/src/interiors/detailedAssets.ts and detailedAssets.test.ts: registry and measured package budget. interiorTypes.ts, interiorTypes.test.ts and InteriorsPanel.tsx: visible Bathroom label, water-heater grouping and updated catalogue expectations.
- apps/web/public/assets/realism/bath_*: 44 new glTF/bin files; asset-lock.json, geometry-audit.json and CREDITS.md.
- This note, NEW_CHAT_HANDOFF.md, NEXT_TASKS.md, MANUAL_CHECKS.md and INTERIOR_REALISM.md; screenshots, actual synthetic project export and validation evidence in artifacts/interiors/bathroom/.

## Agent verification

From apps/web: npm test — **1041 passed / 85 files**; npm run lint; npm run build, including TypeScript typecheck, pass. Existing large production-bundle warning remains queued for code splitting. CPU-loaded real meshes check full bounds/ground anchoring, finite positions, draw/triangle budgets, open WC/bidet/vessel/pedestal/bath cavities, actual inset-counter/cabinet aperture, recessed shower floor/transparent panels, joined pulls, supported towels, fitted brush cover, hollow paper core and open woven sides. New kinds and edited mount heights round-trip through project parsing and a rotated upper floor.

From apps/api: .venv\Scripts\ruff.exe check app tests; .venv\Scripts\mypy.exe app tests — 55 files; .venv\Scripts\python.exe -m pytest with root .tmp/asset-review/bathroom-pytest basetemp — **411 passed**. Existing Starlette/httpx deprecation advisory remains. All six furniture records in the actual browser export validate at the backend FurnitureItem boundary; this is not a separate full-project backend validator claim.

node scripts/build-bathroom-models.mjs rebuilds **44 byte-identical** new package files; all **416 earlier files** match the pre-edit snapshot. node scripts/inspect-interior-assets.mjs refreshes geometry audit. node scripts/check-interior-assets.mjs http://127.0.0.1:5175/ — all **460 served files** match locked hashes.

Temporary Codex preview reviewed all 22 front/rear models and seven overhead detail views. QA repaired the obstructing vanity cabinet top, paper/cardboard core, hovering/undersized brush lid and sparse dark hamper weave. Actual app showed Bathroom/38 choices and selected/placed the floating twin-vessel vanity at base 400 mm. Edited width to 1700 mm, position [2800,1400] mm, rotation 90°; Undo restored 0°, Redo 90°. Reopened the actual six-item download retaining five original mixed old/new fixture records unchanged. Model/app console error lists were empty. Synthetic QA dimensions are authored examples, not reconstructed customer evidence. Temporary preview/tabs are stopped/closed after checks; no commit/push.

Evidence: [first 11 models](../artifacts/interiors/bathroom/bathroom-1.png), [other 11 models](../artifacts/interiors/bathroom/bathroom-2.png), corresponding rear sheets/individual overhead views, [Bathroom catalogue](../artifacts/interiors/bathroom/catalogue.png), [actual reopened room](../artifacts/interiors/bathroom/room-after-reopen.png), actual qa-room-after-edit.planscape.json and validation.json.

**MC-91–94 remain pending the user's confirmation.** Human close-up appearance, first-person editing and intended-device performance remain unapproved. Exact next recommended furniture phase: kitchen cabinetry, worktops and sinks; retain the existing manual-acceptance and production code-splitting backlog.
