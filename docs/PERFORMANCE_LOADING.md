# Initial loading performance — 10 October 2026

The apartment overview now defers the Interior studio, Upload Plan/drawing review, separate Multi-storey Beta workspace and apartment walkthrough engine until requested. The reconstruction pipeline, canonical geometry, catalogue asset IDs and saved-file format are unchanged.

## Measured production build

| JavaScript | Before | After | Reduction |
| --- | ---: | ---: | ---: |
| Initial static import closure, raw | 4,172,236 bytes | 1,646,904 bytes | 60.53% |
| Same closure, gzip using Node's default gzip settings | 1,363,575 bytes | 454,024 bytes | 66.70% |

The after measurement includes the entry **and both eagerly imported shared chunks**, rather than quoting only the 151 kB entry. All JavaScript across optional and shared chunks totals 4,178,291 bytes; splitting defers work, it does not remove those features. Vite's displayed gzip estimates use different compression settings, so the comparison above uses the same Node gzip calculation on both builds.

`artifacts/performance/loading/build-report.json` records filenames, raw/gzip sizes, static import closure and incremental feature dependencies. A temporary production preview's server-side request log confirmed startup fetched only the entry, EventDispatcher and FurnitureLayer chunks. InteriorsPanel arrived upon opening the studio; PlanWalkthrough/Rapier upon first-person entry; BuildingWorkspace upon opening Beta. Upload Plan was independently deferred. The sanitized request summary is in `validation.json`.

These are download/build measurements, **not a page-load-time or frame-rate claim**. Three.js and shared placed-furniture rendering still load initially. GLTFs remain demand-loaded for actual placed/previewed objects; static card images stay lazy. Models/textures retain their original files: all 548 locked files / 203,775,083 bytes match their SHA-256 values. Large vendor/physics chunks still trigger Vite's size advisory when considering the entire application.

## Behaviour and recovery

- `LazyFeature` provides local, accessible loading/error notices and Close/Return controls. The main project state stays in App, outside those boundaries.
- The requested EvidenceWorkspace remains mounted but hidden when returning to 3D. Source-image state, selected files and unsent import drafts retain their existing session lifetime. Importing a different project resets the workspace session as before. Loading optional UI is not required to parse/restore a saved project.
- Both apartment and building editors use the same lazy studio adapter, preserving the large preview, front images, placement, history and editing callbacks.
- Overview no longer initializes paused Rapier. PlanWalkthrough receives exactly the existing wall/floor/threshold/safety descriptors and validated player spawn; first-person entry initializes physics and leaving it unmounts the world. Structural geometry and player movement are unchanged.
- Failed browser module downloads may stay cached. The error screen deliberately offers Return/Close and tells the user to save from the viewer before refreshing. It does not offer a misleading in-place retry or silently refresh and discard session-only source images/drafts. A missing editor chunk was simulated, restored, and successfully loaded after a deliberate refresh.

## Validation

- `npm run build` — type checking and production build pass.
- `npm run lint` — pass.
- `npm test` — 1,167 tests / 89 files pass.
- `node --test scripts/build-load-report.test.mjs` — six audit regressions pass (cycles/shared imports, missing references, eager features/physics, unsafe paths and startup budget).
- `npm run audit:loading` — pass. Requires a current production build; follows static imports, deduplicates shared dependencies, checks four deferred features and enforces the measured 1.8 MB raw / 500 kB gzip startup budget.
- Backend `.venv/Scripts/ruff.exe check app tests`, `.venv/Scripts/mypy.exe app tests`, `.venv/Scripts/pytest.exe` — pass, 417 tests. Two pre-existing untyped functions in `test_room_polygons.py` received annotations only. Existing Starlette/httpx deprecation warning remains.
- Actual production UI: local chunk failure and return; retained unsent JSON/operator note after a 3D return; ten-item furnished import; card images and large chair preview (two canvases); downloaded save with only `savedAt` changed; refresh restoring ten items; sample walkthrough settling at its validated spawn and re-entry; Beta opening, shared studio finishing load, and return retaining the apartment.
- `qa-room-roundtrip.planscape.json` is the actual browser download, compared against the preceding phase's ten-item file. Furniture records, promotion/candidate and every other field apart from the timestamp are identical. No external model call was made. API-backed extraction was not exercised by this UI check; backend tests cover its boundary.

Temporary previews are stopped and owned browser tabs closed after verification. Agent checks do not close **MC-113–116**, nor earlier manual acceptance items.

## Files changed in this phase

- `apps/web/src/app/App.tsx`, new `app/LazyFeature.tsx`: optional workspaces and retained review lifetime.
- New `interiors/LazyInteriorsPanel.tsx`, `building/BuildingInteriorEditor.tsx`: shared lazy studio.
- `scene/PlanScene.tsx`, new `physics/PlanWalkthrough.tsx`, `reconstruction/ProposalPreview.tsx`: deferred walkthrough; existing overview-only proposal remains overview-only.
- `apps/web/vite.config.ts`, `package.json`, new `scripts/build-load-report.mjs` / `.test.mjs`: generated manifest and repeatable budget audit, no new dependency.
- `apps/web/src/styles.css`: responsive loading/error notices.
- `apps/api/tests/test_room_polygons.py`: annotations only.
- Architecture/testing notes, handoff, backlog, manual checks and these build/UI artifacts.

Exact next recommended development: **full-apartment room-lighting/rendering performance** — measure draw calls/light priority with mixed detailed furniture before making further optimizations. Multi-storey remains an optional Beta; false-ceiling/chandelier focused inspection and human appearance acceptance stay separately queued.
