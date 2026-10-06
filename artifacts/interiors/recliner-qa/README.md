# Cinema recliner review — 5 October 2026

Replaced the rejected Espresso appearance with **Premiere cinema recliner**.
The saved kind/asset ID and 1010 × 1420 × 1080 mm defaults stay unchanged.
Existing placed instances retain IDs, position, elevation, rotation and custom
bounds. Only this detailed asset was replaced; the sourced lounge chair beside
it, all other choices and the reconstruction pipeline were preserved.

## Geometry and visual checks

- Actual exported cushions and welts share a rounded/inflated surface. Ray tests
  check each sampled seam centre against the exported cushion, within the
  1.45 mm tube radius plus 0.3 mm triangulation tolerance.
- Both cup holders have cut-through arm-deck openings and recessed bottoms.
  Downward centre/off-centre rays reach the cup insert over 75 mm below the rim.
- Cushion surfaces are closed after welding face joins. Native source bounds
  are 1010 × 1420 × 1080 mm, floor anchored. The mesh is 66,120 triangles and
  its current binary is approximately 1.38 MiB. Shared mirrored geometry keeps
  the locked collection under its existing 120 MiB download budget.
- `catalogue.png` shows the actual application preview. `front.png`, `side.png`
  and `back.png` show the same bundled glTF, PBR materials/HDR and shared
  `normalizeInteriorAsset` adapter at a larger inspection scale. These separate
  views are mesh QA, not screenshots of furniture placed inside a room.
- Reused the user's already running localhost server. No servers were started;
  temporary review tabs were closed. No furniture was placed or imported into
  the user's project during this check.

The saved `review.html` was served temporarily as
`apps/web/.tmp-recliner-review.html` and removed after inspection. To reproduce
the separate mesh view, copy this HTML to that path while running the usual
local Vite server and open `http://localhost:5173/.tmp-recliner-review.html`.
It does not add a product route or change the reconstruction/rendering pipeline.

## Files changed by this follow-up

- `apps/web/scripts/build-premium-recliner.mjs`
- `apps/web/src/interiors/premiumRecliners.ts`
- `apps/web/src/interiors/detailedAssets.ts` (recliner cache revision only)
- `apps/web/src/interiors/premiumRecliner.test.ts`
- `apps/web/public/assets/realism/premium_espresso_recliner/premium_espresso_recliner_1k.gltf`
- `apps/web/public/assets/realism/premium_espresso_recliner/premium_espresso_recliner_cinema2.bin`
- `apps/web/public/assets/realism/asset-lock.json` (this asset only)
- `apps/web/public/assets/realism/geometry-audit.json` (this asset only)
- `docs/INTERIOR_REALISM.md`, `docs/NEXT_TASKS.md`, `docs/NEW_CHAT_HANDOFF.md`
- This review directory's HTML, four screenshots and notes.

Other working-tree changes already present at task start were preserved.
No commit or push was made.

## Validation

From `apps/web`:

- `node scripts/build-premium-recliner.mjs` — generated successfully.
- `node scripts/inspect-interior-assets.mjs` — audit refreshed; only the recliner
  record changed.
- `npm run lint` — passed.
- `npm run build` — TypeScript and production build passed. Existing large
  JavaScript chunk warning remains.
- `npm test -- --pool=threads` — **521 tests / 62 files passed**, including four
  focused regression tests. Threads avoid the known Windows fork/cache issue.

From `apps/api`:

- `.\.venv\Scripts\python.exe -m ruff check .` — passed.
- `.\.venv\Scripts\python.exe -m mypy app tests` — **45 files passed**.
- `.\.venv\Scripts\python.exe -m pytest` — **199 tests passed** using the normal
  Windows temporary directory; existing Starlette/httpx deprecation warning.

`git diff --check` — passed (existing CRLF conversion notices only).

## Acceptance and next task

The user confirmed lighting and the recent editing/fixture workflow work fine.
The new recliner still needs their appearance approval in their furnished
project. It has a fixed pose: reclining, cup holders and USB controls are visual,
not animated/interactive. Bounds are authored, not a retail measurement. This
pass does not establish ordinary-laptop/full-apartment GPU performance.

**Next implementation:** scoped furniture/ceiling undo/redo and clearer
selection/placement feedback. Keep Door and Ceiling fan acceptance separate.
