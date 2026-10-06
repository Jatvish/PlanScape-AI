# Drawing review QA — 6 October 2026

This fixture is authored synthetic data for interaction checks, not a customer blueprint or a claim about extraction accuracy. Its image explicitly identifies it as synthetic. The temporary API used the mock provider only.

The user explicitly authorized a temporary preview and shutdown. Frontend port 5175 and mock API port 8001 were stopped after the check; neither had a listening socket afterward. The temporary Codex tab was closed and its viewport override reset. Existing user preview ports were not stopped.

## Evidence

- `create_fixture.py`: deterministic generator for the image, canonical evidence, unplaced proposal and room-review project. Run from `apps/api` with its existing Python environment and `PYTHONPATH` pointing there.
- `synthetic-plan.png`: two 4000 × 4000 mm rooms, a D1 door and W1 window, with an explicit 4000 mm calibration line.
- `synthetic-evidence.json`: source opening regions locate symbols; room positions are deliberately absent to exercise human drawing review.
- `synthetic-review.planscape.json`: room-review save fixture with no opening additions, used to reproduce and recheck restoration of room numeric overrides.
- `downloaded-review.planscape.json`: actual Save project download copied from Downloads and reopened through Open saved project. It contains exactly two linked measured additions with IDs `manual-opening-001` and `manual-opening-002`; D1 bottom/height are 0/2100 mm, W1 bottom/height are 900/1200 mm. Widths are user clicks on calibrated pixels, not extracted exact dimensions.
- `drawing-review-wide.jpg`: measured markers and readable drawing beside suggestion/measurement controls.
- `drawing-review-narrow.jpg`: 600 px layout with controls stacked above the drawing and active redraw feedback.

## Browser observations

1. Import canonical evidence, generate layout, attach drawing, calibrate and place rooms. Prepare walls creates seven segments before opening review.
2. Select D1, enter explicit heights, click both edges. An oversized width is rejected with visible wall-bounds feedback and leaves the saved value intact.
3. Redraw in reverse edge order without adding another placement. Place W1, remove it, and replace it with retained same-type heights.
4. Full preview shows both apertures. Explicitly accept synthetic review assumptions, check issues, build and select the candidate: two rooms, seven walls, two structural openings.
5. Save project produces an actual file, although the browser automation download event timed out. The UI download message and the file in Downloads confirm the result. Reopen that file, return to Upload Plan: two linked placements and room position/dimension overrides remain.
6. Reattach the drawing, reconfirm scale, prepare walls: measured overlays return without losing values. Redraw remains at two placements after reopening.
7. At 600 px, the workspace has one grid column; controls and drawing stack without clipping. Restore default viewport afterward.

QA found a saved-review crash because room `widthMm` decisions were being restored as incomplete opening records. Restoration now checks actual opening IDs and creates complete records; regression coverage and reopen checks pass. The historical console error was recorded before the fix, with no new error after repair. A general button rule also made room overlays opaque; more specific transparent overlay rules now keep the drawing readable.

## Automated verification

In `apps/web`: `npm test -- --pool=threads` (549 tests / 66 files), `npm run lint`, `npm run build` including type checking. In `apps/api`: `.\.venv\Scripts\python.exe -m ruff check .`, `.\.venv\Scripts\python.exe -m mypy app tests`, `.\.venv\Scripts\python.exe -m pytest -q --tb=short` (209 tests). Repository: `git -c core.safecrlf=false diff --check`. All passed.

The existing bundle-size and runtime/dependency deprecation warnings remain. Real-plan registration/accuracy, multi-page review, feet/inches, every opening type, and normal-browser walkthrough remain acceptance checks. No user checklist item was marked complete by agent QA. See `docs/BLUEPRINT_OPENING_REVIEW.md` and MC-17 through MC-22 in `docs/MANUAL_CHECKS.md`.
