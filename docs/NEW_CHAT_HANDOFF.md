# PlanScape — new-chat handoff

Updated: 6 October 2026. This summarizes recent work from the conversation and repository notes; it is not a claim that every feature has received final visual acceptance or that every change was made within an audited seven-day period.

## 1. Start here

Workspace: `C:\Projects\planscape-ai`. Windows / PowerShell. Current branch at handoff: `main`.

The working tree was clean at the start of the 5 October direct-editing/free-fixture task. That task now adds modified and untracked frontend files, documentation and disposable QA evidence. Earlier upgrades were already committed locally; do not assume any commit was pushed to GitHub. Preserve the working tree. Never reset, clean, overwrite or discard unrelated changes. Inspect `git status --short` before editing. Do not commit/push without a new user request.

Read `AGENTS.md` and the relevant feature notes before changing code. Before architectural changes also read `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `FLOOR_PLAN_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, and `TESTING_STRATEGY.md`.

Most current feature work is under `apps/web`; the ingestion/reconstruction API is under `apps/api`. The frontend uses React, TypeScript, Three.js / React Three Fiber / Drei and Rapier. The backend uses FastAPI / Pydantic with Python 3.12. There is no root npm package: run npm commands in `apps/web`.

## 2. Non-negotiable architecture and product intent

- The user wants to eventually use PlanScape for freelance client work / a public website, with substantially more realistic interiors. That quality level is a target, not a completed or guaranteed result.
- **Do not rewrite the existing architecture or floor-plan reconstruction pipeline for interior upgrades.** Keep interpretation, validation, canonical geometry, rendering and decorative layers separate.
- Validated normalized `FloorPlan` data is the architectural source of truth. AI observations do not directly become authoritative Three.js geometry.
- Millimetres are canonical. `1000 mm = 1 renderer world unit = 1 metre`.
- Never fabricate blueprint measurements, erase uncertainty, or call a reviewed/estimated value an exact source measurement. Geometry must remain deterministic.
- Source architectural correctness takes priority over appearance. Decorative assets and render settings do not validate reconstruction.
- Sample and Golden are protected baseline fixtures. Candidate promotion creates a separate reviewed plan. Furnishing Golden adds a separate overlay, not edits to its canonical fixture.
- Existing saved IDs and project-file compatibility matter. Retired picker options may still need assets/types so old saves load.
- No silently introduced paid services, credentials, auth/database rewrite or runtime external asset dependency. Keep asset licenses and hashes.
- The user explicitly deferred non-rectangular room authoring. Do not start polygon support now.

## 3. User preferences to preserve

- Upgrade **geometry/shape AND materials/textures/lighting**. Recoloured cuboids and repetitive thumbnails are not sufficient. Prefer manufactured-looking luxury furniture with joinery, cushions, seams, controls and physical surface response.
- Preserve the familiar top-level studio tabs: **Furniture, Wall finishes, Flooring, Doors, Decor, Ceiling**. Close belongs at the far right; the row must not clip Decor/Ceiling or duplicate the studio Close button.
- Furniture families stay **Sofas, Beds, Chairs, Tables, Storage, Appliances, Bathroom fixtures, Miscellaneous**. Add new realistic options inside these families, not a replacement architecture or deeply nested style/colour catalogue.
- Existing customizable choices can keep finish selection. Detailed realistic models have coordinated **fixed materials**, not the generic colour chooser.
- Previews must show the **same model and materials as placement**, generally from the front with a slight turn. L sofas need an angle exposing both seating runs. Preview interaction should not unexpectedly initiate placement; placement is a deliberate button action.
- Colours should be balanced/coordinated: matching pillows, no randomly alternating seats. For two-tone procedural upholstery, a uniform headrest/back tone and a uniform seat/base tone is preferred.
- Do not remove all sofas when replacing only rejected recent additions. Preserve the original catalogue and approved **Heritage jacquard sofa** / **Tufted leather salon sofa**.
- Keep the first liked Cloud bed and original source carved-oak bed. Headboard-free and low-headboard beds should be genuinely different and have complete, non-intersecting bedding.
- Dark beige means taupe/darker beige, not chocolate brown. The Mayfair navy variant should read as deep navy-grey with coordinated pillows.
- The earlier procedural L sectional was requested as equal 10 ft × 10 ft runs, five seats total (two each side plus one shared corner), with connected construction. New reference-inspired asset bounds come from their actual meshes, not inferred photograph dimensions.
- Dimensions are editable bounding width/depth/height, not a claim that the visible object is a cube. Elevation means bottom height above the floor and must work with dragging and saving.
- MM and feet/inches entry should be supported consistently. TV screen size is a separate diagonal-inches control, default 65 inches, only for TV types.
- Doors open by default. Global wall/ceiling height belongs in the main menu, is adjustable, and must not be limited to a hard-coded 12-foot preset.
- Keep the task list in `docs/NEXT_TASKS.md` updated, show it after completed implementation tasks, and keep **Doors** and **Ceiling fans** as separate pending items.
- Maintain `docs/MANUAL_CHECKS.md` for every new user-facing change. Add dated, concrete steps with stable MC IDs. Only strike off a manual check after the user explicitly says it passed and record the confirmation date; agent checks/test passes do not count. This preference is also recorded in `AGENTS.md`.
- Treat editing as a public-product workflow: place/drag ceiling fixtures in the main scene and whole-plan map with automatic room assignment; keep placement/edit buttons at the top and **Back to editing interiors** visible beside Choose a design. Never require placing another object just to edit existing furnishings.
- The user prefers to run the local frontend/backend servers themselves. Do not automatically restart servers or open a persistent Codex browser tab. A temporary background visual check may reuse their already running preview. On 6 October the user explicitly allowed agent browser cross-checks for the shortcut task; its temporary preview was stopped afterward. This is not a request to leave servers running.

