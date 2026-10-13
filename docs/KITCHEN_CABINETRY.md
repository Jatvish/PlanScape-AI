# Kitchen cabinetry, worktops and sinks — 9 October 2026

Added **21 separate original fixed-material models** under **Interior studio → Furniture → Kitchen**, complementing the existing Appliances group. All earlier choices, saved kind IDs, locked asset packages, user working-tree changes, structural plans and reconstruction pipeline are retained. No new paid services, downloads, dependencies or backend behavior.

## Designs and complete bounds

Dimensions are millimetres measured from the complete authored static pose, including pulls, open-door projections, rails and taps. They are decorative bounds, not manufacturer or installation specifications. Elevation is the editable bottom height above the floor. Overall sink/cabinet heights include the mixer; the cabinet counter itself sits at about 900 mm.

| Design / stable kind | Complete width × depth × height (mm) | Starting elevation (mm) | Triangles / material draws |
| --- | --- | --- | --- |
| Walnut shaker base cabinet / `cabinet_walnut_shaker` | 600 × 688 × 900 | 0 | 5,820 / 6 |
| Sage three-drawer base / `cabinet_sage_drawers` | 800 × 688 × 900 | 0 | 9,588 / 7 |
| Sage sink cabinet with fitted counter / `cabinet_sink_base` | 904 × 690 × 1312 | 0 | 18,232 / 7 |
| Oak base with open cutlery drawer / `cabinet_open_drawer` | 800 × 962 × 900 | 0 | 15,660 / 6 |
| L-shaped walnut corner base / `cabinet_corner_base` | 1204 × 1248 × 900 | 0 | 8,368 / 5 |
| Cream shaker wall cabinet / `cabinet_wall_shaker` | 600 × 419 × 720 | 1450 | 5,308 / 4 |
| Bronze glass display wall cabinet / `cabinet_wall_glass` | 900 × 419 × 900 | 1400 | 14,552 / 6 |
| Oak open kitchen wall shelves / `cabinet_wall_open` | 1000 × 369 × 720 | 1450 | 11,168 / 6 |
| Walnut pantry with open door / `cabinet_pantry` | 650 × 1218 × 2200 | 0 | 33,116 / 7 |
| Cream oven housing tower / `cabinet_oven_tower` | 650 × 700 × 2200 | 0 | 8,516 / 6 |
| Open narrow pull-out larder / `cabinet_pullout` | 300 × 1159 × 900 | 0 | 21,616 / 7 |
| Fluted walnut waterfall island / `cabinet_fluted_island` | 2400 × 1024 × 900 | 0 | 21,032 / 4 |
| Oak butcher-block kitchen island / `cabinet_butcher_island` | 1799 × 849 × 900 | 0 | 38,380 / 7 |
| Bevelled stone worktop / `cabinet_stone_worktop` | 1800 × 650 × 40 | 860 | 300 / 1 |
| Joined oak-block worktop / `cabinet_oak_worktop` | 1799 × 649 × 50 | 850 | 18,000 / 1 |
| L-shaped stone worktop / `cabinet_corner_worktop` | 1604 × 1604 × 40 | 860 | 92 / 1 |
| Steel single sink with pull-down tap / `cabinet_steel_sink` | 763 × 513 × 653 | 650 | 9,464 / 2 |
| Apron-front ceramic sink with bridge tap / `cabinet_farmhouse_sink` | 823 × 616 × 640 | 670 | 10,296 / 4 |
| Steel double sink with draining board / `cabinet_double_sink` | 1103 × 523 × 653 | 650 | 18,324 / 2 |
| Brushed steel pull-down kitchen tap / `cabinet_pull_down_tap` | 114 × 251 × 403 | 900 | 2,476 / 2 |
| Bronze bridge kitchen tap / `cabinet_bridge_tap` | 330 × 263 × 410 | 900 | 3,008 / 1 |

## Construction and placement decisions

- Rebated carcasses, supported shelves, recessed shaker frames, separated drawer fronts and joined pull standoffs distinguish the cabinet types. The open drawer has a supported cutlery organiser and joined slides; pantry doors have fitted hinges; the open larder has three wire baskets, support rails and supported bottles. Oven housing keeps a real empty bay for a separately placed appliance. Wall storage includes framed glazing, hollow cups, stacked plates, jars and a rear mounting rail.
- Islands have a connected waterfall top/end panels and timber flutes, or a steel frame with individual joined timber blocks, fitted drawers, open shelf and rail. Worktops include separate eased-edge stone, timber-block and real L-shaped slabs. Original fixed finishes share the already locked wood, stone and brushed-metal maps without copying textures.
- Sink shells have connected outer/inner walls, real bowl floors around drain holes, drain strainers and thin fitted rims. Separate taps have joined columns/bridge/lever, open spouts and aerators; the steel spray head is open-ended. One **complete Sage sink cabinet** contains an authored stone-counter opening, seated metal rim, bowl and mixer, so its worktop never blocks the basin. Separate sinks remain available for custom arrangements but require an opening beneath their bowls. Automatic cutouts are not introduced.
- Complete-pose mounting defaults: wall units 1400/1450 mm; separate worktop undersides 850/860 mm; standalone sink bases 650/670 mm; taps 900 mm. Existing appliance defaults remain unchanged. Use Elevation to match your design. No automatic wall/counter snap, appliance fit or installation-clearance calculation. Preview and placement load exactly the same models and materials through the existing normalization adapter.
- Browser review found an internal corner panel/shelf intruding into its door recess; the backing was moved to the rear and the shelf inset. Regression rays ensure no solid counter blocks bowls, taps keep hollow outlets, shaker recesses stay behind frames, drawer slides/long pulls connect and the L-shaped counter remains open at its inner corner.

