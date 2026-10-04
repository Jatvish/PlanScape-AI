# PlanScape — new-chat handoff

Updated: 5 October 2026. This summarizes recent work from the conversation and repository notes; it is not a claim that every feature has received final visual acceptance or that every change was made within an audited seven-day period.

## 1. Start here

Workspace: `C:\Projects\planscape-ai`. Windows / PowerShell. Current branch at handoff: `main`.

There are **many modified and untracked files**, including recent source, assets, authoring scripts and documentation. The recent upgrades are present locally; do not assume they are all committed or pushed to GitHub. Preserve the working tree. Never reset, clean, overwrite or discard unrelated changes. Inspect `git status --short` before editing. Do not commit/push without a new user request.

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
- Revised Grigio and Crema marble dining tables to **rectangular tops with four corner legs**, preserving saved IDs. Added an Espresso leather lounge recliner in Sofas, with detailed mechanism/upholstery and a fixed reclined pose, not animated reclining.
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
- Fans are stationary. Automatic fan/ceiling clearance and active fixture illumination are not complete. Emissive lenses do not constitute real room lighting/GI.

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
- `PremiumCeilingModel.tsx`, `premiumCeilingGeometry.ts`, `ceilingTypes.ts`, `CeilingLayer.tsx`
- `DoorStudio.tsx`, `DoorLeafModel.tsx`, `doorLeafGeometry.ts`, `doorDesignTypes.ts`, `doorOpeningEdits.ts`, `doorOpeningEdits.test.ts`
- `apps/web/src/scene/PlanScene.tsx`, `BuildingStructure.tsx`, `ArchitecturalAssemblies.tsx`, `RoomLighting.tsx`, `RoomLookControls.tsx`, `roomLook.ts`, `SkirtingLayer.tsx`, `roomRealismGeometry.ts`, `scenePresentation.ts`
- `apps/web/src/geometry/surfaceSeams.ts`, `wallSegmentation.ts`, `architecturalAssemblies.ts`
- `apps/web/scripts/`, `apps/web/public/assets/realism/`, `apps/web/public/assets/flooring/`

User's seam reproduction/save: `C:\Users\jatvi\Downloads\golden-interior-project.planscape (6).json`. It was restored after door QA. `(7).json` and `(8).json` are **temporary door-test exports**, not user-approved master projects. Do not overwrite these files. Browser-local recovery is origin-specific and is not a replacement for them.

Evidence screenshots: `artifacts/interiors/door-studio.png`, `door-size-and-labels.png`, `golden-seam-repair.png`, `room-realism-overview.png`, `room-realism-first-person.png`; flooring proof under `artifacts/flooring/`. QA screenshots demonstrate specific checks, not universal photorealism/structural acceptance.

## 7. Latest checks and how to run

Latest complete source-code checks, 4 October 2026 (door pass):

- Frontend lint passed; **457 tests / 58 files** passed; TypeScript checking and production build passed.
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
3. **False ceilings and chandeliers**: user visual acceptance across room sizes, placement/clearance, save/reopen. Preserve legacy choices. Emissive-only fixtures need bounded actual illumination later.
4. **Room lighting**: user furnished-room approval, controlled room-scoped fixture illumination, better occlusion/reflections and presentation/export controls.
5. **Structural/balcony cross-check**: candidate authoring, exterior-edge classification, curb/rail/access-opening/collider parity against representative uploaded plans; larger/diagonal gaps remain explicit review.
6. **Interior realism approval**: preview and placed furniture, bedding, references, materials and stress/performance acceptance; don't assume tests equal visual approval.
7. **Editing usability**: reliable save/reopen across all layers, better selection/placement feedback and scoped undo/redo.
8. **Plan-import/reconstruction accuracy QA**: representative deterministic fixtures and useful blockers/provenance diagnostics.
9. **Multi-storey/stairs**, after single-level structural QA and a deliberate schema design.
10. **Hosted persistence**, only when required: keep JSON as portable import/export; later auth/database plus object storage. Not started as part of realism.
11. **Production hardening**: code splitting, GPU/texture/asset budgets, ordinary laptop/mobile tests, compression/LOD/instancing, loading/errors, accessibility, security/backups/deployment.
12. **Non-rectangular room polygons: deferred by user**, not the next task.

The user has requested a handoff, **not automatic execution of all these tasks or creation of a new chat**. When they resume, read this file and the backlog, inspect the working tree, and follow their new instruction. If they say to continue the established next phase, start with the focused ceiling-fan acceptance/placement pass, keeping architectural boundaries intact.
