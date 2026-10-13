from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Annotated, cast
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from starlette.datastructures import UploadFile as StarletteUploadFile

from app.api_models import (
    EvidenceExtractionResponse,
    HealthResponse,
    ProviderErrorResponse,
    ProviderName,
)
from app.config import Settings, get_settings
from app.domain.errors import (
    PreprocessingError,
    ProviderError,
    UploadValidationError,
)
from app.domain.evidence import ArchitecturalEvidence, PreprocessingSummary
from app.domain.manual_import import (
    ManualEvidenceImportResponse,
    ManualEvidenceTextImportRequest,
    ManualEvidenceValidationErrorResponse,
    ManualEvidenceValidationIssue,
    ManualPromptPackage,
)
from app.domain.reconstruction import (
    PromotionResult,
    ProposalCreateRequest,
    ProposalPreviewRequest,
    ProposalPromotionRequest,
    ProposalReviewRequest,
    ReconstructionProposal,
    ReviewedProposalPreview,
    ReviewResult,
)
from app.domain.simple_evidence import SimpleEvidenceValidationErrorResponse
from app.evaluation.evaluator import GoldenEvaluationReport, evaluate_golden_evidence
from app.evaluation.reconstruction_evaluator import (
    GoldenReconstructionEvaluation,
    evaluate_golden_reconstruction,
)
from app.ingestion.uploads import ingest_upload
from app.preprocessing.pages import preprocess_upload
from app.services.architectural_extractor import ArchitecturalExtractor, save_evidence_json
from app.services.gemini_vision_provider import (
    GeminiVisionProvider,
    UnconfiguredGeminiProvider,
)
from app.services.local_qwen_vision_provider import (
    LocalQwenVisionProvider,
    UnconfiguredLocalQwenProvider,
)
from app.services.manual_evidence_import import (
    ManualEvidenceValidationError,
    build_manual_prompt_package,
    build_repair_prompt,
    import_manual_evidence,
    validation_error_summary,
    validation_issues_from_pydantic,
)
from app.services.reconstruction import (
    create_reconstruction_proposal,
    create_reviewed_proposal_preview,
    promote_proposal,
    review_proposal,
)
from app.services.simple_evidence_import import (
    SimpleEvidenceValidationError,
    build_simple_repair_prompt,
    import_simple_evidence,
)
from app.services.vision_provider import (
    HealthCheckedVisionProvider,
    MockVisionProvider,
    OpenAIVisionProvider,
    UnconfiguredOpenAIProvider,
    VisionProvider,
)

logger = logging.getLogger("planscape.provider")
error_logger = logging.getLogger("planscape.errors")


def create_vision_provider(settings: Settings) -> VisionProvider:
    if settings.vision_provider == "mock":
        return MockVisionProvider()
    if settings.vision_provider == "openai":
        if settings.openai_api_key is None:
            return UnconfiguredOpenAIProvider(model=settings.openai_vision_model)
        return OpenAIVisionProvider(
            api_key=settings.openai_api_key.get_secret_value(),
            model=settings.openai_vision_model,
        )
    if settings.vision_provider == "gemini":
        if settings.gemini_api_key is None:
            return UnconfiguredGeminiProvider(model=settings.gemini_model)
        return GeminiVisionProvider(
            api_key=settings.gemini_api_key.get_secret_value(),
            model=settings.gemini_model,
        )
    if settings.local_vision_model is None:
        return UnconfiguredLocalQwenProvider(model=None)
    return LocalQwenVisionProvider(
        base_url=settings.local_vision_base_url,
        model=settings.local_vision_model,
        api_key=settings.local_vision_api_key.get_secret_value(),
        timeout_seconds=settings.local_vision_timeout_seconds,
    )


