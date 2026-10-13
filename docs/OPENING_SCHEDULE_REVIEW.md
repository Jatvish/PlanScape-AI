# Dedicated door / window schedule review

Implemented 6 October 2026. This adds human schedule transcription and explicit links to the existing drawing review. It does not change extraction, reconciliation, canonical geometry, API review payloads or promotion gates.

## Using it

1. In **Doors & windows on your drawing**, expand **Door / window schedule on another page**. Select **Add a schedule row**.
2. Choose the page in the current drawing set, enter its sheet/schedule title and exact opening type/mark. Copy the printed width, height and sill into their labelled fields. Leave missing cells blank. Choose metric column units only when those units are written; feet/inches must retain their prime marks. Explicit units in a cell take precedence over column units.
3. Record whether these are product/nominal sizes, structural wall-opening sizes or unclear. Keep scope, frame allowance and conflicting details in the notes. Save the row as **human transcription**; it is not silently added to extracted evidence.
4. Select an opening from the drawing list. Choose the row, check its type/code and source page, then explicitly confirm the level/scope and frame allowance for this occurrence. **Link row to selected opening** creates only this link. Other openings with the same mark require their own links.
5. **Copy available sizes to fields** copies compatible, non-conflicting sizes into this opening's draft. Unknown sills/heights stay blank, including door sills. Confirm drawing scale/alignment and mark both jambs on that opening's plan page. The existing drawn/reference width choice and placement confirmation still apply.

An optional PNG/JPEG of the schedule page can be attached independently of the calibrated plan image. Fit/zoom controls and a scrolling image viewport let you inspect its text. The file stays in the browser session and must be reattached after reopening. Source-page numbering is chosen by the reviewer; attachment is not an automatic page-identity verification. Visible extracted annotation/dimension text from the chosen page is available while transcribing; arbitrary table OCR is not implemented.

## Conflicts and persistence

- Trim/case-normalized codes match exactly. D1 cannot match D10; door A cannot match window A. Raw and normalized original opening codes must agree, and the source opening needs one known page. Unknown opening types cannot acquire a schedule type automatically.
- Different readable values, or readable plus illegible values, conflict within the same page/sheet/type/code. Different pages or named scopes require explicit user choice. A chosen row also cannot hide a disagreeing same-page source size. Conflicting fields remain unknown while independently supported fields may be copied.
- A saved `apertureConfirmed` link records the user's occurrence-level check. It does not prove a nominal/product dimension equals a wall aperture. Change the row to reviewed aperture measurements only after inspecting the construction details; notes preserve the distinction.
- Changing/removing a row removes its links. Unlinking or changed source context invalidates copied session drafts and cancels a pending placement. Already confirmed openings keep their reviewed geometry until explicitly edited/redrawn. No silent resize is performed.
- Project files persist optional `openingScheduleReview` beside proposal/review. It contains raw cells, explicit unit/meaning/notes, source filename/proposal ID and links. The backend `ReconstructionReview` and normalized `FloorPlan` remain unchanged. Original evidence is never modified.
- Loading validates row fields/enums/finite page indices, unique IDs, proposal/source identity, existing source pages and compatible opening links. Invalid schedule metadata is dropped with a visible warning while preserving the structural review. Legacy projects have no schedule notes and still open. Filename/proposal/page references bind the notes; this is not a cryptographic identification of an independently attached image. The UI supports up to 1,000 rows/links.

## Actual public schedule example

The full original **Missouri S&T Solar Decathlon 2017** drawing set is retained at `docs/references/public-plans/missouri-2017.pdf`. DOE's current deliverables archive supplies it; relevant title blocks explicitly identify the project as public domain. Its SHA-256 is `8efae1358cebbb05819682dcdc1c974dcb02f93ae1fe0da9e39e4fde2fe52034`, with 83 pages.

Visually reviewed full pages: **29 / A-101** (plan, index 28), **43 / A-601** (door schedule, index 42), **44 / A-602** (window schedule, index 43). Seven labelled rows and separately recorded canonical conversions are in `apps/web/src/reconstruction/fixtures/missouri-2017-schedules.json`. All size meanings remain **unknown**; door sills are unprinted, and no mark-to-plan-instance links or surveyed apertures were accepted.

The example deliberately preserves real ambiguity: door-table widths differ from outer diagram widths, and window-table WIDTH/HEIGHT differ from some product SIZE strings and diagram dimensions. Neither set is promoted automatically. This source is an offline schedule-contract fixture, separate from the three-case reconstruction CLI suite; parser agreement with a manual transcription is not model extraction or general reconstruction accuracy.

## Files and validation

New domain helper, panel, source fixture and regressions: `openingScheduleReview.ts`, `OpeningScheduleReviewPanel.tsx`, `openingScheduleReview.test.ts`, and the schedule JSON. Integrated through `OpeningSuggestionReview`, `SpatialRoomPlacementEditor`, `ProposalReviewPanel`, `reconstructionWorkspace`, `uploadWorkspace` and styles. New documentation/source records/manual checks accompany them.

29 new regressions cover source units/unknowns, duplicate and cross-source conflicts, exact type/code/page compatibility, malformed/foreign/dangling persistence, immutable inputs, legacy/project-file restoration and seven original source rows/hash. `npm test -- --pool=threads` passes 641 tests across 71 files; `npm run lint`, `npm run typecheck` and `npm run build` pass. Backend `python -m pytest` passes 270 tests; `python -m ruff check .` and `python -m mypy app tests` pass (49 source files). Existing Vite bundle-size and Starlette/httpx test-client advisories remain. Browser QA covers explicit linking/copy, repeated marks, row-edit invalidation, independent image attachment and 460 px layout. Temporary preview is stopped, tab closed, viewport reset and the harness removed after QA. These checks do not close human acceptance.

Manual checks: **MC-38 through MC-42** in `MANUAL_CHECKS.md`, all pending. The next backlog task is manual structural review of candidate walls and balcony/exterior-edge classification against source plans; see `NEXT_TASKS.md`.
