# Source-plan evaluation

Implemented and expanded 6 October 2026. This provides a repeatable offline evaluation command and three source cases: Vue plus two public USDA imperial plans. It does not establish general extraction or reconstruction accuracy.

## Source and scope

The initial source is `docs/references/vue_exact_measurements.pdf`: one Vue 3735 apartment sheet. Its PDF bytes and page count are verified against the case catalog before evaluation. The existing accepted visible-fact manifest supplies 25 room dimension pairs, 19 door codes, nine window codes, six vent/annotation codes and selected adjacency facts. Code coverage includes common-lobby W7 and ambiguous EXHAUST ABOVE observations; these do not establish accepted apartment apertures. Room facts exclude common lobby, staircase, shafts and external site geometry. This scope differs from the protected Golden renderer fixture; neither its geometry nor its measurement provenance is changed.

The Vue PDF does not provide a complete opening schedule, wall thickness/height or a closed global coordinate chain. Its printed facts can support label/code/dimension checks, but cannot certify opening widths, heights, offsets, exterior boundaries or complete architectural floor coverage. Two additional real imperial drawings are now bundled with the user's authorization: USDA Farm Cottage 7137 and Two-Bedroom Farmhouse 7213. Their source records, public-domain status, exact PDF hashes, relevant page and accepted measurement table are in `docs/references/public-plans/README.md`. Live model captures, contemporary/mixed-unit drawings, poorly calibrated scans and non-orthogonal/surveyed geometry remain coverage gaps.

`apps/api/app/benchmarks/plan_evaluation_cases.json` records source identity, accepted-fact paths, optional derived reference, mock input and explicit coverage gaps. Source facts are loaded only after proposal generation; they cannot supply coordinates, improve reconstruction or bypass human review.

## Running the evaluation

From PowerShell:

```powershell
Set-Location C:\Projects\planscape-ai\apps\api
.\.venv\Scripts\python.exe -m app.evaluation.plan_suite --suite --output ../../artifacts/reconstruction/real-plan-evaluation
```

This writes `index.md` and per-case JSON/Markdown reports using the catalog's disclosed observations: the Vue mock and two manual transcriptions. Reports are fully evaluated before output files are replaced. It makes no provider calls and needs no server or API key. Source/reference files are read-only. To run one case explicitly:

```powershell
.\.venv\Scripts\python.exe -m app.evaluation.plan_suite --case vue-3735 --mock --output ../../artifacts/reconstruction/real-plan-evaluation
.\.venv\Scripts\python.exe -m app.evaluation.plan_suite --case usda-7137 --recorded --output ../../artifacts/reconstruction/real-plan-evaluation
```

This writes `vue-3735.json` and `vue-3735.md` into the explicit output directory. It makes no provider calls and needs no server or API key. Running it again replaces those two reports.

To score an existing observation capture, use the plain canonical `ArchitecturalEvidence` JSON exported from the evidence workflow:

```powershell
.\.venv\Scripts\python.exe -m app.evaluation.plan_suite --case vue-3735 --evidence C:\path\to\canonical-evidence.json --output ../../artifacts/reconstruction/recorded-evaluation
```

For `--evidence`, the input is the plain canonical evidence object, not compact ChatGPT JSON, a project save or an API response envelope. `--recorded` instead reads the catalog's `RecordedObservation` envelope, including case ID, source SHA-256, explicit capture method, notes and canonical `evidence`. Bundled public captures use `manual_json` and **manual-source-transcription**; a mock cannot be relabelled as a recorded result. If importing one into the product, use only its `evidence` object through the existing advanced importer.

Filename, source type, page references, unique entity IDs and referenced entities must match the selected case. Accepted reference facts must name that source and its known primary unit. Expected room pairs and printed-length values always use canonical mm, independent of source units; absent room pairs remain null. Finite dimensions, complete pairs, unique room/length IDs, valid source pages and nonnegative code counts are checked before scoring. Independent source cases cannot reuse the same PDF bytes. Invalid inputs fail before scoring.

The report records the exact source-byte SHA-256 and canonical JSON hashes for observations and visible facts. Canonical hashes avoid differences caused only by JSON formatting or checkout line endings. A catalog capture must declare a matching source hash and case ID. This verifies its recorded association, not the origin or independence of every observation. Plain canonical evidence metadata has no source-content hash, so `--evidence` retains the explicit operator-association limitation. A non-mock provider label alone does not establish an independent or live model result.

## Initial result

The initial report under `artifacts/reconstruction/real-plan-evaluation/` is explicitly **mock-contract-only**. The supplied mock contains all accepted room labels, dimension pairs and opening codes. This checks report plumbing against one actual source PDF; it is not a live extraction experiment.

| Check | Mock result |
|---|---:|
| Accepted room labels / dimension pairs | 25 / 25 |
| Accepted door / window / vent-annotation codes | 19 / 9 / 6 |
| Resolved room candidates | 5 / 25 |
| Openings with missing measurements | 34 / 34 |

JSON and Markdown list missing/unexpected codes, dimension issues, unresolved room/opening IDs and blocking diagnostics. The five-room placement comparison remains agreement with a derived fixture, not surveyed source error. Repeated labels use the legacy evaluator's closest dimension-pair association; counts and best-pair matches do not prove instance locations. No aggregate accuracy score is produced.

