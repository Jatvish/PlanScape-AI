# Per-floor interiors — 8 October 2026

Each floor in Floors & stairs now has independent furniture, wall/floor finishes and ceiling features. Select a floor and use the visible **Edit floor interiors** control. **Top view** exposes floor surfaces for direct placement and dragging; the familiar studio previews, measurement fields, small ceiling map and existing-object editing remain available. In a walkthrough, Esc releases the cursor and the editor targets the currently occupied floor.

`Storey.interiors` is optional building metadata with four fields: `furnitureItems`, `wallFinishes`, `floorFinishes`, `ceilings`. Older building files omit it and retain empty decorations. Entity IDs are unique within a floor; identical furniture IDs on other floors are independent. Room/wall references and all object positions/dimensions are local to the unchanged saved source plan. Elevation and alignment transform the decorative group and interaction coordinates. Floor plans, evidence, opening offsets, schema version, reconstruction and promotion remain unchanged. Apartment project data stays independent; importing an apartment project still imports original structure, not its presentation/interiors.

The building owns local/portable persistence and a shared 30-entry session history. Furniture/fixture drags and lamp-slider gestures group into one entry; accepted edits across floors undo/redo in order. Delete, Ctrl+Z/Y and Ctrl+C/V reuse the existing typing-safe shortcut helpers and interior clipboard. The editor clears transient selection/clipboard when the current floor changes. History and clipboard are not serialized. Interior-only undo can keep walking; structural undo exits walkthrough. Decoration changes reuse existing structural meshes/colliders, and changing the occupied floor does not remount the walker.

Furniture must fit wholly inside one actual room, below its ceiling, outside structural walls and stair/landing clearances. Concave notches are tested by edges as well as corners. Structural edits revalidate existing interiors. Overlapping furniture remains allowed for objects on tables. Floor finishes triangulate the exact local upper-floor stair holes, retaining U gaps/L notches. Wall painting converts world hits/rays into floor-local wall coordinates and retains opening cutouts. Point ceiling fixtures use automatic local-room reassignment. Stair routes and landings have a minimum 650 mm mounting exclusion. Room-wide false ceilings are blocked in stair rooms because they could cover a structural opening; elsewhere the existing rectangular-room requirement remains.

Ceiling lamps use the existing settings/models and an editing budget of two active lights on the selected/current floor. Other visible floors retain their saved fixture settings but do not add more physical lights. This budget avoids multiplying shadow sources by the number of floors.

## Verification

- **801 frontend tests across 79 files pass**, including 22 new per-floor cases. `npm run lint`, the build's `npm run typecheck`, and `npm run build` pass.
- **411 backend tests pass**, including 25 new interior cases. Ruff and strict mypy over 55 source files pass.
- Actual Codex UI checked original and 180°/X8000/Y9000 upper-floor placement, direct existing-object selection/drag, one-step local-coordinate undo, copy/paste buttons, keyboard Delete/undo, independent floors, wood layout with preserved U opening, local wall bucket paint, main-scene chandelier placement/selection, an actual downloaded building reopening, and released-cursor upper-floor editing. The final downloaded JSON also passes backend validation and preserves 1 ground-floor item, 2 upper-floor items, flooring, 1 painted wall and 1 lit chandelier.
- At 760 px the page has no horizontal overflow. A scene/editor overlap discovered in this check was fixed and the editor now starts exactly below the canvas. Browser console errors were empty. Browser automation was interrupted once, then recovered; no acceptance is inferred from the interrupted action. Browser Ctrl+C/V interception prevented checking those key chords end-to-end; the actual buttons and existing shortcut mapping tests pass. Full normal-browser traversal, typing behavior and device performance remain manual checks.
- The temporary frontend and agent tab were stopped/closed. A host check confirmed **zero listeners on port 5175**. No API server, paid model call, commit or push was performed.

Commands run from `apps/web`:

```powershell
$env:TEMP='C:\Projects\planscape-ai\.tmp\asset-review\tests'
$env:TMP=$env:TEMP
npm test
npm run lint
npm run build
```

Commands run from `apps/api`:

```powershell
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\mypy.exe app tests
.\.venv\Scripts\python.exe -m pytest --basetemp C:\Projects\planscape-ai\.tmp\asset-review\building-interiors-all
```

Artifacts: `artifacts/building/per-floor-interiors/edited.building.json`, `upper-floor.png`, `painted-upper-floor.png`, `narrow-editor.png`. These use synthetic concept dimensions and are not evidence of source-plan measurement accuracy.

## Files and limits

New frontend files: `building/BuildingInteriorEditor.tsx`, `building/storeyInteriors.ts`, `building/storeyInteriors.test.ts`. Updated: `buildingModel.ts`, `BuildingWorkspace.tsx`, `BuildingScene.tsx`, `building.css`; shared `FurnitureLayer.tsx`, `CeilingLayer.tsx`, `CeilingPlacementSurface.tsx`, `WallFinishLayer.tsx`, `FloorFinishLayer.tsx`, `InteriorsPanel.tsx`, `FlooringStudio.tsx`, and `geometry/roomGeometry.ts`. Shared layers retain identity-transform behavior in the apartment. The schema/render pipeline and stair geometry engine were not rewritten.

Backend: new `app/domain/building_interiors.py` and `tests/test_building_interiors.py`, expanded `app/domain/building.py`. Documentation: architecture/schema/implementation/testing/readme, this note, `MULTI_STOREY_STAIRS.md`, backlog/handoff and manual checklist. Existing unrelated changes are preserved.

Door design/size editing stays in the apartment studio, so the building catalogue exposes the five supported categories. Automatic copying of apartment decorations on floor import is not included. Furniture retains the existing non-colliding MVP mode. The 650 mm mounting exclusion is a minimum route guard, not a measured physical fixture envelope or installation/head-clearance guarantee; inspect the existing advisory warnings and model in 3D. Backend validates typed data, dimensions, references and spatial conflicts; furniture/finish catalogue resolution remains in the frontend. The large bundle and existing Three Clock/Rapier and Starlette/httpx advisories remain. No intended-device FPS or photometric benchmark is claimed.

User acceptance remains **MC-65 through MC-69** in `MANUAL_CHECKS.md`; only the user's explicit confirmation closes them. Next recommended development phase: **production loading improvements through interior catalogue/preview and building workspace code splitting**, measured before claiming speed gains.