## 4. Existing structural and editing foundation

These workflows existed before the latest realism passes. Preserve them rather than reimplementing them:

- Upload/evidence inspection, deterministic reconstruction proposals, human room-placement calibration/review, guarded validation and separate candidate promotion.
- Room placement/size input in mm or feet/inches; measured structural walls and wall-relative doors, openings, windows and vents.
- Explicit balcony/exterior-edge review, curbs/railings and corresponding safety colliders. The user wanted railing authoring available through the blueprint opening workflow rather than a hard-to-identify exterior-wall dropdown. Verify the current review UI before revisiting it; do not infer exposed edges merely from a Balcony room label.
- Versioned `.planscape.json` save/open through the main menu, including a separate interior layer and upload-review workspace. Returning to Upload Plan must not reset reviewed edits after reopening a saved project.
- Overview orbit controls, spatial first-person start-point selection, WASD/sprint/mouse-look and Esc releasing the cursor for editing. Player height is about 5 ft 10 in, with a separate realistic eye height.
- Furniture placement, selection, dragging, duplication, deletion, editable bounds, elevation, plan position and quarter-turn rotation. Furniture is not given a player collider in this MVP; overlapping objects are allowed (useful for decor on tables).
- Wall finishes: visible-face bucket fill, rectangular selected regions, movable vertical/horizontal dividers and hover guides. Paint is wall-relative and clipped to structural openings. Prior wrong-wall and obscuring-catalogue issues motivated the compact paint/view modes; broader QA remains necessary.
- TV-specific diagonal presets and dimensional updates; premium storage, bathroom fixtures, appliances and decor options. Current code/catalogue is the authority for exact IDs and offered counts.

The protected Golden fixture is the Vue 3735 apartment: 27 spaces, 54 canonical walls, 25 doors, 8 windows, 5 vents and 38 structural openings. Its measurements have explicit exact/derived/estimated provenance. Do not reinterpret these counts as fully exact blueprint geometry.

## 5. Recent work delivered

Latest implementation (6 October, after interior shortcuts): **drawing-based opening review**. The user prefers proposals directly on the plan and finds the technical building page confusing. Review now appears before expandable extraction/technical tables. A responsive drawing/control workspace shows selectable numbered opening symbol markers (only when validated source regions exist on the selected page), code/type/room names, linked two-edge measured placement, editable position/width/height, redraw with stable IDs, removal and explicit same-type height reuse. Missing vertical measurements stay blank; symbol bounds are never measured aperture widths. Manual JSON without regions has a list but no invented marker. PNG/JPEG uploads can be reused; PDFs still need a supplied rendered page. Image reattachment now preserves reviewed measurements; image/calibration/page selection remain session-only.

The review overlay adds optional `sourceOpeningCandidateId` and sliding-door support. Validated one-to-one replacements can resolve required opening candidates without altering evidence/proposal or duplicating canonical apertures. Invalid/rejected/duplicate links, mismatched known types, wall overflow/height and horizontal overlap block final promotion. The preview endpoint adds `wallsOnly` (default false) for an ephemeral wall guide before openings are resolved; normal promotion does not accept that flag and all final gates remain. This is additive review work, not a reconstruction rewrite or new automated detector/schedule reader.

