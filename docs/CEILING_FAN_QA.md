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

Human fan appearance approval and normal Chrome/Edge mouse-look/traversal at the
default and edited heights/drops, including fandelier GPU profiling and reviewed
false-ceiling clearance. Fans are stationary, light lenses are emissive only,
and automatic fan/ceiling clearance remains unimplemented. After fan acceptance,
continue the separate false-ceiling/chandelier check. Doors remain a separate
pending approval/interaction task in `NEXT_TASKS.md`.
