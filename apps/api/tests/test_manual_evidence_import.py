from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.domain.errors import ProviderError
from app.main import create_app
from app.services.manual_evidence_import import (
    ManualEvidenceValidationError,
    build_synthetic_internal_evidence,
    import_manual_evidence,
)
from app.services.reconstruction import create_reconstruction_proposal
from app.services.vision_provider import MockVisionProvider


def manual_evidence_dict() -> dict[str, object]:
    return build_synthetic_internal_evidence().model_dump(mode="json", by_alias=True)


def manual_evidence_json(*, indent: int | None = None) -> str:
    return json.dumps(manual_evidence_dict(), indent=indent)


def make_client(tmp_path: Path, *, provider_failure: Exception | None = None) -> TestClient:
    return TestClient(
        create_app(
            settings=Settings(development_output_dir=tmp_path),
            provider=MockVisionProvider(failure=provider_failure),
        )
    )


def test_valid_pasted_json_import_preserves_raw_and_manual_metadata(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    raw_json = manual_evidence_json(indent=2)

    response = client.post(
        "/api/plans/evidence/import",
        json={
            "rawJson": raw_json,
            "importedFilename": "operator-output.json",
            "operatorNote": "Reviewed by operator.",
            "originalSourcePlanFilename": "customer-plan.png",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["rawJson"] == raw_json
    assert body["evidence"]["extractionMetadata"]["provider"] == "manual_json"
    assert body["importMetadata"]["importMethod"] == "manual_json"
    assert body["importMetadata"]["importedFilename"] == "operator-output.json"
    assert body["importMetadata"]["originalSourcePlanFilename"] == "customer-plan.png"
    assert body["importMetadata"]["operatorNote"] == "Reviewed by operator."
    assert len(body["importMetadata"]["rawJsonSha256"]) == 64
    assert len(body["importMetadata"]["normalizedJsonSha256"]) == 64
    assert len(body["importMetadata"]["canonicalEvidenceSha256"]) == 64
    assert body["importMetadata"]["normalizationOccurred"] is False
    assert body["importMetadata"]["normalizationRules"] == []
    assert body["importMetadata"]["normalizationWarning"] is None


def test_valid_json_file_import_uses_the_same_validation_path(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    response = client.post(
        "/api/plans/evidence/import",
        files={
            "file": (
                "manual-evidence.json",
                manual_evidence_json(),
                "application/json",
            )
        },
        data={"operator_note": "File workflow."},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["importMetadata"]["importedFilename"] == "manual-evidence.json"
    assert body["importMetadata"]["operatorNote"] == "File workflow."
    assert body["evidence"]["version"] == "1.0"


def test_direct_architectural_evidence_json_body_is_accepted(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    response = client.post(
        "/api/plans/evidence/import",
        content=manual_evidence_json(),
        headers={"content-type": "application/json"},
    )

    assert response.status_code == 200
    assert response.json()["importMetadata"]["importedFilename"] == "request-body.json"


@pytest.mark.parametrize(
    ("mutate", "expected_code", "expected_path"),
    [
        (lambda value: value.update({"version": "2.0"}), "WRONG_SCHEMA_VERSION", "version"),
        (lambda value: value.update({"invented": True}), "UNKNOWN_FIELD", "invented"),
        (
            lambda value: value["units"].update({"detectedUnit": "yards"}),
            "INVALID_ENUM",
            "units.detectedUnit",
        ),
        (
            lambda value: value["rooms"][0].update({"confidence": 1.5}),
            "VALUE_OUT_OF_RANGE",
            "rooms[0].confidence",
        ),
        (
            lambda value: value["rooms"][0].update({"confidence": "0.5"}),
            "INVALID_VALUE",
            "rooms[0].confidence",
        ),
        (
            lambda value: value["rooms"][0].update(
                {
                    "printedDimensions": {
                        "raw": "1000 x unknown",
                        "width": 1000,
                        "depth": None,
                        "units": "mm",
                        "parseConfidence": 0.5,
                    }
                }
            ),
            "MALFORMED_DIMENSIONS",
            "rooms[0].printedDimensions",
        ),
    ],
)
def test_schema_failures_are_structured_and_safe(
    tmp_path: Path,
    mutate: object,
    expected_code: str,
    expected_path: str,
) -> None:
    evidence = manual_evidence_dict()
    mutate(evidence)  # type: ignore[operator]
    client = make_client(tmp_path)

    response = client.post(
        "/api/plans/evidence/import",
        json={"rawJson": json.dumps(evidence)},
    )

    assert response.status_code == 422
    body = response.json()
    matching = [error for error in body["errors"] if error["path"] == expected_path]
    assert matching[0]["code"] == expected_code
    assert expected_code in body["validationErrorSummary"]
    assert expected_code in body["repairPrompt"]
    assert "Traceback" not in response.text


def test_invalid_json_syntax_returns_location_and_copyable_repair_prompt(tmp_path: Path) -> None:
    client = make_client(tmp_path)

    response = client.post(
        "/api/plans/evidence/import",
        json={"rawJson": '{"version": "1.0",'},
    )

    assert response.status_code == 422
    body = response.json()
    assert body["errors"][0]["path"] == "$"
    assert body["errors"][0]["code"] == "JSON_NORMALIZATION_UNSAFE"
    assert "without guessing" in body["errors"][0]["message"]
    assert "Use the original floor-plan image" in body["repairPrompt"]
    assert "Markdown fences" in body["repairPrompt"]


def test_non_finite_json_value_is_rejected_before_schema_validation(tmp_path: Path) -> None:
    evidence = manual_evidence_dict()
    evidence["drawing"]["confidence"] = float("nan")  # type: ignore[index]
    client = make_client(tmp_path)

    response = client.post(
        "/api/plans/evidence/import",
        json={"rawJson": json.dumps(evidence)},
    )

    assert response.status_code == 422
    assert response.json()["errors"][0]["code"] == "NON_FINITE_VALUE"


def test_manual_import_requires_manual_json_origin(tmp_path: Path) -> None:
    evidence = manual_evidence_dict()
    evidence["extractionMetadata"]["provider"] = "mock"  # type: ignore[index]
    client = make_client(tmp_path)

    response = client.post(
        "/api/plans/evidence/import",
        json={"rawJson": json.dumps(evidence)},
    )

    assert response.status_code == 422
    assert response.json()["errors"][0]["code"] == "MANUAL_ORIGIN_REQUIRED"


def test_manual_import_rejects_non_json_file_without_weakening_validation(
    tmp_path: Path,
) -> None:
    client = make_client(tmp_path)

    response = client.post(
        "/api/plans/evidence/import",
        files={"file": ("evidence.txt", manual_evidence_json(), "text/plain")},
    )

    assert response.status_code == 415
    assert response.json()["errors"][0]["code"] == "UNSUPPORTED_FILE_TYPE"


def test_checksum_is_stable_for_equivalent_validated_evidence() -> None:
    compact = manual_evidence_json()
    reordered = json.dumps(manual_evidence_dict(), indent=4, sort_keys=True)

    def clock() -> datetime:
        return datetime(2026, 7, 17, tzinfo=UTC)

    first = import_manual_evidence(compact, max_bytes=1_000_000, clock=clock)
    second = import_manual_evidence(reordered, max_bytes=1_000_000, clock=clock)

    assert first.import_metadata.raw_json_sha256 != second.import_metadata.raw_json_sha256
    assert (
        first.import_metadata.canonical_evidence_sha256
        == second.import_metadata.canonical_evidence_sha256
    )


def test_raw_and_validated_evidence_remain_immutable_during_reconstruction() -> None:
    raw_json = manual_evidence_json(indent=2)
    imported = import_manual_evidence(raw_json, max_bytes=1_000_000)
    evidence_before = imported.evidence.model_dump(mode="json", by_alias=True)

    proposal = create_reconstruction_proposal(imported.evidence)

    assert proposal.metadata.source_filename == imported.evidence.source.filename
    assert imported.raw_json == raw_json
    assert imported.evidence.model_dump(mode="json", by_alias=True) == evidence_before


def test_imported_evidence_uses_existing_reconstruction_endpoint(tmp_path: Path) -> None:
    client = make_client(tmp_path)
    imported = client.post(
        "/api/plans/evidence/import",
        json={"rawJson": manual_evidence_json()},
    )

    proposal = client.post(
        "/api/plans/reconstruction-proposals",
        json={"evidence": imported.json()["evidence"]},
    )

    assert imported.status_code == 200
    assert proposal.status_code == 200
    assert proposal.json()["version"] == "1.0"
    assert proposal.json()["metadata"]["sourceFilename"] == "synthetic-example.png"


def test_manual_import_never_invokes_configured_provider(tmp_path: Path) -> None:
    provider_failure = ProviderError("Provider must not be called during manual import.")
    client = make_client(tmp_path, provider_failure=provider_failure)

    response = client.post(
        "/api/plans/evidence/import",
        json={"rawJson": manual_evidence_json()},
    )

    assert response.status_code == 200
    assert response.json()["evidence"]["extractionMetadata"]["provider"] == "manual_json"


def test_prompt_package_contains_compact_simple_contract_and_correction_prompt(
    tmp_path: Path,
) -> None:
    client = make_client(tmp_path)

    response = client.get("/api/plans/evidence/manual-prompt-package")

    assert response.status_code == 200
    body = response.json()
    assert body["promptVersion"] == "simple-architectural-evidence-v2"
    assert "SimpleArchitecturalEvidence" in body["promptText"]
    assert "Do not generate walls" in body["promptText"]
    assert "architecturalEvidenceJsonSchema" not in body
    assert "syntheticExample" not in body
    assert "[VALIDATION_ERRORS]" in body["correctionPromptTemplate"]
    assert "high-resolution PNG or JPEG" in body["pdfToImageGuidance"]


def test_service_raises_typed_validation_error_for_arbitrary_prose() -> None:
    with pytest.raises(ManualEvidenceValidationError) as caught:
        import_manual_evidence("This is not JSON.", max_bytes=1_000_000)

    assert caught.value.issues[0].code == "JSON_NORMALIZATION_UNSAFE"