549 frontend tests / 66 files, 209 backend tests, frontend type/lint/build, Ruff and mypy pass. The user explicitly authorized a temporary preview after an initial automatic approval rejection citing the older stop-server preference. Codex checked synthetic-plan import, calibration, room placement, wall preparation, door/window measurement, invalid width, redraw/remove/replacement, actual 3D preview and promotion, downloaded project reopening, reattachment/recalibration and 600 px stacked controls. Repaired a saved-review crash caused by room-width overrides being restored as opening values, and opaque room overlays. Both temporary servers (5175/8001) were stopped and their ports verified closed; the QA tab was closed. Evidence is under `artifacts/reconstruction/drawing-review-qa/`. User acceptance remains MC-17 through MC-22; these checks are not struck off by agent QA. See `BLUEPRINT_OPENING_REVIEW.md`.

Latest implementation (6 October, following the drawing review): **focused reconstruction accuracy diagnostics**. Added explicit source-image registration by reviewed room or drawing-corner origin, an optional second printed-length screen, clipped-room warnings and source-ID-based opening coverage counts. Registration changes only the drawing overlay and remains session-local; saved model coordinates and source measurements stay unchanged. Corrected reviewed room topology and one-to-one measured opening links clear only the stale diagnostics they prove repaired, while unknown units, unresolved required openings, new overlaps and unsupported constraints remain blocking. Six synthetic backend cases and labelled frontend fixtures cover deterministic proposal/review parity; 570 frontend tests / 68 files and 224 backend tests pass with lint/type/build, Ruff and mypy. Browser QA used a mock API and synthetic room-origin plan; ports 5175/8001 were stopped and the temporary tab closed. This is not a real-plan accuracy score. User acceptance is MC-23 through MC-27. See `RECONSTRUCTION_ACCURACY_QA.md`.

Latest implementation (6 October): furniture/ceiling undo/redo and clearer selection feedback are complete. Delete removes the selected item; Ctrl+Z, Ctrl+Y/Ctrl+Shift+Z and internal Ctrl+C/V are supported with matching visible controls. One scene/map drag or fixture-light slider gesture creates one undo step. Copy preserves custom bounds, TV metadata, elevation, rotation, drop and lighting, generates fresh IDs and remains usable after deleting the source. Native text/measurement inputs and captured-cursor walkthrough controls retain their keys. Session history is capped at 50 changes, survives studio/mode changes, and resets on refresh, plan switch or project import/promotion. Current-document saves keep the existing format. See `INTERIOR_EDITING_SHORTCUTS.md`.

All 538 frontend tests / 65 files, 199 backend tests, lint/type/build and Ruff/mypy pass. A user-authorized temporary Codex preview checked selection, Delete/undo/redo, copy/paste buttons, one-step furniture/map/light drags, measurement typing, released-cursor first-person redo and 600px catalogue controls. Test edits were undone and the preview server stopped; API was not started. Actual Ctrl+C/V are intercepted by browser automation and remain manual; downloaded import/refresh acceptance and final user approval remain pending. Evidence is under `artifacts/interiors/shortcut-qa/`. Existing uncommitted work is preserved; no commit/push or reconstruction rewrite.

The user requested a separate ongoing manual checklist: `MANUAL_CHECKS.md` now contains MC-01 through MC-27 for the current and earlier pending acceptance. Only the user can confirm these checks complete. The next recommended implementation is representative real-plan reconstruction fixtures and evaluation, not another registration implementation.

### A. Detailed interior assets and collection curation

See `docs/INTERIOR_REALISM.md` for provenance, maintenance scripts and historical releases.

