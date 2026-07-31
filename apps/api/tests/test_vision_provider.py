from __future__ import annotations

from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from openai import (
    APIConnectionError,
    APITimeoutError,
    AuthenticationError,
    BadRequestError,
    NotFoundError,
    RateLimitError,
)

from app.domain.errors import (
    ProviderError,
    ProviderErrorCode,
    ProviderMalformedOutputError,
)
from app.domain.evidence import (
    PreprocessingTransform,
    SourcePage,
    SourceType,
)
from app.preprocessing.pages import PreprocessedPage
from app.services.vision_provider import (
    MockVisionProvider,
    OpenAIVisionProvider,
    map_openai_error,
)


def make_page(page_index: int = 0) -> PreprocessedPage:
    return PreprocessedPage(
        metadata=SourcePage(
            page_index=page_index,
            image_width=10,
            image_height=10,
            source_type=SourceType.PNG,
            preprocessing=PreprocessingTransform(
                original_width=10,
                original_height=10,
                processed_width=10,
                processed_height=10,
                scale_factor=1,
            ),
        ),
        original_bytes=b"original",
        processed_png_bytes=b"png",
    )


def test_mock_provider_is_deterministic_and_returns_independent_models() -> None:
    provider = MockVisionProvider()

    first = provider.extract_page(make_page(), source_filename="ordinary-plan.png")
    second = provider.extract_page(make_page(), source_filename="ordinary-plan.png")

    assert first == second
    assert first is not second
    assert first.warnings[0].code == "GENERIC_MOCK_RESPONSE"


def test_mock_provider_rejects_missing_page_fixture() -> None:
    provider = MockVisionProvider(payloads=[])

    with pytest.raises(ProviderMalformedOutputError, match="no payload"):
        provider.extract_page(make_page(), source_filename="plan.png")


class FakeResponses:
    def __init__(self, parsed: object) -> None:
        self.parsed = parsed
        self.arguments: dict[str, Any] = {}

    def parse(self, **kwargs: Any) -> object:
        self.arguments = kwargs
        return SimpleNamespace(output_parsed=self.parsed)


def test_openai_adapter_uses_structured_responses_without_storage() -> None:
    generic = MockVisionProvider().extract_page(make_page(), source_filename="ordinary-plan.png")
    responses = FakeResponses(generic.model_dump(mode="json", by_alias=True))
    client = SimpleNamespace(responses=responses)
    provider = OpenAIVisionProvider(
        api_key="test-only",
        model="test-vision-model",
        client=client,
    )

    parsed = provider.extract_page(make_page(), source_filename="plan.png")

    assert parsed == generic
    assert responses.arguments["store"] is False
    assert responses.arguments["text_format"].__name__ == "PageEvidencePayload"
    content = responses.arguments["input"][0]["content"]
    assert content[1]["image_url"].startswith("data:image/png;base64,")


def test_openai_adapter_rejects_malformed_structured_output() -> None:
    client = SimpleNamespace(responses=FakeResponses({"not": "evidence"}))
    provider = OpenAIVisionProvider(
        api_key="test-only",
        model="test-model",
        client=client,
    )

    with pytest.raises(ProviderMalformedOutputError):
        provider.extract_page(make_page(), source_filename="plan.png")


def test_openai_provider_requires_api_key() -> None:
    with pytest.raises(ProviderError, match="OPENAI_API_KEY") as caught:
        OpenAIVisionProvider(api_key="", model="test-model")

    assert caught.value.code == ProviderErrorCode.NOT_CONFIGURED
    assert not caught.value.retryable


def status_error(
    exception_type: type[ProviderError] | type[Exception],
    status_code: int,
    body: object,
) -> BaseException:
    request = httpx.Request("POST", "https://api.openai.com/v1/responses")
    response = httpx.Response(
        status_code,
        request=request,
        headers={"x-request-id": "req_safe_123"},
    )
    return exception_type("safe test upstream error", response=response, body=body)  # type: ignore[call-arg]


@pytest.mark.parametrize(
    ("upstream", "expected_code", "retryable", "http_status"),
    [
        (
            status_error(
                AuthenticationError,
                401,
                {"error": {"code": "invalid_api_key"}},
            ),
            ProviderErrorCode.AUTHENTICATION_FAILED,
            False,
            401,
        ),
        (
            status_error(
                RateLimitError,
                429,
                {"error": {"code": "insufficient_quota"}},
            ),
            ProviderErrorCode.BILLING_OR_QUOTA,
            False,
            402,
        ),
        (
            status_error(
                RateLimitError,
                429,
                {"error": {"code": "rate_limit_exceeded"}},
            ),
            ProviderErrorCode.RATE_LIMITED,
            True,
            429,
        ),
        (
            status_error(
                NotFoundError,
                404,
                {"error": {"code": "model_not_found"}},
            ),
            ProviderErrorCode.MODEL_UNAVAILABLE,
            False,
            422,
        ),
        (
            status_error(
                BadRequestError,
                400,
                {"error": {"code": "unsupported_model"}},
            ),
            ProviderErrorCode.MODEL_UNAVAILABLE,
            False,
            422,
        ),
        (
            APITimeoutError(request=httpx.Request("POST", "https://api.openai.com/v1/responses")),
            ProviderErrorCode.TIMEOUT,
            True,
            504,
        ),
        (
            APIConnectionError(
                message="test connection failure",
                request=httpx.Request("POST", "https://api.openai.com/v1/responses"),
            ),
            ProviderErrorCode.UPSTREAM_ERROR,
            True,
            502,
        ),
    ],
)
def test_openai_sdk_error_mapping_is_safe_and_machine_readable(
    upstream: BaseException,
    expected_code: ProviderErrorCode,
    retryable: bool,
    http_status: int,
) -> None:
    result = map_openai_error(upstream)

    assert result.code == expected_code
    assert result.retryable is retryable
    assert result.http_status == http_status
    assert result.provider == "openai"
    assert "test connection failure" not in str(result)
    if hasattr(upstream, "response"):
        assert result.request_id == "req_safe_123"


def test_validation_error_maps_to_structured_output_invalid() -> None:
    provider = OpenAIVisionProvider(
        api_key="test-only",
        model="test-model",
        client=SimpleNamespace(responses=FakeResponses({"not": "evidence"})),
    )

    with pytest.raises(ProviderMalformedOutputError) as caught:
        provider.extract_page(make_page(), source_filename="plan.png")

    assert caught.value.code == ProviderErrorCode.STRUCTURED_OUTPUT_INVALID
    assert caught.value.retryable
