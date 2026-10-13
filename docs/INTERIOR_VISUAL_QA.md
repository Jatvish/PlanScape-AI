# Focused sofa and bed appearance check

Completed agent check: 7 October 2026. User acceptance remains pending in MC-15,
MC-48 and MC-49 of [MANUAL_CHECKS.md](MANUAL_CHECKS.md).

## Repairs

The storage bed's foot quilt and low walnut bed's runner were rigid, thick
overlays above folded linen. They now use thin closed cloth meshes sampled from
the actual source duvet, including draped side edges and surface-following
stitches. Sampling is deterministic offline asset authoring; missing support
throws rather than inventing a surface. The runtime still loads bundled glTF.

The sleigh bed's piping remained upright while its upholstered end panels leaned.
Both seams now follow an inset panel outline and share the panel's pose, placing
the seam against its bevel face. The authored end width preserves the existing
overall bounding width. No saved furniture kind, default size or project format
changed.

| Asset | Preserved native bounds, width × depth × height (mm) |
| --- | --- |
| `refined_upholstered_divan_bed` | 2237 × 2300 × 701 |
| `refined_low_walnut_bed` | 2166 × 2317 × 856 |
| `luxury_arch_bed` | 2060 × 2581 × 1256 |

The three packages have new cache revisions, hashes and geometry-audit rows.
Other asset packages remain unchanged. Existing source-linen attribution remains.
The authoring script accepts `--asset=` to rebuild only selected authored kinds:

```powershell
Set-Location C:\Projects\planscape-ai\apps\web
node scripts/build-luxury-models.mjs --asset=refined_upholstered_divan_bed,refined_low_walnut_bed,luxury_arch_bed
node scripts/inspect-interior-assets.mjs
```

During browser inspection, React Three Fiber's boolean shadow setting repeatedly
requested deprecated `PCFSoftShadowMap`; installed Three.js converted it back to
`PCFShadowMap`. Main and furniture/ceiling preview canvases now request R3F's
explicit `percentage` mode, consistent with the existing room shadow settings.
A fresh load and shadow off/on toggle produced no new deprecation warnings or
browser errors. This keeps the existing shadow output and quality controls.

## Browser evidence and limits

Inspected all six Serene/Mayfair reference sofas and eight source-linen beds
through the shared production adapter. Main catalogue checks included oak,
storage and Serene models. Four refined beds and six reference sofas were placed
in furnished synthetic application rooms. Their actual browser exports reopened
successfully; furniture, candidate geometry and scene presentation settings
matched the input fixtures. The sleigh repair was checked in the model harness.

Screenshots, the reproducible harness, synthetic projects and actual downloaded
exports are in [artifacts/interiors/visual-qa](../artifacts/interiors/visual-qa/README.md).
The repaired cloth and attached piping rendered correctly in the inspected views.
This is a focused defect check, not photographic realism or user approval.

Stationary first-person mode was entered, but its camera faced a window; detailed
furniture appearance and mouse-look/traversal in that mode remain unverified.
Main-scene snapshots showed about 71–75 rendered fps in this QA environment;
catalogue plus apartment rendering showed about 49–56 fps. These are uncontrolled
observations with unknown hardware and concurrent QA rendering, not performance
acceptance for the intended laptop or the fully furnished Golden apartment.

The isolated port-5175 preview was stopped; no listener remained. Temporary
frontend harness copies were deleted. Browser tooling timed out during tab
cleanup, so explicit closure of all agent QA tabs could not be confirmed. The
user's original port-5173 tab and local projects were preserved.

## Changed files and validation

- `apps/web/scripts/draped-bed-textile.mjs` and `build-luxury-models.mjs`:
  cloth authoring, attached sleigh seams and scoped regeneration.
- Three glTF/binary packages, `asset-lock.json`, `geometry-audit.json`,
  `apps/web/src/interiors/detailedAssets.ts`: repaired assets and cache revisions.
- `apps/web/src/interiors/detailedAssets.test.ts`: three exported-mesh regressions
  for cloth clearance/folds/native bounds and seam contact on tilted end panels.
- `apps/web/src/app/App.tsx` and `interiors/InteriorsPanel.tsx`: explicit shadows.
- This report, realism notes, handoff/backlog/manual checklist and QA artifacts.

Frontend commands in `apps/web`: `npm run lint`, `npm test`, `npm run build`
(including `tsc --noEmit`) all pass: **662 tests across 72 files**. The focused
asset suite has **97 passing tests**. Existing Vite bundle-size advisory remains.
On Windows, frontend test TEMP/TMP used an ignored workspace directory.

Backend commands in `apps/api`: `.\.venv\Scripts\ruff.exe check app tests`,
`.\.venv\Scripts\mypy.exe app tests` and `.\.venv\Scripts\python.exe -m pytest`
all pass: **51 checked source files, 287 tests**. Full backend tests ran outside
the sandbox for the in-memory FastAPI test client; no API server or model calls
were started. The existing Starlette/httpx advisory remains. `git diff --check`
passes. Architecture, reconstruction and protected source fixtures are unchanged
by this focused appearance work; all pre-existing working-tree edits are kept.

Next focused phase: **door editor appearance/alignment and resized-door traversal
check**, keeping Doors separate from ceiling fans. Human structural and room
outline acceptance remains open independently. Nothing was committed or pushed.