- Added locally bundled glTF models, PBR textures and HDR material lighting, using licensed/CC0 sources plus deterministic offline-authored assets. Runtime loads are lazy, isolated with Suspense/error boundaries, and do not require a paid service.
- Added the Miscellaneous family and expanded all existing furniture families plus Decor. Some later authored sofas were rejected: **only twelve rejected recent sofa IDs are hidden from the picker**, while original sofas and approved/sourced choices remain. Saved IDs still load.
- Shared preview/placement uses `FurnitureShape`, `DetailedFurnitureModel.tsx`, asset manifests and `assetNormalization.ts`. Instance transforms are separate; cached GPU resources must not be disposed when a preview unmounts.
- Repaired bedding defects caused by per-triangle masking and support/duvet intersections. Source linen is now extracted as five complete connected components, retaining UVs/normals; supports sit below bedding. All eight source-linen bed designs receive the fix. Revised asset URLs avoid old in-memory models.
- Four differentiated refined beds: headboard-free Japanese oak platform, headboard-free upholstered storage, low open-slat walnut and low curved upholstered bed.
- Reference-inspired five-seat **Serene ivory linen L sofa** and **Mayfair tailored grey L sofa**, plus a matching Mayfair grey two-seater/three-seater pair.
- Added fixed dark beige/taupe and midnight navy-grey variants of the Mayfair L, sharing its mesh buffer and using matching pillow materials. Original grey stays.
- White study desk / mesh office chair remain. Their earlier companion authored sofas are not all still offered—use the retirement list rather than restoring rejected shapes accidentally.
- Added grey marble, cream marble/walnut and clear glass dining tables plus two distinct bedside tables: walnut drawers and sculpted grey stone pedestal.
- Revised Grigio and Crema marble dining tables to **rectangular tops with four corner legs**, preserving saved IDs. The initial Espresso single recliner was replaced on 5 October by **Premiere cinema recliner**, with graphite upholstery, headrest/lumbar support, broad arms, open cup recesses and an extended calf rest. Existing `premium_espresso_recliner` kind/asset IDs and default dimensions stay compatible. Welts follow the actual rounded upholstery; the neighbouring sourced lounge chair is preserved. Fixed pose, not animated reclining; see `INTERIOR_REALISM.md` and `artifacts/interiors/recliner-qa/`.
- Keep asset credits/locks under `apps/web/public/assets/realism/`. Old documentation counts may predate table/recliner releases; manifests/tests are the current authority. Do not rerun import/build scripts casually: they can rewrite asset packages.

### B. Flooring Studio redesign

See `docs/FLOORING_STUDIO.md`.

- Dedicated Flooring tab, separate from walls/doors; 25 curated finishes across wood, marble/stone, porcelain, terrazzo/concrete and original/plain options.
- Locally bundled ambientCG CC0 colour/normal/roughness maps, physically scaled sampling, draft/apply workflow, target room and actual-footprint preview.
- MM/feet-and-inches repeating-unit sizes; tile/plank width and length, grout/seam width and colour, layouts, matte/satin/polished finish, 90-degree rotation. Grid, offset, staggered boards, herringbone and chevron are deterministic, not per-tile meshes.
- Compact apartment view with room focus and a way back to the catalogue without losing the draft.
- Validated optional flooring config in the existing project envelope. Legacy IDs remain readable; Original floor clears an override.
- `projectAutosave.ts` adds IndexedDB refresh recovery for a complete working project. This is **one origin/browser-local recovery slot**, not cloud storage or a multi-project database. Multiple tabs are last-writer-wins. Unapplied drafts are not saved. Keep exported JSON backups.
- Fixed labels intercepting menu clicks; studio navigation/header spacing was adjusted, and the redundant left Close button removed.

### C. Detailed ceilings, fans and chandeliers

See the ceiling sections of `docs/INTERIOR_REALISM.md` and `premiumCeilingGeometry.ts`.

- Existing three-blade, four-blade, five-blade and fandelier types now have proper radial blade arrangements, shaped blades, root brackets/screws, vented motor housing, canopy/downrod and physical materials. Fandelier uses a glass/bronze drum.
- Four added false ceilings: Atelier layered cove, Heritage moulded coffers, Walnut acoustic island, Ellipse sculpted ceiling. They have real moulding/slat/relief geometry, not identical flat cards.
- Four added chandeliers: Beaumont tiered crystal, Veneto fluted glass, Atelier alabaster rail, Camellia glass blossom. Previous choices remain valid.
- Preview and placement share models; room ceiling is the mounting plane. Drop adjusts suspension/relief rather than stretching manufactured shades, crystals or fan blades.
- Feature-drop entry now supports **mm and feet/inches** (live checked 2 ft 6 in = 762 mm), with minimum physical depths explained in the UI.
- Reused preview renderer slots across category switches to avoid exhausting Chromium WebGL contexts and blanking the apartment.
- Fans are stationary. Automatic fan/ceiling clearance remains advisory. Bounded illumination for chandeliers and light-equipped fans is implemented; false-ceiling lenses remain visual and GI is not implemented.

### D. First room-realism / lighting pass

