from __future__ import annotations

from datetime import UTC, datetime
from threading import Event, Thread
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from openai import APIConnectionError, APITimeoutError
from pydantic import ValidationError

from app.config import Settings
from app.domain.errors import ProviderError, ProviderErrorCode
from app.domain.evidence import SourceType
from app.ingestion.uploads import IngestedUpload
from app.main import create_app, create_vision_provider
from app.services.architectural_extractor import ArchitecturalExtractor
from app.services.local_qwen_vision_provider import (
    LocalQwenVisionProvider,
    UnconfiguredLocalQwenProvider,
)
from app.services.vision_provider import MockVisionProvider
from tests.conftest import make_image_bytes
from tests.test_vision_provider import make_page


class FakeModels:
    def __init__(
        self,
        identifiers: list[str] | None = None,
        failure: Exception | None = None,
    ) -> None:
        self.identifiers = identifiers or []
        self.failure = failure
        self.calls = 0

    def list(self) -> list[SimpleNamespace]:
        self.calls += 1
        if self.failure is not None:
            raise self.failure
        return [SimpleNamespace(id=identifier) for identifier in self.identifiers]


class FakeCompletions:
    def __init__(self, responses: list[str | Exception]) -> None:
        self.responses = responses
        self.arguments: list[dict[str, Any]] = []

    def create(self, **kwargs: Any) -> SimpleNamespace:
        self.arguments.append(kwargs)
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content=response))],
            request_id=f"local-request-{len(self.arguments)}",
        )


def fake_client(
    responses: list[str | Exception],
    *,
    models: list[str] | None = None,
    model_failure: Exception | None = None,
) -> SimpleNamespace:
    return SimpleNamespace(
        models=FakeModels(models or ["qwen-test-model"], failure=model_failure),
        chat=SimpleNamespace(completions=FakeCompletions(responses)),
    )


def valid_payload_json() -> str:
    payload = MockVisionProvider().extract_page(make_page(), source_filename="ordinary-plan.png")
    return payload.model_dump_json(by_alias=True)


def make_provider(client: Any) -> LocalQwenVisionProvider:
    return LocalQwenVisionProvider(
        base_url="http://127.0.0.1:1234/v1",
        model="qwen-test-model",
        client=client,
    )


def test_local_adapter_uses_lm_studio_json_image_request_without_cloud() -> None:
    client = fake_client([valid_payload_json()])
    provider = make_provider(client)

    result = provider.extract_page(make_page(), source_filename="plan.png")

    assert result.rooms == []
    assert client.models.calls == 1
    assert len(client.chat.completions.arguments) == 1
    arguments = client.chat.completions.arguments[0]
    assert arguments["model"] == "qwen-test-model"
    assert arguments["response_format"] == {"type": "json_object"}
    assert arguments["temperature"] == 0
    assert "Do not create global plan coordinates" in arguments["messages"][0]["content"]
    user_content = arguments["messages"][1]["content"]
    assert 'source "plan.png"' in user_content[0]["text"]
    assert user_content[1]["image_url"]["url"].startswith("data:image/png;base64,")


def test_local_adapter_repairs_malformed_json_once() -> None:
    client = fake_client(["not-json", valid_payload_json()])
    provider = make_provider(client)

    result = provider.extract_page(make_page(), source_filename="plan.png")

    assert result.warnings[0].code == "GENERIC_MOCK_RESPONSE"
    assert len(client.chat.completions.arguments) == 2
    repair_text = client.chat.completions.arguments[1]["messages"][1]["content"][0]["text"]
    assert "response was not valid JSON" in repair_text
    assert "corrected JSON only" in repair_text
    first_image = client.chat.completions.arguments[0]["messages"][1]["content"][1]
    repair_image = client.chat.completions.arguments[1]["messages"][1]["content"][1]
    assert repair_image == first_image


def test_local_adapter_repairs_schema_invalid_json_once() -> None:
    client = fake_client(["{}", valid_payload_json()])
    provider = make_provider(client)

    provider.extract_page(make_page(), source_filename="plan.png")

    repair_text = client.chat.completions.arguments[1]["messages"][1]["content"][0]["text"]
    assert "drawing: missing" in repair_text


def test_local_adapter_rejects_failed_repair_with_safe_validation_summary() -> None:
    client = fake_client(["{}", '{"rooms": "not-a-list"}'])
    provider = make_provider(client)

    with pytest.raises(ProviderError) as caught:
        provider.extract_page(make_page(), source_filename="plan.png")

    assert caught.value.code == ProviderErrorCode.STRUCTURED_OUTPUT_INVALID
    assert caught.value.provider == "local_qwen"
    assert caught.value.request_id == "local-request-2"
    assert "after one repair attempt" in str(caught.value)
    assert "not-a-list" not in str(caught.value)
    assert len(client.chat.completions.arguments) == 2


def test_local_adapter_maps_timeout() -> None:
    timeout = APITimeoutError(
        request=httpx.Request("POST", "http://127.0.0.1:1234/v1/chat/completions")
    )
    provider = make_provider(fake_client([timeout]))

    with pytest.raises(ProviderError) as caught:
        provider.extract_page(make_page(), source_filename="plan.png")

    assert caught.value.code == ProviderErrorCode.TIMEOUT
    assert caught.value.http_status == 504
    assert caught.value.retryable


