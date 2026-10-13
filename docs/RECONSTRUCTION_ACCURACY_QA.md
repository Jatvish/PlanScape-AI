# Reconstruction accuracy QA

Implemented 6 October 2026 as a focused review-diagnostics pass. This work makes source-drawing alignment and opening-coverage gaps visible to a reviewer; it does not claim that the extractor is accurate on arbitrary plans.

## What changed

Room-based proposal coordinates can now be registered to an upright source image through an explicit translation. The reviewer confirms a printed length for scale, chooses a reviewed/proposed room, and clicks that room's source top-left corner. A drawing-corner origin is available for a new layout. The mapping changes only the drawing overlay; saved room and opening coordinates remain in canonical millimetres. Changing the image, page, scale, or anchor room requires registration again.

An optional second printed-length check screens for a wrong scale or stretched scan. It measures the selected source span against the existing scale and pauses graphical placement when the difference exceeds 2% or 10 mm, whichever is larger. This is a screening check, not an accuracy guarantee, and it never rescales the model. Calibration spans under five source pixels and non-finite/out-of-range values are rejected.

Opening coverage reports placed, pending, ignored, manually added, other-page, unmarked and unresolved-required suggestions. It keys counts by source candidate ID rather than repeated opening codes. The UI states that a fully placed list does not prove detector recall or completeness. PDF pages still require a matching supplied image; automatic multi-page registration, rotation, deskew and perspective correction are future work.

Backend review validation was tightened so corrected reviewed room topology and one-to-one measured opening links clear only the stale diagnostics they actually repair. Unsupported constraints, unknown units, unresolved required openings, source uncertainty and new overlaps remain blocking. Preview-only wall guides remain ephemeral and cannot bypass final promotion gates.

## Evidence and validation

The authored backend fixture contains six synthetic observation/review cases: metric room margins, repeated opening codes, imperial quarter-turn placement, unknown source units, corrected noisy room regions and repeated labels across two pages. These cases exercise deterministic proposal/review parity and blocker behavior; they are not real-plan extractor scores. The frontend has labelled registration fixtures plus 21 focused regression tests for mapping, scale safety, marker/wall agreement, clipping, coverage and empty reviews.

Validation completed:

- 570 frontend tests across 68 files passed.
- Frontend lint, strict TypeScript/build passed; the existing large-bundle warning remains.
- Ruff and strict mypy passed.
- 224 backend tests passed.
- Browser QA used the synthetic room-origin plan and mock API. It checked registration, room overlays, wall preparation, measured opening placement, conflicting/matching second lengths, coverage counts, export/reopen and unchanged saved coordinates. Temporary ports 5175 and 8001 were stopped; the temporary tab was closed.

Artifacts, including the synthetic plan, fixture generator, screenshots and downloaded review JSON, are under `artifacts/reconstruction/alignment-qa/`. The generated plan is deliberately separate from the protected Golden fixture.

## Limits and next phase

Opening product follow-up (6 October): same-page source-backed sizes and confirmed jamb drafts are implemented; see `SOURCE_OPENING_SUGGESTIONS.md` and pending MC-34 through MC-37. Current full coverage is 612 frontend / 270 backend tests. Next product work is dedicated schedule-page capture and explicit cross-page links. Historical phase counts and next-step notes below describe their completion time.

This pass does not add a trained detector, OCR opening schedule, automatic jamb detection, vector PDF ingestion, universal page aggregation, automatic bulk acceptance or a reconstruction-pipeline rewrite. Registration and calibration are session-local. Structural correctness still depends on human review and known source facts; no accuracy percentage should be published from these synthetic cases.

Next implementation phase: collect representative real-plan fixtures with documented source facts and evaluate scale/origin alignment, room and wall error, opening coverage, exterior-edge and floor coverage. Then add evidence-backed opening schedules and calibrated jamb proposals to reduce manual edge clicks.

Follow-up on 6 October: the first source-verified offline case and mixed-unit correction are implemented in `REAL_PLAN_EVALUATION.md`. Its Vue observation set is explicitly a mock; additional independent plans, recorded observations and surveyed geometry remain outstanding. The results above describe this earlier registration phase; current backend coverage is 250 tests and manual acceptance extends through MC-30.

Further follow-up on 6 October: two actual public USDA imperial plans now have sparse reviewed facts and explicitly labelled manual captures. The suite checks printed exterior lengths without turning them into room geometry, and missing reference counts/sizes remain unscored. Current regression coverage is 270 backend / 571 frontend tests, with MC-31 through MC-33 pending. Live model and surveyed-geometry coverage remain open; source-backed drawing opening suggestions are the next product implementation.
