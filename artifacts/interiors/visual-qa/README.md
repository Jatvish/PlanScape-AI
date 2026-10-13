# Sofa and bed appearance evidence — 7 October 2026

These are synthetic, authored test rooms and agent screenshots, not surveyed
buildings or user acceptance. See [the QA report](../../../docs/INTERIOR_VISUAL_QA.md).
The harness uses the production `FurnitureShape` adapter, bundled models and
materials, and the same HDR environment as the catalogue preview.

- `storage-bed-front.jpg`, `storage-bed-side.jpg`, `walnut-bed-side.jpg`:
  repaired cloth following the source duvet.
- `sleigh-bed-before.jpg`: piping before repair; `sleigh-bed-overhead.jpg`:
  the repaired leaning end panels and attached seams.
- `atelier_*-front.jpg`: five Mayfair variants/shapes. `serene-catalogue.jpg`
  records the sixth sofa in the actual catalogue.
- Other `*-overhead.jpg` files inspect source bedding; some headboards are
  cropped because the overhead camera was widened later. They do not prove
  complete frame acceptance.
- `storage-bed-catalogue.jpg`, `serene-catalogue.jpg`, `beds-overview.jpg` and
  `sofas-overview.jpg`: actual application previews and placed scenes.
- `beds-downloaded.planscape.json` and `sofas-downloaded.planscape.json`:
  actual browser exports, reopened through the application. Furniture, candidate
  geometry and presentation settings matched their original fixture inputs.
  Download-event monitoring timed out; filesystem files and successful imports
  provided the round-trip evidence.
- `sleigh.planscape.json` is provided for manual placement checks; the sleigh
  was visually inspected in the model harness, not imported into the main app.

Frame statistics shown in screenshots are illustrative. Updates occur once per
second and can lag a model switch. They are not a controlled laptop benchmark.
First-person mouse-look/traversal and user appearance acceptance remain pending.

To regenerate the three input projects, run from the repository root with Node
24 (TypeScript stripping is built in):

```powershell
node artifacts/interiors/visual-qa/create-projects.mjs
```

To inspect the harness, copy these two files from the repository root, then run
the frontend yourself on an unused port:

```powershell
Copy-Item artifacts/interiors/visual-qa/review.html apps/web/.tmp-realism-review.html
Copy-Item artifacts/interiors/visual-qa/review.tsx apps/web/.tmp-realism-review.tsx
Set-Location apps/web
npm run dev -- --host 127.0.0.1 --port 5175 --strictPort
```

Open `http://127.0.0.1:5175/.tmp-realism-review.html`. Stop Vite with Ctrl+C.
From `apps/web`, remove the two temporary copies afterward:

```powershell
Remove-Item -LiteralPath .tmp-realism-review.html, .tmp-realism-review.tsx
```

The agent's temporary preview was stopped and its two working copies removed.
Agent QA tabs were not kept as deliverables; tool timeouts prevented confirming
their explicit closure. The user's original preview tab was not modified.
