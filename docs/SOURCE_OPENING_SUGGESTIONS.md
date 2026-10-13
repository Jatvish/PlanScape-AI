# Source-backed opening sizes and placement drafts

Implemented 6 October 2026. Review assistance for the existing drawing editor; no reconstruction algorithm, canonical FloorPlan schema, provider or promotion-gate change.

## Workflow

1. Select a door, sliding door, window or vent. Read **Sizes found in your drawing** and **Show source text and warnings**. Width, opening height and bottom above floor are separate; missing values say Unknown and contradictory values say Conflicting source values.
2. Check that the dimensions describe the structural opening rather than only the leaf/frame. **Copy available sizes to fields** copies compatible, non-conflicting values. Supply missing measurements yourself; a door does not automatically acquire a zero bottom or standard height.
3. Confirm scale, align the drawing and prepare walls on that opening's source page. Mark both jambs on one highlighted wall.
4. Review the highlighted draft. **Use drawn width** retains your two-click span; **Use reference width** centres that size between the clicks. The difference is displayed without claiming either is more accurate.
5. **Confirm placement** adds the reviewed opening. **Redraw edges** or **Discard draft** corrects it first. Bounds, height and overlap errors disable confirmation. Final 3D review still validates the complete building.

Bottom/top inputs in the selected-suggestion panel are now **Bottom above floor / Opening height**; top is their sum. Typed heights retain same-type session reuse. Copied source sizes and reference widths stay with their suggestion, so D1 does not silently fill D2. Measured additions remain editable/redrawable/removable, and their source card stays available. The separate missing-opening editor retains its own controls.

## Source matching

Reads existing canonical `annotations` and `dimensions`, without modifying them or resolving proposal fields. Requires `VISIBLE_TEXT`, an evidence ID, explicit compatible type/code, and the opening's unambiguous source page. Uses `rawText`, never `interpretation`, notes, symbol bounds, room sizes, nearest-code matching or assumed plan units.

These are **synthetic format examples**, not accepted measurements for any bundled plan:

```text
Door D1: width 900 mm; height 2100 mm; sill 0 mm
Window W1: width 1.2 m; opening height 120 cm; bottom above floor 900 mm
Sliding door SLD1: width 6′0″; height 7′0″; sill 0 mm
```

Rows name type/code, then a colon, em dash, en dash or pipe, followed by labelled fields separated by semicolons, commas or pipes. Written mm/cm/m and feet/inches (including fractions) convert to mm. Ranges, approximate/negative values and unitless numbers stay unknown.

Simple pipe- or tab-separated tables can put labelled columns in any order. Units must appear on the type heading, individual columns or individual cells:

```text
Door schedule (mm)
Code | Height | Width (cm) | Sill
D1 | 2100 | 90 | 0
D2 | 2200 | 100 | 0
```

Only explicit metric table/column units qualify bare numbers. Unlabelled `900 × 2100` pairs and inferred column order are unsupported. A schedule on another PDF page is not automatically applied. Unequal repeated values, or readable and unreadable values together, expose a field-level conflict. Equivalent converted values tolerate only floating-point residue within 0.000001 mm. Other fields may stay usable. Source IDs/page/text/uncertainty are shown.

## Boundaries and persistence

- Calibrated clicks supply wall/offset. Symbol regions remain location markers; no automatic jamb detector or inferred physical offset.
- Drafts are not counted as placed or sent to preview/promotion. Image/page/scale/alignment, wall-guide, additions, active request or rejection changes prevent stale confirmation. Refresh/reopening discards unconfirmed drafts/copy fields.
- Confirmation uses existing `ReviewedOpeningAddition`, stable measured ID and `sourceOpeningCandidateId`. Redraw replaces it. Confirmed values enter the saved review overlay; original source text stays in unchanged evidence. Width choice/calibration are not new project fields.
- Required links, unknown units, topology, bounds, overlap, exterior edges and promotion gates remain. Reference widths are not clamped to hide invalid placement.
- No provider calls, paid services, protected-fixture edits or automatic promotion. Extraction must actually return readable labelled schedule text. This is not live OCR/model accuracy, arbitrary table recognition or separate-page linking.

## Files

- `apps/web/src/reconstruction/sourceOpeningSizes.ts` and `.test.ts`: bounded parsing, matching, conversions, conflicts and boundary regressions.
- `SourceOpeningSizeCard.tsx`: source/uncertainty controls.
- `OpeningSuggestionReview.tsx` and `blueprintOpeningReview.test.ts`: scoped copying, height input and page guard.
- `OpeningPlacementDraftReview.tsx` and `.test.ts`: width choice, confirmation and validation.
- `graphicalOpeningPlacement.ts`: optional draft/reference request fields and deterministic centred-width helper.
- `SpatialRoomPlacementEditor.tsx`: draft lifecycle, highlight and confirmation.
- `ProposalReviewPanel.tsx`: passes source text and cancels placement on rejection changes.
- `apps/web/src/styles.css`: readable source/draft/opening buttons and cards.
- This note, drawing-review notes, testing strategy, handoff, backlog and manual checklist.

## Validation and next phase

41 additional frontend regressions; full validation is 612 frontend tests across 70 files and 270 backend tests, frontend lint/type/build, Ruff and mypy. Existing bundle-size and backend test-client deprecation advisories remain.

Temporary Codex browser QA used a labelled synthetic drawing and the real editor component. Checked copying, calibration/alignment, two-click draft staying unconfirmed, reference-width choice, one linked placement, no D1-to-D2 field leakage, invalid-width blocking, reset invalidation and 460 px stacking without horizontal page overflow. Fixed button contrast found during QA. Preview stopped, tab closed, viewport reset and harness removed. This is component/UI QA, not live extraction or user acceptance.

Manual acceptance is **MC-34 through MC-37** in `MANUAL_CHECKS.md`; only user confirmation closes it.

Dedicated **door/window schedule-page review** is now implemented in `OPENING_SCHEDULE_REVIEW.md`: human row transcription, explicit occurrence links/meaning checks, conflicts, safe persistence and an actual public schedule example. The next backlog task is manual structural review. Independent live-model/surveyed-geometry evaluation remains open.
