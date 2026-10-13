# Atelier furniture — 8 October 2026

Added **eight separate selectable types** after the user requested more realistic furniture and explicitly asked to retain every existing design. Three beds and five storage pieces extend the existing Beds/Storage groups. No older kind, package or picker option was removed. All 324 previously locked model/texture/environment files retain their exact contents. Architecture, source plans, reconstruction and runtime interior loading remain unchanged.

## New designs

| Group | Design | Measured width × depth × height, mm |
|---|---|---|
| Beds | Tailored linen wraparound bed | 2190 × 2338 × 1310 |
| Beds | Sage velvet scalloped bed | 2120 × 2315 × 1420 |
| Beds | Saddle leather bolster bed | 2084 × 2338 × 1155 |
| Storage | Bowed walnut six-drawer dresser | 1532 × 591 × 899 |
| Storage | Radius reeded stone sideboard | 1984 × 558 × 770 |
| Storage | Bronze glass display vitrine | 892 × 476 × 1858 |
| Storage | Arched walnut panel wardrobe | 1240 × 680 × 2155 |
| Storage | Asymmetric walnut gallery bookcase | 1740 × 390 × 1885 |

These are decorative mesh bounds, not verified retail/manufacturer specifications or dimensions inferred from a blueprint. Each design has a new stable `atelier_*` kind/asset ID and a fixed PBR finish. Preview and placement use the same model through the existing adapter.

## Construction and materials

- Beds have distinct headboard geometry: a continuous curved wrap, seven padded arched petals, or an attached leather bolster with straps and walnut uprights. Seams are sampled against their curved upholstered faces rather than floating rectangular borders. Mattress support is recessed; the complete five connected source linen components retain their UVs, with a proportional vertical adjustment. Woven throws and quilting channels follow the actual duvet surface.
- The dresser has six independent curved fronts, real shadow joints, a matching bowed stone top, connected pulls and capped tapered feet. The sideboard has continuous capsule ends, separate fine reeds, a closed backing, centre door joints and inset blade feet.
- The vitrine has thin transparent glazing, door frames/hinges/pulls, shelf pins, hollow ceramic vessels and a fitted lower case. The wardrobe has arched timber inserts and 54 individual reeds inside a painted rounded case. Bookcase stone shelves fit within the staggered bays, rest on attached ledges and avoid crossing dividers; books and ceramics rest on shelves.
- Existing locally locked CC0 timber/fabric/leather scans, continuous ambientCG Marble021 stone maps and authored metal maps are reused without new downloads or duplicated texture files. Original furniture geometry is CC0. Source folded linen is by Kirill Sannikov / Poly Haven; the existing attribution appears on new bed previews and in CREDITS.md.

The offline builder is scoped to these eight types and accepts `--asset=kind,kind` and read-only `--measure`. It does not regenerate previous collections. Objects are baked and batched per material: **4–7 draws**, **12,240–77,867 triangles**, **9.68 MiB** combined new packages. The full locked realism library is **144.64 MiB**, including legacy assets retained for saves; a separate 10 MiB new-package cap and 150 MiB total cap are enforced. These are resource measures, not device performance approval. Assets still load on demand.

## Files changed

- New catalogue and tests: `apps/web/src/interiors/atelierCollection.ts`, `atelierCollection.test.ts`.
- Existing registration/credit/budget checks: `detailedAssets.ts`, `detailedAssets.test.ts`.
- New offline builder: `apps/web/scripts/build-atelier-models.mjs`.
- Eight new `apps/web/public/assets/realism/atelier_*/` model packages, plus updated `asset-lock.json`, `geometry-audit.json`, `CREDITS.md`.
- This note, MANUAL_CHECKS.md, NEXT_TASKS.md, NEW_CHAT_HANDOFF.md, INTERIOR_REALISM.md and RESIDENTIAL_FURNITURE.md.
- Browser review harness, front/rear contact sheets, full-size renders, actual product screenshots, synthetic/actual downloaded projects and release report in `artifacts/interiors/atelier-collection/`.

## Validation

- `npm test`: **882 tests / 81 files**, including all new actual glTF loads, mesh bounds/anchoring, dependency hashes, separate identities, package/draw/triangle budgets, duvet/throw support, headboard curvature, drawer curvature, open bays, shelf/ledge construction, glazing, hollow ceramics and new kinds saved on raised/rotated floors.
- `npm run lint`, `npm run build` including TypeScript: pass.
- Backend `.venv/Scripts/ruff.exe check app tests`, `.venv/Scripts/mypy.exe app tests`: pass (55 source files); `.venv/Scripts/python.exe -m pytest`: **411 passed**. No backend implementation was edited.
- `node scripts/check-interior-assets.mjs http://127.0.0.1:5175/`: **340 files**, matching hashes, 144.64 MiB. The authorised temporary frontend is stopped after checks.
- Rebuilding the wrap bed and wardrobe reproduces both package hashes. All new hashes match the snapshot and all 324 pre-existing locked file hashes remain unchanged.
- Browser inspected all eight front/perspective and rear renders, the shared product bed preview and retained/new catalogue entries. A gallery bookcase was placed through the actual studio, positioned at [3900, 2400] mm, resized to 1800 mm wide and rotated to 180°. Undo/Redo restored 0°/180°. The actual five-item download was reopened and its edited fields verified. Synthetic scene evidence is not source measurement or human visual acceptance.

The existing production chunk advisory remains (about 4.111 MB minified / 1.365 MB gzip), along with existing Three.Clock/Rapier and backend Starlette warnings. No API server/provider was required for furnishing. No commit/push was requested or performed.

## Limits and next phase

On 8 October the user said the shown designs “look really good” and requested other storage. That approves the preceding shown appearance only; the detailed first-person, editing/save and device steps in MC-75–78 remain pending. The following eight storage designs are documented separately in `CRAFTED_STORAGE.md`.

Ultra-realistic appearance remains the user's target pending close-up/first-person and device acceptance in **MC-75–MC-78**. Furniture poses stay static, cabinets/drawers do not open, glazing uses blended rendering and existing environment lighting, and no live room mirror/reflection or baked GI was added. Non-uniform resizing can stretch surfaces. Existing non-colliding furniture behaviour is retained.

Next recommended furniture phase: **new detailed dining and lounge designs**, starting with shaped upholstered chairs and matching tables, retaining every existing type. Production catalogue/preview code splitting remains a separate backlog item. Earlier manual checks stay pending until the user explicitly confirms them.
