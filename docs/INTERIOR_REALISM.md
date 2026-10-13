# Interior realism: curated and luxury collections

## Kitchen cabinetry, worktops and sinks — 9 October 2026

Furniture → **Kitchen** adds 21 separate original fixed-material designs, keeping
all previous choices and the shared placement/editor. Recessed casework, open
storage mechanisms, joined islands, shaped tops and real hollow sink/tap
geometry include a complete sink cabinet with its own fitted counter opening.
All 474 earlier locked files are unchanged; new packages add 8.29 MiB.
See [KITCHEN_CABINETRY.md](KITCHEN_CABINETRY.md) for complete bounds, mounting,
checks, screenshots and limits. MC-105–108 remain pending. Independent sinks
require an opening beneath them; automatic cutouts, wall/appliance fitting,
animation and working plumbing are future behavior. Next: detailed dining/lounge.

## Bathroom section and collection — 9 October 2026

The existing Bathroom fixtures group now displays **Bathroom**, with 38 choices:
all earlier fixtures, the water heater and 22 separate new original designs.
Real hollow basins/baths/WC bowls, an inset-counter aperture, framed glass,
joined fittings, supported linens, woven hamper and cotton mat reuse local maps.
Measured complete-pose bounds and editable starting elevations use the shared
preview/placement/editor. All 416 earlier asset files stay byte-identical.
1041 frontend / 411 backend tests and lint/type/build/Ruff/mypy pass; actual
catalogue/vanity placement/edit/history and downloaded save/reopen were checked.
See [BATHROOM_COLLECTION.md](BATHROOM_COLLECTION.md). User appearance/mount/save,
first-person and device acceptance stays MC-91–94. Plumbing/heat/door operation,
automatic mounting and live room mirrors are not implemented. The recommended
next collection remains kitchen cabinetry, worktops and sinks.

## Kitchen appliance collection — 8 October 2026

Added 22 separate fixed-material `kitchen_*` types under Furniture → Appliances,
retaining all earlier choices and packages. Original shapes include real open
oven/dishwasher cavities, supported racks, recessed dispensing, four toaster
slots, hollow containers, fitted controls and connected hardware. The shared
preview/placement/editor and reconstruction are unchanged. Editable starting
elevations cover countertops, chimney mounting and an under-counter oven;
automatic counter snapping/cutouts and operational appliances are not added.
All 986 frontend / 411 backend tests and lint/type/build/Ruff/mypy pass. Agent
model views and actual placement/edit/history/downloaded reopening are recorded
in [KITCHEN_APPLIANCES.md](KITCHEN_APPLIANCES.md). User visual, first-person,
mounting/save and intended-device acceptance remains MC-87–90. Recommended next
collection: kitchen cabinetry, worktops and sinks.

## Sofa and bed appearance follow-up — 7 October 2026

The focused agent check inspected six reference sofas and eight source-linen
beds. Repaired the storage bed quilt and walnut bed runner to drape over the
actual source folds, and attached sleigh-bed piping to its leaning end panels.
Saved IDs and native dimensions remain unchanged. Explicit percentage shadows
also remove repeated Three.js deprecation messages. Actual furnished bed/sofa
exports reopened successfully. All 662 frontend and 287 backend tests, frontend
lint/type/build, Ruff and strict mypy pass. The temporary preview was stopped.
See [INTERIOR_VISUAL_QA.md](INTERIOR_VISUAL_QA.md) for changed files, evidence and
limits. User appearance, first-person and intended-device acceptance remains
pending in MC-15, MC-48 and MC-49. Next focused check: door appearance/alignment
and resized-opening traversal.

## Room-lighting and wall-surface follow-up

The first room-realism pass adds physically scaled PBR walls, deterministic paint
microtexture, main-menu exposure/sun controls, Editing/Presentation quality,
bounded window daylight and optional aperture-safe skirting. It preserves the
normalized structural plan and existing catalogues. See [ROOM_REALISM.md](ROOM_REALISM.md)
for changed files, the furnished synthetic fixture, live QA, 428 passing frontend
tests and remaining limitations. This is not photographic rendering or active
chandelier/fixture illumination; user visual acceptance remains in the backlog.

