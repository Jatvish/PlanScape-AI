from __future__ import annotations

from typing import Any, Literal

import httpx
from google import genai
from google.genai import errors, types
from pydantic import ValidationError
from requests.exceptions import Timeout as RequestsTimeout

from app.domain.errors import (
    ProviderError,
    ProviderErrorCode,
    ProviderMalformedOutputError,
    ProviderTimeoutError,
)
from app.domain.evidence import PageEvidencePayload
from app.interpretation.prompt import ARCHITECTURAL_EVIDENCE_PROMPT, page_request_text
from app.preprocessing.pages import PreprocessedPage

GEMINI_TIMEOUT_MS = 120_000


def _gemini_request_id(error: BaseException) -> str | None:
    response = getattr(error, "response", None)
    headers = getattr(response, "headers", None)
    if headers is not None:
        for header in ("x-goog-request-id", "x-request-id"):
            value = headers.get(header)
            if isinstance(value, str) and value:
                return value
    return None


def _gemini_error_text(error: BaseException) -> str:
    values: list[object] = [
        getattr(error, "status", None),
        getattr(error, "message", None),
        getattr(error, "details", None),
    ]
    return " ".join(str(value).casefold() for value in values if value is not None)


def map_gemini_error(error: BaseException) -> ProviderError:
    """Map Gemini SDK failures to stable, secret-free provider diagnostics."""
    request_id = _gemini_request_id(error)
    if isinstance(error, (httpx.TimeoutException, RequestsTimeout, TimeoutError)):
        return ProviderTimeoutError(provider="gemini", request_id=request_id)

    code = getattr(error, "code", None)
    text = _gemini_error_text(error)
    if isinstance(error, errors.ClientError):
        if code in {401, 403}:
            return ProviderError(
                "Gemini authentication failed. Check the API key and project access.",
                code=ProviderErrorCode.AUTHENTICATION_FAILED,
                provider="gemini",
                retryable=False,
                request_id=request_id,
                http_status=401,
            )
        if code == 429:
            quota_markers = (
                "quota",
                "billing",
                "credit",
                "free tier",
                "limit: 0",
            )
            if any(marker in text for marker in quota_markers):
                return ProviderError(
                    "Gemini billing or quota does not permit this extraction.",
                    code=ProviderErrorCode.BILLING_OR_QUOTA,
                    provider="gemini",
                    retryable=False,
                    request_id=request_id,
                    http_status=402,
                )
            return ProviderError(
                "Gemini rate-limited the extraction. Retry after a short delay.",
                code=ProviderErrorCode.RATE_LIMITED,
                provider="gemini",
                retryable=True,
                request_id=request_id,
                http_status=429,
            )
        model_markers = (
            "model",
            "not found",
            "not supported",
            "unavailable",
        )
        if code == 404 or (code == 400 and all(marker in text for marker in model_markers[:2])):
            return ProviderError(
                "The configured Gemini model is unavailable to this API project.",
                code=ProviderErrorCode.MODEL_UNAVAILABLE,
                provider="gemini",
                retryable=False,
                request_id=request_id,
                http_status=422,
            )
        return ProviderError(
            "Gemini rejected the evidence-extraction request.",
            code=ProviderErrorCode.UPSTREAM_ERROR,
            provider="gemini",
            retryable=False,
            request_id=request_id,
            http_status=502,
        )
    if isinstance(error, errors.ServerError):
        if code in {408, 504}:
            return ProviderTimeoutError(provider="gemini", request_id=request_id)
        return ProviderError(
            "Gemini returned a temporary upstream error during evidence extraction.",
            code=ProviderErrorCode.UPSTREAM_ERROR,
            provider="gemini",
            retryable=True,
            request_id=request_id,
            http_status=502,
        )
    if isinstance(error, errors.APIError):
        return ProviderError(
            "Gemini returned an upstream error during evidence extraction.",
            code=ProviderErrorCode.UPSTREAM_ERROR,
            provider="gemini",
            retryable=bool(code is not None and code >= 500),
            request_id=request_id,
            http_status=502,
        )
    return ProviderError(
        "The Gemini provider failed unexpectedly during evidence extraction.",
        code=ProviderErrorCode.UPSTREAM_ERROR,
        provider="gemini",
        retryable=False,
        request_id=request_id,
        http_status=502,
    )


class UnconfiguredGeminiProvider:
    provider_name: Literal["gemini"] = "gemini"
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
            "Gemini extraction is selected, but GEMINI_API_KEY is not configured.",
            code=ProviderErrorCode.NOT_CONFIGURED,
            provider="gemini",
            retryable=False,
            http_status=503,
        )


class GeminiVisionProvider:
    provider_name: Literal["gemini"] = "gemini"
    configured = True

    def __init__(self, *, api_key: str, model: str, client: Any | None = None) -> None:
        if not api_key:
            raise ProviderError(
                "Gemini extraction is selected, but GEMINI_API_KEY is not configured.",
                code=ProviderErrorCode.NOT_CONFIGURED,
                provider="gemini",
                retryable=False,
                http_status=503,
            )
        self.model_identifier = model
        self._client: Any = (
            client
            if client is not None
            else genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_MS),
            )
        )

    def extract_page(
        self,
        page: PreprocessedPage,
        *,
        source_filename: str,
    ) -> PageEvidencePayload:
        try:
            response: Any = self._client.models.generate_content(
                model=self.model_identifier,
                contents=[
                    page_request_text(source_filename, page.metadata.page_index),
                    types.Part.from_bytes(
                        data=page.processed_png_bytes,
                        mime_type="image/png",
                    ),
                ],
                config=types.GenerateContentConfig(
                    system_instruction=ARCHITECTURAL_EVIDENCE_PROMPT,
                    temperature=0,
                    max_output_tokens=65_536,
                    response_mime_type="application/json",
                    response_json_schema=PageEvidencePayload.model_json_schema(
                        by_alias=True,
                        mode="validation",
                    ),
                    should_return_http_response=True,
                ),
            )
        except (errors.APIError, httpx.TimeoutException, RequestsTimeout, TimeoutError) as error:
            raise map_gemini_error(error) from error
        except Exception as error:
            raise map_gemini_error(error) from error

        request_id = None
        sdk_response = getattr(response, "sdk_http_response", None)
        headers = getattr(sdk_response, "headers", None)
        if headers is not None:
            request_id = headers.get("x-goog-request-id") or headers.get("x-request-id")
        try:
            if isinstance(response.parsed, PageEvidencePayload):
                return response.parsed
            if response.text:
                return PageEvidencePayload.model_validate_json(response.text)
        except (ValidationError, ValueError, TypeError) as error:
            raise ProviderMalformedOutputError(
                "Gemini structured output did not match the evidence schema.",
                provider="gemini",
                request_id=request_id,
            ) from error
        raise ProviderMalformedOutputError(
            "Gemini returned no structured architectural evidence.",
            provider="gemini",
            request_id=request_id,
        )
