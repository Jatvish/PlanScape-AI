# Dining/lounge furniture and catalogue images

Implemented 10 October 2026. User acceptance remains MC-109–112 in
`MANUAL_CHECKS.md`; agent tests and screenshots do not close those checks.

## Product behavior

Sixteen additional original fixed-finish designs, retaining all older choices:

| Group | New designs |
| --- | --- |
| Chairs | Arden linen wrap, Mora sculpted oak, Noelle channel velvet, Soren open cane, Cleo leather counter stool, Noma leather sling, Oriel swivel barrel, Haven wing lounge |
| Tables | Arden oval walnut dining, Cleo round marble/tulip dining, Mora oak trestle dining, Oriel two-height nested coffee tables, Haven organic stone coffee table |
| Sofas | Oriel curved three-seat lounge sofa, Noma walnut/leather daybed |
| Miscellaneous | Haven two-tone upholstered ottoman |

All **344 available furniture/decor/stairs/lift cards** now show a front-view
image, name and dimensions. Clicking a card selects its existing large interactive
preview and scrolls that preview into view inside the catalogue. Reduced-motion
settings use an immediate scroll. Placement remains a separate deliberate action.
Decor cards now indicate their selected state and have a single-column text layout
so the finish banner and action text cannot overlap. At narrower desktop widths,
the catalogue uses an overlay with visible Close/Back controls; the left HUD no
longer covers names or forces horizontal scrolling.

Images are **320 × 240 WebP**, rendered from the actual `FurnitureShape`
component, its normalization/bedding adjustments and local materials. Detailed
items keep their fixed finishes; customisable items are pictured in **Ivory
Bouclé**, explicitly explained above the grid. Finish changes still update the
large live preview. This is a static default-finish image, not a live card viewer.
Images load lazily, decode asynchronously, have reserved 4:3 space and
content-hashed URLs. Names remain readable if an image fails. The card grid adds
no canvases or mesh downloads; only the existing selected preview uses 3D.

## Construction and boundaries

Authored curved shells, shaped/folded cushions, surface-fitted cushion welts,
open woven strands, connected frames/footrests, pedestal reeds, pegged trestles,
independent nested supports and daybed hardware distinguish the models.
The Noelle back has connected support hardware and no loose perimeter cord.
Complete measured mesh bounds include hardware and upholstery; these are editable
starting sizes, not manufacturer dimensions or measurements from a source plan.

The 16 models use **1–5 material draws and 3,036–24,700 triangles each**.
Their 32 glTF/binary files add **5,800,995 bytes (5.53 MiB)**. All **516 earlier
locked files** retain their previous entries and byte hashes. Models regenerate
with deterministic geometry and hashes. Shared local licensed wood, cloth,
leather, brushed-metal and marble maps are reused; no extra external dependency,
paid service or texture download. See the realism credits and asset lock.

The complete model/texture/environment lock is **203,775,083 bytes (194.34 MiB)**.
All 344 card images together are **764,790 bytes (0.73 MiB)**.
Furniture remains static and non-colliding: the swivel chair does not animate,
and no recline/swivel/assembly/snap or structural staircase behavior is added.
The architecture, reconstruction pipeline, source schema and existing IDs remain.
Photographic quality and performance on the user's device remain acceptance tasks.

## Files and reproducible authoring

- `apps/web/src/interiors/diningLoungeCollection.ts` and its mesh/save tests;
  registry integration and expanded existing asset budgets/counts.
- `apps/web/scripts/build-dining-lounge.mjs`: scoped new-model authoring,
  measured bounds, component metadata and per-material batching. Run in `apps/web`:
  `node --experimental-strip-types scripts/build-dining-lounge.mjs`.
  Use `--measure` or `--asset=<kind>` for focused work.
- `apps/web/src/interiors/FurnitureThumbnail.tsx`, `InteriorsPanel.tsx`,
  `styles.css`, `furnitureThumbnails.test.ts`; static images/manifest in
  `apps/web/public/assets/catalogue/`, a generated source URL table
  `src/interiors/furnitureThumbnailManifest.json`, and new model packages/audit/credits in
  `apps/web/public/assets/realism/`.
- `apps/web/scripts/catalogue-thumbnails.html` / `.tsx`: **offline authoring
  entry only**, not a product build route. Serve with Vite, open
  `/scripts/catalogue-thumbnails.html`, select the image scope and Generate
  thumbnails, then Download thumbnail bundle. One renderer captures real
  placement components after models, finish effects and local HDR settle.
- Import the downloaded file with
  `node scripts/import-catalogue-thumbnails.mjs "<absolute-download-path>"`.
  Entire-catalogue bundles replace the manifest; scoped dining bundles update
  their entries while retaining earlier images. Regenerate affected images when
  geometry/materials change; regenerate all when the shared rendering recipe or
  default finish changes. The manifest coverage/hash tests catch missing/corrupt
  images. Do not regenerate a structural source plan for these decorative changes.

## Validation and evidence

Commands run in `apps/web`: `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, scoped builder measure/export/re-export, geometry audit and
`node scripts/check-interior-assets.mjs http://127.0.0.1:5175/`.
**1,167 frontend tests in 89 files pass**, including complete measured/normalized
mesh bounds, finite attributes, cost limits, open cane gaps, joined legs and
footrests, independent nested supports, trestle pegs, separate cushions,
new/older project round-trips and complete image coverage/hash/budget checks.
Lint/type checking/build pass. Final main JS is **4,172.23 kB minified /
1,380.77 kB gzip**; the existing large-chunk advisory remains. Static thumbnails
avoid per-card rendering but do not complete the separately queued code splitting.

Commands in `apps/api`: `.venv/Scripts/python.exe -m ruff check app tests`,
`.venv/Scripts/python.exe -m mypy app`, `.venv/Scripts/python.exe -u -m pytest`.
Ruff/mypy pass; **417 backend tests pass**. Existing Starlette/httpx deprecation
warning remains. Windows sandbox Vitest cache renames and a stalled sandboxed
pytest required rerunning those checks outside the sandbox.

Browser evidence is in `artifacts/interiors/dining-lounge/`: all sixteen
perspective/rear model views, contact sheets, catalogue images, placed chair
editor and actual exported/reopened synthetic candidate project. This fixture is
explicitly synthetic and says nothing about reconstruction accuracy. The added
Arden chair is saved at width **650 mm**, position **[1800, 4500] mm**, elevation
**0 mm**, rotation **90°** after verifying Undo returns rotation to 0° and Redo
returns it to 90°. All nine earlier items and all non-interior structural/project
fields match the imported fixture. The actual export reopens as ten items.
The grid plus apartment/large preview has two canvases, with none in the cards.
At 900 × 800 the catalogue client width and content width are both 810 px;
the former HUD overlap/horizontal overflow is gone. Backend boundary validation
accepts all ten actual exported items.
Temporary authoring/app tabs and the agent-owned preview are stopped after QA.

Exact next recommended development: **production performance / initial-load
code splitting**, keeping optional multi-storey Beta aside and manual acceptance
open independently.
