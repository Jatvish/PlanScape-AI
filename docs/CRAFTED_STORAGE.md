# Additional crafted storage — 8 October 2026

The user approved the shown appearance of the preceding Atelier set and requested more storage designs. This release adds eight separate **Furniture → Storage** types. Every earlier design remains selectable and every one of the 340 earlier locked model, texture and environment files is byte-identical. The approval applies to the previously shown appearance; earlier hands-on/device checks are still open.

## New choices

Dimensions below describe the complete authored mesh in its displayed pose, including open doors, the deployed writing flap and fittings. They are measured model bounds in millimetres, not blueprint evidence or manufacturer specifications.

| Design / stable kind | Width × depth × height (mm) | Construction | Triangles / material draws |
| --- | --- | --- | --- |
| Leather lift-top storage bench / `crafted_lift_bench` | 1440 × 659 × 975 | Open lined cavity, hinged padded cognac lid, surface-fitted welt, connected links/hinges, walnut case and capped feet | 9,644 / 4 |
| Walnut and bronze drinks cabinet / `crafted_drinks_cabinet` | 1358 × 1001 × 1440 | Doors open outwards, trays on their inside faces, continuous marble work shelf, mirror back, shaped bottles, hollow stemware and glass rack | 22,812 / 7 |
| Walnut drop-front secretary bureau / `crafted_secretary_bureau` | 956 × 1005 × 1645 | Pigeonholes, stationery/lower drawers, leather writing inset, deployed flap, hinge barrels and connected support arms | 15,588 / 6 |
| Walnut apothecary drawer chest / `crafted_apothecary_chest` | 1390 × 480 × 1225 | Twenty-four separate fronts, framed label cards and attached bronze cup pulls, rebated case, rounded crown and capped feet | 65,748 / 4 |
| Sage pantry with open display shelves / `crafted_pantry` | 1130 × 623 × 2165 | Sage case, walnut lower door frames/drawers, open shelves, shaped canisters, glass jars and recessed plinth | 21,288 / 8 |
| Woven-cane shoe armoire / `crafted_cane_shoe_cabinet` | 1046 × 513 × 1533 | Two framed doors with interlaced strands and actual holes, internal shoe shelves, attached hinges/knobs and capped feet | 50,712 / 3 |
| Saddle leather steamer storage trunk / `crafted_steamer_trunk` | 1159 × 595 × 546 | Separate rounded leather lid/case, fitted straps/rivets, formed corner guards, latches, key barrel and side handles | 12,216 / 3 |
| Four-sided walnut rotating book tower / `crafted_rotating_book_tower` | 635 × 635 × 1742 | Four open storage levels with crossed dividers attached to shelves, books/ceramics, gallery rails and circular swivel base | 66,420 / 6 |

## Implementation and files

- `apps/web/src/interiors/craftedStorage.ts`: eight catalogue entries with stable IDs, fixed materials and measured bounds; `detailedAssets.ts` registers them after Atelier, preserving the existing family order and shared preview/placement adapter.
- `apps/web/scripts/build-storage-models.mjs`: scoped offline deterministic decorative authoring/export, per-material geometry batching, component bounds and a read-only `--measure` mode. `--asset=kind,kind` rebuilds only named new packages. It does not regenerate earlier models/maps or alter the reconstruction pipeline.
- `apps/web/public/assets/realism/crafted_*/`: sixteen local glTF/bin files, with provenance/hashes in `asset-lock.json`, credits in `CREDITS.md` and updated `geometry-audit.json`. Original PlanScape geometry is CC0-1.0. Existing credited fine_grained_wood, leather_white, denim_fabric_05, PlanScape brushed-metal and ambientCG Marble021 maps are reused without downloads or duplication.
- `apps/web/src/interiors/craftedStorage.test.ts`: actual glTF/geometry checks for complete bounds, open bench cavity and fitted links, outward doors/hollow stemware, flap support, all 24 fitted pulls, real cane holes, connected tower dividers/open sides, old-choice retention and edited upper-floor save parsing. `detailedAssets.test.ts` raises the aggregate locked-file budget from 150 to 155 MiB; these eight packages have a separate <7 MiB budget, ≤8 material draws and <80k triangles per model.
- `artifacts/interiors/crafted-storage/`: reproducible review HTML/module, front/rear contact sheets, individual renders, overhead checks, actual catalogue/room screenshots, synthetic six-metre QA room, downloaded/reopened five-item project and scoped geometry audit.
- `docs/MANUAL_CHECKS.md`, `docs/NEXT_TASKS.md`, `docs/NEW_CHAT_HANDOFF.md`, `docs/INTERIOR_REALISM.md`: acceptance steps, narrow user appearance confirmation and continuation notes.

The new packages total **6.92 MiB**; all 356 locked model/texture/environment files total **151.56 MiB**. Assets remain loaded on demand through the existing model adapter. No new provider, paid service, package dependency or API change is needed.

## Validation

Run from `apps/web`:

```powershell
node scripts/build-storage-models.mjs --measure
node scripts/build-storage-models.mjs
npm test
npm run lint
npm run build
node scripts/inspect-interior-assets.mjs
node scripts/check-interior-assets.mjs http://127.0.0.1:5175/
```

Results: **906 tests in 82 files pass**, ESLint passes, TypeScript and production build pass. All **356 served files** match their locked hashes. All sixteen new package files reproduce their exact hashes on a scoped rebuild; all 340 preceding files remain byte-identical. The CPU audit measures all eight complete models.

Run from `apps/api`:

```powershell
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\mypy.exe app tests
.\.venv\Scripts\python.exe -m pytest --basetemp C:\Projects\planscape-ai\.tmp\asset-review\storage-pytest
```

Results: Ruff passes, mypy passes on 55 source files, **411 backend tests pass**. Existing Starlette TestClient deprecation remains.

In a temporary Codex preview, all eight models were inspected from front/rear, with overhead bench/cabinet views and no browser console errors. The actual Storage catalogue retains older designs. A bureau was selected/previewed and placed through the normal floor click, resized to 1056 mm width, positioned at [3200,2850] mm and rotated 180°. Undo restored 0°; Redo restored 180°. The actual downloaded project reopened with five correct new kinds and edited measurements/position/rotation. Synthetic QA dimensions are not a reconstructed customer plan. Browser frame statistics are observations, not a device-performance guarantee. Temporary agent preview/tabs are stopped/closed after checking.

The existing production chunk advisory remains: about **4.114 MB minified / 1.366 MB gzip**. Catalogue/preview code splitting is separately queued. No commit/push is performed for this release.

## Limits and next phase

Furniture poses are static: doors, drawers, raised bench lid, writing flap and swivel tower do not animate. Glass uses blended rendering, mirror response uses existing environment lighting, and furniture retains the current non-colliding MVP behavior. Resizing can stretch texture/detail proportions. First-person, close-up room appearance and intended-device performance remain user acceptance in **MC-79–MC-82**.

Next recommended furniture phase: **new detailed dining and lounge chairs with matching tables**, preserving every existing type and the same preview/placement behavior. Production code splitting remains a separate task.
