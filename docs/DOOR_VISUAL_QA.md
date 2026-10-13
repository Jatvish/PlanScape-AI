# Focused door appearance and resized-aperture check

Agent check completed 7 October 2026. Human acceptance remains MC-11 and MC-50
in [MANUAL_CHECKS.md](MANUAL_CHECKS.md).

## Repair and boundaries

Handle plates sat 4 mm off the leaf; levers had no neck connecting them to the
plates. The plates now touch the leaf and a short metal neck overlaps the plate
and lever on each face. The shared preview/placed model uses the repair for all
four finishes and the default finish. Hardware remains batched into the existing
material meshes, with no extra material, texture or draw-call group.

Door IDs, finish IDs, aperture/leaf dimensions, hinge convention and opening-size
validation are unchanged. Explicit design-size edits still remain separate from
source geometry and feed the validated effective plan used by walls and physics.
Closed doors remain visual-only; no new door-leaf collider, swing animation or
interaction was introduced. Architecture/reconstruction and existing local work
are preserved.

## What was checked

- All four finishes in the production model harness, with front views, reverse
  walnut/ivory views and walnut side/open/handle views. Jamb and leaf placement
  retain their existing fit; both face handles are connected.
- Actual application catalogue and compact apartment editor in a synthetic room
  with doors on four wall orientations and one window. Main-entry finishes apply.
- 1100 × 2300 mm resizing; 9000 mm width rejected for wall overflow while the
  applied geometry stayed unchanged; exact 3′6″ × 7′0″ imperial editing.
- Source-size and default-finish reset, followed by importing the actual browser
  export. It restored 1066.8 × 2133.6 mm, ivory finish and closed-door state.
  Original candidate geometry, interior/floor/wall/ceiling layers were preserved.
- Actual Rapier capsule sweeps through the widened aperture on horizontal,
  vertical and diagonal walls. The newly available route hits the original
  700 mm doorway's jamb and clears the edited 1066.8 mm opening. Tests use the
  production player capsule dimensions, wall segmentation and threshold boxes;
  they also check fitted leaf dimensions and flush floor alignment.

[Screenshots, input/export projects and the reproducible harness](../artifacts/interiors/door-qa/README.md)
record this work. The download-event waiter timed out, but the actual local file
was present and reopened successfully through the app's chooser. This is a focused
geometry/render/persistence check, not final appearance approval or a general
reconstruction accuracy result.

## Validation and remaining checks

Changed implementation: `apps/web/src/interiors/doorLeafGeometry.ts`.
Regression coverage: `doorEditor.test.ts` and new `doorTraversal.test.ts` in the
same directory. Four tests added; the focused three-file suite passes **22 tests**.

From `apps/web`, `npm run lint`, `npm test` and `npm run build` (including
`tsc --noEmit`) pass: **666 frontend tests across 73 files**. Lint was rerun after
removing temporary harness copies and finished without warnings. The existing
production bundle-size advisory remains. Frontend test TEMP/TMP used an ignored
workspace directory on Windows.

From `apps/api`, `.\.venv\Scripts\ruff.exe check app tests`,
`.\.venv\Scripts\mypy.exe app tests` and `.\.venv\Scripts\python.exe -m pytest`
pass: **51 source files checked; 287 tests**. Backend tests ran outside the sandbox
for the in-memory FastAPI client, with no API server/model calls. The existing
Starlette/httpx advisory remains. `git diff --check` passes.

The production app reported no browser errors. Existing Three.js Clock/Rapier
initialization warnings remain; API health/prompt-package requests failed because
no backend was started. Temporary harness hot reload logged duplicate-root errors
before a full reload; this was confined to the helper. Hidden QA tabs throttled
frame rendering, so screenshot fps counters are not performance benchmarks.

Normal-browser first-person mouse-look/physical traversal and intended-laptop
performance remain manual checks. A capsule sweep does not establish controller
input behavior or full-apartment traversal. User appearance acceptance stays open.

The temporary port-5175 frontend was stopped, both app/model QA tabs closed and
both temporary frontend harness copies removed. The user's original browser tab
and port-5173 projects were preserved. No commit or push.

Next focused phase: **ceiling fans — false-ceiling clearance and fandelier
performance check**, separate from Doors and human acceptance.