## What changed

All saved kind IDs remain loadable. Only the twelve rejected, recently authored
realism-collection sofas are hidden from the picker. The original fifteen sofa
options (including L shapes and recliners) are restored, and the approved Heritage
jacquard and Tufted leather salon sofas stay.
Two sourced replacements are offered: a carved linen salon sofa and a champagne
velvet sofa with authored fabric sheen/specular, AO and normal maps. Four beds
are added: a broad Japanese oak platform and rounded upholstered storage bed
with no headboards/footboards; a low open-slat walnut bed and low curved upholstered
bed (856 and 962 mm overall). Matching pillows, a woven quilt/runner and distinct
frame silhouettes separate the styles. These use source folded linen plus new
frames and trim.

The first
nine fixed-material models remain available alongside 45 further designs: **five
each in Beds, Sofas, Chairs, Tables, Storage, Appliances, Bathroom fixtures and
Miscellaneous, plus five Decor items**. A further seating/office release adds nine
models. The refinement adds six, for **69 detailed-model IDs**, including twelve
retired authored sofa IDs maintained only for saved-file compatibility. The
original procedural sofa catalogue remains selectable. The reference-sofa release
adds four new shapes and two Mayfair finish variants, bringing the total to
**75 detailed-model IDs** and **25 offered sofa designs** (15 original, four
sourced, four reference-inspired shapes and two colour variants).

### Reference-inspired sofa set

- **Serene ivory linen L sofa**: five seats, one shared corner, a single rounded
  L plinth, softer end arms, inflated loose back cushions and matching ivory pillows.
- **Mayfair tailored grey L sofa**: five seats, piped loose cushions, continuous
  L frame, slimmer rounded arms and black timber feet.
- **Mayfair tailored grey two-seater / three-seater**: one matching set, sharing
  exactly the same seat/back/arm geometry profiles, material definitions, seat
  depth and overall height. Width and number of seats differ.
- **Mayfair tailored dark beige L sofa / midnight navy L sofa**: the unchanged
  grey Mayfair L geometry in two additional fixed finishes. Dark beige/taupe uses
  coordinated lighter beige pillows (not chocolate brown); the deep navy-grey
  finish uses matching slate pillows. All three pillows use the same material.
  Both variants reference the original grey mesh buffer, avoiding duplicate
  geometry downloads. They keep the same preview angle, default dimensions,
  physical texture scale, piping, fabric sheen and black feet.

These are new fixed-finish originals inspired by the two user-supplied photographs;
they are not claimed to be manufacturer scans or exact retail replicas. Each has
indexed sculpted upholstery panels, inflated cushion faces, small corner folds,
2.2 mm welt geometry and physically repeated weave normal/roughness maps. Cloth
is non-metallic and uses a sheen response. The neutral finish does not mix random
colours between seats. Existing sofas and saved IDs are untouched.

The L previews start at a front-left angle, showing both seating runs, while the
matching pair starts slightly turned from the front. The preview and placement
still use the same bundled mesh. Default bounds are measured from these meshes,
not inferred from the reference photographs. `referenceSofas.ts` registers them;
`build-reference-sofas.mjs` is the separate offline, deterministic authoring/export
script (`--variants-only` exports just the beige/navy finishes). It updates only
these six packages and their lock entries, not prior
assets or the reconstruction pipeline.
Furniture families remain Beds, Sofas, Chairs, Tables, Storage, Appliances and
Bathroom fixtures, with the requested **Miscellaneous** family added for the
ottoman and basket. The planter appears in Decor.

This is a focused collection expansion, **not completion of the full photorealistic-apartment
brief**. It upgrades both actual mesh detail (carvings, sculpted upholstery,
joinery, woven fibres, leaves) and materials (authored UVs, colour, normal and
roughness/metallic textures). It does not relabel recoloured primitives as scanned
or photorealistic products. Styles deliberately include both modern and heritage
furniture. The new collection includes contemporary upholstered beds and sofas,
textured timber/stone tables and storage, detailed cooking appliances, refrigerator,
espresso station, bath, vanity, shower, WC, washstand and fixed-material decor.
The five-seat corner sofa has equal 3048 mm (10-foot) arms. New original designs
include seams, sculpted cushions, folded bedding, fitted handles/controls, hollow
basins, taps and individual slats rather than only different colours.

