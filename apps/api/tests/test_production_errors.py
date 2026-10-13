from __future__ import annotations

import logging
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.services.vision_provider import MockVisionProvider
from tests.conftest import make_image_bytes


@pytest.mark.parametrize("origin", [None, "http://localhost:5173", "https://untrusted.test"])
def test_unexpected_failure_is_safe_and_correlatable(
    tmp_path: Path, caplog: pytest.LogCaptureFixture, origin: str | None
) -> None:
    secret = "secret-plan-credentials"
    client = TestClient(
        create_app(
            settings=Settings(development_output_dir=tmp_path),
            provider=MockVisionProvider(failure=RuntimeError(secret)),
        ),
        raise_server_exceptions=False,
    )
    with caplog.at_level(logging.ERROR, logger="planscape.errors"):
        response = client.post(
            f"/api/plans/evidence?private={secret}",
            headers={"Origin": origin} if origin else {},
            files={"file": (f"{secret}.png", make_image_bytes(), "image/png")},
        )
    body = response.json()
    assert response.status_code == 500
    assert body["code"] == "SERVICE_ERROR"
    assert body["retryable"] is True
    assert len(body["requestId"]) == 32
    assert secret not in response.text
    assert response.headers["cache-control"] == "no-store"
    assert response.headers.get("access-control-allow-origin") == (
        origin if origin == "http://localhost:5173" else None
    )
    records = [record for record in caplog.records if record.name == "planscape.errors"]
    assert len(records) == 1
    diagnostic = records[0].getMessage()
    assert body["requestId"] in diagnostic
    assert "route=/api/plans/evidence" in diagnostic
    assert "error_type=RuntimeError" in diagnostic
    assert secret not in diagnostic
    assert records[0].exc_info is None
    # Each incident gets its own server identity; a retry is not silently deduplicated.
    second = client.post(
        "/api/plans/evidence",
        files={"file": ("plan.png", make_image_bytes(), "image/png")},
    )
    assert second.json()["requestId"] != body["requestId"]
