# Residential furniture expansion — 8 October 2026

Added 26 distinct, fixed-finish designs inside the existing eight furniture families. Existing furniture, saved IDs, preview/placement components, source plans and reconstruction are preserved. New entries appear first within their families. These are original authored designs with measured mesh bounds, not manufacturer replicas or measurements inferred from a blueprint.

| Family | New types |
| --- | --- |
| Beds (6) | Trundle daybed; loft study bed; double-lower family bunk; four-drawer walnut bed; woven-cane oak bed; deployed wall bed with book towers |
| Storage (8) | Entry coat/shoe locker; dressing island; linen tower; curved tambour media cabinet; slim shoe cabinet; vinyl/turntable console; open dressing rack; mobile filing pedestal |
| Tables (3) | Raised sit-stand desk; oval-mirror dressing desk; raised lift-top coffee table |
| Chairs (2) | Leather cantilever dining chair; upholstered dining bench |
| Sofas (1) | Upright channelled leather dining banquette |
| Appliances (2) | Stacked washer/dryer; under-counter steel dishwasher |
| Bathroom fixtures (2) | Wall-hung WC/cistern panel; floating walnut powder vanity |
| Miscellaneous (2) | Three-panel woven screen; leather-strap luggage stand |

## Construction and materials

Offline `apps/web/scripts/build-residential-models.mjs` authors only the new residential packages and periodic brushed-metal maps. A scoped `--asset=kind,kind` rebuild is supported. Generation fails if measured bounds differ from the registered dimensions. `residential-upholstery.mjs` retains the existing cloth-panel construction with rounded shoulders, small folds and sewn welts. No new runtime geometry engine, external downloads, dependencies or service calls are introduced.

All six beds retain the complete folded-linen components, UVs and maps from Poly Haven GothicBed_01 by Kirill Sannikov (CC0). Frames, mattress support, drawers/guards/links are separate constructions. Daybed linen rotates with its twin mattress; bedding rests on its support instead of floating over the frame. Open cane is actual interlaced geometry. Storage uses separate fronts and connected handles, real open bays/shelves, narrow joins, casters, hooks/hangers and folded textiles. The raised table has an actual cavity and paired link arms. Laundry panels have circular apertures, hollow steel drums, seals and separate glass doors.

The new timber surfaces reuse the unchanged, locally bundled 2K ambientCG Wood048/Wood049 color/normal/roughness files through their existing flooring asset lock. Wood grain follows long rails/posts. This avoids duplicating their texture files. Stone, textile and leather relief reuse existing licensed maps. The small original 512 px metal normal/roughness maps are deterministic and CC0; the generator recreates their pixels and hashes. Credits are in `apps/web/public/assets/realism/CREDITS.md`.

Meshes are baked and combined per material: **2–7 material draws per model**, **3,004–75,967 triangles**, approximately **15.57 MiB** for all 26 model packages, plus approximately 0.02 MiB for the generated metal maps. The locked realism total is approximately **134.96 MiB**; referenced flooring scans already existed. These are file/geometry measures, not frame-rate, memory or full-apartment benchmarks. Models load through the existing on-demand asset adapter. The expanded lock budget is 140 MiB, with a separate 16 MiB cap on these model packages.

The floating vanity's measured object height is 1467 mm and its default bottom elevation is 365 mm, giving an initial top at 1832 mm. The existing elevation control remains editable; stored overrides are retained. Other defaults remain floor-mounted. Preview and placement use the same geometry/materials and allow normal bounds/position/quarter-turn edits, history, clipboard and apartment/building save/open. Per-floor room/ceiling/stair guards continue to apply.

## Files changed

- Catalogue/adapter defaults: `apps/web/src/interiors/residentialCollection.ts`, `detailedAssets.ts`, `interiorTypes.ts`.
- Authoring: `apps/web/scripts/build-residential-models.mjs`, `residential-upholstery.mjs`.
- Regression coverage: `residentialCollection.test.ts`, `detailedAssets.test.ts`, `interiorTypes.test.ts`.
- Bundled files: 26 new `apps/web/public/assets/realism/residential_*/` packages, `materials/planscape_brushed_metal/`, CREDITS.md, asset-lock.json and geometry-audit.json. Earlier model/texture files are preserved.
- Feature/backlog/acceptance/handoff notes and evidence under `artifacts/interiors/residential-collection/`. Existing prior-phase working-tree files are preserved; no commit/push.

## Verification

- `npm test`: **859 tests / 80 files**; `npm run lint`, `npm run build` (including TypeScript) pass.
- API Ruff and mypy: pass (55 source files); pytest: **411 passed**. No backend implementation changed in this phase.
- Actual glTF loading, local dependency licensing/hashes, mesh bounds/floor anchoring, unique binaries, resource caps, bed support, open cane/storage/desk/drum geometry and all 26 types on raised/rotated floors are covered.
- Local asset-serving smoke check: 324 model/texture/environment files served with matching hashes (134.96 MiB); the first sandboxed request could not connect to localhost and the authorized host retry passed.
- Rebuilding the cane bed and laundry stack produced identical model/texture hashes; all other locked file contents stayed unchanged.
- Background browser renders inspected all 26 new assets, with additional product checks for shared catalogue/placement, direct bed dragging/resizing/rotation, new filing-pedestal placement, one-step placement undo/redo and a real edited download/reopen. Bed position, 2000 mm width, 180° rotation and vanity elevation survived export. Temporary preview tabs/server are closed afterward.
- Evidence, measured counts and synthetic projects: `artifacts/interiors/residential-collection/`. Some initial captures were taken before an asynchronous render completed; they were replaced after state/render checks. Contact sheets are evidence from the final assets, not photographic-quality acceptance.

Existing diagnostics remain: the main production JavaScript chunk is about 4.108 MB minified / 1.364 MB gzip and triggers the large-chunk advisory. The temporary frontend-only preview also showed existing Three.Clock/Rapier deprecations and expected failed health/manual-prompt proxy probes because no API server was started. Furniture loading/editing did not require API responses; no provider/model call was made. Port 5175 listener count was verified as zero after stopping the preview.

## Limits and next phase

Ultra-realistic appearance is the user's quality target, not an established result. Human close-up/first-person appearance and ordinary-device performance remain open as **MC-70–MC-74**. Existing manual IDs remain pending. Hardware poses are static: drawer/tilt/trundle/folding/height mechanisms do not animate; bunks/lofts are decorative and not climbable, and furniture retains non-colliding MVP behavior. Mirrors use existing environment reflection, not a live room mirror or baked GI. Installation and clearance are visual/advisory. Non-uniform resizing can stretch texture/details.

Follow-up on 8 October: the user requested more realistic designs as separate new types and explicitly retained this collection. Eight additional Atelier models (three beds, five storage pieces) are implemented; all 26 residential packages and every earlier asset remain byte-identical. See `ATELIER_FURNITURE.md` for the current 144.64 MiB total, new validation and pending MC-75–78. The figures and MC-70–74 above describe this original 26-piece release.

Next recommended furniture phase: **new detailed dining/lounge chairs and matching tables**, retaining all previous choices. Production catalogue/preview code splitting remains a separate backlog item. Keep visual acceptance based on the user's feedback; do not describe either release as photorealistic or device-performance approved.
