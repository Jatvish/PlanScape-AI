# Furniture and ceiling editing shortcuts

Implemented: 6 October 2026. This adds session history and an internal object clipboard to the existing decorative furniture/ceiling state. It does not change the normalized FloorPlan, reconstruction pipeline or project-file schema.

## User behavior

Open Edit interiors, then select an existing object in the main scene or a ceiling marker in Edit from above. The compact editor and furniture/ceiling catalogue show visible Undo, Redo, Copy, Paste and Delete actions near the top, together with selected/moving/placing status and action feedback.

| Key | Action |
| --- | --- |
| Delete | Remove the selected furniture item or ceiling feature |
| Ctrl+Z | Undo the last furniture/ceiling change |
| Ctrl+Y or Ctrl+Shift+Z | Redo the last undone change |
| Ctrl+C | Copy selected furniture or a movable fan/chandelier |
| Ctrl+V | Paste and select a new independent copy |

On Mac, Cmd is supported in place of Ctrl. Backspace and unrelated shortcuts retain their existing behavior. Esc cancels pending object placement.

Shortcuts apply while the object editor is active, in Overview or First person with the cursor released. They pause during pointer lock, spawn-point selection or an active drag/slider gesture. Inputs, textareas, dropdowns, ranges, contenteditable elements and ARIA text/selection controls retain their native editing keys. Selecting page text preserves normal text copying.

## History and copying decisions

- Furniture and ceiling changes share chronological history: placement, deletion, duplication, position, bounds, finish, elevation, rotation, ceiling drop and fixture lighting. Wall finishes, flooring, doors and canonical structural edits keep their existing workflows.
- One main-scene drag, overhead-map drag or light-slider gesture records one undo step. No-op edits, selection changes and clicks without movement preserve redo. A new actual edit clears the redo branch. Interrupted gestures release capture and finish history on blur, lost capture or teardown.
- History holds the latest 50 changes in memory. Closing/reopening the studio or changing viewer mode preserves it. Refresh, opening/promoting another project or switching plans clears history and clipboard. Undo restores the relevant selection and opens its compact measurements instead of leaving the user in the catalogue.
- Save/export and autosave use the current document, including the result of undo. History, clipboard and selection are not added to saved JSON.
- Copy takes an independent snapshot of every object setting, including TV diagonal metadata and ceiling light settings. Pasted objects get fresh IDs even if the copied original was deleted. Repeated paste offsets by 250 mm per axis from the source; if that offset would leave its room, the original point is used. Overlap remains allowed and the selected copy can be moved afterward.
- Legacy centered fixtures resolve to an explicit mounting point before copying. Fitted false ceilings support history/deletion but are not movable clipboard objects. Copy/paste is internal to this editing session and does not access the system clipboard.

## Files changed for this task

- `apps/web/src/interiors/interiorHistory.ts`, `interiorClipboard.ts`, `interiorShortcuts.ts`: typed history, gesture grouping, complete-copy semantics and shortcut classification.
- `apps/web/src/interiors/InteriorEditToolbar.tsx`, `InteriorsPanel.tsx`, `apps/web/src/app/App.tsx`, `apps/web/src/styles.css`: visible controls, feedback, typing-safe keys and existing object/project integration.
- `apps/web/src/interiors/FurnitureLayer.tsx`, `CeilingLayer.tsx`, `CeilingPlanView.tsx`, `CeilingStudio.tsx`, `FixtureLightControls.tsx`: gesture boundaries and interrupted-drag cleanup.
- `apps/web/src/interiors/interiorHistory.test.ts`, `interiorClipboard.test.ts`, `interiorShortcuts.test.ts`: 17 meaningful regressions for mixed history, grouped drags/lights, deletion recovery, no-op/redo behavior, bounded/reset history, clipboard independence, deleted-source IDs, TV/light settings, room edges, project round trips and key guards.
- `AGENTS.md`, `docs/NEW_CHAT_HANDOFF.md`, `docs/NEXT_TASKS.md`, `docs/MANUAL_CHECKS.md`, this note and `artifacts/interiors/shortcut-qa/`: persistent manual acceptance workflow and validation evidence.

Existing unrelated furniture assets, project compatibility and fixture/lighting work were preserved. No commit or push was made.

## Validation

Frontend, from `apps/web`:

```powershell
npm run lint
npm test -- --pool=threads
npm run build
```

Lint has no errors or warnings; all 538 tests in 65 files pass. Build includes `tsc --noEmit` and succeeds. The existing large-bundle warning remains. The threaded Vitest pool avoids the Windows child-process cache permission issue seen with the default fork pool.

Backend, from `apps/api`:

```powershell
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m mypy app tests
.\.venv\Scripts\python.exe -m pytest
```

Ruff and strict mypy pass (45 source files); all 199 backend tests pass. Pytest used normal host temporary-directory permissions. The existing Starlette/httpx deprecation warning remains. `git diff --check` passes.

The user authorized a temporary preview after initially choosing to check later. The sandbox preview did not respond; it was stopped and a host preview used instead. The frontend preview was stopped at the end; the API server was not started.

Codex browser checks used the existing synthetic furnished-room QA project and restored all tested furniture/fixture edits afterward:

- Main-scene selection and status; furniture Delete, Ctrl+Z and Ctrl+Y, including restoring the selected item.
- Furniture and fixture copy/paste buttons, fresh IDs and retained bounds/elevation/drop/rotation/light settings; fixture deletion and undo.
- Main-scene furniture dragging and overhead-map fixture dragging: one undo restores the complete original position.
- Native measurement-field Delete/undo safety; one brightness drag restored from 155% to 100% with a single undo after moving focus out of the slider.
- History/clipboard retained after closing/reopening the studio and switching to released-cursor First person; Ctrl+Y restores the fixture light change and selected editor, and Ctrl+Z restores baseline again.
- Catalogue header/actions at default 1280px and a 600px viewport; all five action bounds fit the toolbar without horizontal overflow. The temporary viewport override was reset.

Screenshots: `artifacts/interiors/shortcut-qa/selected-furniture-history.jpg` and `narrow-catalogue-toolbar.jpg`.

The browser tool intercepts Ctrl+C/V for its virtual clipboard instead of dispatching those key combinations normally, so actual Chrome/Edge Ctrl+C/V remain a user check. The app export reported a download, but the browser download-event wait timed out; actual downloaded import/refresh acceptance remains pending. Unit tests cover current-document project round trips. Full pointer-lock traversal, sustained slider key-repeat/blur behavior and final user appearance/usability acceptance remain in `MANUAL_CHECKS.md` (MC-01 through MC-09). Agent QA does not strike them off.

## Remaining scope and next phase

History is session-only and covers furniture/ceilings. Multi-selection, Cut, cursor-targeted pasting and history for other finish/structural layers are not included. Room-edge paste may overlap the source; it can be dragged afterward.

The next recommended implementation phase is deterministic plan import/reconstruction accuracy QA and useful review diagnostics using representative fixtures. Door, fan, chandelier/false-ceiling, furniture appearance and broader structural/device acceptance remain separate pending checks. Non-rectangular room authoring remains deferred by the user.
