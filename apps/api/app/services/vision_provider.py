from __future__ import annotations

import base64
from contextlib import AbstractContextManager
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, Protocol, runtime_checkable

from openai import (
    APIConnectionError,
    APIError,
    APIResponseValidationError,
    APITimeoutError,
    AuthenticationError,
    BadRequestError,
    ContentFilterFinishReasonError,
    LengthFinishReasonError,
    NotFoundError,
    OpenAI,
    PermissionDeniedError,
    RateLimitError,
)
from pydantic import ValidationError

from app.domain.errors import (
    ProviderError,
    ProviderErrorCode,
    ProviderMalformedOutputError,
    ProviderTimeoutError,
)
from app.domain.evidence import PageEvidencePayload
from app.interpretation.prompt import ARCHITECTURAL_EVIDENCE_PROMPT, page_request_text
from app.preprocessing.pages import PreprocessedPage


class VisionProvider(Protocol):
    @property
    def provider_name(self) -> Literal["mock", "openai", "gemini", "local_qwen"]: ...

    model_identifier: str
    configured: bool

    def extract_page(
        self,
        page: PreprocessedPage,
        *,
        source_filename: str,
    ) -> PageEvidencePayload: ...


@dataclass(frozen=True)
class ProviderHealthDiagnostics:
    endpoint_reachable: bool | None = None
    model_available: bool | None = None


@runtime_checkable
class HealthCheckedVisionProvider(Protocol):
    def check_health(self) -> ProviderHealthDiagnostics: ...


@runtime_checkable
class ExtractionSessionVisionProvider(Protocol):
    def extraction_session(self) -> AbstractContextManager[None]: ...


class MockVisionProvider:
    provider_name: Literal["mock"] = "mock"
    model_identifier = "mock-architectural-evidence-v1"
    configured = True

    def __init__(
        self,
        payloads: list[PageEvidencePayload] | None = None,
        failure: Exception | None = None,
    ) -> None:
        self._payloads = payloads
        self._failure = failure
        self._fixture_directory = Path(__file__).resolve().parents[1] / "fixtures"

    def _load_fixture(self, filename: str, page_index: int) -> PageEvidencePayload:
        is_golden = "vue_exact_measurements" in filename.lower() and page_index == 0
        fixture_name = "golden_mock_page.json" if is_golden else "generic_mock_page.json"
        fixture = self._fixture_directory / fixture_name
        return PageEvidencePayload.model_validate_json(fixture.read_text(encoding="utf-8"))

    def extract_page(
        self,
        page: PreprocessedPage,
        *,
        source_filename: str,
    ) -> PageEvidencePayload:
        if self._failure is not None:
            raise self._failure
        if self._payloads is not None:
            try:
                return self._payloads[page.metadata.page_index].model_copy(deep=True)
            except IndexError as error:
                raise ProviderMalformedOutputError(
                    "Mock provider has no payload for the requested page.",
                    provider="mock",
                ) from error
        return self._load_fixture(source_filename, page.metadata.page_index)


class UnconfiguredOpenAIProvider:
    provider_name: Literal["openai"] = "openai"
    configured = False

    def __init__(self, *, model: str) -> None:
        self.model_identifier = model

    def extract_page(
        self,
        page: PreprocessedPage,
        *,
        source_filename: str,
    ) -> PageEvidencePayload:
        del page, source_filename
        raise ProviderError(
            "OpenAI extraction is selected, but OPENAI_API_KEY is not configured.",
            code=ProviderErrorCode.NOT_CONFIGURED,
            provider="openai",
            retryable=False,
            http_status=503,
        )


def _request_id(error: BaseException) -> str | None:
    direct = getattr(error, "request_id", None)
    if isinstance(direct, str) and direct:
        return direct
    response = getattr(error, "response", None)
    headers = getattr(response, "headers", None)
    if headers is not None:
        for header in ("x-request-id", "x-goog-request-id"):
            value = headers.get(header)
            if isinstance(value, str) and value:
                return value
    return None


def _upstream_error_code(error: BaseException) -> str:
    body = getattr(error, "body", None)
    if not isinstance(body, dict):
        return ""
    nested = body.get("error")
    if isinstance(nested, dict):
        body = nested
    values = [body.get("code"), body.get("type")]
    return " ".join(str(value).casefold() for value in values if value is not None)


