# Kitchen appliance collection — 8 October 2026

The user requested the kitchen appliances next. Added 22 distinct original fixed-material decorative models under **Furniture → Appliances**, keeping all earlier basic/luxury/residential choices and the shared preview/placement/editor. All **372 earlier locked files** remain byte-identical. No source floor-plan, structural schema, reconstruction or architecture changes.

## Designs and measured bounds

Measurements are millimetres of the complete authored static mesh, including handles, lowered doors and juicer accessories. They are not manufacturer specifications or evidence inferred from a blueprint. Elevation is an editable starting base height above the selected floor.

| Design / stable kind | Width × depth × height (mm) | Starting base elevation (mm) | Triangles / material draws |
| --- | --- | --- | --- |
| Steel side-by-side refrigerator / `kitchen_side_by_side` | 920 × 843 × 1815 | 0 | 21,432 / 4 |
| Graphite upright freezer / `kitchen_upright_freezer` | 650 × 759 × 1815 | 0 | 13,944 / 4 |
| Cream six-burner gas range / `kitchen_gas_range` | 900 × 780 × 1013 | 0 | 37,128 / 4 |
| Steel oven with open glazed door / `kitchen_open_oven` | 600 × 1048 × 600 | 120 | 22,416 / 5 |
| Cream countertop microwave / `kitchen_counter_microwave` | 520 × 477 × 314 | 900 | 15,276 / 6 |
| Open steel dishwasher with racks / `kitchen_open_dishwasher` | 600 × 1310 × 840 | 0 | 28,116 / 4 |
| Five-zone glass induction hob / `kitchen_induction_hob` | 800 × 510 × 50 | 900 | 10,380 / 3 |
| Steel chimney extractor hood / `kitchen_chimney_hood` | 900 × 487 × 660 | 1600 | 16,752 / 3 |
| Glass-front wine cooler / `kitchen_wine_cooler` | 595 × 643 × 835 | 0 | 51,252 / 7 |
| Steel bean-to-cup espresso machine / `kitchen_bean_espresso` | 370 × 388 × 561 | 900 | 29,220 / 6 |
| Sage gooseneck electric kettle / `kitchen_kettle` | 416 × 188 × 254 | 900 | 3,516 / 3 |
| Cream four-slot toaster / `kitchen_toaster` | 350 × 320 × 219 | 900 | 19,476 / 3 |
| Steel glass-jug blender / `kitchen_blender` | 262 × 207 × 451 | 900 | 4,860 / 3 |
| Cream bowl food processor / `kitchen_food_processor` | 299 × 256 × 489 | 900 | 4,068 / 4 |
| Sage tilt-head stand mixer / `kitchen_stand_mixer` | 312 × 364 × 407 | 900 | 5,796 / 3 |
| Cream induction rice cooker / `kitchen_rice_cooker` | 298 × 346 × 350 | 900 | 7,380 / 5 |
| Graphite dual-drawer air fryer / `kitchen_dual_air_fryer` | 390 × 413 × 364 | 900 | 21,216 / 4 |
| Steel electric pressure cooker / `kitchen_pressure_cooker` | 428 × 298 × 357 | 900 | 7,860 / 4 |
| Sage slow juicer with carafes / `kitchen_slow_juicer` | 592 × 183 × 477 | 900 | 9,132 / 4 |
| Steel countertop ice maker / `kitchen_ice_maker` | 280 × 376 × 321 | 900 | 16,236 / 6 |
| Cream countertop water purifier / `kitchen_water_purifier` | 270 × 282 × 538 | 900 | 11,040 / 5 |
| Steel window-lid bread maker / `kitchen_bread_maker` | 420 × 356 × 314 | 900 | 11,712 / 6 |

## Construction and placement decisions

- Shaped shells, spun bowls/jugs, actual open oven/dishwasher cavities, four recessed toaster chambers, real dispensing recesses, clear-lid pan/basket interiors, supported racks, attached handles/hinges and seven-segment controls distinguish the designs. Range burners/grates, chimney underside filters, hopper beans, mixer whisk and juicer accessories are modelled geometry.
- Existing locked brushed-metal normal/roughness maps provide steel surface variation; wine racks reuse credited timber maps. Cream/sage shells use a clear-coated finish. Clear glazing has authored alpha transparency and environment response; no extra room lights, manufacturers' assets, texture copies, downloads, dependencies or paid services.
- Material batching keeps each appliance at 3–7 draws and 3,516–51,252 triangles. New packages total **9.00 MiB**, with a scoped <10 MiB check. Complete locked library is **167.83 MiB**, retained old assets included; aggregate test budget moves from 160 to 169 MiB for this measured addition. This is asset cost, not a device/FPS benchmark.
- Catalogue insertion follows the residential collection so existing family order stays Beds, Storage, Tables, Chairs, Sofas, Appliances, Bathroom fixtures, Miscellaneous. Earlier IDs/default elevations/saved edits stay intact. New countertop/hob bases start at 900 mm, hood 1600 mm and open oven 120 mm; floor units start at zero. Use Elevation to match your actual counter/mount. No counter snapping, worktop cutouts or installation-clearance calculation is introduced.
- Open oven/dishwasher poses are static and measured in full. Accessories share the juicer's complete footprint. Preview and placed objects use the same local model through the existing normalization adapter and normal editable bounds.

