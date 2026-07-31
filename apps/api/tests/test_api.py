from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.config import Settings
from app.domain.errors import (
    ProviderError,
    ProviderErrorCode,
    ProviderTimeoutError,
)
from app.main import create_app
from app.services.vision_provider import MockVisionProvider
from tests.conftest import make_image_bytes, make_pdf_bytes


def test_health(client: TestClient) -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "planscape-api",
        "evidenceSchemaVersion": "1.0",
        "provider": "mock",
        "model": "mock-architectural-evidence-v1",
        "providerConfigured": True,
    }


def test_openai_health_exposes_model_but_never_key(tmp_path: Path) -> None:
    secret = "sk-test-never-return-this"
    settings = Settings(
        vision_provider="openai",
        openai_api_key=SecretStr(secret),
        openai_vision_model="test-accessible-model",
        development_output_dir=tmp_path,
    )
    client = TestClient(create_app(settings=settings))

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "planscape-api",
        "evidenceSchemaVersion": "1.0",
        "provider": "openai",
        "model": "test-accessible-model",
        "providerConfigured": True,
    }
    assert secret not in response.text


def test_openai_without_key_starts_but_extraction_returns_configuration_error(
    tmp_path: Path,
) -> None:
    settings = Settings(
        vision_provider="openai",
        openai_api_key=None,
        openai_vision_model="test-model",
        development_output_dir=tmp_path,
    )
    client = TestClient(create_app(settings=settings))

    health = client.get("/health")
    extraction = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )

    assert health.status_code == 200
    assert health.json()["provider"] == "openai"
    assert health.json()["model"] == "test-model"
    assert health.json()["providerConfigured"] is False
    assert extraction.status_code == 503
    assert extraction.json() == {
        "code": "PROVIDER_NOT_CONFIGURED",
        "message": ("OpenAI extraction is selected, but OPENAI_API_KEY is not configured."),
        "provider": "openai",
        "retryable": False,
        "requestId": None,
    }


def test_gemini_health_exposes_model_but_never_key(tmp_path: Path) -> None:
    secret = "gemini-test-never-return-this"
    settings = Settings(
        vision_provider="gemini",
        gemini_api_key=SecretStr(secret),
        gemini_model="gemini-test-model",
        development_output_dir=tmp_path,
    )
    client = TestClient(create_app(settings=settings))

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "planscape-api",
        "evidenceSchemaVersion": "1.0",
        "provider": "gemini",
        "model": "gemini-test-model",
        "providerConfigured": True,
    }
    assert secret not in response.text


def test_gemini_without_key_starts_but_extraction_returns_configuration_error(
    tmp_path: Path,
) -> None:
    settings = Settings(
        vision_provider="gemini",
        gemini_api_key=None,
        gemini_model="gemini-test-model",
        development_output_dir=tmp_path,
    )
    client = TestClient(create_app(settings=settings))

    health = client.get("/health")
    extraction = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )

    assert health.status_code == 200
    assert health.json()["provider"] == "gemini"
    assert health.json()["model"] == "gemini-test-model"
    assert health.json()["providerConfigured"] is False
    assert extraction.status_code == 503
    assert extraction.json() == {
        "code": "PROVIDER_NOT_CONFIGURED",
        "message": ("Gemini extraction is selected, but GEMINI_API_KEY is not configured."),
        "provider": "gemini",
        "retryable": False,
        "requestId": None,
    }