Bed revision: the first Cloud bed and the original carved oak source bed are
unchanged. The other four recent beds are replaced by Heritage tufted, Walnut
panel, Upholstered sleigh and Carved crown estate designs. They retain the CC0
folded linen geometry, UVs and texture maps from GothicBed_01 by Kirill Sannikov,
with new frame geometries. Stable kind IDs are preserved for saved projects;
previously saved dimensions remain the user's dimensions rather than being reset.
Old lattice/channel/canopy geometries are no longer offered for these four IDs.

Earlier seating/office release (sofas now retired): three five-seat L sofas (linen lounge, leather club and
low-profile modular), two two-seaters, two three-seaters, an ergonomic mesh office
chair with five-star caster base, and a white lacquer study desk with drawer
pedestal, cable grommet and brushed-metal stand. All use fixed material combinations.

## Use

1. Open Edit interiors → Furniture and select an existing family, or Miscellaneous.
2. Choose an item marked **Detailed mesh · PBR materials**. New items appear first.
3. Drag the live preview to inspect its form; choose Place this shape and place it
   in the apartment as usual. Preview and apartment share `FurnitureShape` and
   `DetailedFurnitureModel`; there is no separately approximated thumbnail model.
4. Dimensions, elevation, rotation, dragging, duplication and saving work through
   the existing furniture item schema. Authored materials are fixed.
5. **Material lighting** in the main menu enables the bundled studio HDR for
   reflections and indirect material response. Enable **Shadows** for directional
   contact shadows in the apartment. Preview shadows are enabled independently.
   The material-lighting preference is saved with scene presentation settings.

## Focused integration

- Reference-sofa files changed: `referenceSofas.ts`, `detailedAssets.ts`,
  `interiorTypes.ts` (explicit retirement list, so new originals are not hidden),
  `InteriorsPanel.tsx` (front-left L camera and model-centred framing),
  `detailedAssets.test.ts`, `build-reference-sofas.mjs`, four local glTF/bin
  packages plus two material-variant glTFs sharing the grey binary, `asset-lock.json`, `geometry-audit.json`, bundled `CREDITS.md`, this
  document and `NEXT_TASKS.md`. The source authoring script is offline only.
- `detailedAssets.ts` and `luxuryCollection.ts` are the typed manifest: stable kind, existing family, source,
  editable starting bounds, orientation and description.
- Refinement-specific changed files: `refinedSeatingBeds.ts` (six new items),
  `detailedAssets.ts` (manifest/attribution), `interiorTypes.ts` (picker availability
  separate from saved IDs), `InteriorsPanel.tsx` (curated picker),
  `detailedAssets.test.ts` (regressions), `import-interior-assets.mjs`,
  `import-refined-sofa.mjs`, `build-luxury-models.mjs`,
  `bed-linen-source.mjs`, `bed-linen-components.mjs` (whole-component extraction),
  `inspect-interior-assets.mjs`, new local model/texture/license packages,
  `asset-lock.json`, `geometry-audit.json`, bundled `CREDITS.md`, this document
  and `NEXT_TASKS.md`. No backend or reconstruction changes in this refinement.
- `assetNormalization.ts` clones the scene graph, rotates its authored forward
  direction toward -Z, centres X/Z, and moves its lowest point to Y=0. It normalizes
  to a unit bounding box; the existing mm-to-world parent scale applies actual
  dimensions. Materials and GPU geometry are shared, not recoloured or modified.
- `DetailedFurnitureModel.tsx` lazily loads a local glTF and textures. Each asset
  has its own Suspense and error boundary with a visible retry action. A failed
  model does not unmount the apartment. Preview unmounts do not dispose GPU
  resources shared with placed instances.
- `MaterialEnvironment.tsx` loads a locally bundled HDR with a separate failure
  boundary. Direct lighting remains available on failure. The scene's directional
  shadow camera is fitted to the plan span and aimed at the plan centre.