## Files changed

- `apps/web/src/interiors/kitchenCollection.ts` and `kitchenCollection.test.ts`: new catalogue metadata and actual mesh/material, mounting, compatibility and save regressions.
- `apps/web/scripts/build-kitchen-models.mjs`: scoped deterministic offline authoring/export; supports `--measure` and `--asset=kind[,kind]`. All previous asset packages are read-only.
- `apps/web/src/interiors/detailedAssets.ts`, `detailedAssets.test.ts`: registry and measured aggregate byte budget.
- `apps/web/public/assets/realism/kitchen_*`: 22 new glTF/bin pairs; `asset-lock.json`, `CREDITS.md` and `geometry-audit.json` record hashes/provenance/measured geometry.
- This note, `NEW_CHAT_HANDOFF.md`, `NEXT_TASKS.md`, `MANUAL_CHECKS.md` and `INTERIOR_REALISM.md`; synthetic fixtures, model/actual-app screenshots and validation evidence in `artifacts/interiors/kitchen/`.

## Agent verification

From `apps/web`: `npm test` — **986 tests / 84 files**; `npm run lint` and `npm run build` (includes `npm run typecheck`) pass. Focused kitchen file contributes 32 tests; the generic detailed-asset suite also checks each new model and all licensed hashes. CPU-loaded real glTF meshes test complete normalized bounds, bounded render cost, four open toaster slots, actual dispensing/oven/dishwasher cavities, supported wine bottles/slats, attached pull standoffs, sealed clear-lid fronts, rice controls and joined juicer housing. Mixed edited kinds/elevations round-trip on a rotated raised storey.

From `apps/api`: `.venv\Scripts\ruff.exe check app tests`, `.venv\Scripts\mypy.exe app tests` — 55 source files, and `.venv\Scripts\python.exe -m pytest` with the scoped root `.tmp` basetemp — **411 passed**. Existing Starlette/httpx deprecation advisory remains.

`node scripts/build-kitchen-models.mjs` produces **44 byte-identical** new files on rebuild. The 372 preceding files match the pre-edit hash snapshot. `node scripts/inspect-interior-assets.mjs` refreshes the audit. `node scripts/check-interior-assets.mjs http://127.0.0.1:5175/` verifies all **416 served files** against their locked hashes.

Temporary Codex preview: rendered all 22 models from front perspective and rear, plus seven detail/overhead views. Review caught and repaired mirrored display digits, rice controls intersecting the shell, incomplete ice/bread fronts, shallow toaster slots and disconnected wine-rack slats before final checks. Actual catalogue showed the old/new choices; espresso selection/placement started at 900 mm. Edited it to 400 × 410 × 580 mm, [2050,3200] mm and 90° rotation on the synthetic cabinet. Undo restored 0° and Redo restored 90°. The actual six-item download reopened with the old cabinet/microwave and new refrigerator/range/hob/espresso intact. App/model console error lists were empty. Synthetic fixtures are QA examples, not reconstructed user plans. Temporary port-5175 frontend and agent tabs are stopped/closed afterward; user servers/tabs are preserved. No commit/push.

Evidence: [first 11 models](../artifacts/interiors/kitchen/kitchen-1.png), [other 11 models](../artifacts/interiors/kitchen/kitchen-2.png), corresponding rear sheets, individual detail views, [actual reopened room](../artifacts/interiors/kitchen/room-after-reopen.png), actual exported `qa-room-after-edit.planscape.json`, geometry audit and `validation.json`.

All six actual downloaded furniture records also validate through the backend
`FurnitureItem` boundary. Expected health/manual-prompt proxy failures occurred
because only the temporary frontend ran; no API server or model service was
started. The review harness retains an RGBELoader deprecation advisory, and
existing runtime Clock/initialization advisories remain separately unchanged.

## Limits and exact next phase

These are static decorative appliances; no working heat, cooking, water, power, door animation, appliance collision or physical installation checks. Glass visibility depends on room lighting. Bounds can be edited non-uniformly using the existing editor. Photographic realism and target-device responsiveness remain the user's acceptance target. Existing initial bundle warning remains: main build 4,125.55 kB minified / 1,368.37 kB gzip; production code splitting remains queued separately.

**MC-87 through MC-90 remain unchecked**, as do prior unconfirmed checks. Agent tests/screenshots do not close them. Exact recommended next furniture phase: **kitchen cabinetry, worktops and sinks**, followed by detailed dining/lounge designs.
