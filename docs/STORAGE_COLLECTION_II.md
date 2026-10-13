# Additional storage collection II — 8 October 2026

The user requested more designs after the preceding storage batch. Eight separate original types are added under **Furniture → Storage**. Earlier choices and the shared model/preview/placement/editor remain available; all **356 previously locked files** are byte-identical. This is a decorative asset addition, with no structural schema, architecture or reconstruction changes.

## New designs

Bounds measure the complete authored display pose, including the ladder, open mirror door, tilted basket and handles. They are millimetres of model geometry, not blueprint evidence or manufacturer specifications.

| Design / stable kind | Width × depth × height (mm) | Detail | Triangles / material draws |
| --- | --- | --- | --- |
| Walnut library bookcase with ladder / `storage2_library_ladder` | 1620 × 1159 × 2252 | Joined shelving, rebated back and drawers, bound books/ceramics, leaning ladder with attached rungs, track, mounts, hooks and floor pads | 40,728 / 6 |
| Bronze and walnut circular display tower / `storage2_circular_etagere` | 800 × 800 × 1764 | Five circular shelves joined to four continuous uprights, partial gallery rails, stepped base, books and hollow ceramics | 23,520 / 5 |
| Cream curved corner display cabinet / `storage2_corner_cabinet` | 833 × 833 × 1762 | Quarter-round shelves and stone crown, two perpendicular backs, actual curved glazing, frame rings, hinges, attached handle and contained objects | 22,768 / 8 |
| Mirror-door walnut jewellery armoire / `storage2_jewellery_armoire` | 822 × 938 × 1661 | Open framed mirror door, felt-lined bay, hooked chains/pendants, supported ring rolls, fitted lower drawers and capped feet | 16,776 / 4 |
| Sage tilt-out laundry sorter console / `storage2_laundry_sorter` | 1466 × 986 × 921 | One closed and one tilted front, a true open fabric-lined basket, connected tilt brackets/hinges, folded towels and stone counter | 8,592 / 6 |
| Walnut glass-door wine credenza / `storage2_wine_credenza` | 1862 × 540 × 803 | Nine horizontal bottles on paired supported cradles, open wine bay, framed glazed cupboard, stemware/decanter and stone top | 32,236 / 6 |
| Walnut cube storage room divider / `storage2_cube_divider` | 1680 × 408 × 1739 | Six through-open bays with joined shelves/dividers; two baskets with interlaced strands on all four sides, fitted rims/corners/handles, textiles/books/ceramics | 67,680 / 8 |
| Oval fluted walnut bedside cabinet / `storage2_oval_bedside` | 626 × 520 × 743 | Elliptical body with 64 attached flutes, separate curved upper drawer/front, fine shadow join, fitted bronze pull, stone top and recessed oval base | 22,264 / 4 |

Fixed coordinated PBR materials reuse the existing credited walnut, fabric, leather and brushed-metal relief, with continuous ambientCG Marble021 stone veining. Geometry is original PlanScape CC0-1.0. There is no new external download, duplicate map, runtime provider, paid service or package dependency.

## Changed files and decisions

- `apps/web/src/interiors/storageCollectionII.ts`: eight stable kinds and measured bounds; `detailedAssets.ts` registers the new designs after Atelier, preserving the existing family order and earlier kinds.
- `apps/web/scripts/build-storage-ii-models.mjs`: isolated offline authoring/export using the existing approved surface conventions. Read-only `--measure` and scoped `--asset=kind,kind` modes; no preceding model is regenerated. Component bounds and per-material batching are recorded for audit.
- `apps/web/public/assets/realism/storage2_*/`: sixteen new glTF/bin files; `asset-lock.json`, `CREDITS.md`, `geometry-audit.json` add hashes/provenance/measurements.
- `apps/web/src/interiors/storageCollectionII.test.ts`: real glTF/mesh bounds, floor anchoring, rendering limits, ladder joins/hooks, connected circular shelving, curved glass and contained contents, jewellery supports, open hamper/attached brackets, paired bottle supports, open cubbies/woven baskets, curved drawer/flutes and edited upper-floor save parsing. `detailedAssets.test.ts` changes the aggregate budget from 155 to 160 MiB; this batch is separately limited to <8 MiB, <80k triangles and ≤8 material draws per model.
- `artifacts/interiors/storage-ii/`: front/rear/overhead renders, contact sheets, actual catalogue/room proof, synthetic QA project, actual downloaded/reopened mixed five-item project, scoped audit and validation record.
- `docs/MANUAL_CHECKS.md`, `docs/NEXT_TASKS.md`, `docs/NEW_CHAT_HANDOFF.md`, `docs/INTERIOR_REALISM.md`: pending MC-83–86 and updated continuation notes.

New geometry/packages total **7.27 MiB**. All **372** locked model/texture/environment files total **158.83 MiB**. The existing shared adapter continues to load model packages on demand. Dimensions include open/displayed parts so existing wall/room/stair guards use the complete pose.

## Checks run

From `apps/web`:

```powershell
node scripts/build-storage-ii-models.mjs --measure
node scripts/build-storage-ii-models.mjs
npm test
npm run lint
npm run build
node scripts/inspect-interior-assets.mjs
node scripts/check-interior-assets.mjs http://127.0.0.1:5175/
```

**932 tests in 83 files pass**, ESLint passes, TypeScript and production build pass. All **372 served files** match their locked hashes. All sixteen new package files reproduce their exact hashes; all 356 earlier model/map/environment files remain unchanged.

From `apps/api`:

```powershell
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\mypy.exe app tests
.\.venv\Scripts\python.exe -m pytest --basetemp C:\Projects\planscape-ai\.tmp\asset-review\storage2-pytest
```

Ruff passes, mypy passes on **55 files**, and **411 backend tests pass**. Existing Starlette TestClient deprecation remains.

Temporary Codex browser review covered all eight front/rear models and overhead jewellery/basket views with no console errors. Actual catalogue confirms new and older choices coexist. The library bookcase was selected, previewed and placed through a normal floor click, then edited to width 1720 mm, [3500,2800] mm position, 60 mm elevation and 90° rotation. Undo restored 0°; Redo restored 90°. The actual download reopened with the edited bookcase, three other new types and the earlier crafted bench intact. QA room dimensions are synthetic, not customer-plan evidence. Temporary agent tabs/preview are closed/stopped. No API server/model provider was needed. No commit/push was requested or performed.

The existing production chunk advisory remains: about **4.117 MB minified / 1.366 MB gzip**. Agent screenshots, geometry checks and browser frame statistics do not establish user appearance or device-performance acceptance.

## Limits and exact next phase

Ladder, doors, tilted basket, jewellery and drawers are static decorative poses. The ladder is not climbable and these assets retain current non-colliding furniture behavior. Mirrors/glass use the existing environment/blended rendering; resizing can stretch detail proportions. Human close-up/first-person, editing/save and device checks remain pending in **MC-83–86**. The earlier appearance approval only covered the preceding shown Atelier designs, not these new types or broader manual checks.

Exact next recommended furniture phase: **new detailed dining/lounge chairs and matching tables**, retaining every prior design. Production catalogue/preview code splitting remains separate.