- Existing floor-plan schema, interpretation/reconciliation, backend, structural
  geometry, room dimensions, openings and physics are unchanged. Existing
  non-colliding manual-placement rules are unchanged too.

## Provenance, asset budgets and maintenance

There are 26 CC0 source meshes and a studio HDR from Poly Haven, one CC BY 4.0
Wayfair/Eric Chadwick sofa from Khronos' sample assets, plus **29 original
PlanScape-authored mesh designs** plus nine seating/office additions, released as
CC0, four further refined beds, four reference-inspired sofa shapes and two fixed
Mayfair finish variants. Eight bed designs use explicitly credited source linen
geometry. Four shared Poly Haven PBR
surfaces provide fabric/leather, wood and marble texture detail on authored models;
steel, bronze, ceramic and glass use physical material properties. Not every
material needs an image map. These are not manufacturer scans or verified retail
products. See the bundled
`apps/web/public/assets/realism/CREDITS.md` and `asset-lock.json`. No external service
or API key is needed at runtime. Assets total **115.67 MiB**, below a 120 MiB test budget
(including retired assets required to open previous saves);
only requested models and the shared environment load. Texture resolution is 1K.
The planter is the heaviest asset at 176,226 triangles; all models stay below
200,000 triangles. Repeated plants and highly detailed upholstery need a future
reduced-detail/instancing pass.

Development commands, from `apps/web`:

```powershell
node scripts/import-interior-assets.mjs
node scripts/import-refined-sofa.mjs
node scripts/build-luxury-models.mjs
node scripts/build-reference-sofas.mjs
node scripts/inspect-interior-assets.mjs
npm test -- --run src/interiors/detailedAssets.test.ts
node scripts/check-interior-assets.mjs http://127.0.0.1:4173/
```

Import is an explicit maintenance action: Poly Haven imports reuse hash-verified locked files,
downloads missing upstream files, validates upstream checksums and extends the
SHA-256 lock. The Khronos import pins an immutable Git commit, downloads dependencies
and the license, selects the fixed champagne variant and removes the demo light.
Its attribution is visible in the catalogue and bundled credits. `build-luxury-models.mjs`
authors/exports meshes offline (`--refined-only` rebuilds the four latest beds;
`--beds-only` rebuilds all eight source-linen derivatives); it is not part
of the floor-plan or runtime geometry pipeline. Review any resulting
asset changes before shipping. Do not run it automatically at app startup/build.
The CPU inspector records actual bounds/materials/triangle counts. Its optional
`--snapshots` emits a **geometry-only** SVG contact sheet into `.tmp/asset-review`;
this is for orientation checking, not a WebGL/PBR quality screenshot.

Adding an asset requires a reviewed CC0/licensed local package, a stable manifest
entry, measured model bounds and an orientation check; no reconstruction change
is needed. Keep material textures intact and add dependencies to the asset lock.

## Verification and limitations

Automated checks cover all real glTF mesh loads, shared file dependencies/hashes,
PBR map/material presence, category counts, default proportions, per-model geometry budget, floor anchoring, mm dimensions, source/cache
immutability, separate instance transforms, old/new saved projects and lighting
settings. Model source thumbnails and a CPU geometry sheet were visually checked.
No browser automation or in-app screenshot validation was performed in this pass.

Bedding correction: the previous per-triangle UV mask dropped 42 faces, and the
new bed's 510 mm-high mattress support intersected the duvet surface. The source
extractor now selects five complete connected components (2419 triangles: duvet,
two pillows, two mattress ends), retaining all UVs/normals. Supports are lowered
below the duvet, matching pillows are reshaped symmetrically, and a grid of
downward rays verifies no support surface appears through the cover. This repair
also applies to the four earlier source-linen beds. Revised model URLs use a
`bedding2` query revision to invalidate the old in-memory glTF cache.
The four new bed silhouettes and material coverage were inspected with a local
software mesh/texture render. It is not a WebGL/PBR lighting acceptance screenshot.

