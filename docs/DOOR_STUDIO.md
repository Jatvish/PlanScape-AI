# Door Studio

## Focused appearance and traversal follow-up — 7 October 2026

Seated handle plates against the leaf and added connecting necks on both faces.
The repair is shared by preview/placement and all retained finishes/defaults;
saved dimensions/IDs and the established hinge convention remain. Checked all
four finish fronts, selected reverse/side/open views, actual metric/imperial
resizing/reset and downloaded save/reopen. Three Rapier capsule sweeps verify
that resized horizontal/vertical/diagonal apertures clear a route the old jamb
blocked. All 666 frontend and 287 backend tests, lint/type/build/Ruff/mypy pass.
See [DOOR_VISUAL_QA.md](DOOR_VISUAL_QA.md) for changed files, evidence and limits.
Normal-browser input/traversal and user appearance approval remain MC-11/MC-50;
agent checks do not close those. The temporary preview was stopped.

## Scope and usage

Open **Edit interiors → Doors**, choose an existing validated door, and select a finish. The preview and apartment use the same door leaf, jamb and hardware models. Drag the preview to inspect it; **Preview open / closed** affects only that preview. **View doors in 3D** replaces the catalogue with a compact editor so the apartment remains visible. In first person, release the cursor with Esc before using the editor.

The four existing finish IDs are retained: walnut panel, oak slat, charcoal modern and ivory lacquer. They now have bilateral panel/slat/groove/moulding details, handles and hinges. Wood finishes reuse the bundled CC0 colour, normal and roughness maps with door-specific tinting; there are no new downloads or dependencies. Decorative details are batched by material to limit draw calls.

**Default finish** actually removes the assignment. Main-entry doors honor the chosen finish. Glazed sliding doors keep their original glass/frame assembly and do not offer solid-leaf finishes. OPEN pass-throughs have no leaf or false blank preview.

The global **Doors open** checkbox is synchronized with **Open all apartment doors** in the editor. It now survives project-file export/import and local recovery. Existing files without that field still default to open doors. Preview position is deliberately not a saved project setting.

**Door / opening size** provides width and height inputs in mm or feet/inches, plus **Apply door size** and **Restore source size**. The aperture and fitted leaf resize together; the wall-relative start stays fixed. Bounds, wall height and overlap with every other opening are checked before applying or importing. Untouched imperial fields preserve exact millimetres despite rounded display. Room labels now follow their checkbox while the studio is open, including the compact door view.

## Architectural boundaries

- Source floor-plan dimensions, room placement and reconstruction are unchanged. Explicit project `doorOpeningEdits` produce a validated effective normalized plan for BOTH wall rendering and structural physics.
- The three-piece decorative jamb fits inside the structural aperture and has no floor-crossing threshold. Normal leaf dimensions and the established hinge convention are unchanged; unusually small accepted apertures use proportionate clearances instead of negative dimensions.
- Door-size edits are user design decisions, not newly extracted blueprint evidence. They are saved separately from the original candidate promotion/Golden fixture. The Upload Plan review still represents that original source review; these interior edits do not rewrite it.
- Open/closed behavior remains **visual-only**. Closed leaves do not create player colliders. Individual door interaction, animated swing, handedness authoring and physical closed-door blocking are separate future work.
- Display-only door changes no longer cause App to recreate the effective canonical plan and its physics inputs.
- Source measurements and uncertainty are not upgraded by the presence of decorative geometry.

## Changed files for this pass

- `apps/web/src/interiors/DoorStudio.tsx`, `DoorLeafModel.tsx`, `doorLeafGeometry.ts`, `doorEditor.test.ts`, `doorDesignTypes.ts`, `WallSurfaceMaterial.tsx`, `InteriorsPanel.tsx`
- `apps/web/src/geometry/architecturalAssemblies.ts`
- `apps/web/src/scene/ArchitecturalAssemblies.tsx`, `BuildingStructure.tsx`, `PlanScene.tsx`, `scenePresentation.ts`
- `apps/web/src/app/App.tsx`, `apps/web/src/styles.css`
- `apps/web/src/app/projectFile.ts`, `apps/web/src/interiors/doorOpeningEdits.ts`, `doorOpeningEdits.test.ts` (size/labels follow-up)
- `apps/web/src/fixtures/goldenArchitecturalBaseline.test.ts`
- This document and `docs/NEXT_TASKS.md`

The Golden baseline test explicitly retains all 119 previous assembly boxes and their counts, and separately checks the 48 new decorative jamb pieces. Safety, normalized-plan and topology assertions remain intact.

## Verification (2026-10-04)

- Frontend `npm run lint`, `npm test` (457 tests / 58 files), `npm run build` including TypeScript checking: pass.
- API `.venv\Scripts\python.exe -m ruff check .`, `-m mypy app tests`, `-m pytest` (199 tests): pass.
- Ten new tests cover reset/validation, legacy-open behavior, JSON round-trip, finite batched geometry/UVs, bilateral details, hinge invariance for rotated walls, jamb bounds and tiny accepted apertures.
- Eight additional size tests cover source immutability, renderer/aperture dimensions, bounds/overlap/height rejection, reset, schema parsing, imperial conversion, height overrides and Golden/candidate project round-trip with legacy compatibility.
- Live Golden import, shared preview, main-entry ivory assignment, global closed state, file export/import, compact apartment editor, default reset, sliding/OPEN restrictions and first-person cursor-released editor access: checked. No fresh browser errors after a clean reload.
- Follow-up live checks: 1000 × 2300 mm resize, out-of-wall rejection without changing applied dimensions, 3′6″ × 7′0″ conversion, checkbox label toggling in compact mode, actual JSON export/reimport retaining 1066.8 × 2133.6 mm, and source reset to 900 × 2100 mm. Original user project (6) restored after QA; (8) is a temporary test export. Screenshot: `artifacts/interiors/door-size-and-labels.png`.
- Development hot reload briefly mixed dependency-optimizer versions; a full page reload resolved it. First-person mouse-look / physical traversal requires the user's normal browser; the in-app browser does not provide a reliable Pointer Lock test.
- Existing production bundle-size warning and API test-client deprecation warning remain. Premium photographic-quality door assets and production GPU profiling are not claimed complete.

## Next phase

User visual acceptance of doors remains open. Next focused agent check:
**ceiling fans — false-ceiling clearance and fandelier performance**, separately
from Doors. Keep structural/balcony and room-outline acceptance ahead of production
release; right-angle room outlines are implemented, with their manual checks
tracked separately in `ROOM_POLYGON_REVIEW.md`.
