# Ceiling fixture placement and direct object editing

Implemented 5 October 2026. This is a focused decorative editing change; the
normalized floor plan, reconstruction pipeline, structural geometry and colliders
remain unchanged. Existing catalogue models, IDs and false-ceiling fitting remain.

## Workflow

- A furnished project opens **Edit interiors** directly in the compact object
  editor. Click an existing item, then drag it or edit its position/elevation.
  **Back to editing interiors** is always visible beside **Choose a design** in
  the catalogue header, across all six categories. It returns to this editor
  without choosing or creating another object. Selecting an existing item cancels
  pending furniture placement. Golden and candidate drags both disable orbit.
- In **Ceiling**, choose a fan/chandelier design. Choosing a card only previews
  it. **Place in main scene**, **Place from above** and **Edit placed fixtures**
  sit at the top and remain visible while scrolling through designs.
- **Place in main scene** closes the catalogue, keeping editing active. In
  Overview, click the floor under the intended mounting point. The fixture mounts
  to that room's ceiling and opens its measurements; drag its visible body to
  adjust it. Empty-space drags orbit without placing; Esc cancels placement.
- **Place from above** opens a compact **Whole plan** map, showing actual room
  polygons, room names, furniture footprints and fixture markers. Click inside
  any room to place. Its room is chosen automatically, including when dragging a
  marker between rooms. **Room detail** zooms to the selected room and exposes a
  room selector for precise editing. The map does not change the main 3D camera or
  the Ceilings checkbox.
- Click inside the room to place, then select/drag a fixture marker. The fixture
  selector offers every independent fixture in that room. Mount X/Y and drop use
  mm or feet/inches; rotation uses quarter turns. Duplicate and delete act on one
  fixture ID. Multiple fans and chandeliers can coexist in a room.
- **Edit placed fixtures** opens the same map without starting placement.
  **Edit in main scene / Edit from above** switch editing views while keeping the
  studio active. Both share the selected fixture and saved state. Dragging in
  either view, or editing numeric coordinates, automatically updates the room
  from its mounting point. ID, rotation, drop and light settings are preserved;
  mount elevation follows the destination room. Walls, gaps, outside points and
  ambiguous new room assignments are rejected. Invalid drags retain the last
  accepted position.
- In first person, release the cursor with **Esc**, then open Edit interiors.
  Select/drag an accessible object in the scene, or use Ceiling → Place from above
  / Edit placed fixtures. **Place in main scene** targets the ceiling by pointing
  upward with the cursor released. **Back to editing interiors** keeps direct
  editing active; **Close** closes the studio. The existing player and viewing
  direction stay mounted. Click the viewport after closing to resume looking and
  walking. The overhead map is useful when a fixture is hard to reach.
- False ceilings still use **Apply false ceiling to room**. They remain a separate,
  room-fitted layer and are not independently draggable fixture bodies.

## Decorative data and guards

`CeilingFeature` adds optional `position: [planXmm, planYmm]` and
`rotationDegrees: 0 | 90 | 180 | 270`. New fixtures have deterministic unique IDs.
Legacy saves without position retain the original room-bounds centre and family
replacement semantics. Moving a legacy fixture stores its explicit mounting point;
new additional fixtures do not replace it. Project parsing and recovery validate
the fields against the source room polygon. These fields are not added to FloorPlan.

Mounting points must be finite and strictly inside the reviewed room, including
exclusion of all wall boundaries and concave cutouts. Body envelopes may extend
past the mount: wall proximity, overlapping fan/chandelier footprints, low head
clearance and a present false ceiling produce advisory warnings. The envelope
comes from authored meshes (or a conservative legacy estimate), not verified
retail specifications. False-ceiling warnings request inspection; they are not
automatic solid-intersection detection. Detailed model drop minima remain 240 mm
for fans and 550 mm for chandeliers. Bounded fixture illumination is documented
separately in `FIXTURE_LIGHTING.md`; fans remain stationary.

## Verification

18 new regressions cover independent IDs and edits, bounded duplication, wall and
concave-footprint rejection, malformed saved data, legacy migration, canonical mm,
room elevation, candidate/Golden file round trips, source preservation and warnings.

Live in-app-browser checks used `http://127.0.0.1:5173/` and disposable QA overlays:

- Candidate: Edit interiors → select/drag existing table, six objects throughout;
  direct catalogue return without placement; table position changed to
  `[2739, 2421]`, elevation 75 mm, both recovered after refresh.
- Ceiling: explicit Atelier placement over the table, 90° rotation, `2'6"` =
  762 mm drop; independent duplication, numeric moves, SVG marker drag and delete;
  mounting on a wall rejected; overlap warning visible; direct 3D selection/drag.
- Recovery: both chandeliers and the existing fandelier retained after refresh.
  A deterministic candidate project assembled from the recorded values was
  reopened through the actual main-menu file chooser. The copy retained
  `[4500, 1500]`, 762 mm and 90°. A separate Golden test overlay also imported.
  Use normalized `C:/...` paths with this browser's automated file chooser.
- First person: existing sideboard selected/dragged with released cursor, six
  objects throughout. Restored the test sideboard afterward. Opening the overhead
  editor and returning retained player coordinates `X 3.75, Y 0.89, Z 3.99 m`.
  Before/after scene pixels in rectangle `(400,100)-(1050,690)` were identical,
  demonstrating the stationary camera position and direction were retained.