Latest sofa/bed verification (1 October 2026): `npm run typecheck`, `npm run lint`,
`npm test` (51 files, 353 tests), and `npm run build` passed. Backend
`.venv\Scripts\python.exe -m pytest` passed 199 tests. The local production-preview
smoke check fetched all 252 locked model/texture/HDR/license files and verified their
SHA-256 hashes (115.67 MiB). Tests also check source linen credit,
preserved/retired saved kinds, approved-sofa availability, fixed champagne variant,
license bundling, headboard groups/heights, complete source face counts,
duvet/support separation, original-sofa availability, white desk material and proportions.
The reference-sofa regressions verify closed cushion surfaces without open seams,
five real seating meshes per L, a single
connected base with an open fourth quadrant, identical arm/seat/back mesh profiles
and materials in the matching pair, fixed dielectrics with fabric sheen/maps,
measured bounds and a per-model 85,000-triangle budget. Tests check unchanged
mesh/accessor/buffer layout in both finish variants and a shared pillow material.
A local software mesh
render was reviewed for shape/colour/coverage; actual WebGL material and lighting
acceptance remains manual. No backend or reconstruction code changed for this release.
The frontend build still warns about its large JS
chunk; backend tests retain a Starlette/httpx deprecation warning. Neither warning
is a claimed visual-quality acceptance test.

This renderer is still real-time rasterized Three.js. The HDR is environment
lighting, **not occlusion-aware global illumination through the apartment's
windows**. Shadows still need the existing toggle. There is no baked/path-traced
GI, reflection probe per room, automatic clearance-aware layout, LOD system, or
photographic-quality guarantee. Arbitrary dimension editing can stretch authored
geometry/textures; starting dimensions preserve the source model's proportions.
Existing wall/floor/ceiling finishes and procedural appliances are not replaced;
the detailed appliance designs are additional choices. GPU/browser visual acceptance, load-failure/retry interaction,
and repeated-preview stress testing remain manual QA items.

## Next recommended phase

Review this collection inside one furnished room (overview and first person),
approve the visual direction, then add physically scaled PBR wall/floor finishes.
After that: room-aware daylight,
occlusion/reflection quality, and measured GPU/LOD performance work. Keep the
structural-review cross-check separate and pending; realism does not validate it.
# Premium dining and bedside table additions

Five original meshes are listed under Furniture → Tables with fixed finishes:
Grigio grey marble dining (2200 × 1050 × 760 mm), Crema cream marble dining
(2400 × 1100 × 760 mm), Atelier clear glass dining (2200 × 1000 × 760 mm),
Nocturne walnut bedside drawers (580 × 457 × 580 mm, including pulls), and
Grigio stone bedside pedestal (520 × 520 × 550 mm).

Both marble dining tops are rectangular with lightly softened corners, continuous
veining, bevelled edges and four corner legs. Grey legs retain carved fluting;
cream legs use tapered walnut and bronze soles. The bedside drawers have separate fronts, recessed gaps,
reeds and handles. Clear glass uses transmission, thickness and IOR, with metal
fittings and isolation pads. Preview and placement load the same glTF assets.
These are authored designs, not scanned retail products. They use existing
licensed CC0 surfaces; attribution and generated-file hashes are in the asset
credits/lock. Mesh parts and texture maps are reused to stay within the existing
120 MiB full-library download budget. Assets load on demand.

Regenerate from `apps/web` with `node scripts/build-premium-tables.mjs`. The
offline script requires Sharp (or `--sharp-module=<absolute path to Sharp's entry
module>` for a bundled authoring runtime); the running app does not require it.
Frontend validation: 382 tests across 53 files passed, type checking and lint
passed, and production build passed with the existing bundle-size warning.
Live catalogue checks cover the actual marble, glass and bedside models. User
visual acceptance remains in `NEXT_TASKS.md`.

The initial Espresso leather lounge recliner has been replaced by the cinema
revision below. Table saved IDs and dimensions remain compatible; a revised
model URL refreshes cached oval table meshes.

### Cinema recliner replacement — 5 October 2026