See `docs/ROOM_REALISM.md`.

- PBR wall surfaces share existing licensed physical-scale maps; deterministic paint microtexture; wall-local UV continuation around openings and correct outward normals.
- Main-menu **Room lighting & detail**: exposure, artistic sun direction/height, Editing/Presentation quality, bounded window daylight and optional 120 mm skirting. Settings survive save/reopen/refresh.
- Presentation enables shadows and up to two window-anchored daylight approximations; room focus narrows shadow bounds. Sun/daylight are artistic approximations, not geographic/energy simulation or GI.
- Skirting follows room-facing authoritative wall solids and avoids apertures/low curbs. Decorative trim does not alter collision geometry.
- Added render-stat readout and a furnished synthetic QA fixture, `apps/web/src/fixtures/room-realism-qa.planscape.json`; it is a synthetic 6 × 6 m room, not blueprint evidence.
- Real-time Three.js rasterization still lacks baked/path-traced GI, per-room reflections, robust LOD and photographic-quality guarantees. Full-apartment/laptop GPU tests remain pending.

### E. Wall/ceiling gap repair — user confirmed fixed

See `docs/SURFACE_SEAMS.md`.

- The supplied Golden save had a 30 mm Drawing/Foyer wall-end/ceiling mismatch. Height was not the cause.
- Added `geometry/surfaceSeams.ts`: deterministic seals for perpendicular axis-aligned junctions within **40 mm**, aperture guards, shared renderer/collider solid output, continuous-edge rectangular ceiling/false-ceiling fitting with **2 mm overlap**, and endpoint finish continuation.
- Canonical room polygons, wall coordinates, measurements, apertures and project bytes are unchanged. Floor coverage audits exclude vertical seals; this must not hide missing floor slabs or invent source evidence.
- Larger/diagonal gaps, irregular ceiling footprints and partially supported edges still require explicit review.
- The user explicitly confirmed the reported small gaps are fixed on 4 October. Broader structural/balcony acceptance is separate.

### F. Most recent: Door Studio correctness and preview pass

See `docs/DOOR_STUDIO.md`.

- Replaced the old crowded row of door dropdowns with a target-door selector, MM/feet display, **shared live 3D preview** and compact **View doors in 3D / Return to door designs** workflow.
- Four retained finish IDs: walnut panel, oak slat, charcoal modern, ivory lacquer; added bilateral decorative details, handles/hinges and a three-piece jamb inside each hinged aperture, without a floor-crossing frame.
- Added `DoorStudio.tsx`, `DoorLeafModel.tsx`, `doorLeafGeometry.ts` and ten tests; wired actual design IDs through architectural rendering.
- Fixed Default finish truly clearing assignments and main-entry doors honoring chosen finishes.
- Glazed sliding doors retain their original glass/frame and no misleading solid-finish controls. OPEN pass-throughs have no leaf or false blank preview.
- Global main-menu Doors open and editor Open all apartment doors now share **saved** `scenePresentation.doorsOpen`. Legacy files still default open. Preview-open state is local and does not toggle the apartment.
- Display-only finish changes no longer recreate effective floor-plan inputs/physics. Reconstruction and source measurements are unchanged; the size-edit follow-up below explicitly resizes the effective aperture and matching structural colliders.
- **Closed doors remain visual-only**: individual click interaction, animation, handedness authoring and physical blocking are future work, not implemented.
- Golden baseline tests retain all 119 prior assembly boxes/counts, plus separately verify 48 added decorative jamb pieces.
- Live checks: selected preview, main-entry assignment, actual downloaded JSON and main-menu reimport, reset, open/closed state, sliding/OPEN restrictions, compact view and first-person editor with released cursor.
- The user then saw the old crowded UI in Chrome. The server was inspected and was serving current DoorStudio code; **Ctrl+Shift+R resolved the stale tab**. The user's latest confirmation: "ok yea nvm working". This confirms the updated UI loads; do not claim full appearance/traversal acceptance solely from that message.

### G. Latest follow-up: door sizes and studio room labels