def create_app(
    *,
    settings: Settings | None = None,
    provider: VisionProvider | None = None,
) -> FastAPI:
    resolved_settings = settings or get_settings()
    resolved_provider = provider or create_vision_provider(resolved_settings)
    extractor = ArchitecturalExtractor(resolved_provider)

    api = FastAPI(
        title="PlanScape Architectural Evidence API",
        version="0.1.0",
        description=(
            "Phase 4A evidence extraction plus Phase 4B deterministic reconstruction "
            "proposals, review overlays, and guarded candidate promotion."
        ),
    )
    api.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.allowed_cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    @api.exception_handler(Exception)
    async def unexpected_error_handler(request: Request, error: Exception) -> JSONResponse:
        request_id = uuid4().hex
        # A fixed route template and exception class are enough to correlate failures.
        # Never log uploaded content, query strings, exception messages or credentials.
        route = getattr(request.scope.get("route"), "path", "unmatched")
        error_logger.error(
            "service_failure request_id=%s route=%s error_type=%s",
            request_id,
            route,
            type(error).__name__,
        )
        headers = {"Cache-Control": "no-store"}
        origin = request.headers.get("origin")
        # ServerErrorMiddleware handles this outside the normal CORS middleware.
        if origin and origin in resolved_settings.allowed_cors_origins:
            headers.update({"Access-Control-Allow-Origin": origin, "Vary": "Origin"})
        return JSONResponse(
            status_code=500,
            content={
                "code": "SERVICE_ERROR",
                "message": "The plan service could not complete this request. Try again later.",
                "requestId": request_id,
                "retryable": True,
            },
            headers=headers,
        )

    @api.exception_handler(ProviderError)
    async def provider_error_handler(
        request: Request,
        error: ProviderError,
    ) -> JSONResponse:
        del request
        logger.warning(
            "provider_failure code=%s provider=%s retryable=%s request_id=%s",
            error.code,
            error.provider,
            error.retryable,
            error.request_id or "unavailable",
        )
        safe_provider = (
            error.provider
            if error.provider in {"mock", "openai", "gemini", "local_qwen"}
            else "mock"
        )
        body = ProviderErrorResponse(
            code=error.code,
            message=str(error),
            provider=cast(ProviderName, safe_provider),
            retryable=error.retryable,
            request_id=error.request_id,
        )
        return JSONResponse(
            status_code=error.http_status,
            content=body.model_dump(mode="json", by_alias=True),
        )

    @api.exception_handler(ManualEvidenceValidationError)
    async def manual_evidence_validation_error_handler(
        request: Request,
        error: ManualEvidenceValidationError,
    ) -> JSONResponse:
        del request
        body = ManualEvidenceValidationErrorResponse(
            errors=error.issues,
            validation_error_summary=validation_error_summary(error.issues),
            repair_prompt=build_repair_prompt(error.issues),
        )
        return JSONResponse(
            status_code=error.http_status,
            content=body.model_dump(mode="json", by_alias=True),
        )

    @api.exception_handler(SimpleEvidenceValidationError)
    async def simple_evidence_validation_error_handler(
        request: Request,
        error: SimpleEvidenceValidationError,
    ) -> JSONResponse:
        del request
        body = SimpleEvidenceValidationErrorResponse(
            errors=error.issues,
            validation_error_summary=validation_error_summary(error.issues),
            repair_prompt=build_simple_repair_prompt(error.issues),
        )
        return JSONResponse(
            status_code=error.http_status,
            content=body.model_dump(mode="json", by_alias=True),
        )

    @api.get(
        "/health",
        response_model=HealthResponse,
        response_model_exclude_none=True,
    )
    async def health() -> HealthResponse:
        diagnostics = (
            await run_in_threadpool(resolved_provider.check_health)
            if isinstance(resolved_provider, HealthCheckedVisionProvider)
            else None
        )
        return HealthResponse(
            provider=resolved_provider.provider_name,
            model=resolved_provider.model_identifier,
            provider_configured=resolved_provider.configured,
            endpoint_reachable=(
                diagnostics.endpoint_reachable if diagnostics is not None else None
            ),
            model_available=(diagnostics.model_available if diagnostics is not None else None),
        )

    @api.post(
        "/api/plans/evidence",
        response_model=EvidenceExtractionResponse,
        status_code=status.HTTP_200_OK,
    )
    async def extract_plan_evidence(
        file: Annotated[UploadFile, File(description="PDF, PNG, JPG, or JPEG plan")],
        evaluate_golden: Annotated[bool, Form()] = False,
        save_result: Annotated[bool, Form()] = False,
    ) -> EvidenceExtractionResponse:
        try:
            upload = await ingest_upload(file, resolved_settings.max_upload_bytes)
            pages = await run_in_threadpool(
                preprocess_upload,
                upload,
                pdf_render_scale=resolved_settings.pdf_render_scale,
                max_image_dimension=resolved_settings.max_image_dimension,
            )
            evidence = await run_in_threadpool(extractor.extract, upload, pages)
        except (UploadValidationError, PreprocessingError) as error:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=str(error),
            ) from error

        evaluation = (
            await run_in_threadpool(evaluate_golden_evidence, evidence) if evaluate_golden else None
        )
        saved_output_path = None
        if save_result:
            saved_path = await run_in_threadpool(
                save_evidence_json,
                evidence,
                resolved_settings.development_output_dir,
            )
            saved_output_path = str(saved_path.resolve())

        return EvidenceExtractionResponse(
            evidence=evidence,
            preprocessing=PreprocessingSummary(pages=[page.metadata for page in pages]),
            warnings=evidence.warnings,
            evaluation=evaluation,
            saved_output_path=saved_output_path,
        )

    @api.post(
        "/api/plans/evidence/import-simple",
        response_model=ManualEvidenceImportResponse,
        status_code=status.HTTP_200_OK,
    )
    async def import_simple_plan_evidence(
        request_model: ManualEvidenceTextImportRequest,
    ) -> ManualEvidenceImportResponse:
        return await run_in_threadpool(
            import_simple_evidence,
            request_model.raw_json,
            imported_filename=request_model.imported_filename,
            operator_note=request_model.operator_note,
            original_source_plan_filename=request_model.original_source_plan_filename,
            max_bytes=resolved_settings.max_upload_bytes,
        )

    @api.post(
        "/api/plans/evidence/import",
        response_model=ManualEvidenceImportResponse,
        status_code=status.HTTP_200_OK,
    )
    async def import_plan_evidence(request: Request) -> ManualEvidenceImportResponse:
        content_type = request.headers.get("content-type", "").partition(";")[0].strip().lower()
        if content_type == "multipart/form-data":
            form = await request.form()
            unknown_fields = set(form.keys()) - {
                "file",
                "operator_note",
                "original_source_plan_filename",
            }
            if unknown_fields:
                raise ManualEvidenceValidationError(
                    [
                        ManualEvidenceValidationIssue(
                            path=field,
                            code="UNKNOWN_FIELD",
                            message="Field is not allowed for manual evidence import.",
                            invalid_value_summary=None,
                        )
                        for field in sorted(unknown_fields)
                    ]
                )
            upload = form.get("file")
            if not isinstance(upload, StarletteUploadFile):
                raise ManualEvidenceValidationError(
                    [
                        ManualEvidenceValidationIssue(
                            path="file",
                            code="REQUIRED_FIELD_MISSING",
                            message="Choose one .json file to import.",
                            invalid_value_summary=None,
                        )
                    ]
                )
            filename = Path(upload.filename or "").name
            if Path(filename).suffix.casefold() != ".json":
                await upload.close()
                raise ManualEvidenceValidationError(
                    [
                        ManualEvidenceValidationIssue(
                            path="file",
                            code="UNSUPPORTED_FILE_TYPE",
                            message="Manual evidence import accepts .json files only.",
                            invalid_value_summary=(
                                f"extension({Path(filename).suffix.casefold() or 'none'})"
                            ),
                        )
                    ],
                    http_status=415,
                )
            if upload.content_type not in {"application/json", "application/octet-stream"}:
                await upload.close()
                raise ManualEvidenceValidationError(
                    [
                        ManualEvidenceValidationIssue(
                            path="file",
                            code="UNSUPPORTED_MEDIA_TYPE",
                            message="The uploaded .json file must use a JSON content type.",
                            invalid_value_summary="non-JSON media type",
                        )
                    ],
                    http_status=415,
                )
            try:
                raw_bytes = await upload.read(resolved_settings.max_upload_bytes + 1)
            finally:
                await upload.close()
            try:
                raw_json = raw_bytes.decode("utf-8")
            except UnicodeDecodeError as error:
                raise ManualEvidenceValidationError(
                    [
                        ManualEvidenceValidationIssue(
                            path="file",
                            code="INVALID_TEXT_ENCODING",
                            message="Manual evidence JSON must be UTF-8 encoded.",
                            invalid_value_summary=f"bytes(length={len(raw_bytes)})",
                        )
                    ]
                ) from error
            try:
                request_model = ManualEvidenceTextImportRequest(
                    raw_json=raw_json,
                    imported_filename=filename,
                    operator_note=form.get("operator_note"),
                    original_source_plan_filename=form.get("original_source_plan_filename"),
                )
            except ValidationError as error:
                raise ManualEvidenceValidationError(
                    validation_issues_from_pydantic(error)
                ) from error
        elif content_type == "application/json":
            body_bytes = await request.body()
            try:
                body_text = body_bytes.decode("utf-8")
            except UnicodeDecodeError as error:
                raise ManualEvidenceValidationError(
                    [
                        ManualEvidenceValidationIssue(
                            path="$",
                            code="INVALID_TEXT_ENCODING",
                            message="Manual evidence JSON must be UTF-8 encoded.",
                            invalid_value_summary=f"bytes(length={len(body_bytes)})",
                        )
                    ]
                ) from error
            try:
                parsed_body = json.loads(body_text)
            except (json.JSONDecodeError, ValueError):
                parsed_body = None
            if isinstance(parsed_body, dict) and "rawJson" in parsed_body:
                try:
                    request_model = ManualEvidenceTextImportRequest.model_validate(parsed_body)
                except ValidationError as error:
                    raise ManualEvidenceValidationError(
                        validation_issues_from_pydantic(error)
                    ) from error
            else:
                request_model = ManualEvidenceTextImportRequest(
                    raw_json=body_text,
                    imported_filename="request-body.json",
                )
        else:
            raise ManualEvidenceValidationError(
                [
                    ManualEvidenceValidationIssue(
                        path="$",
                        code="UNSUPPORTED_MEDIA_TYPE",
                        message=(
                            "Use application/json for pasted JSON or multipart/form-data "
                            "with one .json file."
                        ),
                        invalid_value_summary="unsupported request content type",
                    )
                ],
                http_status=415,
            )

        return await run_in_threadpool(
            import_manual_evidence,
            request_model.raw_json,
            imported_filename=request_model.imported_filename,
            operator_note=request_model.operator_note,
            original_source_plan_filename=request_model.original_source_plan_filename,
            max_bytes=resolved_settings.max_upload_bytes,
        )

    @api.get(
        "/api/plans/evidence/manual-prompt-package",
        response_model=ManualPromptPackage,
    )
    async def get_manual_prompt_package() -> ManualPromptPackage:
        return await run_in_threadpool(build_manual_prompt_package)

    @api.post(
        "/api/plans/evidence/evaluate-golden",
        response_model=GoldenEvaluationReport,
    )
    async def evaluate_against_golden(
        evidence: ArchitecturalEvidence,
    ) -> GoldenEvaluationReport:
        return await run_in_threadpool(evaluate_golden_evidence, evidence)

    @api.post(
        "/api/plans/reconstruction-proposals",
        response_model=ReconstructionProposal,
    )
    async def create_proposal(
        request: ProposalCreateRequest,
    ) -> ReconstructionProposal:
        return await run_in_threadpool(
            create_reconstruction_proposal,
            request.evidence,
        )

    @api.post(
        "/api/plans/reconstruction-proposals/evaluate-golden",
        response_model=GoldenReconstructionEvaluation,
    )
    async def evaluate_proposal_against_golden(
        proposal: ReconstructionProposal,
    ) -> GoldenReconstructionEvaluation:
        return await run_in_threadpool(
            evaluate_golden_reconstruction,
            proposal,
        )

    @api.post(
        "/api/plans/reconstruction-proposals/review",
        response_model=ReviewResult,
    )
    async def review_reconstruction_proposal(
        request: ProposalReviewRequest,
    ) -> ReviewResult:
        return await run_in_threadpool(
            review_proposal,
            request.proposal,
            request.review,
        )

    @api.post(
        "/api/plans/reconstruction-proposals/review-preview",
        response_model=ReviewedProposalPreview,
    )
    async def preview_reviewed_reconstruction_proposal(
        request: ProposalPreviewRequest,
    ) -> ReviewedProposalPreview:
        try:
            return await run_in_threadpool(
                create_reviewed_proposal_preview,
                request.proposal,
                request.review,
                request.walls_only,
            )
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "REVIEW_PREVIEW_UNAVAILABLE",
                    "message": str(error),
                },
            ) from error

    @api.post(
        "/api/plans/reconstruction-proposals/promote",
        response_model=PromotionResult,
    )
    async def promote_reconstruction_proposal(
        request: ProposalPromotionRequest,
    ) -> PromotionResult:
        try:
            return await run_in_threadpool(
                promote_proposal,
                request.proposal,
                request.review,
            )
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "code": "PROPOSAL_NOT_PROMOTABLE",
                    "message": str(error),
                },
            ) from error

    return api


app = create_app()
