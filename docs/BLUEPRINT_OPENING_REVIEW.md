# Drawing-based opening review

Implemented 6 October 2026. User visual acceptance is pending in `MANUAL_CHECKS.md`, MC-17 through MC-22. The follow-on registration and coverage diagnostics are documented in `RECONSTRUCTION_ACCURACY_QA.md` with MC-23 through MC-27.

## Product flow

Upload Plan now puts **Review the plan before building** before the extraction tables. Find the layout, attach the drawing, confirm one printed length, and check room outlines. **Prepare drawing walls** creates a wall-only guide even when required door/window measurements are still missing. The source image stays local; PNG/JPEG uploads can be reused directly. PDF pages must currently be supplied as rendered images.

The drawing and opening controls sit alongside each other on wide windows and stack on smaller ones. Numbered, dashed markers identify detected symbol locations. The list uses opening codes, ordinary type names and associated room names. A marker is not a measured aperture: its region may include a door swing, lettering or other context. No symbol bounding box becomes a fabricated opening width. Before trusting wall overlays, register the proposal origin to the drawing through the explicit alignment controls; room-based proposal coordinates are not assumed to share the image origin.

Select a suggestion, review available source sizes, enter its bottom above floor and opening height in mm or feet/inches, and mark both aperture edges on one highlighted wall. Deterministic snapping derives width and distance from the wall start using the confirmed scale. A highlighted draft now requires confirmation; compare optional reference width with the drawn span before choosing either. Heights start blank; your typed heights are reused by type, while copied source sizes stay with their opening. The measured marker and fields share selection. Redraw replaces the measured placement with the same ID; Remove placement returns it to pending. Additional openings remain available through **Add a missing opening or balcony railing**. See `SOURCE_OPENING_SUGGESTIONS.md` for this 6 October follow-up.

Saved review measurements survive image reattachment. Reattach the same drawing/page and reconfirm its scale after reopening; image bytes and calibration points are still session-only. This is not a new persistence format for source images.

Saved review restoration distinguishes room dimension overrides from opening overrides. This fixes a browser-discovered crash when reopening a review containing room widths. Stale preview responses are discarded if the review changes while a request is in flight. Transparent room overlays keep the source drawing readable during opening placement.

Technical extraction tables, original constraints/provenance, benchmark tools, wall authoring and numeric opening overrides remain accessible in expandable sections. **Check for building issues** and **Build reviewed 3D model** retain the existing guarded promotion flow.

## Contracts and safety

- `ReviewedOpeningAddition` adds optional `sourceOpeningCandidateId`. Old reviews without it remain valid. It links one explicit measured replacement to one proposal opening, including required connections, without mutating evidence or the proposal. No match by repeated D1/W1 code alone is attempted.
- Invalid/missing/rejected links, duplicate replacements, incompatible detected types, invalid walls, horizontal/vertical overflow and overlapping openings block promotion. Required suggestions cannot be ignored to force a build. Sliding-door review retains its kind and code through the existing canonical door collection.
- The preview request adds `wallsOnly`, default false. True constructs an ephemeral opening/edge-free guide while retaining room/wall validation. The normal review/promotion request rejects this preview-only flag; a guide never clears final opening or balcony checks.
- Source regions are validated before display and filtered by source page. Missing regions have no invented marker; they remain selectable in the list. A page selector identifies the manually supplied PDF page; it does not render PDFs or register different pages into a common coordinate system.
- Existing schema, deterministic wall/geometry engine, renderer/collider boundary, Sample and Golden fixtures and reconstruction algorithm remain intact. The optional link extends only the human review overlay.

## Files changed for this task

- `apps/web/src/app/EvidenceWorkspace.tsx`: drawing review first, extraction details expandable, local uploaded image handoff.
- `apps/web/src/evidence/evidenceTypes.ts`: optional source opening regions already supplied by the evidence API.
- `apps/web/src/reconstruction/ProposalReviewPanel.tsx`, `SpatialRoomPlacementEditor.tsx`: drawing workspace, guide request and shared selection/placement.
- `OpeningSuggestionReview.tsx`, `blueprintOpeningReview.ts`, `blueprintOpeningReview.test.ts`: suggestion controls, safe marker/measurement helpers and regression coverage.
- `ReviewedOpeningEditor.tsx`, `graphicalOpeningPlacement.ts`, `reconstructionTypes.ts`: linked/redrawn/sliding opening review compatibility.
- `reconstructionPresentation.ts`, `reconstructionPresentation.test.ts`: restore only actual opening numeric overrides with complete field records; regression for saved room-width decisions.
- `apps/web/src/styles.css`: responsive drawing/controls, marker states and expandable details; earlier styles preserved.
- `apps/api/app/domain/reconstruction.py`, `main.py`, `services/reconstruction.py`, `tests/test_reconstruction.py`: additive review/preview contracts, link validation, replacement promotion and regressions.
- This document, `MANUAL_CHECKS.md`, `NEXT_TASKS.md`, `NEW_CHAT_HANDOFF.md`: behavior, validation and pending acceptance.

## Validation and limits

549 frontend tests across 66 files and 209 backend tests pass. Frontend lint, TypeScript checking/build, Ruff and strict mypy pass. Existing large frontend bundle, Three.js/runtime deprecation and Starlette/httpx deprecation warnings remain. Backend tests required normal temporary-directory access because sandboxed pytest fixture creation failed.

Commands run in `apps/web`: `npm test -- --pool=threads`, `npm run lint`, `npm run build` (includes `npm run typecheck`). Commands run in `apps/api`: `.\.venv\Scripts\python.exe -m ruff check .`, `.\.venv\Scripts\python.exe -m mypy app tests`, `.\.venv\Scripts\python.exe -m pytest -q --tb=short`. Repository whitespace check: `git -c core.safecrlf=false diff --check`. All passed after repairs.

After an initial automatic approval rejection citing the older stop-server preference, the user explicitly authorized a temporary preview and shutdown. Codex browser checks used a clearly labelled synthetic plan and mock-only API. They covered import, source markers, scale calibration, room placement, wall preparation, door/window two-edge placement, invalid-width feedback, reverse-edge redraw without duplicates, removal/replacement, 3D preview, guarded promotion, and the main candidate viewer. The candidate contains two rooms, seven walls and two structural openings. An actual downloaded project reopened with the measured links/room dimensions intact; image reattachment and recalibration restored the wall/measured-marker overlays, and redraw remained at two placements. A 600 px viewport stacked controls and drawing without clipping. The saved-review crash and opaque room overlays found during QA were repaired and rechecked.

Both temporary servers (5175 frontend, 8001 mock API) were stopped and verified to have no listening sockets; the temporary browser tab was closed. Evidence, the authored fixture generator, screenshots and the downloaded project are in `artifacts/reconstruction/drawing-review-qa/`. Agent QA does not close MC-17 through MC-22. Real-plan accuracy, multi-page images, feet/inches, all opening types and walkthrough acceptance remain user checks.

This release reviews existing detected evidence. It does not add a trained detector, opening-schedule OCR, calibrated automatic jamb detection, vector PDF ingestion, automatic bulk acceptance or universal plan reconstruction. Proposal coordinates with a room-based origin must be aligned to the drawing through room review before relying on wall overlays. Missing measurements remain unknown until explicitly supplied.

Next recommended phase: representative plan import/reconstruction accuracy fixtures and diagnostics, starting with scale/origin alignment and opening-detection coverage; then evidence-backed schedule/jamb proposals to reduce the remaining two-edge clicks.