- Removed App's forced suppression of labels whenever interiors were open. In overview they now follow the main **Room labels** checkbox in the studio/compact door view; panel layering still prevents labels covering catalogue controls. Existing first-person label policy is unchanged.
- Added **Door / opening size** width/height controls, mm or feet/inches, Apply and Restore source size. Aperture and fitted leaf resize together at fixed wall-relative start. Bounds, wall height and overlap with doors/windows/vents are rejected before applying; changing global wall height also checks edited doors.
- New `doorOpeningEdits.ts` holds explicit user decisions as positive finite mm. It creates a validated effective normalized plan consumed by both rendering and structural physics; original Golden fixture and candidate promotion remain untouched. Upload Plan review remains the original reviewed source, not rewritten by these interior edits.
- Project JSON adds optional `doorOpeningEdits`; old files default empty. JSON parsing validates edits against the selected source and saved height, and local autosave retains them. Untouched imperial fields retain exact original mm despite rounded display.
- Eight tests cover dimensions/render parity, bounds/height/overlap, reset, parser failures, imperial conversion and Golden/candidate round-trip. Live compact label toggling, resize, invalid bounds rejection, unit input, export/reopen and reset are checked. User visual/traversal acceptance remains pending.

## 6. Files and fixtures to consult

Latest follow-up (5 October): **bounded ceiling-fixture illumination is implemented**.
See `docs/FIXTURE_LIGHTING.md`. All eight chandeliers and two light-equipped fans
provide capped downward direct lighting with saved on/off, brightness and colour.
Editing supports two fixture lights, Presentation four; focus/player room and
edited fixtures guide selection. Shadow occlusion stays active independently of
sun/daylight shadows. Legacy projects default to no active fixture lighting;
duplication/import/recovery retain settings. False-ceiling lenses remain visual.
Live synthetic-room controls, reload recovery and stationary first-person
rendering checked; full project round trips pass. Human visual approval,
normal-browser traversal and full-apartment/device performance remain pending.
At that point the user deferred manual cross-checks; scoped interior undo/redo
and selection feedback were next (implemented on 6 October). No architectural/reconstruction rewrite,
commit or push was made. Preserve all existing uncommitted changes.

Latest user follow-up (5 October): the user confirmed that lighting works
properly and the recent editing/fixture changes work fine. Record this as
functional acceptance, not completion of every traversal/GPU or individual-model
appearance check. Replaced the rejected single recliner with Premiere cinema
recliner and repaired detached welt geometry; old placed items keep their kind,
dimensions, position/elevation and rotation. Four regressions check saved
placement, surface contact, true cup recesses and closed mesh/triangle budget.
Actual catalogue and front/side/back mesh views inspected; the new appearance
still needs user approval. No servers started; temporary Codex review tabs were
closed. Existing unrelated changes are preserved. At that point furniture/ceiling
undo/redo and selection feedback were next (now implemented). All 521 frontend tests
/ 62 files, 199 backend tests, lint/type/build, Ruff and strict mypy pass. Existing
build-size and Starlette/httpx warnings remain; no commit or push was made.

Earlier editing UX follow-up (5 October): **visible studio return and free fixture
placement/editing in both views are implemented**. Back to editing interiors is
in the header across categories; main-scene placement, Place from above and Edit
placed fixtures stay at the top while browsing. The overhead map has Whole plan
and Room detail. Both views share selection and automatically assign the room
from the mounting point, retaining fixture ID/drop/rotation/light and adapting
mount elevation. Walls/gaps/outside points are rejected; false ceilings remain
room-fitted. Live two-room placement, cross-room 3D/map dragging, furniture editing
without new placement, refresh recovery and 1280/600px control visibility checked.
Eleven new regressions bring frontend checks to 517 tests / 61 files; backend
199 tests and Ruff/mypy/type/lint/build pass. See `CEILING_FIXTURE_PLACEMENT.md`
and `artifacts/interiors/fixture-editing-qa/`. Normal-browser downloaded exports,
pointer-lock traversal and human visual acceptance remain deferred. Existing
uncommitted work is preserved; no commit or push. The subsequently recommended undo/redo task is now implemented.

Earlier follow-up (5 October): **direct existing-object editing and free ceiling
fixture placement are implemented**. Furnished projects open the compact editor;
the catalogue can return directly without a new object. Golden shares drag/orbit
gating. Ceiling now provides an overhead room map with furniture footprints,
multiple independent fans/chandeliers, X/Y, quarter rotation, duplicate/delete,
mm/feet drop and advisory clearances. Existing fixtures are also selectable in 3D.
Legacy centred saves and room-fitted false ceilings remain; FloorPlan/reconstruction
are unchanged. Stationary first-person map/return retained identical scene pixels
and player coordinates. Live candidate/Golden imports, object drags and refresh
recovery passed; full JSON round trips pass. Actual new browser download capture,
real pointer-lock traversal and appearance approval remain pending. See
`docs/CEILING_FIXTURE_PLACEMENT.md` and `artifacts/interiors/fixture-placement-qa/`.
No commit or push was made by this task.