## Public cases and sparse source facts

Both USDA PDFs are original six-page archival documents. Their actual floor-plan illustration is on page 3, zero-based index 2. Captures record visible space labels, only explicit printed dimensions, and one clear front-entry symbol per plan. Other opening symbols are not surveyed or claimed absent. No pixel calibration, room footprint/origin or opening dimensions are inferred.

| Case | Labels | Printed room pairs | Outer lengths checked | Resolved geometry |
|---|---:|---:|---:|---:|
| USDA 7137 | 9 | 2 porch pairs; 7 spaces unknown | 26 ft and 18 ft | 0/9 rooms |
| USDA 7213 | 11 | None; all 11 sizes unknown | 41 ft 3 in and 23 ft 11 in | 0/11 rooms |

Unknown expected room sizes are omitted from dimension scoring and listed separately. They do not become mismatches or fabricated measurements. Printed exterior lengths are compared only to uniquely identified same-page/orientation/raw-text dimension observations. Missing, ambiguous, unknown-unit and mismatched lengths are reported separately; no closest-value matching establishes their identity or room placement.

No reviewed opening-code or adjacency inventory exists for these flyers. Their recall and false-positive values are **null**, and the reports/frontend metric helper show **Not scored / n/a** rather than a perfect empty-reference score. Scored Golden categories retain their existing behavior. Converted pair equality permits only floating-point residue within `0.000001 mm`; larger actual discrepancies remain mismatches.

The bundled public observations and accepted facts share manual visual transcription. Their agreement checks source association, units and conservative reconciliation, not live detector/vision/OCR accuracy. Both layouts remain blocked without measured/reviewed room geometry. Sample, Golden, canonical floor-plan schema and the reconstruction algorithm are preserved.

## Mixed-unit repair

Room-size proposals previously multiplied every printed pair by the plan's primary unit factor. A room explicitly printed in centimetres on a millimetre plan could therefore be interpreted ten times too small. Proposals now use the pair's own declared unit, and visible-dimension errors compare values in canonical millimetres. Decimal feet use exactly `1 ft = 304.8 mm`; the existing architectural feet/inches text parser remains unchanged.

Unknown room-pair units stay unknown instead of inheriting the plan's unit. A known room pair does not clear an unknown plan-scale blocker. Existing orientation, placement, review and final-promotion gates remain intact.

## Files changed

- Runtime correction: `apps/api/app/services/reconstruction.py`, `apps/api/app/services/architectural_dimensions.py` and `apps/api/app/evaluation/evaluator.py`.
- Offline evaluation: `apps/api/app/evaluation/plan_suite.py`, `apps/api/app/benchmarks/plan_evaluation_cases.json`, `apps/api/tests/test_plan_evaluation.py`, `apps/api/tests/test_public_plan_evaluation.py` and reports under `artifacts/reconstruction/real-plan-evaluation/`.
- Source fixtures: two unchanged PDFs and source/rights README under `docs/references/public-plans/`, two reviewed fact files under `apps/api/app/benchmarks/public/` and two recorded captures under `apps/api/app/fixtures/recorded_plans/`.
- Metric presentation: `apps/web/src/evidence/evidenceTypes.ts`, `evidenceSummary.ts`, `evidenceSummary.test.ts` and `apps/web/src/app/EvidenceWorkspace.tsx`.
- Documentation: this file, `README.md`, `TESTING_STRATEGY.md`, `docs/NEW_CHAT_HANDOFF.md`, `docs/NEXT_TASKS.md`, `docs/MANUAL_CHECKS.md` and `docs/RECONSTRUCTION_ACCURACY_QA.md`. `.gitignore` excludes only the new disposable PDF-render scratch folder.

## Validation and next phase

- Backend: 270 tests passed, including the initial 26 source/unit regressions and 20 new public-source, sparse-truth, capture-binding, ambiguity and numeric-precision checks.
- Ruff and strict mypy passed.
- Frontend: 571 tests across 68 files passed, with lint, TypeScript and production build. The existing bundle-size advisory and backend test-client deprecation remain.
- Commands: `python -m pytest`, `python -m ruff check .`, `python -m mypy app tests`, `npm test -- --pool=threads`, `npm run lint`, `npm run build`, and the `--suite` CLI above.
- The CLI generated all three source-verified reports without modifying source PDFs or protected Sample/Golden fixtures. No servers or paid providers were started.

User acceptance remains pending as **MC-28 through MC-33** in `MANUAL_CHECKS.md`; the user deferred those checks.

Product follow-up: same-page source-backed door/window sizes and confirmed calibrated jamb drafts are implemented in `SOURCE_OPENING_SUGGESTIONS.md`. Dedicated schedule-page transcription/explicit links and an actual public source are now implemented in `OPENING_SCHEDULE_REVIEW.md`. The Missouri source is a separate schedule-contract fixture; it does not add a reconstruction CLI case or model accuracy score. The next backlog task is manual structural cross-checking. Broader accuracy coverage remains open for independent model captures, contemporary/mixed-unit sources and surveyed geometry. Keep unknown measurements unresolved and preserve the reconstruction pipeline.
