# Door QA evidence — 7 October 2026

This authored synthetic room uses four 900 × 2100 mm openings and one window.
It is not a measured customer blueprint. See [DOOR_VISUAL_QA.md](../../../docs/DOOR_VISUAL_QA.md).

- `handle-before.png`: hardware before repair; `handle-after.png`: connected
  plate/neck/lever after repair. The camera angle/layout changed to expose the
  connection, so these are not a pixel comparison.
- `north/east/south/west-front.png`: the fully rendered walnut/oak/charcoal/ivory
  assemblies. Each includes a frame-readiness indicator to avoid capturing a
  stale canvas after changing models in a throttled background tab.
- `north-back.png`, `west-back.png`, `north-side.png`, `north-open.png`:
  reverse details, frame depth and open swing. Preview-open is separate from
  apartment-open state.
- `reopened-catalogue.png`, `reopened-placed.png`: actual app after restoring the
  downloaded 1066.8 × 2133.6 mm ivory main-entry edit and closed-door setting.
- `doors.planscape.json`: deterministic input; `doors-downloaded.planscape.json`:
  actual browser export, reopened through the app. Event monitoring timed out;
  the on-disk file, assertions and successful import verify the round trip.

Screenshots are agent evidence, not user approval or a device performance test.
Only walnut/ivory reverse faces were visually inspected individually; all four
styles' bilateral hardware geometry is covered by regressions. Normal first-person
input/traversal remains pending.

Regenerate the input with Node 24, from the repository root:

```powershell
node artifacts/interiors/door-qa/create-project.mjs
```

For the shared-component harness, copy these two files and start your preview:

```powershell
Copy-Item artifacts/interiors/door-qa/review.html apps/web/.tmp-door-review.html
Copy-Item artifacts/interiors/door-qa/review.tsx apps/web/.tmp-door-review.tsx
Set-Location apps/web
npm run dev -- --host 127.0.0.1 --port 5175 --strictPort
```

Open `http://127.0.0.1:5175/.tmp-door-review.html`. The left panel is the actual
Door Studio; the larger view uses the production assembly model. The two views
have separate target selectors so choose the same door in both for comparison.
The large open state follows Open all apartment doors, while Preview open only
changes the small preview. Reload after editing helper source to avoid temporary
duplicate React roots during hot reload. This helper is not shipped in the app.

Stop Vite with Ctrl+C. From `apps/web`, remove the temporary copies afterward:

```powershell
Remove-Item -LiteralPath .tmp-door-review.html, .tmp-door-review.tsx
```

The agent's preview/copies and two working QA tabs were stopped/removed/closed.
The user's original preview tab was preserved.