Latest focused fan follow-up (5 October): see `docs/CEILING_FAN_QA.md`. All four
existing designs were checked in the synthetic furnished benchmark in overview
and stationary first person, with actual downloaded exports reopened. Fixed
floor-elevation-aware ceiling mounting, downrod/canopy connection, seated blade
screws and fandelier prism/ring joins; retained models/IDs and source pipeline.
14 new regressions bring frontend checks to 471 tests / 59 files; typecheck,
lint/build and backend Ruff/mypy/199 tests pass. Proof and four synthetic QA
exports are under `artifacts/interiors/ceiling-fan-qa/`. Human visual approval,
normal-browser mouse-look/traversal, fandelier GPU profiling and automatic
fan/false-ceiling clearance remain pending. No commit or push was made.

Project source:

- `apps/web/src/app/App.tsx`, `projectFile.ts`, `projectAutosave.ts`
- `apps/web/src/interiors/InteriorsPanel.tsx`, `interiorTypes.ts`, `detailedAssets.ts`, `luxuryCollection.ts`, `refinedSeatingBeds.ts`, `referenceSofas.ts`, `premiumTables.ts`, `premiumRecliners.ts`
- `DetailedFurnitureModel.tsx`, `assetNormalization.ts`, `AssetBoundary.tsx`
- `FlooringStudio.tsx`, `floorCatalogue.ts`, `floorFinishTypes.ts`, `floorPattern.ts`, `FlooringMaterial.tsx`, `FloorFinishLayer.tsx`
- `WallSurfaceMaterial.tsx`, `wallSurfaceRecipe.ts`, `WallFinishLayer.tsx`, `wallFinishGeometry.ts`
- `PremiumCeilingModel.tsx`, `premiumCeilingGeometry.ts`, `ceilingTypes.ts`, `CeilingLayer.tsx`, `CeilingStudio.tsx`, `CeilingPlanView.tsx`, `ceilingEditing.ts`, `ceilingFootprint.ts`, `fixtureLightSettings.ts`, `FixtureLightControls.tsx`
- `DoorStudio.tsx`, `DoorLeafModel.tsx`, `doorLeafGeometry.ts`, `doorDesignTypes.ts`, `doorOpeningEdits.ts`, `doorOpeningEdits.test.ts`
- `apps/web/src/scene/PlanScene.tsx`, `BuildingStructure.tsx`, `ArchitecturalAssemblies.tsx`, `RoomLighting.tsx`, `RoomLookControls.tsx`, `roomLook.ts`, `SkirtingLayer.tsx`, `roomRealismGeometry.ts`, `scenePresentation.ts`, `fixtureLighting.ts`, `FixtureLights.tsx`, `fixtureLighting.test.ts`
- `apps/web/src/geometry/surfaceSeams.ts`, `wallSegmentation.ts`, `architecturalAssemblies.ts`
- `apps/web/scripts/`, `apps/web/public/assets/realism/`, `apps/web/public/assets/flooring/`

User's seam reproduction/save: `C:\Users\jatvi\Downloads\golden-interior-project.planscape (6).json`. It was restored after door QA. `(7).json` and `(8).json` are **temporary door-test exports**, not user-approved master projects. Do not overwrite these files. Browser-local recovery is origin-specific and is not a replacement for them.

Evidence screenshots: `artifacts/interiors/door-studio.png`, `door-size-and-labels.png`, `golden-seam-repair.png`, `room-realism-overview.png`, `room-realism-first-person.png`; flooring proof under `artifacts/flooring/`. QA screenshots demonstrate specific checks, not universal photorealism/structural acceptance.

## 7. Latest checks and how to run

Latest complete source-code checks, 5 October 2026 (visible editing/main-scene and whole-plan fixtures):

- Frontend lint passed; **517 tests / 61 files** passed; TypeScript checking and production build passed. Used `npm test -- --pool=threads` to avoid Windows sandbox temporary-cache rename permissions; normal-host default tests remain supported.
- Backend Ruff passed; strict mypy passed across 45 files; **199 tests** passed.
- `git diff --check` passed, with ordinary Windows CRLF notices.
- Existing warnings: large frontend JS bundle; Starlette/httpx test-client deprecation. The build warning is not resolved production performance.
- Development HMR briefly mixed dependency-optimizer React versions; clean reload resolved it. Embedded browser Pointer Lock is unreliable for mouse-look QA: test real traversal in Chrome/Edge and do not remove browser security restrictions to simulate success.

