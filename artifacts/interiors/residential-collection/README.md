# Residential furniture evidence — 8 October 2026

26 actual bundled glTF/PBR models rendered in the background browser with local HDR and direct/contact shadows. This isolated render uses the real asset normalization; the normal product uses the existing shared FurnitureShape adapter. These are authored furniture, not retail replicas or photographic acceptance. See `docs/RESIDENTIAL_FURNITURE.md` and pending MC-70–MC-74.

- Four contact sheets and one full-size PNG per new model show final geometry/materials. A few initial asynchronous captures were stale; replaced captures were checked against their visible model label before composing the sheets.
- `release-report.json` records actual native bounds, triangle counts and material draws. No FPS or memory guarantee is inferred.
- `furnished-room.planscape.json`: four new models over the unchanged synthetic room-realism benchmark, with no fixture illumination. This is decorative test data, not a real blueprint.
- `furnished-room-edited.planscape.json` and `furnished-room-downloaded.planscape.json`: bed dragged to [2150,2421], resized to 2000 mm width and rotated 180 degrees; filing pedestal placed as item five. The latter is the real browser download. Vanity elevation stays 365 mm; other dimensions/kinds remain.
- `app-reopened.png` shows the restored synthetic room in the actual app. Placement undo/redo, catalogue and direct bed edits were also inspected. Old manual checks are unaffected.
- `review.html` / `review.mjs` record the isolated render harness; they are QA source, not production UI. They can be served from a temporary `.tmp/asset-review/` folder under apps/web with their relative script names intact. Product entry/build and its shipped screens are unchanged. This harness uses the local source imports and existing packages.

All render poses/hardware are static. Human first-person/close-up quality and intended-device performance remain pending. Both temporary browser tabs and the temporary preview were closed/stopped. No API server or provider/model call, commit or push was made.
