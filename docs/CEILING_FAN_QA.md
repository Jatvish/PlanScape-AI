# Ceiling fans — focused appearance and placement check

Checked 5 October 2026. This pass retains the four existing designs and their
saved IDs. It does not change reconstruction, source measurements, structural
colliders, the normalized floor-plan schema, or the furniture catalogue.

## Findings and focused repairs

- Ceiling-feature placement omitted `room.floorElevation`, although the actual
  ceiling surface includes it. `ceilingPlacement.ts` now shares the room-surface
  calculation. Detailed models mount at that plane; retained legacy models keep
  their drop-relative origin. Rooms at elevation zero retain their placement.
- All fan downrods stopped 2 mm short of the canopy. Their endpoints now overlap
  the canopy socket and motor fitting slightly, including at minimum drop.
- Blade screw heads floated above the airfoils. They now seat into the blades,
  with the slots on their exposed heads.
- The fandelier glass prisms stopped short of the retaining rings. Their height
  and centre now come from the two ring positions, with a small seated overlap.

The existing manufactured bodies, radial blade spacing, finishes and fixed mesh
sizes remain. Drop moves the rotor/body and changes suspension length; it does
not stretch blades, motor housing or glass. Drops below 240 mm still render at
the existing 240 mm minimum, as explained by the studio.

## Browser checks and evidence

Used the existing `apps/web/src/fixtures/room-realism-qa.planscape.json`: an authored
synthetic 6 × 6 m room, with six furnishings. These dimensions are QA data, not
measurements inferred from a customer blueprint. The in-app browser used
`http://127.0.0.1:5173/`, separate from the usual `localhost` recovery origin.
No user Golden download was overwritten or imported for this check.

| Design / saved ID | Appearance and placement checks |
| --- | --- |
| Aero / `three-blade-fan` | Three swept wood blades, bronze housing; default 360 mm drop at the source height, then edited drop/height, overview and first person. |
| Executive / `four-blade-fan` | Four graphite blades and opal lens; same furnished-room first-person viewpoint and reopened overview. |
| Heritage / `palm-leaf-fan` | Five broad rounded wood paddles; same viewpoint and reopened overview. |
| Fandelier / `fandelier` | Five compact blades enclosed by connected glass/bronze drum; same viewpoint and reopened overview. |

Live imperial entry `2′6″` converted to 762 mm. Each design was exported through
the main-menu Save project button at 762 mm drop and 3000 mm displayed height.
The downloaded files were copied to `artifacts/interiors/ceiling-fan-qa/` and
reopened through Open saved project. Their JSON was independently compared:
one correct fan, unchanged promotion/source data and furnishings, and retained
drop/height. Refresh recovery also restored the final fandelier project.

Evidence in that directory: four `*-first-person.png` screenshots, four
`*-reopened-overview.png` screenshots, the initial `aero-overview.png`, and four
named `.planscape.json` QA exports. These saves are disposable synthetic test
projects, not approved customer/master files. The original benchmark fixture
was not edited.

First-person checks used a stationary spatial start, released cursor, visible
ceiling, and editor access. Pointer-locked mouse-look, WASD traversal and human
appearance approval were **not verified** in Chrome/Edge during this pass; only
the in-app browser was connected. Do not equate camera-mode rendering with a
complete traversal check.

## Validation

Files changed in this pass:

- `apps/web/src/interiors/CeilingLayer.tsx`
- `apps/web/src/interiors/ceilingPlacement.ts` (new)
- `apps/web/src/interiors/ceilingPlacement.test.ts` (new)
- `apps/web/src/interiors/premiumCeilingGeometry.ts`
- `apps/web/src/interiors/premiumCeilingGeometry.test.ts`
- `docs/CEILING_FAN_QA.md` (new), `docs/NEXT_TASKS.md`,
  `docs/NEW_CHAT_HANDOFF.md`, `docs/INTERIOR_REALISM.md`
- New screenshots and downloaded synthetic projects under
  `artifacts/interiors/ceiling-fan-qa/`

- New hardware continuity tests reproduced five failing cases before repair.
- Added 14 regressions covering hardware joins, all fan types, minimum/extended
  drop, raised room floors, explicit/default heights, legacy origins and complete
  project parsing with saved height/drop and preserved furnishings/source.
- `npm run typecheck`, `npm run lint`, `npm test` (471 tests / 59 files), and
  `npm run build`: passed from `apps/web`.
- Backend Ruff, strict mypy (45 files) and Pytest (199 tests): passed.
- Download comparison: all four saved projects passed.
- `git diff --check`: passed.

Existing build-size, dependency deprecation and Starlette/httpx warnings remain.
The fandelier's refractive glass showed a higher render cost: brief first-person
readouts around 14–42 fps, and later overview readouts around 56–68 fps on this
session. These are observations, not a controlled hardware benchmark. Profile
transmission/draw calls on ordinary devices before performance acceptance.

## Exact next recommended phase

The 7 October follow-up below supersedes the earlier clearance/performance next
step. Human fan appearance approval and normal Chrome/Edge mouse-look/traversal
remain open. Light-equipped fan illumination is now implemented separately;
false-ceiling lenses remain visual. Fans are stationary. Doors remain a separate
pending approval/interaction task in `NEXT_TASKS.md`.

## 7 October follow-up: local spacing and drawing submissions

This is agent QA using authored synthetic rooms, not a measured customer plan
or human/device acceptance. Evidence and reproducible inputs are under
`artifacts/interiors/fan-clearance-qa/`.

### Focused changes

- `fanClearance.ts` computes conservative swept blade/body envelopes from the
  production fan meshes and checks their projected disks against the actual
  triangulated relief at the mounting point. The editor supplies the same
  wall-fitted room used by `CeilingLayer`; cove/oval recesses are not treated as
  solid panels filling their entire bounding rectangle.
