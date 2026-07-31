from __future__ import annotations

import base64
import json
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from json import JSONDecodeError
from typing import Any, Literal
from urllib.parse import urlsplit

from openai import (
    APIConnectionError,
    APIError,
    APITimeoutError,
    BadRequestError,
    NotFoundError,
    OpenAI,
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
from app.services.vision_provider import ProviderHealthDiagnostics, _request_id

LOCAL_MAX_OUTPUT_TOKENS = 16_384


def _safe_endpoint_origin(base_url: str) -> str:
    parsed = urlsplit(base_url)
    return f"{parsed.scheme}://{parsed.netloc}"


def _local_error_text(error: BaseException) -> str:
    values: list[object] = [
        getattr(error, "code", None),
        getattr(error, "type", None),
        getattr(error, "body", None),
    ]
    return " ".join(str(value).casefold() for value in values if value is not None)


def map_local_qwen_error(error: BaseException, *, base_url: str) -> ProviderError:
    """Map LM Studio/OpenAI-compatible failures to safe provider diagnostics."""
    request_id = _request_id(error)
    if isinstance(error, (APITimeoutError, TimeoutError)):
        return ProviderTimeoutError(provider="local_qwen", request_id=request_id)
    if isinstance(error, APIConnectionError):
        return ProviderError(
            f"LM Studio is not reachable at {_safe_endpoint_origin(base_url)}",
            code=ProviderErrorCode.LOCAL_PROVIDER_UNREACHABLE,
            provider="local_qwen",
            retryable=True,
            request_id=request_id,
            http_status=503,
        )
    text = _local_error_text(error)
    model_markers = ("model", "not found", "unavailable", "not loaded")
    if isinstance(error, NotFoundError) or (
        isinstance(error, BadRequestError)
        and "model" in text
        and any(marker in text for marker in model_markers[1:])
    ):
        return ProviderError(
            "The configured LM Studio model is unavailable. Confirm LOCAL_VISION_MODEL "
            "matches an identifier returned by GET /v1/models.",
            code=ProviderErrorCode.MODEL_UNAVAILABLE,
            provider="local_qwen",
            retryable=False,
            request_id=request_id,
            http_status=422,
        )
    if isinstance(error, APIError):
        status_code = getattr(error, "status_code", None)
        return ProviderError(
            "LM Studio returned an upstream error during local evidence extraction.",
            code=ProviderErrorCode.UPSTREAM_ERROR,
            provider="local_qwen",
            retryable=isinstance(status_code, int) and status_code >= 500,
            request_id=request_id,
            http_status=502,
        )
    return ProviderError(
        "The local Qwen provider failed unexpectedly during evidence extraction.",
        code=ProviderErrorCode.UPSTREAM_ERROR,
        provider="local_qwen",
        retryable=False,
        request_id=request_id,
        http_status=502,
    )


def _validation_summary(error: BaseException) -> str:
    if isinstance(error, JSONDecodeError):
        return "response was not valid JSON"
    if isinstance(error, ValidationError):
        summaries: list[str] = []
        for detail in error.errors(include_input=False, include_url=False)[:5]:
            location = ".".join(str(part) for part in detail["loc"]) or "root"
            summaries.append(f"{location}: {detail['type']}")
        remainder = error.error_count() - len(summaries)
        if remainder > 0:
            summaries.append(f"{remainder} additional validation error(s)")
        return "; ".join(summaries)
    return "response did not contain one JSON object"


def _strip_exact_json_fence(content: str) -> str:
    stripped = content.strip()
    if stripped.startswith("```json") and stripped.endswith("```"):
        return stripped[7:-3].strip()
    if stripped.startswith("```") and stripped.endswith("```"):
        return stripped[3:-3].strip()
    return stripped


def _response_request_id(response: Any) -> str | None:
    for attribute in ("request_id", "_request_id"):
        value = getattr(response, attribute, None)
        if isinstance(value, str) and value:
            return value
    return None


def _response_content(response: Any) -> str:
    try:
        content = response.choices[0].message.content
    except (AttributeError, IndexError, TypeError) as error:
        raise ValueError("response did not contain one JSON object") from error
    if not isinstance(content, str) or not content.strip():
        raise ValueError("response did not contain one JSON object")
    return content


class UnconfiguredLocalQwenProvider:
    provider_name: Literal["local_qwen"] = "local_qwen"
    configured = False

    def __init__(self, *, model: str | None) -> None:
        self.model_identifier = model or "not-configured"

    def check_health(self) -> ProviderHealthDiagnostics:
        return ProviderHealthDiagnostics(endpoint_reachable=None, model_available=False)

    def extract_page(
        self,
        page: PreprocessedPage,
        *,
        source_filename: str,
    ) -> PageEvidencePayload:
        del page, source_filename
        raise ProviderError(
            "Local Qwen extraction is selected, but LOCAL_VISION_MODEL is not configured.",
            code=ProviderErrorCode.NOT_CONFIGURED,
            provider="local_qwen",
            retryable=False,
            http_status=503,
        )


class LocalQwenVisionProvider:
    provider_name: Literal["local_qwen"] = "local_qwen"
    configured = True

    def __init__(
        self,
        *,
        base_url: str,
        model: str,
        api_key: str = "lm-studio",
        timeout_seconds: float = 300,
        client: Any | None = None,
    ) -> None:
        if not model.strip():
            raise ProviderError(
                "Local Qwen extraction is selected, but LOCAL_VISION_MODEL is not configured.",
                code=ProviderErrorCode.NOT_CONFIGURED,
                provider="local_qwen",
                retryable=False,
                http_status=503,
            )
        self.model_identifier = model.strip()
        self.base_url = base_url.rstrip("/")
        self._client: Any = (
            client
            if client is not None
            else OpenAI(
                api_key=api_key or "lm-studio",
                base_url=self.base_url,
                timeout=timeout_seconds,
                max_retries=0,
            )
        )
        self._request_lock = threading.Lock()
        self._session_state = threading.local()
        self._schema_text = json.dumps(
            PageEvidencePayload.model_json_schema(by_alias=True, mode="validation"),
            separators=(",", ":"),
            sort_keys=True,
        )

    def _model_ids(self) -> tuple[str, ...]:
        try:
            response = self._client.models.list()
            identifiers = {
                identifier
                for model in response
                if isinstance((identifier := getattr(model, "id", None)), str) and identifier
            }
        except Exception as error:
            raise map_local_qwen_error(error, base_url=self.base_url) from error
        return tuple(sorted(identifiers))

    def check_health(self) -> ProviderHealthDiagnostics:
        try:
            identifiers = self._model_ids()
        except ProviderError as error:
            reachable = error.code not in {
                ProviderErrorCode.LOCAL_PROVIDER_UNREACHABLE,
                ProviderErrorCode.TIMEOUT,
            }
            return ProviderHealthDiagnostics(
                endpoint_reachable=reachable,
                model_available=False,
            )
        return ProviderHealthDiagnostics(
            endpoint_reachable=True,
            model_available=self.model_identifier in identifiers,
        )

    def _ensure_model_available(self) -> None:
        if self.model_identifier not in self._model_ids():
            raise ProviderError(
                "The configured LM Studio model is unavailable. Confirm LOCAL_VISION_MODEL "
                "matches an identifier returned by GET /v1/models.",
                code=ProviderErrorCode.MODEL_UNAVAILABLE,
                provider="local_qwen",
                retryable=False,
                http_status=422,
            )

    @contextmanager
    def extraction_session(self) -> Iterator[None]:
        self._request_lock.acquire()
        try:
            self._ensure_model_available()
            self._session_state.active = True
            yield
        finally:
            self._session_state.active = False
            self._request_lock.release()

    def _request(
        self,
        page: PreprocessedPage,
        *,
        source_filename: str,
        repair_summary: str | None,
    ) -> Any:
        encoded_image = base64.b64encode(page.processed_png_bytes).decode("ascii")
        if repair_summary is None:
            request_text = (
                f"{page_request_text(source_filename, page.metadata.page_index)} "
                "Return exactly one JSON object matching this PageEvidencePayload schema. "
                f"JSON schema: {self._schema_text}"
            )
        else:
            request_text = (
                "The previous response failed strict validation. Correct it using the same "
                "source image and return corrected JSON only. Do not omit invalid fields or "
                f"invent evidence. Validation summary: {repair_summary}. "
                f"JSON schema: {self._schema_text}"
            )
        try:
            return self._client.chat.completions.create(
                model=self.model_identifier,
                messages=[
                    {"role": "system", "content": ARCHITECTURAL_EVIDENCE_PROMPT},
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": request_text},
                            {
                                "type": "image_url",
                                "image_url": {
                                    "url": f"data:image/png;base64,{encoded_image}",
                                },
                            },
                        ],
                    },
                ],
                response_format={"type": "json_object"},
                temperature=0,
                max_tokens=LOCAL_MAX_OUTPUT_TOKENS,
            )
        except Exception as error:
            raise map_local_qwen_error(error, base_url=self.base_url) from error

    def _parse(self, response: Any) -> PageEvidencePayload:
        content = _strip_exact_json_fence(_response_content(response))
        parsed = json.loads(content)
        return PageEvidencePayload.model_validate(parsed)

    def _extract_page(
        self,
        page: PreprocessedPage,
        *,
        source_filename: str,
    ) -> PageEvidencePayload:
        first = self._request(page, source_filename=source_filename, repair_summary=None)
        try:
            return self._parse(first)
        except (JSONDecodeError, ValidationError, TypeError, ValueError) as initial_error:
            first_summary = _validation_summary(initial_error)

        repaired = self._request(
            page,
            source_filename=source_filename,
            repair_summary=first_summary,
        )
        try:
            return self._parse(repaired)
        except (JSONDecodeError, ValidationError, TypeError, ValueError) as repair_error:
            request_id = _response_request_id(repaired) or _response_request_id(first)
            raise ProviderMalformedOutputError(
                "LM Studio returned invalid ArchitecturalEvidence 1.0 page JSON after one "
                f"repair attempt. Validation summary: {_validation_summary(repair_error)}.",
                provider="local_qwen",
                request_id=request_id,
            ) from repair_error

    def extract_page(
        self,
        page: PreprocessedPage,
        *,
        source_filename: str,
    ) -> PageEvidencePayload:
        if getattr(self._session_state, "active", False):
            return self._extract_page(page, source_filename=source_filename)
        with self.extraction_session():
            return self._extract_page(page, source_filename=source_filename)