def test_cors_allows_configured_local_origin_only(client: TestClient) -> None:
    allowed = client.options(
        "/api/plans/evidence",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    rejected = client.options(
        "/api/plans/evidence",
        headers={
            "Origin": "https://untrusted.example",
            "Access-Control-Request-Method": "POST",
        },
    )

    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "access-control-allow-origin" not in rejected.headers


def test_mock_extracts_pdf_and_evaluates_golden(client: TestClient) -> None:
    response = client.post(
        "/api/plans/evidence",
        files={
            "file": (
                "vue_exact_measurements.pdf",
                make_pdf_bytes([(100, 50)]),
                "application/pdf",
            )
        },
        data={"evaluate_golden": "true"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["evidence"]["version"] == "1.0"
    assert body["evidence"]["extractionMetadata"]["provider"] == "mock"
    assert len(body["evidence"]["rooms"]) == 25
    assert body["evaluation"]["rooms"]["recall"] == 1
    assert body["savedOutputPath"] is None


def test_generic_image_returns_explicit_unknown_evidence(client: TestClient) -> None:
    response = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["evidence"]["units"]["detectedUnit"] == "unknown"
    assert body["evidence"]["rooms"] == []
    assert body["warnings"][0]["code"] == "GENERIC_MOCK_RESPONSE"


def test_rejects_invalid_upload_at_http_boundary(client: TestClient) -> None:
    response = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.txt", b"text", "text/plain")},
    )

    assert response.status_code == 422
    assert "PDF, PNG, JPG, and JPEG" in response.json()["detail"]


def test_maps_provider_timeout_to_gateway_timeout(tmp_path: Path) -> None:
    settings = Settings(development_output_dir=tmp_path)
    provider = MockVisionProvider(failure=ProviderTimeoutError("provider timed out"))
    client = TestClient(create_app(settings=settings, provider=provider))

    response = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )

    assert response.status_code == 504
    assert response.json() == {
        "code": "PROVIDER_TIMEOUT",
        "message": "provider timed out",
        "provider": "openai",
        "retryable": True,
        "requestId": None,
    }


def test_maps_provider_failure_to_bad_gateway(tmp_path: Path) -> None:
    settings = Settings(development_output_dir=tmp_path)
    provider = MockVisionProvider(failure=ProviderError("provider failed"))
    client = TestClient(create_app(settings=settings, provider=provider))

    response = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )

    assert response.status_code == 502
    assert response.json() == {
        "code": "PROVIDER_UPSTREAM_ERROR",
        "message": "provider failed",
        "provider": "openai",
        "retryable": False,
        "requestId": None,
    }


@pytest.mark.parametrize(
    ("code", "status_code", "retryable"),
    [
        (ProviderErrorCode.NOT_CONFIGURED, 503, False),
        (ProviderErrorCode.AUTHENTICATION_FAILED, 401, False),
        (ProviderErrorCode.BILLING_OR_QUOTA, 402, False),
        (ProviderErrorCode.MODEL_UNAVAILABLE, 422, False),
        (ProviderErrorCode.RATE_LIMITED, 429, True),
        (ProviderErrorCode.TIMEOUT, 504, True),
        (ProviderErrorCode.STRUCTURED_OUTPUT_INVALID, 502, True),
        (ProviderErrorCode.UPSTREAM_ERROR, 502, True),
    ],
)
def test_every_provider_failure_has_safe_http_contract(
    tmp_path: Path,
    code: ProviderErrorCode,
    status_code: int,
    retryable: bool,
) -> None:
    secret = "sk-secret-must-not-leak"
    failure = ProviderError(
        "Safe diagnostic message.",
        code=code,
        provider="openai",
        retryable=retryable,
        request_id="req_test_456",
        http_status=status_code,
    )
    provider = MockVisionProvider(failure=failure)
    client = TestClient(
        create_app(
            settings=Settings(
                development_output_dir=tmp_path,
                openai_api_key=SecretStr(secret),
            ),
            provider=provider,
        )
    )

    response = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )

    assert response.status_code == status_code
    assert response.json() == {
        "code": code,
        "message": "Safe diagnostic message.",
        "provider": "openai",
        "retryable": retryable,
        "requestId": "req_test_456",
    }
    assert secret not in response.text


def test_saves_only_when_explicitly_requested(tmp_path: Path) -> None:
    settings = Settings(development_output_dir=tmp_path)
    client = TestClient(create_app(settings=settings, provider=MockVisionProvider()))

    unsaved = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )
    assert unsaved.status_code == 200
    assert list(tmp_path.iterdir()) == []

    saved = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
        data={"save_result": "true"},
    )
    assert saved.status_code == 200
    output_path = Path(saved.json()["savedOutputPath"])
    assert output_path.name == "plan_architectural_evidence.json"
    assert output_path.exists()
    assert output_path.read_text(encoding="utf-8").endswith("\n")


def test_standalone_golden_evaluation_endpoint(client: TestClient) -> None:
    extraction = client.post(
        "/api/plans/evidence",
        files={
            "file": (
                "vue_exact_measurements.pdf",
                make_pdf_bytes([(100, 50)]),
                "application/pdf",
            )
        },
    )
    evidence = extraction.json()["evidence"]

    response = client.post("/api/plans/evidence/evaluate-golden", json=evidence)

    assert response.status_code == 200
    assert response.json()["primaryUnitMatch"] is True
