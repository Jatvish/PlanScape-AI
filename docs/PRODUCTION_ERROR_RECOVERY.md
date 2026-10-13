# Production error reporting and recovery

Implemented 10 October 2026. Focused extensions to existing request, project and optional-asset boundaries; extraction/reconstruction algorithms, measurement rules, geometry, saved formats and provider configuration are unchanged.

## Behaviour

- Readable notices distinguish connection, service/rate-limit, incompatible response, unsupported/oversized file and existing provider errors. Application-authored validation guidance remains; manual JSON errors still offer field paths, codes and repair prompts.
- Retry is explicit: one transport attempt, never an automatic extra provider call. Ordinary JSON requests have a 30-second client limit; slow multi-page/local extraction has a 30-minute overall limit. Cancel extraction stops waiting here; it cannot guarantee cancellation of work or charges already started on the server.
- Previous evidence, review, draft and session source image remain until new evidence validates. Selecting another file, failing or cancelling does not replace them. Valid replacement deliberately remounts review even for a matching filename/provider. Import/extraction controls block competing evidence replacements while a request is active.
- Failed new-layout attempts keep the prior review. Preview/review/promotion ignore older drawing revisions. Small review/evaluation response checks replace unchecked casts; existing structural blockers and explicit acceptance still apply.
- Invalid project opening preserves the current project. Download preparation/storage errors offer local guidance, and local autosave can retry the current document. Silent browser download blocking is not always detectable: verify the actual file before closing.
- Furniture retains its existing cache-clear Retry model action, now with report details. Optional workspace failures retain Close/Return and save-before-refresh guidance; browsers may cache failed imports until refresh.
- Notices use alerts, native keyboard actions and selectable reports with the existing clipboard fallback. Focus lost from disabled/removed actions returns to a visible stable action, without overriding another control or captured walking.
- Upload review now owns viewport-bounded scrolling. Its prior percentage height under an unsized wrapper could grow beyond the clipped root from the accessibility pass. Lower review/recovery actions are reachable; narrow grid children no longer widen the page.

## Diagnostics

Nothing is sent automatically. Local reports explicitly include format/version, local ID, UTC time, operation, code, HTTP status, server/provider request ID, recognized provider code and optional static model/workspace identifier. They exclude plan contents, source filenames, request bodies, URLs, notes, exception messages and stacks. Displayed provider/validation messages are excluded from copied reports.

Unexpected API failures return SERVICE_ERROR, a unique request ID and no-store headers. `planscape.errors` application logs correlate that ID with a fixed route template and exception class, excluding upload/query contents and exception text. Configured-origin CORS also applies to these responses. Existing provider/validation handlers remain. Platform traceback/access-log retention and hosted monitoring policy are separate deployment concerns; no external telemetry service is installed.

## Changed files

- `apps/web/src/ui/`: failures/report allowlist, bounded one-attempt JSON request, FailureNotice and action-focus helper; 23 request/report regressions.
- `apps/web/src/app/`: App, EvidenceWorkspace, Simple/Manual import panels, LazyFeature and new `evidenceImportRequest.ts`.
- `apps/web/src/reconstruction/`: ProposalReviewPanel transport/revision checks; `reconstructionResponses.ts` and ten compatibility regressions.
- `apps/web/src/interiors/DetailedFurnitureModel.tsx`, `apps/web/src/styles.css`.
- `apps/api/app/main.py`, `apps/api/tests/test_production_errors.py`: generic correlation and three HTTP/log/CORS regressions.

## Verification and limits

Full frontend: **1,241 tests / 97 files**, typecheck, ESLint and production build pass. Backend: **420 tests**, Ruff and strict mypy over app/tests (**57 files**) pass. Existing Starlette/httpx and large optional-bundle warnings remain. Six Node loading tests and production static-closure audit pass; deferred studio/plan/Beta/physics/avatar and startup budget remain intact.

Actual Codex browser checked the earlier ten-item synthetic project with an isolated mock API and controlled one-shot HTML/service failures: invalid project preservation, prompt/import retry, input/draft retention, cancellation, safe report copying, review blockers and successful replacement. Stopping only the agent's frontend verified optional-studio failure/return with ten items retained. Desktop and 390-pixel scrolling/recovery screenshots and observations are in `artifacts/error-reporting/`. Deliberately induced network/module errors are expected; no paid provider calls.

Device, real-provider/network, IndexedDB quota/permission and silent-download acceptance remain manual. No independent new model-outage browser case was induced; the existing retry implementation is retained. **MC-131–135 remain pending**; agent checks do not close them. Temporary previews are stopped and existing tree work preserved; no commit/push requested.

Next recommendation updated on 11 October at the user's request: the proposed security review is set aside. Next is a practical **backup/recovery and deployment runbook**. Hosted authentication/database/storage remain conditional.