- A tight envelope produces an estimated minimum **Fixture drop** with a
  20 mm visual inspection allowance, rounded up to 10 mm. This is not a safety
  specification or exact solid collision test. No placement is changed
  automatically. Canopy/downrod attachment is excluded and needs separate
  inspection. Legacy ceilings/nonrectangular fitted relief remain unknown and
  keep manual-review guidance; existing wall/head-height advice remains.
- `premiumCeilingGeometry.ts` replaces 24 separate motor vents with one
  instanced mesh, and the fandelier's 44 glass prisms with one instanced mesh.
  Geometry, transforms, materials (including 0.82 glass transmission), IDs,
  lamp settings and manufactured drop behavior stay intact. Instance GPU
  resources are disposed alongside factory-owned geometry/materials/textures.
- Browser QA found compact toolbar buttons inherited `pointer-events: none`
  from the panel. `.interior-edit-tools` now explicitly receives pointer events.
  Before repair, a click reached the canvas; after repair Undo restored the
  300 mm drop/warning and Redo restored 460 mm with feedback in the editor.

### Controlled renderer comparison

The same local environment, camera per pair, 1212 × 560 canvas, DPR 1, 6 m room,
220 mm cove and fixed 12-box synthetic clutter were used. There are no shadow
passes or fixture-light changes in this harness. The capture sampled renderer
statistics after five completed-frame callbacks to allow initialization to
settle. Counts include the glass transmission pass; they are not GPU timings.

| Scene | Drawing calls before → after | Submitted triangles before / after |
| --- | --- | --- |
| One fandelier | 232 → 143 | 69,036 / 69,036 |
| Six fandeliers, all bodies in view | 1,168 → 634 | 354,028 / 354,028 |

Each fandelier retains **28,768 visible-model triangles**, with **112 → 46
mesh objects**. Bounds differ by at most 0.000003 mm from instance-matrix
float precision. The six-fixture drawing-call reduction is about 45.7%; it is
not a claim of the same percentage FPS gain. Transmission, apartment geometry,
materials and real shadows can still dominate GPU cost.

The first tighter six-fixture camera gave 1,072 → 570 calls but different
submitted triangles (337,204 / 342,388): individual-versus-batch frustum culling
differs near the image edge. That run is retained in `render-measurements.json`
as diagnostic evidence; the widened, equal-triangle pair is the controlled
comparison above. Current reproduction harness marks visual readiness after
two frames; let it settle further before recording performance counters.

### Browser and save checks

- Rendered all four fan designs at 500 mm drop beneath the cove; rendered the
  fandelier beneath coffered, walnut-slat and oval relief as well. Screenshots
  are listed in `rendered-cases.json`. This is seven representative cases,
  not the full 16-design visual matrix.
- In the inspection room, centre fandelier/cove at 300 mm had a 63 mm envelope
  gap. Near the perimeter, the estimate was −132 mm and suggested 460 mm;
  at 460 mm it became 28 mm and the warning disappeared. At the 240 mm physical
  minimum the centre cage has only about 3 mm below the backing, so it also
  triggers inspection advice. These are model estimates, not retail dimensions.
- Actual furnished app input retained six furniture items. Its overhead and
  main-scene editors both showed the warning and accepted 460 mm. After the CSS
  repair, actual Undo/Redo restored the corresponding drop/advice and feedback.
- Exported through **Save project**, copied the actual downloaded file into
  the evidence directory, and reopened it through **Open saved project**.
  Compared unchanged source candidate/furnishings and retained fan ID, X/Y,
  90° rotation, 460 mm drop, enabled 70% lamp and 3000 K. Download-event tracking
  was not used; the on-disk file and successful browser import verify the round trip.
- Temporary port-5175 preview stopped; both agent QA tabs were closed, three
  frontend helper/baseline copies removed, and the original user tab preserved.
  No API server/model request, source-fixture rewrite, commit or push occurred.

### Validation and limits

Changed application files: new `fanClearance.ts`/`fanClearance.test.ts`,
`premiumCeilingGeometry.ts`/`.test.ts`, `ceilingEditing.ts`, `CeilingStudio.tsx`
and `styles.css`; updated this note, handoff, task/manual lists and QA artifacts.
All pre-existing working-tree changes were preserved.

- 12 new clearance regressions cover all fan types, local recess/perimeter,
  advice application, all detailed relief styles, translated/raised rooms,
  physical minimum, unknown legacy relief and retained head-height warnings.
- One new performance/resource regression retains exact triangle counts,
  prism positions/bounds, a glass raycast/instance hit and GPU disposal. Existing
  tests now check every instanced prism still meets both rings and materials
  stay unchanged.
- Frontend: **679 tests / 74 files** passed; the 35-test geometry file was rerun
  after adding the raycast assertion. ESLint and TypeScript/build pass.
- Backend: Ruff, strict mypy (**51 files**) and **287 tests** pass. Sandboxed
  FastAPI client runs stalled; the normal-host run completed in 29 seconds.
- Existing large-bundle, Three Clock/Rapier-init and Starlette/httpx advisories
  remain. Two duplicate-root messages occurred only while hot-reloading the
  disposable harness; the actual app had no browser error logs. Backend upload
  endpoints were unavailable because no API server was started for this interior QA.

Human appearance, real-browser pointer lock/WASD and intended-device GPU/frame
rate checks remain **MC-12/MC-14/MC-51/MC-52/MC-53**, all unchecked. Fans are
stationary, spacing is conservative advice, and mounting is not validated.
The next focused agent phase is **false-ceiling/chandelier appearance, body and
suspension placement across room sizes/drop**, followed by actual save/reopen
and render-cost checks. Keep the user's manual acceptance deferred.