The user rejected the prior single recliner and reported detached border piping.
**Premiere cinema recliner** now offers graphite grained leather, a padded
headrest, shoulder/lumbar cushions, broad upholstered arms with two recessed cup
holders, an extended calf rest, exposed linkage and flush side controls. The
sourced lounge chair beside it and all other sofa/chair options are preserved.
It is an original decorative design in a fixed cinema lounge pose; there is no
animated reclining or interactive cup/USB control.

The mesh and its 1.45 mm tonal welts use the same rounded upholstery surface;
seam centres are slightly embedded instead of following a loose outer rectangle.
Cup holders have actual openings in the arm deck and recessed bottoms, rather
than painted circles. Existing local CC0 leather maps repeat at 160 mm with
restrained normal/roughness response. Preview and placement keep the shared
detailed-model adapter and fixed materials.

The saved `premium_espresso_recliner` kind/asset ID and 1010 × 1420 × 1080 mm
defaults are retained. Older placed recliners automatically show the replacement
while keeping IDs, position, elevation, rotation and custom dimensions. These are
authored bounding dimensions, not a measured retail product. The model URL uses
`?v=cinema2`, with a separately named buffer to avoid stale geometry in browsers.
The previous binary is retained for already cached older model documents.

Run `node scripts/build-premium-recliner.mjs` from `apps/web` to regenerate this
asset, then `node scripts/inspect-interior-assets.mjs` to refresh its audit.
Shared mirrored geometry and indexed arm decks keep the current buffer at about
1.38 MiB and 66,120 rendered triangles, within the existing collection download
budget. `asset-lock.json` records updated local hashes and original CC0 provenance.
Four regressions check old-save placement, physical bounds, ray-tested seam
contact, actual cup recess depth and closed upholstery/80,000-triangle budget.
Actual catalogue and separate front/side/back mesh views were inspected using
the user's running local server; no server was started or project placement
changed. Evidence is in `artifacts/interiors/recliner-qa/`. New-design user
appearance approval and production-device performance remain pending.

## Detailed ceiling release

The existing three-blade, four-blade, five-blade and fandelier IDs now render
original detailed assemblies: pitched/swept or rounded paddle blades, cast root
brackets with screw slots, vented lathed motor housings, machined seams, ceiling
canopies and continuous downrods. Walnut uses the existing licensed Poly Haven
wood color/normal/ARM maps; graphite and satin bronze use physical materials.
The fandelier encloses a compact five-blade rotor in a bronze drum with 44
faceted refractive glass prisms and an opal diffuser. These are stationary models.

Four additional false ceilings are listed before the retained legacy choices:
Atelier layered cove, Heritage moulded coffers, Walnut acoustic island, and
Ellipse sculpted ceiling. They have softened moulding edges, stepped reveals,
recessed lenses, actual individual wood slats or a continuous elliptical annulus.
Mineral plaster micro-relief is deterministic; warm diffusers are emissive.
No new asset files/downloads are required; maps and HDR lighting are reused.

`premiumCeilingGeometry.ts` builds the same physical model for catalogue and
placement. Its mounting plane is y=0; placement anchors this plane to the room's
displayed ceiling height rather than translating a fixed fan through the ceiling.
Changing drop extends the downrod or adjusts ceiling relief. Minimum physical
depth is 240 mm for fans and 90 mm for new false ceilings, explicitly noted in
the UI. Existing saved feature IDs remain valid. Legacy ceilings/chandeliers
retain their previous origin convention; reconstruction and schema are unchanged.

These are detailed authored real-time models, not scans or photographic renders.
Light lenses do not create room-aware illumination/GI. Room-sized ceiling relief
uses the current rectangular room bounds; irregular polygons remain deferred.
Automatic clearance checking between fans and false ceilings is not implemented.
Frontend tests cover finite normals/positions, bounds, blade attachment/count,
radial spacing, physical drop, distinct constructions, visible lenses, PBR maps,
shared-cache resource ownership and save-state round trips. Catalogue previews
were visually checked in the local app; first-person furnished-room acceptance
remains in `NEXT_TASKS.md`. The production build retains the existing large-chunk
warning. Backend files were not changed.

