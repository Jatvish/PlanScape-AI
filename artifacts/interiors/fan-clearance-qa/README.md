# Fan clearance QA — 7 October 2026

All rooms and dimensions here are authored synthetic test fixtures. These are
disposable QA projects, not customer blueprints or approved master saves. See
[CEILING_FAN_QA.md](../../../docs/CEILING_FAN_QA.md) for results and limits.

- `one-before.png` / `one-after.png`: matched one-fandelier rendering.
- `render-measurements.json`: recorded renderer/model counts, bounds, DPR and
  viewport. Use the `six-wide-*` pair for the equal-triangle comparison;
  the tighter camera retains evidence of different frustum culling.
- `perimeter-before.png` / `perimeter-after.png`: local cove/body conflict
  advice at 300 mm, then the adjusted 460 mm model. These are advisory envelopes.
- Four `*-cove.png` renders and three `fandelier-*.png` relief variants:
  representative models beneath the ceilings; `rendered-cases.json` records
  frame-readiness markers and model data. Screenshots are not human acceptance.
- `app-warning.png`: actual compact editor warning and working Undo feedback;
  `app-reopened.png`: the actual downloaded project reopened with its edited drop.
- `fan-clearance.planscape.json`: deterministic furnished input;
  `fan-clearance-downloaded.planscape.json`: actual browser export at 460 mm,
  preserving candidate, six furniture objects, rotation, light and stable IDs.
- `premiumCeilingGeometry-before.ts`: pre-batching comparison factory snapshot.
  This file is a QA source copy, not a runtime or alternate production model.

From the repository root, regenerate the input:

```powershell
node artifacts/interiors/fan-clearance-qa/create-project.mjs
```

For the shared-factory inspection harness:

```powershell
Copy-Item artifacts/interiors/fan-clearance-qa/review.html apps/web/.tmp-fan-review.html
Copy-Item artifacts/interiors/fan-clearance-qa/review.tsx apps/web/.tmp-fan-review.tsx
Copy-Item artifacts/interiors/fan-clearance-qa/premiumCeilingGeometry-before.ts apps/web/src/interiors/fanQaBaseline.ts
cd apps/web
npm run dev -- --host 127.0.0.1 --port 5175 --strictPort
```

Open `http://127.0.0.1:5175/.tmp-fan-review.html`. Select fan, relief, drop,
mounting position and before/after factory. For six fixtures, the camera widens
automatically; use that same view for both factories. Wait for the rendered
marker and further settling before reading counters. Default canvas DPR is 1;
match viewport/camera/lighting and avoid pointer interaction during a pair.
The original count capture waited five frames; the current visual marker uses
two. Browser throttling makes FPS comparisons unreliable. Full-device GPU and
normal-app shadow/lighting tests remain manual.

When finished, stop the temporary preview and remove **only these three helper
copies**. Retain the artifact originals, original user tabs and saved projects.