New packages total **8.29 MiB**, with a scoped **<9 MiB** test, **1–7 material draws** and **92–38,380 triangles** per model. All **474 preceding locked files** remain byte-identical. There are now **516 locked files / 188.80 MiB**; the aggregate test budget is 189 MiB. Single-material slabs/taps need one draw, so generic asset validation accepts one valid PBR material. This is asset cost, not an intended-device FPS benchmark.

## Files changed

- `apps/web/src/interiors/kitchenCabinetryCollection.ts` and `kitchenCabinetryCollection.test.ts`: metadata, mounting defaults and 30 actual geometry/editor-record/save regression cases.
- `apps/web/scripts/build-kitchen-cabinetry.mjs`: deterministic scoped offline authoring, support for `--measure` and `--asset=kind[,kind]`; earlier models remain read-only.
- `apps/web/src/interiors/detailedAssets.ts`, `detailedAssets.test.ts`: registry and measured package budget/material validation. The existing kitchen/bathroom collection tests extend their preserved family-order expectations with Kitchen at the end.
- `apps/web/public/assets/realism/cabinet_*`: 21 new glTF/bin pairs; `asset-lock.json`, `geometry-audit.json`, `CREDITS.md`: verified hashes, complete native geometry/components and licensing.
- This report, `MANUAL_CHECKS.md`, `NEXT_TASKS.md`, `NEW_CHAT_HANDOFF.md`, `INTERIOR_REALISM.md`. Synthetic room, actual download and screenshots in `artifacts/interiors/cabinetry/`.

## Validation and evidence

- From `apps/web`: `npm run lint`, `npm run typecheck`, `npm run build`, `npm test -- --reporter=dot` — **1,127 tests / 87 files passed**. Production build passes; existing main-chunk advisory remains (4,144.76 kB minified / 1,373.18 kB gzip). The broader performance phase stays queued.
- From `apps/api`: `.venv/Scripts/ruff.exe check app tests`, `.venv/Scripts/mypy.exe app` — passed (36 source files); `.venv/Scripts/python.exe -m pytest -o addopts='' tests -q --basetemp ../../.tmp/cabinetry/pytest` — **417 passed**. Existing Starlette/httpx and Rapier initialization advisories remain unrelated.
- CPU-loaded actual glTF meshes test every new bound/finite geometry/UV/render budget, normalization, editable elevations, joined construction and cavities; a full edited 21-design-plus-older-appliance project round-trips. All nine records from the actual browser download validate through the backend FurnitureItem boundary.
- Regeneration reproduced **all 42 new file hashes**; asset lock checks verify all 474 earlier files unchanged. `node scripts/inspect-interior-assets.mjs` refreshed the geometry audit. `node scripts/check-interior-assets.mjs http://127.0.0.1:5175/` passed for **all 516 served files**.
- Agent browser rendered all designs, plus selected drawer/basin above, pantry front, island rear and wall-cabinet back views. Actual app displayed Kitchen/21 choices alongside all original groups. Placed the cream wall cabinet at default 1450 mm, edited width to 680 mm / position [1700,4800] / elevation 1500 / rotation 90°. Undo restored 0°, Redo restored 90°. Exported and reopened the actual nine-item file, retaining all older records and unchanged structural candidate. Model/app console error lists were empty; expected health/manual-prompt proxy failures occurred because no API was started. Synthetic fixtures do not establish source-plan accuracy or target-device performance.
- Evidence: [catalogue](../artifacts/interiors/cabinetry/catalogue.png), [complete sink base](../artifacts/interiors/cabinetry/cabinet_sink_base-perspective.png), [open fitted basin](../artifacts/interiors/cabinetry/cabinet_sink_base-above.png), [drawer organiser](../artifacts/interiors/cabinetry/cabinet_open_drawer-above.png), [rear island flutes](../artifacts/interiors/cabinetry/cabinet_fluted_island-back.png), [actual reopened room](../artifacts/interiors/cabinetry/room-after-reopen.png), [actual exported project](../artifacts/interiors/cabinetry/qa-room-after-edit.planscape.json). Earlier `cabinet_corner_base.png` is a pre-repair view; the final view is `cabinet_corner_base-perspective.png`.
- Temporary frontend on port 5175 and agent tabs are stopped/closed after checking. No backend was started, no user server was stopped, and no commit/push was requested. Existing `.tmp/asset-review` is preserved.

Regenerate only this collection from `apps/web`:

```powershell
node --experimental-strip-types scripts/build-kitchen-cabinetry.mjs --measure
node --experimental-strip-types scripts/build-kitchen-cabinetry.mjs
```

## Limits and exact next phase

Static decorative models: no working water/plumbing, moving drawers/doors/pull-outs, appliance operation, furniture collision or automated installation/fitting. Glass/metal appearance depends on room lighting and environment reflections. Separate sinks do not cut holes into arbitrary existing tops; use the complete fitted sink base for immediate placement. The older catalogue stays available. Human appearance, first-person, custom assemblies and intended-device acceptance are **MC-105–108**, all pending; automated/agent checks do not close them.

Exact next recommended development: **detailed dining and lounge collection** — distinct upholstered dining/lounge chairs and matching tables, followed by new seating functions. Preserve all existing choices and keep measured geometry, licensed local materials, shared preview/placement and bounded rendering cost. Production code splitting remains a separate queued phase; Multi-storey Beta stays set aside.