- Golden: focused Drawing / Foyer; one existing table selected and dragged from
  `[11670,2745]` to `[10803,2148]` with 75 mm elevation, without starting placement.
  No user Golden download or architectural fixture was modified.

Evidence is under `artifacts/interiors/fixture-placement-qa/`: overhead map,
chandelier controls, recovered furniture, stationary first-person before/map/after
and Golden drag screenshots, plus two deterministic import fixtures. Those JSON
fixtures are **not captured browser downloads**. Save project invoked the existing
export path, but this in-app browser did not return a new download file/event;
actual new export/reopen needs a normal Chrome/Edge check. Automated full-envelope
JSON round trips and actual import/refresh recovery passed.

Checks from `apps/web`: `npm run typecheck`, `npm run lint`, `npm test`
(489 tests / 60 files), `npm run build`. Backend Ruff, strict mypy (45 files) and
pytest (199 tests) passed. Existing large-bundle, Three.js shadow-map and
Starlette/httpx deprecation warnings remain. Browser render-stat snapshots are
not controlled GPU benchmarks. Real pointer-lock mouse-look/traversal and human
appearance approval remain pending.

## Changed files and next phase

- `apps/web/src/interiors/InteriorsPanel.tsx`, `CeilingStudio.tsx`,
  `CeilingPlanView.tsx`: direct editing routes and the ceiling studio/map.
- `ceilingTypes.ts`, `ceilingEditing.ts`, `ceilingFootprint.ts`,
  `ceilingEditing.test.ts` in the same directory: decorative state, guards and tests.
- `CeilingLayer.tsx`, `apps/web/src/scene/BuildingStructure.tsx`, `PlanScene.tsx`,
  `apps/web/src/app/App.tsx`: mounting transforms, selection/drag and orbit gating.
- `apps/web/src/app/projectFile.ts`, `apps/web/src/styles.css`: validated file
  boundaries and compact layout. Feature docs/backlog and QA evidence are updated.

## Main-screen and whole-plan follow-up (5 October 2026)

The visible header return, sticky ceiling actions, main-scene placement and
automatic room assignment described above were added after the initial pass.
The small map now supports the entire plan as well as the original room view.
Narrow-screen studio controls sit above the main menu, with six visible category
tabs and Close at the far right.

Eleven additional regressions cover automatic placement, stable-ID cross-room
moves with differing room elevations, settings preservation, legacy-centred and
numeric editing, walls/gaps/outside/non-finite rejection, ambiguous overlaps,
false-ceiling protection and full project round trips.

Live QA used a disposable two-room synthetic project with six existing furniture
items and a raised study:

- Main-scene placement created a Twin halo fixture at `[1434, 1826]` in Living.
  Direct dragging moved it to `[2960, 1995]`.
- A main-scene drag moved an existing Atelier alabaster fixture into the raised
  study at `[7709, 2623]`. Room reassignment retained its ID, 762 mm drop, 90°
  rotation and inactive light. Room-detail marker dragging then moved it to
  `[8687, 2009]`; those values and settings recovered after refresh.
- The whole-plan map moved that same fixture back into Living at `[1834, 1764]`.
  Clicking the gap between rooms produced a validation message. A subsequent
  map placement created Veneto at `[9626, 1987]` in the study automatically.
- Catalogue **Back to editing interiors** returned without placement. An existing
  sideboard was selected/dragged to `[4553, 80]`; furniture count remained six.
- The sticky action strip remained visible after choosing a lower chandelier
  card. Header/category/action visibility was checked at 1280 × 720 and
  600 × 900. The temporary browser viewport override was reset.
- Released-cursor first-person map selection and the header return preserved
  player coordinates `X 2.41, Y 0.89, Z 1.60 m`. The main-scene placement panel
  showed the upward-ceiling guidance; Esc cancelled placement without adding a
  fixture. Pointer-lock upward placement and actual walking remain manual QA.

Evidence and the synthetic import fixture are in
`artifacts/interiors/fixture-editing-qa/`. These are QA overlays, not reconstructed
customer measurements or captured browser exports. The previous disposable
127.0.0.1 project is restored after QA; the user's localhost/Chrome project and
Golden download remain untouched. A new normal-browser downloaded export/reopen
and pointer-lock placement/traversal still require manual acceptance.

Latest checks: `npm run lint`, `npm test -- --pool=threads` (517 tests / 61 files),
`npm run build` (includes TypeScript checking), backend Ruff, strict mypy across
45 files and pytest (199 tests), and `git diff --check`. The threads pool avoids
a Windows sandbox temporary-cache rename failure; no test config was changed.
Backend tests passed on the normal host after sandbox fixture failures/stalling.
Existing bundle-size and Starlette/httpx warnings remain.

Files in this follow-up: `App.tsx`, `InteriorsPanel.tsx`, `CeilingStudio.tsx`,
`CeilingPlanView.tsx`, `CeilingLayer.tsx`, `ceilingEditing.ts` and its tests,
new `CeilingPlacementSurface.tsx` / `ceilingScenePlacement.ts`, `styles.css`,
the backlog/handoff and these notes. Earlier uncommitted lighting/editing changes
are preserved. No structural/reconstruction rewrite, commit or push was made.

Next recommended implementation: **scoped undo/redo for furniture and ceiling
edits**. Human door, fan, chandelier/false-ceiling and room-lighting acceptance
remain separate deferred backlog items.