Use two PowerShell terminals (existing dependencies/venv are already installed):

```powershell
# Terminal 1 — backend
cd C:\Projects\planscape-ai\apps\api
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```powershell
# Terminal 2 — frontend
cd C:\Projects\planscape-ai\apps\web
npm run dev
```

Open the printed URL, normally `http://localhost:5173/`. If the port is occupied, inspect the existing server before launching duplicates; local autosave belongs to the exact origin. Hard-refresh stale UI. Do not overwrite `.env`; inspect configuration without exposing keys. Mock provider is the safe default and live model calls have separate provider billing.

Checks:

```powershell
cd C:\Projects\planscape-ai\apps\web
npm run typecheck
npm run lint
npm test
npm run build
```

```powershell
cd C:\Projects\planscape-ai\apps\api
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m mypy app tests
.\.venv\Scripts\python.exe -m pytest
```

Documentation-only handoff creation after these checks did not change application code. Do not rerun expensive asset import/build scripts merely to start the app.

## 8. Pending tasks and exact recommended continuation

`docs/NEXT_TASKS.md` is the ongoing backlog; this snapshot does not supersede later updates.

1. **Doors**: user appearance/alignment approval and normal-browser traversal checks. Individual interaction/animation/physical blocking is separate future work.
2. **Ceiling fans — recommended next acceptance phase**: focused construction/placement and stationary furnished-room QA is complete; see `CEILING_FAN_QA.md`. Obtain human appearance approval and check normal Chrome/Edge mouse-look/traversal, fandelier GPU cost and false-ceiling clearance. Actual downloaded save/reopen and changed drop/height were checked. Animation optional later.
3. **False ceilings and chandeliers — manual acceptance deferred**: free placement is implemented; see `CEILING_FIXTURE_PLACEMENT.md`. Obtain user appearance approval across room sizes and edited heights/drops; inspect actual fan/ceiling/body clearance and normal-browser downloaded save/reopen plus pointer-lock walkthrough. Preserve legacy choices. Bounded chandelier/light-equipped-fan illumination is implemented; false-ceiling lenses remain visual. Manual acceptance is deferred by the user.
4. **Room lighting**: user confirmed lighting works properly on 5 October. Broader coverage/occlusion and light priorities, better reflections, presentation/export and device/full-apartment performance remain.
5. **Structural/balcony cross-check**: candidate authoring, exterior-edge classification, curb/rail/access-opening/collider parity against representative uploaded plans; larger/diagonal gaps remain explicit review.
6. **Interior realism approval**: preview and placed furniture, bedding, references, materials and stress/performance acceptance; don't assume tests equal visual approval.
7. **Interior keyboard/history acceptance**: implementation is complete; use MC-01 through MC-09 in `MANUAL_CHECKS.md` for native clipboard keys, history order/gesture grouping, typing, first-person use, save/reopen and control visibility. Do not strike checks off based on agent QA.
8. **Plan-import/reconstruction accuracy evaluation — next recommended implementation**: representative real-plan fixtures with documented source facts, broader room/wall/opening/exterior/floor coverage metrics, then evidence-backed schedule and jamb proposals.
9. **Multi-storey/stairs**, after single-level structural QA and a deliberate schema design.
10. **Hosted persistence**, only when required: keep JSON as portable import/export; later auth/database plus object storage. Not started as part of realism.
11. **Production hardening**: code splitting, GPU/texture/asset budgets, ordinary laptop/mobile tests, compression/LOD/instancing, loading/errors, accessibility, security/backups/deployment.
12. **Non-rectangular room polygons: deferred by user**, not the next task.

This handoff is context, **not authorization to execute the entire backlog or create a new chat**. When the user resumes, read this file, `NEXT_TASKS.md` and `MANUAL_CHECKS.md`, inspect the working tree and follow their new instruction. The next recommended implementation phase is representative real-plan reconstruction accuracy evaluation with documented source facts. User manual acceptance is tracked separately and only closes on explicit confirmation. Door, fan, chandelier/false-ceiling, room-lighting, shortcut and drawing-review acceptance stay separate pending items. Existing-object editing, the visible header return, main-scene/whole-plan fixture placement, bounded illumination, furniture/ceiling history and focused registration diagnostics no longer need reimplementation.