Release files: `apps/web/src/interiors/premiumCeilingGeometry.ts`,
`PremiumCeilingModel.tsx`, `premiumCeilingGeometry.test.ts`, `CeilingLayer.tsx`,
`ceilingTypes.ts`, `InteriorsPanel.tsx`, `decorativeLayers.test.ts` (the latter
six also under `apps/web/src/interiors`), plus this document and `NEXT_TASKS.md`.
Final checks from `apps/web`: `npm run typecheck`, `npm run lint`, `npm test`
(403 tests / 54 files) and `npm run build` all passed. `git diff --check` passed.
No backend tests were needed for this frontend-only decorative change.

## Four additional premium chandeliers and ceiling units

Follow-up, 5 October 2026: `CEILING_FAN_QA.md` records the focused furnished-room
fan check and repairs to elevated-room mounting, downrod connections, blade
screws and fandelier retaining joins. The four IDs/designs remain; user approval,
normal-browser traversal and performance/clearance acceptance remain pending.

- Beaumont tiered crystal: three graduated bronze crowns, 108 six-facet crystal
  prisms, pointed finials, individual hangers, internal lamp sockets and crown spokes.
- Veneto fluted glass: eight continuously curved blown-glass arms, hollow fluted
  bell shades, candle lamps, central glass stem, collars and faceted teardrops.
- Atelier alabaster: six hollow carved lanterns with deterministic cloudy veining,
  metal collars/finials and a two-cable satin-bronze dining rail.
- Camellia glass blossom: twenty bent solid glass petals in two offset layers,
  bronze support ribs, a cast central hub and eight warm lamps.

All four use fixed physical finishes, refraction/thickness/IOR for glass and
shared catalogue/placed geometry. They are authored designs, not retail scans.
Changing drop moves the complete manufactured body and extends suspension;
it does not stretch shades/crystals/petals. The mounting plane stays at the
room ceiling. Minimum physical drop is 550 mm, stated in the UI. These choices
are additive; all four previous chandeliers remain valid in saved projects.

Ceiling controls now offer mm and feet/inches using the established dimension
formatter/parser. The live UI accepted `2'6"`, displayed `2′6″`, and converted to
762 mm without changing stored physical dimensions. Invalid/negative input
reverts to the last valid value. Unit changes do not round the canonical value.

Ceiling cards preserve renderer slots across family switches; rebuilding eight
old plus eight new canvases briefly exceeded Chromium's context budget and
blanked the main apartment. The shared slots and updated preview camera were
checked by repeating false-ceiling → chandelier navigation on a clean load.
The apartment remained visible, and all four new previews rendered distinctly.

Changed files for this addition: `ceilingTypes.ts`, `premiumCeilingGeometry.ts`,
`premiumCeilingGeometry.test.ts`, `decorativeLayers.test.ts`, `InteriorsPanel.tsx`
(under `apps/web/src/interiors`), `apps/web/src/styles.css`, `docs/NEXT_TASKS.md`
and this document. Frontend typecheck/lint/tests/build passed (412 tests in
54 files); the existing large-bundle warning remains. No backend or structural
pipeline changes. Next: approve the placed designs in furnished overview and
first-person rooms, including clearance and save/reopen behavior, before further
lighting realism work. Lamps remain emissive visual elements, not room-aware GI.

## Free fixture placement and direct object editing

Follow-up, 5 October 2026: `CEILING_FIXTURE_PLACEMENT.md` documents direct existing
object selection/drag without starting placement and multiple individually
positioned fans/chandeliers in the Ceiling tab. The overhead map shows furniture
footprints and supports position, rotation, drop, duplicate/delete and advisory
clearances; first-person camera/player remain mounted. Legacy centred saves and
room-fitted false ceilings are preserved. Candidate/Golden imports, refresh
recovery, released-cursor editing and stationary camera return were checked;
actual new downloaded export/reopen and normal-browser traversal remain pending.
All 489 frontend and 199 backend tests, type/lint/build checks pass. No structural
schema/reconstruction change, new fixture geometry or room-aware illumination.

## Bounded ceiling-fixture illumination

