# PlanScape AI

**Turn a floor plan into a 3D home you can walk through and furnish, in the browser.**

**[Open the live demo](https://jatvish.github.io/PlanScape-AI/)** · runs in a desktop browser, no sign-up

![Furnished room in the PlanScape AI overview](artifacts/interiors/atelier-collection/product-room.png)

| Walk through in first or third person | Multi-storey buildings with stairs |
| --- | --- |
| ![Third-person walkthrough of a sample apartment](artifacts/human-avatar/apartment-third-person.jpg) | ![Top view of an upper floor with a U-shaped stair](artifacts/building/per-floor-interiors/upper-floor.png) |

### What it does

- **Plan to 3D:** upload a PDF, PNG or JPEG plan. An AI vision model (OpenAI, Gemini or a local Qwen model) reads rooms, printed dimensions, doors and windows as structured evidence. A person reviews it, and only then does the app build the 3D model.
- **Measurement first:** geometry is generated deterministically from a validated floor-plan schema in millimetres (1000 mm = 1 metre in the scene). The AI never draws the building itself, and unknown dimensions stay marked as unknown instead of being guessed.
- **Walk through it:** first- and third-person modes with WASD, mouse look, gravity and wall collisions (Rapier physics), plus an adjustable person height.
- **Furnish it:** an interior studio with 300+ furniture, kitchen, bathroom and lighting models, wall and floor finishes, false ceilings, undo/redo and portable project saves.
- **Go multi-storey:** stack floors at real elevations and connect them with straight, L- or U-shaped stairs you can climb.

### Built with

React 19 · TypeScript · Three.js / React Three Fiber · Rapier physics · Vite · FastAPI · Pydantic · Python 3.12 · Vitest and pytest (1,200+ frontend and 400+ backend tests)

### About the live demo

The demo is the web app on GitHub Pages, published automatically from `main`. The sample and Golden apartments, the interior studio and the walkthrough all work there. Plan upload and AI extraction need the FastAPI service, which isn't hosted for the demo; see [Install and run](#install-and-run) to try them locally.

---

The **Floors & stairs** button opens the [multi-storey structural workspace](docs/MULTI_STOREY_STAIRS.md). Add/import floor structures at explicit elevations, align them with X/Y offsets and quarter-turn rotation, and connect adjacent levels with straight, L-shaped or U-shaped stairs. A top-view overlay helps check alignment; inspect one/all floors and walk between them. Save/Open building uses portable `.building.json` files. Labelled concept examples are included. The existing apartment and its interior editor remain available through Back to apartment; each floor now has its own furniture, wall/floor finishes and ceiling fixtures through the visible Edit floor interiors control. Top view helps place and drag objects. See [per-floor interiors](docs/PER_FLOOR_INTERIORS.md).

PlanScape AI converts normalized, measurement-aware floor-plan data into deterministic 3D building geometry. Phase 4A adds source-plan ingestion and architectural-evidence extraction. Phase 4B adds deterministic, reviewable reconstruction proposals and guarded creation of a new normalized candidate; authoritative geometry still comes only from validated `FloorPlan` data.

## Current status

The accepted Phase 2 frontend provides both an orbiting overview and a first-person traversal slice. Phase 3A adds deterministic non-zero-sill window and vent structure. Phase 3B adds non-structural window frames/glazing, vent grilles, static partially open door/SLD assemblies, and descriptor-driven exposed-edge railings with matching safety colliders. Phase 4A adds a separate FastAPI ingestion service, strict versioned `ArchitecturalEvidence`, deterministic offline mocks, a manually authored Golden visible-evidence benchmark, and a developer evidence-review UI. Phase 4B consumes validated evidence through a strict `ReconstructionProposal 1.0`, field-level provenance, deterministic room/wall/opening reconciliation, a separate human-review overlay, translation-aligned evaluation, safe overview preview, stable JSON export, and guarded creation of a CANDIDATE. Candidate projects can be saved locally and reopened, including their separate interior-furniture layer. Sample and Golden remain frozen selections.

GOLDEN is the default and renders the `Vue 3735 Golden Apartment`, reconstructed from `docs/references/vue_exact_measurements.pdf`. Printed room dimensions are exact transcriptions; global placement, wall thickness, ceiling height, and opening dimensions include explicitly documented derived or estimated values. The fixture contains 25 dimensioned spaces, 2 circulation polygons, 54 canonical wall centerlines, 25 doors, 8 structural windows, 5 structural vents, and 7 small diagnostic-backed non-room floor supports. A separate finite continuous developer-ground box covers the world beneath and around the apartment but is not PDF-derived architecture. See `GOLDEN_PLAN_SPEC.md` for the opening inventory, wall/floor audits, connected-void inventory, internal/external connectivity, viewer state, and evidence ledger.

Phase 4B remains a conservative rectangular-room reconstruction vertical slice, not general blueprint reconstruction. Rooms with normalized image regions can be placed deterministically from evidence constraints. Dimensioned manual imports without those regions can instead use an explicit human spatial-calibration overlay; the resulting coordinates are review decisions, not AI evidence. The reviewer may edit a rectangular footprint in feet/inches or millimetres, trace an incomplete or missing rectangular space, attach an explicitly measured door, window, wall opening, or vent to a generated wall, add a measured structural wall, and explicitly classify an exterior edge. Only an explicitly reviewed exposed exterior wall becomes a curb, visible railing, and matching safety collider. Unsupported geometry remains unresolved, and opening size or location is never inferred from D/W/V codes. A small manual furniture catalogue is available only after candidate promotion and stays separate from canonical architectural evidence. Also not included: arbitrary room polygons, inferred balcony exposed edges or railings, automatic opening placement, stairs or multiple storeys, furniture physics, arbitrary 3D asset import, authentication, a database, cloud storage, or billing.

## Requirements

- Node.js 20.19+ or 22.12+ (Node.js 24 is also supported)
- npm 10 or newer
- Python 3.12.x for the API (the backend package deliberately excludes 3.13+ until validated)

The implementation was developed with Node.js 24, npm 11, and Python 3.12.

## Install and run

Create and start the backend from the repository root in terminal 1:

```powershell
cd apps/api
python -m venv .venv
.venv\Scripts\python.exe -m pip install --upgrade pip
.venv\Scripts\python.exe -m pip install -e ".[dev]"
Copy-Item .env.example .env
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

`PLANSCAPE_VISION_PROVIDER=mock` is the safe default. It is deterministic and makes no external request. For live extraction, select `openai` with `OPENAI_API_KEY`/`OPENAI_VISION_MODEL`, `gemini` with `GEMINI_API_KEY`/`GEMINI_MODEL`, or `local_qwen` with a loaded multimodal model in LM Studio. Every adapter returns the same validated `ArchitecturalEvidence 1.0`. Never commit `.env`.

Start the frontend in terminal 2:

```powershell
cd apps/web
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

In the UI:

- Use **Sample/Golden** to select the frozen normalized plans. After an explicitly reviewed promotion, a separate **CANDIDATE** selection appears. Changing plans safely returns to Overview and remounts the scene.
- Use **Overview** for orbit controls and the grid, axes, and ceiling toggles.
- Keep **Room labels** enabled while checking the Golden reconstruction against the PDF.
- Enable **Openings** in Overview to show compact code/kind labels for doors, windows, and vents; it defaults off.
- Keep **Assemblies** enabled to show Phase 3B frames, glazing, grilles, static door/SLD panels, and exposed-edge railings. The toggle is visual only; safety colliders remain active.
- Choose **First person**. For GOLDEN, Overview remains visible in start-selection mode: click a valid room floor, choose North/East/South/West, then select **Start here**. No room dropdown is required. SAMPLE enters directly because it has one spawn. Once first person is active, click the 3D viewport to capture the pointer. The player uses a 5′10″ (1.778 m) physical capsule and a realistic 1.67 m eye height.
- Use **Shadows: Off/On** in either viewer mode. Shadows default to off while scene lighting remains enabled.
- Move with `W`, `A`, `S`, and `D`; hold left `Shift` to sprint at `5.0 m/s`; look with the mouse; press `Esc` to release the pointer.
- Choose **Overview** to leave first-person mode and restore the overview camera.
- On a candidate in Overview, choose **Edit interiors** to browse customizable furniture, authored fixed-finish premium furniture, household appliances, and decor. Choose a catalogue item and click the plan, drag a selected item to move it, then edit its width, depth, height, elevation, plan position, or quarter-turn rotation. Use the **Units** dropdown to display and enter either millimetres or feet/inches such as `5′10″` or `5'10"`; PlanScape converts the input and stores canonical millimetres. These values are bounding dimensions; the visible procedural model is not treated as a cuboid or architectural evidence. Furniture does not receive a player collider in this MVP.
- The **Wall finishes** category is a non-structural wall-surface editor. Choose **Bucket fill** to fill the visible wall face or its current divider-defined section, **Select area** to drag a rectangular finish region, or add movable vertical/horizontal dividers for stripes and panels. Gold divider guides can be dragged after placement. Finish panels are stored in wall-relative millimetres and clipped against deterministic wall solids, so they do not cover structural openings or change wall/collider geometry.
- Golden remains a frozen validation fixture. To furnish it without changing its structure, select **Golden**, choose **Download Golden interior project**, then use **Open saved project** to load the downloaded `.planscape.json`. The reopened Golden project exposes **Edit interiors** and saves only a separate furniture overlay; it does not upload a blueprint or alter the built-in Golden fixture.
- Choose **Save project** to download a versioned `.planscape.json` containing the active editable candidate or Golden interior overlay, furniture, and wall finishes. **Open saved project** restores them. Older project files without `interiors` or `wallFinishes` remain supported and open with empty overlay layers.
- Choose **Upload Plan** to open the evidence workflow. Extract and inspect source evidence first, then explicitly choose **Generate reconstruction proposal**. Review resolved/unresolved rooms, constraints, canonical walls, ranked opening parents, field provenance, blockers, and independent Golden proposal metrics. If dimensions exist but placement does not, load a local blueprint image in **Human spatial calibration**, calibrate one known length, orient and place each rectangular room, or draw an incomplete/missing rectangular footprint. Footprint sizes accept architectural input such as `11′0″` and canonical input such as `3352.8 mm`. In **Add doors, windows, and vents**, choose **Generate walls now** to derive stable wall IDs directly from the reviewed room footprints. Then select a wall and enter measured structural-opening geometry; the same section can open the refreshed 3D preview. Promotion stays disabled until reviewed geometry and openings are valid, wall estimates are accepted, and the proposal is explicitly accepted. Successful promotion creates a separate CANDIDATE without overwriting Sample or Golden. **Return to 3D viewer** keeps the upload and review workspace mounted in memory, so reopening **Upload Plan** restores the current session’s evidence, proposal, placements, openings, and validation state. A full page refresh still starts a new session. A candidate with at least one validated reviewed door supports the same spatial start-point validation and first-person controller as Golden; a candidate with no door remains overview-only to avoid presenting a sealed layout as traversal-ready.

The development server proxies `/api` to `http://127.0.0.1:8000`. Set `VITE_API_BASE_URL` only when the API is served elsewhere. FastAPI permits only the configured local origins. Uploaded bytes are processed in memory and are not persisted by default; selecting **Save development JSON explicitly** writes only validated evidence JSON to the configured development output directory.

ChatGPT subscriptions are not used by this application. A real OpenAI provider call requires separate OpenAI API credentials and API billing.

## Checks and production build

Run these commands from `apps/web`:

```powershell
npm run typecheck
npm test
npm run lint
npm audit --audit-level=high
npm run build
npm run audit:loading
node --test scripts/build-load-report.test.mjs
npm run preview
```

`npm run build` writes the production application to `apps/web/dist`.

The loading audit requires that build and measures the complete static JavaScript import graph, including shared chunks. Optional studio/review/Beta/walkthrough code loads on request. Measured results, loading recovery and pending MC-113–116 are in [PERFORMANCE_LOADING.md](docs/PERFORMANCE_LOADING.md).

Apartment overviews/previews also render on demand, and static shadow maps are reused during camera movement. The furnished rendering benchmark, refresh rules and pending MC-117–120 are in [PERFORMANCE_RENDERING.md](docs/PERFORMANCE_RENDERING.md).

Run backend checks from `apps/api` with the Python 3.12 virtual environment:

```powershell
.venv\Scripts\ruff.exe check app tests
.venv\Scripts\mypy.exe app tests
.venv\Scripts\pytest.exe
```

The API exposes:

- `GET /health` — reports the configured provider, model identifier, and whether
  the provider is configured; `local_qwen` also reports endpoint reachability and
  configured-model availability; it never reports an API key
- `POST /api/plans/evidence` as multipart form data (`file`, optional `evaluate_golden`, optional `save_result`)
- `POST /api/plans/evidence/evaluate-golden` with a validated `ArchitecturalEvidence` JSON body
- `POST /api/plans/reconstruction-proposals` with `{ "evidence": ArchitecturalEvidence }`
- `POST /api/plans/reconstruction-proposals/evaluate-golden` with a `ReconstructionProposal`
- `POST /api/plans/reconstruction-proposals/review` with `{ "proposal", "review" }`
- `POST /api/plans/reconstruction-proposals/promote` with `{ "proposal", "review" }`; returns HTTP 409 with structured blockers when not promotable

### Provider diagnostics and local retest

Provider failures use a safe JSON contract with `code`, `message`, `provider`,
`retryable`, and nullable `requestId`. The server logs only those safe fields.
Authentication, billing/quota, unavailable model, rate limit, timeout, malformed
structured output, missing configuration, and other upstream failures remain
distinct. Neither responses nor logs contain the API key or full upstream request.

The Gemini adapter uses the official `google-genai` SDK. It sends each existing
normalized page image with the versioned architectural-evidence prompt, requests
schema-constrained JSON, and validates the result through the same Pydantic
`PageEvidencePayload` boundary before deterministic page merging.

The dedicated `local_qwen` adapter uses LM Studio's loopback OpenAI-compatible
API. It submits the same existing processed PNG page and accepted extraction
prompt to the configured model, requests JSON-only output, and validates the
result strictly as `PageEvidencePayload`. If the first response is malformed or
schema-invalid, it makes exactly one repair request with a concise validation
summary and the same image. A second failure returns
`STRUCTURED_OUTPUT_INVALID`; invalid fields are never silently removed. One
whole upload is processed at a time, pages remain sequential, SDK retries are
disabled, and no temporary page files or cloud requests are created.

Test deterministic mock mode first from `apps/api`:

```powershell
Copy-Item .env.example .env -Force
# Confirm .env contains PLANSCAPE_VISION_PROVIDER=mock
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

In another terminal from the repository root:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
curl.exe -sS -F "file=@docs/references/vue_exact_measurements.pdf;type=application/pdf" http://127.0.0.1:8000/api/plans/evidence
```

Expected health fields are `provider: mock`,
`model: mock-architectural-evidence-v1`, and `providerConfigured: true`. The
Golden upload must return HTTP 200 without any API key.

Only after mock mode passes, test live OpenAI mode. Stop the API, edit the local
uncommitted `apps/api/.env`, set `PLANSCAPE_VISION_PROVIDER=openai`, set
`OPENAI_VISION_MODEL` to a model available to the API project, and place the API
key in `OPENAI_API_KEY`. Restart uvicorn, then run:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
curl.exe -sS -F "file=@docs/references/vue_exact_measurements.pdf;type=application/pdf" http://127.0.0.1:8000/api/plans/evidence
```

Health must show `provider: openai`, the configured model, and
`providerConfigured: true` without showing the key. If the request fails, retain
the returned `code` and `requestId` for diagnosis. A missing key deliberately
keeps the API running, reports `providerConfigured: false`, and returns HTTP 503
with `PROVIDER_NOT_CONFIGURED` on extraction.

Gemini uses the equivalent local workflow. Stop the API, set
`PLANSCAPE_VISION_PROVIDER=gemini`, provide `GEMINI_API_KEY`, and select an
available `GEMINI_MODEL` in the uncommitted `apps/api/.env`. After restarting,
`/health` must show `provider: gemini`, the selected model, and
`providerConfigured: true` without exposing the key. Submit the same multipart
request shown above. Missing credentials return `PROVIDER_NOT_CONFIGURED`;
authentication, quota, model access, rate limits, timeouts, structured-output
validation, and upstream errors retain the shared safe diagnostic contract.

### Local Qwen through LM Studio

LM Studio provides a free, private local path for development. On a laptop with
approximately 8 GB of VRAM, prefer a multimodal **Qwen2.5-VL 7B Instruct** model
in a 4-bit quantization, or another LM Studio-compatible multimodal Qwen 7B
model. Use the exact model identifier reported by LM Studio; do not copy a
possibly different example filename. Avoid 32B and 72B variants on this class of
laptop.

Setup checklist:

1. Install LM Studio.
2. Download a multimodal Qwen vision-instruction model suitable for the laptop.
3. Prefer a 4-bit quantized 7B model.
4. Load the model in LM Studio.
5. Start LM Studio's local API server.
6. Confirm the base URL is normally `http://127.0.0.1:1234/v1`.
7. Run `Invoke-RestMethod http://127.0.0.1:1234/v1/models` and copy the exact
   loaded model `id`.
8. Update the uncommitted `apps/api/.env`:

   ```dotenv
   PLANSCAPE_VISION_PROVIDER=local_qwen
   LOCAL_VISION_BASE_URL=http://127.0.0.1:1234/v1
   LOCAL_VISION_MODEL=<exact id returned by /v1/models>
   LOCAL_VISION_API_KEY=lm-studio
   LOCAL_VISION_TIMEOUT_SECONDS=300
   ```

9. Restart FastAPI.
10. Verify `Invoke-RestMethod http://127.0.0.1:8000/health`. Expect
    `provider: local_qwen`, the configured model, `providerConfigured: true`,
    `endpointReachable: true`, and `modelAvailable: true`.
11. Upload a plan through the UI or submit the Golden PDF from the repository
    root:

    ```powershell
    curl.exe -sS -F "file=@docs/references/vue_exact_measurements.pdf;type=application/pdf" http://127.0.0.1:8000/api/plans/evidence
    ```

The local provider deliberately accepts only a loopback HTTP `/v1` endpoint.
If LM Studio is stopped, extraction returns the safe actionable
`LOCAL_PROVIDER_UNREACHABLE` error. If the configured ID is absent from
`GET /v1/models`, extraction returns `PROVIDER_MODEL_UNAVAILABLE`; the server
never chooses a different model automatically. PDF pages are rasterized by the
existing PDFium path, while PNG/JPEG uploads use the existing Pillow path. The
provider receives normalized page images, not raw PDFs, and multi-page evidence
uses the unchanged deterministic merger.

Local extraction is free and private, but it is typically slower than cloud
providers, may have lower or inconsistent evidence-extraction accuracy, and may
need its single JSON repair pass. It can use substantial GPU memory, system RAM,
power, and cooling capacity. A schema-valid response proves contract compliance,
not architectural accuracy; inspect evidence, uncertainty, and warnings before
reconstruction.

Environment variables in `apps/api/.env.example`:

- `PLANSCAPE_VISION_PROVIDER`: `mock` (default), `openai`, `gemini`, or `local_qwen`.
- `OPENAI_API_KEY`: required only for the real provider; never expose it to Vite.
- `OPENAI_VISION_MODEL`: configurable vision/structured-output model identifier.
- `GEMINI_API_KEY`: required only for Gemini; never expose it to Vite.
- `GEMINI_MODEL`: configurable Gemini vision/structured-output model identifier.
- `LOCAL_VISION_BASE_URL`: loopback LM Studio OpenAI-compatible `/v1` endpoint.
- `LOCAL_VISION_MODEL`: exact loaded model identifier returned by `/v1/models`.
- `LOCAL_VISION_API_KEY`: compatibility value; defaults to `lm-studio` and is not
  a real secret.
- `LOCAL_VISION_TIMEOUT_SECONDS`: local inference timeout; defaults to 300 seconds.
- `PLANSCAPE_MAX_UPLOAD_BYTES`: request upload limit; defaults to 20 MiB.
- `PLANSCAPE_MAX_IMAGE_DIMENSION`: longest processed image side; defaults to 2400 px.
- `PLANSCAPE_PDF_RENDER_SCALE`: deterministic PDFium raster scale; defaults to 2.0.
- `PLANSCAPE_CORS_ORIGINS`: comma-separated allowed local frontend origins.
- `PLANSCAPE_DEVELOPMENT_OUTPUT_DIR`: destination used only when `save_result=true`.

## Phase 4A evidence architecture

The server pipeline is deliberately separate from rendering:

```text
PDF/PNG/JPEG bytes
  -> strict extension, MIME, signature, emptiness, and size validation
  -> ordered PDFium page rendering or Pillow image decode
  -> conservative EXIF/RGB/PNG normalization and aspect-preserving downscale
  -> one schema-constrained provider extraction per page
  -> deterministic page-ID namespace and conservative duplicate warnings
  -> strict Pydantic ArchitecturalEvidence 1.0
  -> optional visible-evidence benchmark and explicit JSON save
```

Original uploaded image bytes and original PDF-rendered page images are retained only in the in-memory preprocessing objects for the request. The current preprocessing does not threshold, crop, deskew, or apply contrast changes, because small dimension text and opening codes must be preserved. Every processed page records original/processed dimensions, scale factor, page index, and applied transformations.

`ArchitecturalEvidence` is not a `FloorPlan`. It contains source/page metadata, drawing and unit evidence, room labels and printed dimensions, independent dimension annotations, door/sliding/window/vent evidence, candidate adjacency, annotations, warnings, per-entity confidence/evidence basis/uncertainty, and extraction metadata. It has no global room coordinates, room polygons, canonical wall centerlines, opening parent walls, meshes, or colliders.

`VisionProvider` isolates model communication from `ArchitecturalExtractor`. The deterministic mock uses version-controlled structured fixtures; automated tests never need an API key. The OpenAI adapter sends each normalized page as an image data URL through the Responses API, requests Pydantic-structured output, and sets `store=False`. Gemini and local Qwen use dedicated adapters rather than overloading the OpenAI provider. The dedicated prompt separates visible evidence from inference and forbids final geometry, inferred code schedules, and invented precision.

The manually authored Golden manifest evaluates only evidence visibly supported by `docs/references/vue_exact_measurements.pdf` and accepted documentation: primary units, room labels and printed dimensions, visible opening/window/vent codes, and selected adjacency candidates. Label comparison uses a small explicit alias map. Dimension pairs report `ORDERED_MATCH`, `ROTATED_MATCH`, or `MISMATCH`. Room, dimension, opening-code, window, vent, and adjacency metrics remain separate; there is intentionally no single “AI accuracy” score.

### Manual Golden evidence benchmark

Use `mock` first to verify the deterministic local path; use `openai` only when you intentionally want to evaluate a paid live extraction.

1. Start FastAPI and confirm `http://127.0.0.1:8000/health` returns `status: ok`.
2. Start the Vite frontend.
3. Open **Upload Plan**.
4. Select `docs/references/vue_exact_measurements.pdf`.
5. Enable **Evaluate against the Golden visible-evidence benchmark**.
6. Leave explicit save off unless you want a local evidence JSON artifact.
7. Submit **Extract evidence**.
8. Confirm a success state appears without claiming 3D generation.
9. Inspect the detected primary unit and its confidence/evidence description.
10. Inspect the room count.
11. Inspect raw and normalized room labels.
12. Inspect Living printed dimensions.
13. Inspect Dining printed dimensions.
14. Inspect Kitchen printed dimensions.
15. Inspect Master Bedroom printed dimensions.
16. Inspect Drawing printed dimensions.
17. Inspect D1, D2, and D3 code evidence.
18. Inspect SLD1 and SLD2 evidence.
19. Inspect W1, W4, W6, and W7 evidence.
20. Inspect vent evidence.
21. Inspect adjacency candidate count and evidence.
22. Inspect room-label recall and unexpected candidates.
23. Inspect ordered/rotated/mismatching dimension metrics and median error.
24. Inspect opening-code recall and false positives.
25. Inspect window evidence recall.
26. Inspect vent evidence recall.
27. Inspect adjacency recall.
28. Review every warning and uncertainty reason; confirm no final `FloorPlan` was generated.
29. Return to the 3D viewer and smoke-test both SAMPLE and GOLDEN overview/first-person paths.
30. Inspect frontend and backend logs for runtime errors.

## Phase 4B reconstruction architecture

Phase 4B keeps four immutable/auditable layers:

```text
ArchitecturalEvidence 1.0
  -> deterministic ReconstructionProposal 1.0
  -> separate ReconstructionReview 1.0 overlay
  -> guarded new FloorPlan candidate + CandidateManifest
  -> existing deterministic renderer (overview only for candidates in Phase 4B)
```

AI evidence is not final geometry. A reconstruction proposal is not accepted geometry. Only an explicitly accepted review with zero promotion blockers creates a new candidate. The raw evidence and original proposal are never modified in place, making future undo, reset, alternative selection, and visual editing possible without destroying provenance.

For the current Golden mock, normalized image regions are evidence-space observations rather than Golden plan coordinates. A deterministic score selects an anchor; medians of metric room dimensions divided by approximate region spans provide provisional independent X/Y scale constraints. Rectangular rooms are placed relative to the anchor. Unsupported rooms and circulation remain unresolved instead of being filled with invented floor.

Manual evidence commonly has dimensions but no normalized image regions. In that case, the review UI keeps a chosen blueprint image local, accepts the known calibration length in either feet/inches or millimetres, derives one `mm/pixel` calibration from two human-selected endpoints, and records room `xMm`, `yMm`, `widthMm`, `depthMm`, and quarter-turn orientation as separate review decisions. Room rows show editable architectural units beside canonical millimetres and preserved source text. Pointer-captured rectangle dragging stays local while moving and commits one review update on release. A one-dimensional evidence room such as a printed utility width can be completed only by an explicit human-traced rectangle. A genuinely missing rectangular space is kept in `roomAdditions`, with provenance identifying it as human-added rather than AI evidence. The backend—not React—validates finite positive sizes, completeness and overlap, regenerates canonical walls, and uses the same effective reviewed geometry for preview and promotion.

Reviewed structural openings are stored separately in `openingAdditions`. The reviewer generates deterministic walls, chooses an opening type and editable bottom/top heights, then selects two endpoints on one wall in the calibrated blueprint overlay. Both clicks snap to that wall and are deterministically converted to the canonical wall ID, offset, width, height, and sill height. Defaults are 0–2100 mm for doors, 900–2100 mm for windows, and 2100–2600 mm for vents; they remain explicit editable review values rather than source evidence. An optional printed code is only a schedule label visibly present on the plan, such as `D1`, `W2`, or `SLD1`. Backend validation rejects missing walls, out-of-bounds openings, excessive height, and overlapping reviewed openings. Promotion maps accepted items to the existing normalized `doors`, `windows`, and `vents` arrays, so visual wall segmentation and fixed colliders consume exactly the same data.

The same review overlay now accepts individual measured `wallAdditions` with explicit endpoints, thickness, height, and interior/exterior role. It rejects zero-length, duplicate, overlapping, or otherwise conflicting wall geometry before preview or promotion. A separate exterior-edge record may classify one exterior wall as `STRUCTURAL_WALL`, `CONNECTED_TO_BUILDING`, `ACCESS_OPENING`, or `EXPOSED_EDGE`; it is never inferred from a space label. An exposed edge requires explicit curb and railing heights. Promotion lowers that wall to the curb and passes the reviewed edge to the shared rail/safety descriptor, keeping the visible railing and fixed collider in lockstep. An access edge must reference a validated opening on the same wall.

Candidate walls are generated from placed rectangular boundaries. Near coincident opposing boundaries are canonicalized into one physical shared span, consumed intervals are removed from exterior fragments, and diagnostics check zero/tiny/reversed duplicate, collinear overlap, near-parallel, endpoint-gap, and junction conditions. The documented 150 mm thickness and 3000 mm height are `ESTIMATED` fields requiring explicit review acceptance. Opening codes retain their semantics, but numeric size/offset/sill fields stay null until reviewed; parent walls are ranked from associated-room topology.

The Golden reconstruction benchmark is evaluation-only and is loaded after proposal generation. Room-placement metrics use deterministic median translation alignment, so an arbitrary proposal origin is not penalized. Dimension, placement, ordering, adjacency, wall, opening, and topology results remain separate; there is no aggregate accuracy score.

See `PHASE_4B_RECONSTRUCTION.md` for schema/status details, validation and promotion rules, API examples, the full 42-step manual Golden procedure, known limitations, and the exact Phase 4C boundary.

## Structural and traversal architecture

- `src/domain`: strict normalized floor-plan TypeScript types; millimetres are canonical.
- `src/fixtures`: the compact sample fixture, the Golden apartment/evidence ledger, plan catalog, and deterministic non-room traversal-support polygons. Golden is the default; sample remains the small unit/integration fixture.
- `src/validation`: Golden floor-coverage waypoints, complete opening-adjacency coverage, floor-edge/wall-face diagnostics, deterministic connected uncovered-region enumeration, topology validation, and evidence-count reporting.
- `src/geometry`: renderer-boundary scale conversion, wall transforms, room validation, pure wall/junction diagnostics, wall/opening segmentation, floor-collider triangulation, threshold/support/environment transforms, and catalog/spatial spawn validation. This math is independent of React.
- Phase 3B assembly math remains in `src/geometry`: accepted opening transforms derive visual boxes, while an explicit exposed-edge inventory derives both visible rails and fixed safety barriers.
- `src/scene`: React Three Fiber components that consume already-derived geometry, including the non-physical overview spawn marker.
- `src/physics`: fixed Rapier colliders for derived wall solids, floor/support triangles, doorway thresholds, and the continuous environment-ground box.
- `src/controls`: the dynamic capsule player, fixed-step velocity control, camera following, and pointer-lock controls.
- `src/app`: application UI, viewer-mode selection, controls guidance, and debug-helper state.

The coordinate mapping is fixed as follows:

- plan `x` in millimetres maps to Three.js world `X`
- plan `y` in millimetres maps to Three.js world `Z`
- floor elevation and height map to Three.js world `Y`
- `1000 mm = 1 Three.js world unit = 1 metre`

### Walls, openings, and collider parity

Each schema wall is transformed from its start/end centreline, thickness, and height. Door, wall-opening, window, and vent collections are normalized into one pure `WallOpeningDescriptor` stream with `kind`, then sorted deterministically by offset and identifier. A wall opening is an explicit empty pass-through, not a door asset. For an opening with sill `S` and height `O`, the aperture occupies `[S, S + O]`: the segmenter emits full-height side spans, a lower sill solid when `S > 0`, and an upper header when `S + O` is below wall height. Zero-width or zero-height solids are omitted. Doors remain backward-compatible zero-sill openings.

`segmentFloorPlanWalls` returns one immutable layout of world-space wall solids, all structural opening transforms, and a door-only doorway subset. The exact same `wallLayout.solids` array is passed to both `BuildingStructure` for visible meshes and `BuildingColliders` for fixed cuboid colliders. Neither consumer recomputes the opening layout, preventing visual/collision divergence. Only doors create floor thresholds; a wall opening remains an unobstructed gap.

For human-reviewed reconstruction candidates, deterministic interior floor infill
adds non-semantic support surfaces only for empty grid cells fully enclosed by
reviewed room footprints. The same support polygons feed visual floors and
physics colliders. Exterior-connected cells remain empty; an infill surface is
never treated as a room, source evidence, or valid player-spawn target.

Candidate wall-floor seam supports also run beneath every reviewed wall centreline,
including door and wall-opening apertures. They are rendered and collidable at a
1 mm lower elevation to prevent coplanar flicker with room floors while closing
otherwise visible floor seams.

Opening validation requires globally unique IDs, existing parent walls, finite offsets/dimensions/sills, non-negative offsets and sills, positive width/height, horizontal containment within Euclidean wall length, and a vertical range contained by wall height. Phase 3A conservatively rejects all horizontal overlap on one wall, including vertically disjoint overlap. Invalid input fails before rendering or physics setup.

Room floors use the existing deterministic Three.js/Earcut triangulation path and are mirrored as fixed Rapier triangle meshes. A thin deterministic threshold fills the intentional gap between adjacent room-floor polygons beneath each doorway without occupying the doorway volume.

### Player and spawn

The player is a non-rotating dynamic Rapier capsule with continuous collision detection. Gravity and floor contact are handled by Rapier. During each physics step, movement input sets horizontal linear velocity in the camera-relative direction while preserving vertical velocity; movement therefore uses world units per second rather than frame-dependent position changes. Normal movement is `2.4 m/s`, and holding left `Shift` with directional input selects the `5.0 m/s` sprint speed. The camera follows the capsule at the configured eye height.

Each catalog spawn has a stable ID and label plus its room, plan-space point, and heading. The catalog remains useful for regression tests, but GOLDEN never receives its fallback until a spatial point is committed. Its explicit states are `OVERVIEW`, `SELECTING_START`, and `FIRST_PERSON`: clicking **First person** enters selection while retaining the Overview camera; a floor click sets only a candidate; heading controls update only that candidate; and **Start here** alone commits it and mounts the player. Cancel, Overview, and plan switching clear candidate and committed state. SAMPLE retains direct single-spawn entry.

Golden clicks convert world `X/Z` to plan `x/y` millimetres and must validate strictly inside a normalized architectural room with 350 mm clearance, valid floor collision, no wall-solid overlap, and no doorway-threshold conflict. Non-room seam supports, shafts, voids, and `NON_AUTHORITATIVE_ENVIRONMENT_GROUND` are rejected. North/East/South/West map to yaw 0, `-pi/2`, `pi`, and `pi/2`.

The spatial control CSS now uses explicit selectors instead of the former positional first-child rule. Unselected headings and Cancel use high-contrast light text on the dark panel, selected headings and the enabled Start action use dark text on mint, and disabled Start keeps readable text on a muted dark surface without fading the whole button. Heading, enabled-action, and disabled-action text contrast ratios are approximately 14.06:1, 7.52:1, and 7.18:1.

The 5 mm floor-edge/wall-face diagnostic found five 25 mm relationships along the Toilet 3/Dress 3/Bed 3 partition and two 30 mm relationships at the Drawing/Maid-side wall; five non-overlapping support polygons resolve them. The final connected-region audit then found a visible 150 x 30 mm interstitial strip at x 11220..11370, y 5670..5700 (0.0045 m2) and a secondary 150 x 150 mm slab cell at x 2740..2890, y 10490..10640 (0.0225 m2). Two minimal non-room support polygons now cover those cells through the same visual-floor and Rapier-trimesh path. The post-correction architectural audit retains exactly two documented west-facade shaft cells and seven exterior components, with zero `AMBIGUOUS`, `MISSING_CIRCULATION_FLOOR`, or `MISSING_INTERSTITIAL_FLOOR` findings.

The former environment model was a four-tile ring around the rectangular room-inventory cutout. Irregular west-facade, service-side, balcony-perimeter, and other exterior recesses inside that cutout consequently had neither grass nor a collider. Environment ground is now one 35.68 x 38.86 m deterministic box covering plan bounds x -1805..13875 mm and y -125..18735 mm plus the existing 10000 mm margin on every side: final bounds x -11805..23875 mm and y -10125..28735 mm. Its 100 mm-thick top surface is at -5 mm (world Y -0.005), just below architectural floors at Y 0, and it deliberately continues beneath rooms, walls, supports, balconies, shafts, and diagnostic exterior voids. `PlanScene` computes one transform and passes it unchanged to the grass mesh and fixed Rapier collider. The MDG and Maid thresholds overlap this support vertically, preserving both exterior transitions. Environment ground remains outside normalized rooms, evidence counts, architectural diagnostics, and spatial start selection. World Y below `-5` still restores the committed spawn only after leaving the finite modeled support or another unsupported elevated edge.

### Phase 3B assemblies and exterior safety

Golden’s four PDF-supported exterior-space access openings are structurally unobstructed: Bed 2/West Balcony SLD1, Master Bedroom/Master Balcony SLD2, Dining/Sit-out SLD1, and Kitchen/Utility D2. The former enclosed appearance came from four unsupported full-height exterior-edge walls, now represented as 150 mm estimated curbs beneath estimated 1100 mm railings. Exact IDs, schedules, evidence distinctions, and the frozen 130-test Objective A baseline are recorded in `PHASE_3B_BASELINE.md`.

Opening assemblies are derived from accepted aperture transforms and are visual-only. Door/SLD panels are deliberately static and partially open; neither they, frames, glass, nor grilles receive colliders. Each explicitly exposed edge produces visible rails/posts and one simplified fixed boundary collider from the same descriptor. The **Assemblies** toggle changes visibility only and cannot disable physical safety.

## Current limitations

- Phase 4A extracts architectural evidence only. It does not reconcile evidence into canonical walls, room polygons, global coordinates, a normalized `FloorPlan`, or uploaded-plan 3D geometry.
- The deterministic mock validates plumbing and benchmark math; it is not a quality claim about a live model. Real vision results vary with source quality/model behavior and require human review. Live calls are manual, credentialed, and billable.
- PDF pages are rasterized in memory. No OCR ensemble, vector-PDF extraction, tiling, retry strategy, deskew, crop, thresholding, or contrast normalization is implemented yet.
- Multi-page merge namespaces records and flags label duplicates; it deliberately does not perform semantic cross-page identity resolution.

- Structural openings are deterministic rectangles only. Horizontally stacked/overlapping apertures, curved/custom shapes, and arbitrary CSG remain unsupported.
- Golden W1/W4/W6/KW/V/V1 existence is source-visible, but every offset, width, sill, and height is estimated because the PDF supplies no window schedule. W7 remains unsupported because it belongs to unmodeled common-lobby architecture; `EXHAUST ABOVE` remains ambiguous because the sheet does not prove a rectangular wall aperture.
- Phase 3B frames, glazing, grilles, leaves, SLD panels, curbs, and railings use documented visual/safety estimates because the PDF supplies no assembly or elevation schedule. Hinge side is a deterministic fallback where swing evidence is ambiguous.
- The Golden fixture includes separate internal-apartment and external-environment connectivity. Dress (Bed 3) remains explicitly ambiguous. MDG and Maid D2 connect through developer ground; M. Room and M. Toilet remain internally linked only by D3. No internal apartment-to-Maid door was invented.
- The grass-coloured environment is finite continuous debugging/world support, not reconstructed lobby/site geometry, terrain, landscaping, or architectural evidence. Its rectangular edge remains the modeled-world boundary.
- Golden diagnostics are deterministic source-specific axis-aligned audits: opening continuity uses a 50 mm reconstruction-seam tolerance, floor/wall flush uses 5 mm, and connected-void enumeration uses exact breakpoints from the current axis-aligned floors, supports, thresholds, and floor-level wall solids. They are not general arbitrary-angle polygon-coverage solvers.
- Physics is a single-storey vertical slice. Threshold placement currently assumes wall bases and room floors at elevation `0`.
- Room polygons must be simple, hole-free, non-self-intersecting polygons with finite points and non-zero area. Curves, holes, disjoint regions, and touching/overlapping edges are unsupported.
- The first-person controller intentionally has no jumping, crouching, stairs, slopes, or mobile controls.
- The production JavaScript bundle currently triggers Vite's non-blocking large-chunk advisory; code splitting is deferred until it materially affects delivery.

The sample's `source.scaleStatus` is `confirmed` only because its dimensions were explicitly hand-authored for testing. It makes no measurement claim about a real blueprint.

The Golden plan's scale is confirmed by explicit millimetre annotations in the authoritative PDF. This confirms unit scale only; it does not promote derived or estimated coordinates to exact geometry. Full reconstruction authority, assumptions, opening codes, exclusions, and unresolved measurements are recorded in `GOLDEN_PLAN_SPEC.md`.

## Project documents

Read `AGENTS.md`, `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `FLOOR_PLAN_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, and `TESTING_STRATEGY.md` before architectural changes.

## Offline source-plan evaluation

From `apps/api`, run `.\.venv\Scripts\python.exe -m app.evaluation.plan_suite --suite --output ../../artifacts/reconstruction/real-plan-evaluation`. This verifies the actual source PDFs and writes a suite index plus per-case reports. Vue uses an explicit mock; public USDA 7137/7213 use source-bound manual transcriptions. Printed exterior/porch measurements are checked separately from unknown room geometry. Missing reference inventories show Not scored, and no live/general accuracy score is claimed. Single cases support `--mock`, `--recorded` or a plain canonical `--evidence` capture; see [the evaluation workflow](docs/REAL_PLAN_EVALUATION.md) for input requirements, provenance and limits. No server/provider call is needed.

## Manual AI evidence import

The Upload Plan workspace offers deterministic mock extraction, the configured automated provider, and a recommended ChatGPT concierge path. The concierge path accepts compact `SimpleArchitecturalEvidence` JSON containing architectural observations only. It validates that external contract first, maps it deterministically into unchanged `ArchitecturalEvidence 1.0`, and then enters the existing review/reconstruction flow. The former direct canonical import remains under **Import Internal ArchitecturalEvidence (Advanced)**.

Manual AI output is untrusted until schema validation and human review succeed. After validation, it enters the existing evidence summary, reconstruction proposal, review, preview, and guarded promotion flow; reconstruction logic is not duplicated. Raw JSON, canonical validated evidence, import metadata, proposal, review, and candidate remain separate layers.

The API adds:

- `POST /api/plans/evidence/import-simple` with an `application/json` wrapper containing external `rawJson` plus optional import metadata;
- `POST /api/plans/evidence/import` for advanced direct `ArchitecturalEvidence 1.0` import;
- `GET /api/plans/evidence/manual-prompt-package` for the compact versioned prompt, correction template, and PDF-to-image guidance.

The UI's **Copy ChatGPT Prompt** and **Download ChatGPT Prompt** actions produce one compact plain-text prompt with the simple field contract and one concise example. It contains no canonical schema export, customer plan content, or secret. Successful imports can export the mapped canonical evidence, exact original JSON, and import metadata. See `MANUAL_AI_EVIDENCE_WORKFLOW.md` for the operator procedure, mapping defaults, and privacy guidance.

The prompt requires Unicode architectural primes (`′` feet, `″` inches). If a model still emits malformed raw ASCII inch quotes, the importer repairs only recognized measurement patterns, records that normalization, and leaves ambiguous/prose quotation malformed rather than guessing.

The Simple evidence mapper also parses unambiguous printed feet/inches pairs, including `x`/`X`/`×` separators and `¼`/`½`/`¾` inch fractions, then uses the exact conversion `1 ft = 304.8 mm`. This preserves the original printed text and resolves room size only. Manual imports do not contain image regions, so room orientation and global placement remain unresolved until spatial evidence or human-reviewed coordinates are supplied.

Drawing opening review also supports [dedicated door/window schedule rows](docs/OPENING_SCHEDULE_REVIEW.md): retain printed units/uncertainty, explicitly link one row to one compatible opening, confirm scope/aperture meaning, then copy supported sizes into a reviewed jamb-placement draft. Schedule notes/links save beside the structural review; optional source images stay local/session-only. Nominal/product dimensions and conflicting values never silently become apertures. The unchanged public-domain Missouri S&T 2017 PDF and seven visually transcribed rows provide an offline schedule example, without a model/reconstruction accuracy claim. Manual checks MC-38 through MC-42 remain pending. The next backlog task is manual structural review.

The apartment now has [Third person and adjustable person height](docs/THIRD_PERSON_WALKTHROUGH.md) alongside First person: a local licensed animated human mannequin, wall-aware follow camera and 1200–2200 mm height in mm/feet. Height changes require Overview and a new safe start. View/height preferences save with projects; furniture and decorative stairs retain their existing non-colliding behaviour. MC-121–125 remain pending normal-browser/device acceptance.
