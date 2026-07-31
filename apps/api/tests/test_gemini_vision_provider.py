from __future__ import annotations

from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from google.genai import errors

from app.domain.errors import (
    ProviderError,
    ProviderErrorCode,
    ProviderMalformedOutputError,
)
from app.services.gemini_vision_provider import (
    GeminiVisionProvider,
    UnconfiguredGeminiProvider,
    map_gemini_error,
)
from app.services.vision_provider import MockVisionProvider
from tests.test_vision_provider import make_page


class FakeGeminiModels:
    def __init__(self, response: object) -> None:
        self.response = response
        self.arguments: dict[str, Any] = {}

    def generate_content(self, **kwargs: Any) -> object:
        self.arguments = kwargs
        return self.response


def fake_client(response: object) -> SimpleNamespace:
    return SimpleNamespace(models=FakeGeminiModels(response))


def test_gemini_adapter_uses_image_prompt_and_structured_schema() -> None:
    payload = MockVisionProvider().extract_page(make_page(), source_filename="ordinary-plan.png")
    client = fake_client(SimpleNamespace(parsed=payload, text=None, sdk_http_response=None))
    provider = GeminiVisionProvider(
        api_key="test-only",
        model="gemini-test-model",
        client=client,
    )

    result = provider.extract_page(make_page(), source_filename="plan.png")

    assert result == payload
    arguments = client.models.arguments
    assert arguments["model"] == "gemini-test-model"
    assert 'source "plan.png"' in arguments["contents"][0]
    assert arguments["contents"][1].inline_data.mime_type == "image/png"
    assert arguments["config"].temperature == 0
    assert arguments["config"].response_mime_type == "application/json"
    assert arguments["config"].response_json_schema is not None
    assert "rooms" in arguments["config"].response_json_schema["properties"]
    assert arguments["config"].system_instruction


def test_gemini_adapter_validates_json_when_sdk_does_not_parse_model() -> None:
    payload = MockVisionProvider().extract_page(make_page(), source_filename="ordinary-plan.png")
    response = SimpleNamespace(
        parsed=None,
        text=payload.model_dump_json(by_alias=True),
        sdk_http_response=SimpleNamespace(headers={"x-goog-request-id": "req-json"}),
    )
    provider = GeminiVisionProvider(
        api_key="test-only",
        model="gemini-test-model",
        client=fake_client(response),
    )

    assert provider.extract_page(make_page(), source_filename="plan.png") == payload


@pytest.mark.parametrize("text", [None, "{}", "not-json"])
def test_gemini_adapter_rejects_missing_or_invalid_structured_output(
    text: str | None,
) -> None:
    response = SimpleNamespace(
        parsed=None,
        text=text,
        sdk_http_response=SimpleNamespace(headers={"x-goog-request-id": "req-invalid"}),
    )
    provider = GeminiVisionProvider(
        api_key="test-only",
        model="gemini-test-model",
        client=fake_client(response),
    )

    with pytest.raises(ProviderMalformedOutputError) as caught:
        provider.extract_page(make_page(), source_filename="plan.png")

    assert caught.value.code == ProviderErrorCode.STRUCTURED_OUTPUT_INVALID
    assert caught.value.provider == "gemini"
    assert caught.value.request_id == "req-invalid"


def test_gemini_provider_requires_api_key() -> None:
    with pytest.raises(ProviderError) as caught:
        GeminiVisionProvider(api_key="", model="gemini-test-model")

    assert caught.value.code == ProviderErrorCode.NOT_CONFIGURED
    assert caught.value.provider == "gemini"
    assert not caught.value.retryable


def test_unconfigured_gemini_provider_reports_safe_configuration_error() -> None:
    provider = UnconfiguredGeminiProvider(model="gemini-test-model")

    with pytest.raises(ProviderError) as caught:
        provider.extract_page(make_page(), source_filename="plan.png")

    assert not provider.configured
    assert caught.value.code == ProviderErrorCode.NOT_CONFIGURED
    assert "GEMINI_API_KEY" in str(caught.value)


def gemini_error(code: int, status: str, message: str) -> errors.APIError:
    request = httpx.Request("POST", "https://generativelanguage.googleapis.com/test")
    response = httpx.Response(
        code,
        request=request,
        headers={"x-goog-request-id": "gemini-req-123"},
    )
    error_type = errors.ServerError if code >= 500 else errors.ClientError
    return error_type(
        code,
        {"error": {"status": status, "message": message}},
        response=response,
    )


@pytest.mark.parametrize(
    ("upstream", "expected_code", "retryable", "http_status"),
    [
        (
            gemini_error(401, "UNAUTHENTICATED", "API key not valid"),
            ProviderErrorCode.AUTHENTICATION_FAILED,
            False,
            401,
        ),
        (
            gemini_error(403, "PERMISSION_DENIED", "Project access denied"),
            ProviderErrorCode.AUTHENTICATION_FAILED,
            False,
            401,
        ),
        (
            gemini_error(429, "RESOURCE_EXHAUSTED", "Quota exceeded"),
            ProviderErrorCode.BILLING_OR_QUOTA,
            False,
            402,
        ),
        (
            gemini_error(429, "RESOURCE_EXHAUSTED", "Too many requests"),
            ProviderErrorCode.RATE_LIMITED,
            True,
            429,
        ),
        (
            gemini_error(404, "NOT_FOUND", "Model was not found"),
            ProviderErrorCode.MODEL_UNAVAILABLE,
            False,
            422,
        ),
        (
            gemini_error(500, "INTERNAL", "Temporary server failure"),
            ProviderErrorCode.UPSTREAM_ERROR,
            True,
            502,
        ),
        (
            gemini_error(504, "DEADLINE_EXCEEDED", "Request timed out"),
            ProviderErrorCode.TIMEOUT,
            True,
            504,
        ),
    ],
)
def test_gemini_error_mapping_is_safe_and_machine_readable(
    upstream: BaseException,
    expected_code: ProviderErrorCode,
    retryable: bool,
    http_status: int,
) -> None:
    result = map_gemini_error(upstream)

    assert result.code == expected_code
    assert result.provider == "gemini"
    assert result.retryable is retryable
    assert result.http_status == http_status
    assert result.request_id == "gemini-req-123"
    assert "API key not valid" not in str(result)


def test_gemini_timeout_maps_to_retryable_timeout() -> None:
    result = map_gemini_error(httpx.ReadTimeout("timed out"))

    assert result.code == ProviderErrorCode.TIMEOUT
    assert result.retryable
    assert result.provider == "gemini"