def test_local_adapter_maps_unreachable_endpoint_to_actionable_error() -> None:
    unavailable = APIConnectionError(
        message="test connection refused",
        request=httpx.Request("GET", "http://127.0.0.1:1234/v1/models"),
    )
    provider = make_provider(fake_client([], model_failure=unavailable))

    with pytest.raises(ProviderError) as caught:
        provider.extract_page(make_page(), source_filename="plan.png")

    assert caught.value.code == ProviderErrorCode.LOCAL_PROVIDER_UNREACHABLE
    assert caught.value.http_status == 503
    assert str(caught.value) == "LM Studio is not reachable at http://127.0.0.1:1234"
    assert "test connection refused" not in str(caught.value)


def test_local_adapter_rejects_configured_model_missing_from_discovery() -> None:
    provider = make_provider(fake_client([], models=["different-loaded-model"]))

    with pytest.raises(ProviderError) as caught:
        provider.extract_page(make_page(), source_filename="plan.png")

    assert caught.value.code == ProviderErrorCode.MODEL_UNAVAILABLE
    assert caught.value.http_status == 422


def test_local_model_discovery_reports_reachability_and_availability() -> None:
    available = make_provider(fake_client([], models=["qwen-test-model"]))
    missing = make_provider(fake_client([], models=["different-model"]))

    assert available.check_health().endpoint_reachable is True
    assert available.check_health().model_available is True
    assert missing.check_health().endpoint_reachable is True
    assert missing.check_health().model_available is False


def test_local_health_metadata_and_secret_safety() -> None:
    secret = "compatibility-value-never-returned"
    client = fake_client([], models=["qwen-test-model"])
    provider = LocalQwenVisionProvider(
        base_url="http://127.0.0.1:1234/v1",
        model="qwen-test-model",
        api_key=secret,
        client=client,
    )
    api_client = TestClient(create_app(provider=provider))

    response = api_client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "planscape-api",
        "evidenceSchemaVersion": "1.0",
        "provider": "local_qwen",
        "model": "qwen-test-model",
        "providerConfigured": True,
        "endpointReachable": True,
        "modelAvailable": True,
    }
    assert secret not in response.text


def test_local_provider_mocked_http_extraction_returns_valid_architectural_evidence() -> None:
    provider = make_provider(fake_client([valid_payload_json()]))
    client = TestClient(create_app(provider=provider))

    response = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["evidence"]["version"] == "1.0"
    assert body["evidence"]["extractionMetadata"]["provider"] == "local_qwen"
    assert body["evidence"]["extractionMetadata"]["modelIdentifier"] == "qwen-test-model"
    assert body["preprocessing"]["pages"][0]["pageIndex"] == 0


def test_local_provider_is_selected_from_configuration_without_cloud_call() -> None:
    settings = Settings(
        vision_provider="local_qwen",
        local_vision_model="qwen-configured-model",
        local_vision_base_url="http://127.0.0.1:1234/v1",
    )

    provider = create_vision_provider(settings)

    assert isinstance(provider, LocalQwenVisionProvider)
    assert provider.model_identifier == "qwen-configured-model"
    assert provider.base_url == "http://127.0.0.1:1234/v1"


def test_local_provider_without_model_starts_and_reports_not_configured() -> None:
    provider = UnconfiguredLocalQwenProvider(model=None)
    client = TestClient(create_app(provider=provider))

    health = client.get("/health")
    extraction = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )

    assert health.status_code == 200
    assert health.json()["provider"] == "local_qwen"
    assert health.json()["providerConfigured"] is False
    assert extraction.status_code == 503
    assert extraction.json()["code"] == "PROVIDER_NOT_CONFIGURED"


def test_local_base_url_rejects_non_loopback_cloud_endpoint() -> None:
    with pytest.raises(ValidationError, match="loopback HTTP"):
        Settings(
            vision_provider="local_qwen",
            local_vision_model="qwen-test-model",
            local_vision_base_url="https://example.com/v1",
        )


def test_local_multi_page_extraction_is_ordered_and_discovers_model_once() -> None:
    client = fake_client([valid_payload_json(), valid_payload_json()])
    provider = make_provider(client)
    extractor = ArchitecturalExtractor(
        provider,
        clock=lambda: datetime(2026, 7, 17, tzinfo=UTC),
    )
    pages = [make_page(0), make_page(1)]
    upload = IngestedUpload(
        filename="two-page-plan.pdf",
        source_type=SourceType.PDF,
        content=b"%PDF-test",
    )

    evidence = extractor.extract(upload, pages)

    assert client.models.calls == 1
    assert len(client.chat.completions.arguments) == 2
    first_text = client.chat.completions.arguments[0]["messages"][1]["content"][0]["text"]
    second_text = client.chat.completions.arguments[1]["messages"][1]["content"][0]["text"]
    assert "page 0" in first_text
    assert "page 1" in second_text
    assert evidence.extraction_metadata.provider == "local_qwen"
    assert evidence.extraction_metadata.pages_extracted == 2
    assert [warning.page_index for warning in evidence.warnings] == [0, 1]


def test_local_extraction_sessions_queue_instead_of_running_concurrently() -> None:
    provider = make_provider(fake_client([]))
    first_entered = Event()
    release_first = Event()
    second_entered = Event()

    def first_session() -> None:
        with provider.extraction_session():
            first_entered.set()
            assert release_first.wait(timeout=2)

    def second_session() -> None:
        assert first_entered.wait(timeout=2)
        with provider.extraction_session():
            second_entered.set()

    first = Thread(target=first_session)
    second = Thread(target=second_session)
    first.start()
    second.start()
    assert first_entered.wait(timeout=2)
    assert not second_entered.wait(timeout=0.05)
    release_first.set()
    first.join(timeout=2)
    second.join(timeout=2)

    assert not first.is_alive()
    assert not second.is_alive()
    assert second_entered.is_set()
