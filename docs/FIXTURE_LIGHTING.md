# Ceiling fixture illumination

Implemented 5 October 2026 in the existing decorative layer. FloorPlan,
reconstruction, measurements, openings and collision geometry are unchanged.
Earlier direct-object editing and free fixture placement changes are preserved.

## Controls and saved behavior

Open **Edit interiors → Ceiling → Edit placed fixtures**, choose a fixture,
then use **Light on**, brightness (0–200%) and colour temperature (2000–6500 K).
The same controls are available after selecting an existing fixture in 3D.
In first person, release the cursor with Esc before opening the studio; the
overhead editor keeps the walkthrough camera in place.

All eight chandeliers, the Executive graphite four-blade fan and Crystal drum
fandelier support illumination. The other two fans have no integrated lamp.
False-ceiling cove/downlight lenses remain visual elements in this phase.

Each supported new fixture starts with its light on at 100%, 3000 K. Older saves
without light metadata retain no active fixture illumination. Turning a lamp
off or setting brightness to zero removes its room light and diffuser emission.
Catalogue previews keep their demonstration glow. Duplication copies light
settings, including an older fixture's default off state. Position, drop,
rotation and all other interiors remain independently editable.

Optional `CeilingFeature.light` metadata lives in the existing project envelope
and IndexedDB recovery; no schema/version migration or new storage is needed.
Malformed explicit settings reject import with a clear error; they do not
silently drop the fixture. Legacy centred fixtures retain their settings when
normalized, and independently positioned fixtures retain their IDs.

## Rendering and limits

- One broad downward spotlight approximates each active luminaire. Sources use
  the actual mounting point, room floor elevation, effective ceiling height,
  minimum physical drop and legacy body depth. A source is placed 30 mm below
  the body to avoid opaque shades blocking their own light. Below-floor sources
  are omitted; existing head-clearance warnings remain advisory.
- Editing permits two active fixture lights with 512 px shadow maps;
  Presentation permits four with 1024 px maps. Window daylight remains a
  separate existing limit of two in Presentation.
- Room focus filters lights to that room. First person prioritizes the player's
  room, then distance. Selected/edited fixtures receive priority while the
  studio is open; remaining ties use stable IDs. Excess lamps pause in this
  view, retaining their saved on/off settings. The controls show paused status.
- Fixture shadows stay enabled, including structural walls and furniture, when
  the sun/daylight shadow toggle is off. The main toggle is explicitly labelled
  **Sun/daylight shadows**. This bounds shadow cost and reduces wall leakage;
  finite shadow-map resolution/bias is not a perfect light-transport guarantee.
- Instance-owned diffuser emission responds to the same brightness/colour
  settings without rebuilding meshes or disposing shared cached textures.

Brightness and colour are authored appearance controls, not verified lumen,
lux or spectral specifications. This is raster direct lighting, without baked
GI, true area emission, room-local reflections or physically accurate glass
caustics. Large rooms may need more coverage than the active-light limit permits.
GPU/shader compilation can briefly pause the first lighting/shadow change;
ordinary-laptop and full-apartment performance acceptance remain pending.

## Validation and changed files

17 added regression cases cover malformed settings, backward compatibility,
candidate/Golden JSON round trips, unchanged architecture/furnishings, duplication,
raised floors/edited heights, physical drop, off/zero/invalid source omission,
deterministic limits/room priorities and independent diffuser response.

From `apps/web`: `npm run typecheck`, `npm run lint`, `npm test`
(506 tests / 61 files), and `npm run build` passed. From `apps/api`: venv Python
`-m ruff check .`, `-m mypy app tests` (45 files), `-m pytest` (199 tests) passed.
The existing large frontend chunk, Three.js shadow-map and Starlette/httpx
deprecation warnings remain. `git diff --check` passed.

Focused local browser checks loaded the synthetic furnished room, toggled its
chandelier on/off, changed brightness to 200% and colour to 6500 K, and confirmed
those settings after reload. An illuminated stationary first-person view was
captured; normal-browser pointer-lock traversal and human appearance approval
remain deferred. No downloaded export is claimed: project bytes are covered by
full JSON round-trip tests. Evidence and a deterministic import fixture are under
`artifacts/interiors/fixture-lighting-qa/`. The earlier placement QA import was
restored after checking, and the temporary browser tab was closed.

New files:

- `apps/web/src/interiors/fixtureLightSettings.ts`, `FixtureLightControls.tsx`.
- `apps/web/src/scene/fixtureLighting.ts`, `FixtureLights.tsx`, `fixtureLighting.test.ts`.

Updated files:

- `apps/web/src/app/App.tsx`: capped light selection and renderer shadow enablement.
- `apps/web/src/interiors/ceilingTypes.ts`, `ceilingEditing.ts`: optional validated
  metadata, new-lamp defaults and duplication compatibility.
- `CeilingStudio.tsx`, `InteriorsPanel.tsx`: saved controls and active/paused feedback.
- `CeilingLayer.tsx`, `PremiumCeilingModel.tsx`: consistent placed-lamp emission.
- `apps/web/src/scene/PlanScene.tsx`, `RoomLookControls.tsx`: actual scene lights,
  occluder shadow flags and control guidance.
- `apps/web/src/styles.css`, this note, `ROOM_REALISM.md`, `INTERIOR_REALISM.md`,
  `NEW_CHAT_HANDOFF.md`, `NEXT_TASKS.md` and synthetic QA evidence.

Next implementation phase: **scoped interior undo/redo and clearer selection
feedback**, beginning with furniture and ceiling edits. Doors, ceiling fans,
chandeliers/false ceilings and room lighting retain separate manual acceptance
tasks. No commit or push was made.