def map_openai_error(error: BaseException) -> ProviderError:
    """Map SDK failures to stable, secret-free application diagnostics."""
    request_id = _request_id(error)
    upstream_code = _upstream_error_code(error)
    if isinstance(error, APITimeoutError):
        return ProviderTimeoutError(request_id=request_id)
    if isinstance(error, (AuthenticationError, PermissionDeniedError)):
        return ProviderError(
            "OpenAI authentication failed. Check the API key and project access.",
            code=ProviderErrorCode.AUTHENTICATION_FAILED,
            provider="openai",
            retryable=False,
            request_id=request_id,
            http_status=401,
        )
    if isinstance(error, RateLimitError):
        quota_markers = ("quota", "billing", "credit", "insufficient_quota")
        if any(marker in upstream_code for marker in quota_markers):
            return ProviderError(
                "OpenAI billing or quota does not permit this extraction.",
                code=ProviderErrorCode.BILLING_OR_QUOTA,
                provider="openai",
                retryable=False,
                request_id=request_id,
                http_status=402,
            )
        return ProviderError(
            "OpenAI rate-limited the extraction. Retry after a short delay.",
            code=ProviderErrorCode.RATE_LIMITED,
            provider="openai",
            retryable=True,
            request_id=request_id,
            http_status=429,
        )
    model_markers = ("model_not_found", "unsupported_model", "model unavailable")
    if isinstance(error, NotFoundError) or (
        isinstance(error, BadRequestError)
        and any(marker in upstream_code for marker in model_markers)
    ):
        return ProviderError(
            "The configured OpenAI model is unavailable to this API project.",
            code=ProviderErrorCode.MODEL_UNAVAILABLE,
            provider="openai",
            retryable=False,
            request_id=request_id,
            http_status=422,
        )
    if isinstance(
        error,
        (
            APIResponseValidationError,
            ContentFilterFinishReasonError,
            LengthFinishReasonError,
            ValidationError,
        ),
    ):
        return ProviderMalformedOutputError(request_id=request_id)
    if isinstance(error, APIConnectionError):
        return ProviderError(
            "OpenAI could not be reached. Check network access and retry.",
            code=ProviderErrorCode.UPSTREAM_ERROR,
            provider="openai",
            retryable=True,
            request_id=request_id,
            http_status=502,
        )
    if isinstance(error, APIError):
        return ProviderError(
            "OpenAI returned an upstream error during evidence extraction.",
            code=ProviderErrorCode.UPSTREAM_ERROR,
            provider="openai",
            retryable=True,
            request_id=request_id,
            http_status=502,
        )
    return ProviderError(
        "The OpenAI provider failed unexpectedly during evidence extraction.",
        code=ProviderErrorCode.UPSTREAM_ERROR,
        provider="openai",
        retryable=False,
        request_id=request_id,
        http_status=502,
    )


class OpenAIVisionProvider:
    provider_name: Literal["openai"] = "openai"
    configured = True

    def __init__(self, *, api_key: str, model: str, client: Any | None = None) -> None:
        if not api_key:
            raise ProviderError(
                "OpenAI extraction is selected, but OPENAI_API_KEY is not configured.",
                code=ProviderErrorCode.NOT_CONFIGURED,
                provider="openai",
                retryable=False,
                http_status=503,
            )
        self.model_identifier = model
        self._client: Any = client if client is not None else OpenAI(api_key=api_key)

    def extract_page(
        self,
        page: PreprocessedPage,
        *,
        source_filename: str,
    ) -> PageEvidencePayload:
        encoded_image = base64.b64encode(page.processed_png_bytes).decode("ascii")
        try:
            response: Any = self._client.responses.parse(
                model=self.model_identifier,
                instructions=ARCHITECTURAL_EVIDENCE_PROMPT,
                input=[
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "input_text",
                                "text": page_request_text(
                                    source_filename, page.metadata.page_index
                                ),
                            },
                            {
                                "type": "input_image",
                                "image_url": f"data:image/png;base64,{encoded_image}",
                                "detail": "high",
                            },
                        ],
                    }
                ],
                text_format=PageEvidencePayload,
                store=False,
            )
        except (
            APIError,
            ContentFilterFinishReasonError,
            LengthFinishReasonError,
            ValidationError,
        ) as error:
            raise map_openai_error(error) from error
        except Exception as error:
            raise map_openai_error(error) from error

        parsed = response.output_parsed
        if not isinstance(parsed, PageEvidencePayload):
            try:
                parsed = PageEvidencePayload.model_validate(parsed)
            except ValidationError as error:
                raise ProviderMalformedOutputError(
                    "OpenAI structured output did not match the evidence schema."
                ) from error
        return parsed