Follow-up, 5 October 2026: all retained/new chandeliers and the Executive graphite
fan / Crystal drum fandelier now provide actual direct illumination. Ceiling
offers saved on/off, brightness and colour-temperature controls for each placed
lamp. Editing caps active fixture lights at two and Presentation at four, with
room/view priorities and shadow occlusion. Existing saves default to inactive
fixture illumination; false-ceiling lenses remain visual. No structural/schema
or reconstruction changes. 506 frontend and 199 backend tests and type/lint/build
checks pass. See `FIXTURE_LIGHTING.md`; user manual approval and device performance
remain pending. Next implementation is scoped interior undo/redo.

## Residential furniture expansion — 8 October 2026

Added 26 detailed fixed-finish types across the existing eight furniture families, with six beds and eight storage pieces receiving priority. Separate offline authoring, measured mesh bounds, retained complete source linen, 2K timber reuse, actual open cane/storage/drums, connected fittings and per-material batching preserve the existing preview/placement/save pipeline. See `RESIDENTIAL_FURNITURE.md` for the catalogue, licensing, resource measures and validation. MC-70–74 remain pending. Ultra-realistic appearance is the user's target and requires visual acceptance; mechanisms are static and reflections use the existing environment. Next recommended development: catalogue/preview loading and code splitting.

## Additional Atelier types — 8 October 2026

The user continued the furniture priority and explicitly requested retaining the previous models. Eight new IDs add three curved upholstered/leather beds and five crafted storage designs. No previous package was regenerated or deleted: 324 existing locked files retain their hashes. New geometry includes sampled fitted seams/throws, scalloped crowns, bowed drawers, continuous reeding, glass shelving/hardware and stone gallery shelves supported within their bays. Continuous Marble021 veining reuses the existing table surfaces. New packages total 9.68 MiB; the complete locked library is now 144.64 MiB, with per-model 4–7 draws and <80k triangles. See `ATELIER_FURNITURE.md` for files, verification and limits. MC-75–78 remain pending. The recommended furniture continuation is new detailed dining/lounge chairs and matching tables; production code splitting stays in the backlog.

## Additional crafted storage — 8 October 2026

After approving the preceding shown Atelier appearance, the user requested other storage designs. Eight separate new Storage IDs add a leather lift-top bench, outward-opening drinks cabinet, drop-front secretary, apothecary drawer chest, sage pantry, woven-cane shoe armoire, steamer trunk and four-sided swivel book tower. True open storage, fitted hardware, hollow vessels, open cane strands and connected shelf/divider construction reuse the existing local PBR maps. All 340 preceding locked files are unchanged; sixteen new files add 6.92 MiB, with full library 151.56 MiB and 3–8 draws/<80k triangles per model. 906 frontend/411 backend tests, lint/type/build/Ruff/mypy and served hash checks pass. Agent product placement, edited dimensions/position/rotation/history and actual downloaded reopening pass; all eight front/rear renders were inspected. See `CRAFTED_STORAGE.md`. MC-79–82 and broader earlier manual checks stay pending; the shown Atelier approval is recorded separately. Furniture poses remain static and room reflections/device appearance still need human acceptance. Next recommended furniture phase is detailed dining/lounge chairs with matching tables.

## Additional storage collection II — 8 October 2026

The user requested another batch. Eight separate `storage2_*` types add a ladder library, circular display tower, cream curved corner cabinet, mirror jewellery armoire, tilted laundry sorter, wine credenza, cube divider and oval fluted bedside. Complete pose bounds, connected supports/hardware, curved glazing, interlaced basket sides, open cubbies and coordinated local PBR materials use the existing adapter and retain all previous kinds. All 356 earlier locked files are byte-identical; sixteen new files add 7.27 MiB, bringing the full library to 158.83 MiB. 4–8 material draws and <80k triangles per model. 932 frontend/411 backend tests, lint/type/build/Ruff/mypy and served hash checks pass. Actual library catalogue placement/edit/elevation/history and mixed old/new downloaded save/reopen pass. See `STORAGE_COLLECTION_II.md`; MC-83–86 remain open and no further user acceptance is inferred. Furniture poses remain static, the ladder is not climbable, mirrors/glass use existing environment rendering, and device checks/code splitting remain separate. Next recommended furniture phase: detailed dining/lounge chairs and matching tables.
