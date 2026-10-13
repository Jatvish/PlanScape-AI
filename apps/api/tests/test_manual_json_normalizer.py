from __future__ import annotations

import hashlib
import json
from json import JSONDecodeError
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
from app.services.manual_json_normalizer import (
    ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED,
    ASCII_INCH_QUOTE_GUIDANCE,
    MARKDOWN_FENCE_REMOVED,
    SMART_JSON_DELIMITERS_NORMALIZED,
    SURROUNDING_COMMENTARY_REMOVED,
    TRAILING_COMMAS_REMOVED,
    UTF8_BOM_REMOVED,
    VISIBLE_QUOTE_SYMBOL_ESCAPED,
    JsonNormalizationUnsafe,
    normalize_manual_json_syntax,
)
from app.services.reconstruction import create_reconstruction_proposal
from app.services.vision_provider import MockVisionProvider

FIXTURE_PATH = Path(__file__).parent / "fixtures" / "manual_ai_malformed_architectural_evidence.txt"


def valid_evidence_dict() -> dict[str, object]:
    return build_synthetic_internal_evidence().model_dump(mode="json", by_alias=True)


def valid_evidence_json() -> str:
    return json.dumps(valid_evidence_dict(), separators=(",", ":"))


def test_clean_json_remains_logically_and_byte_for_byte_unchanged() -> None:
    raw = valid_evidence_json()
    result = normalize_manual_json_syntax(raw)
    imported = import_manual_evidence(raw, max_bytes=1_000_000)

    assert result.normalized_json == raw
    assert result.applied_rules == ()
    assert imported.raw_json == raw
    assert imported.import_metadata.normalization_occurred is False
    assert imported.import_metadata.normalization_rules == []
    assert imported.import_metadata.normalization_warning is None
    assert (
        imported.import_metadata.raw_json_sha256 == imported.import_metadata.normalized_json_sha256
    )


def test_multipart_bom_is_preserved_as_original_and_reported(tmp_path: Path) -> None:
    client = TestClient(
        create_app(
            settings=Settings(development_output_dir=tmp_path),
            provider=MockVisionProvider(),
        )
    )
    raw = f"\ufeff{valid_evidence_json()}"

    response = client.post(
        "/api/plans/evidence/import",
        files={"file": ("bom-evidence.json", raw.encode(), "application/json")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["rawJson"] == raw
    assert body["importMetadata"]["normalizationRules"] == [UTF8_BOM_REMOVED]
    assert body["importMetadata"]["rawJsonSha256"] == hashlib.sha256(raw.encode()).hexdigest()


@pytest.mark.parametrize(
    ("raw", "expected", "rule"),
    [
        ('\ufeff{"a":1}', {"a": 1}, UTF8_BOM_REMOVED),
        ('```json\n{"a":1}\n```', {"a": 1}, MARKDOWN_FENCE_REMOVED),
        (
            'Here is the requested JSON: {"a":1} Thank you.',
            {"a": 1},
            SURROUNDING_COMMENTARY_REMOVED,
        ),
        ('{"a":[1,2,],}', {"a": [1, 2]}, TRAILING_COMMAS_REMOVED),
        (
            '{"printedDimensions":"17\'6" x 13\'0""}',
            {"printedDimensions": "17′6″ x 13′0″"},
            ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED,
        ),
        (
            '{"visibleEvidence":["\'","""]}',
            {"visibleEvidence": ["'", '"']},
            VISIBLE_QUOTE_SYMBOL_ESCAPED,
        ),
        (
            "{\u201ca\u201d:\u201cb\u201d}",
            {"a": "b"},
            SMART_JSON_DELIMITERS_NORMALIZED,
        ),
    ],
)
def test_individual_safe_repairs_preserve_values(
    raw: str,
    expected: object,
    rule: str,
) -> None:
    result = normalize_manual_json_syntax(raw)

    assert json.loads(result.normalized_json) == expected
    assert rule in result.applied_rules


def test_sanitized_real_response_combines_repairs_and_preserves_evidence() -> None:
    raw = FIXTURE_PATH.read_text(encoding="utf-8")
    with pytest.raises(JSONDecodeError):
        json.loads(raw)

    result = normalize_manual_json_syntax(raw)
    normalized = json.loads(result.normalized_json)
    imported = import_manual_evidence(raw, max_bytes=1_000_000)

    assert set(result.applied_rules) == {
        MARKDOWN_FENCE_REMOVED,
        SMART_JSON_DELIMITERS_NORMALIZED,
        TRAILING_COMMAS_REMOVED,
        ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED,
        VISIBLE_QUOTE_SYMBOL_ESCAPED,
    }
    assert [room["rawLabel"] for room in normalized["rooms"]] == [
        "LIVING ROOM",
        "BEDROOM 1",
    ]
    assert [room["printedDimensions"]["raw"] for room in normalized["rooms"]] == [
        "17′6″ x 13′0″",
        "12′0″ x 10′0″",
    ]
    assert [room.raw_label for room in imported.evidence.rooms] == [
        "LIVING ROOM",
        "BEDROOM 1",
    ]
    printed_dimensions = [room.printed_dimensions for room in imported.evidence.rooms]
    assert all(dimensions is not None for dimensions in printed_dimensions)
    assert [dimensions.raw for dimensions in printed_dimensions if dimensions is not None] == [
        "17′6″ x 13′0″",
        "12′0″ x 10′0″",
    ]
    assert imported.raw_json == raw


@pytest.mark.parametrize(
    "raw",
    [
        '{"a":1} and {"b":2}',
        '{"version":"1.0",',
        '{"label":"Bedroom "One""}',
        '```json\n{"a":1}\n```\n```json\n{"b":2}\n```',
    ],
)
def test_ambiguous_or_truncated_json_is_rejected_without_guessing(raw: str) -> None:
    with pytest.raises(ManualEvidenceValidationError) as caught:
        import_manual_evidence(raw, max_bytes=1_000_000)

    assert caught.value.issues[0].code == "JSON_NORMALIZATION_UNSAFE"


def test_direct_normalizer_rejects_ambiguous_quotation_repair() -> None:
    with pytest.raises(JsonNormalizationUnsafe, match="ASCII double quotes") as caught:
        normalize_manual_json_syntax('{"label":"Bedroom "One""}')

    assert str(caught.value) == ASCII_INCH_QUOTE_GUIDANCE


@pytest.mark.parametrize(
    ("measurement", "normalized"),
    [
        ("17'6\" x 13'0\"", "17′6″ x 13′0″"),
        ("17'0\" × 22'6\"", "17′0″ × 22′6″"),
        ("4'4\" WIDE UTILITY", "4′4″ WIDE UTILITY"),
        ("6' * 6'6\" BED", "6′ * 6′6″ BED"),
        ("8'-4\"", "8′-4″"),
        ("5' WIDE BALCONY", "5′ WIDE BALCONY"),
    ],
)
def test_real_architectural_measurement_patterns_use_unicode_primes(
    measurement: str,
    normalized: str,
) -> None:
    malformed = '{"value":"' + measurement + '"}'

    result = normalize_manual_json_syntax(malformed)

    assert json.loads(result.normalized_json) == {"value": normalized}
    assert result.applied_rules == (
        ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED,
    )


def test_ordinary_escaped_prose_quotes_are_not_modified() -> None:
    raw = json.dumps({"note": 'The drawing says "BEDROOM ONE".'})

    result = normalize_manual_json_syntax(raw)

    assert result.normalized_json == raw
    assert json.loads(result.normalized_json)["note"] == 'The drawing says "BEDROOM ONE".'
    assert result.applied_rules == ()


def test_normalized_but_schema_invalid_json_remains_rejected() -> None:
    value = valid_evidence_dict()
    value["unsupportedField"] = True
    raw = f"```json\n{json.dumps(value)},\n```"

    with pytest.raises(ManualEvidenceValidationError) as caught:
        import_manual_evidence(raw, max_bytes=1_000_000)

    assert any(issue.code == "UNKNOWN_FIELD" for issue in caught.value.issues)


def test_normalization_does_not_coerce_numeric_strings() -> None:
    value = valid_evidence_dict()
    value["drawing"]["confidence"] = "0.5"  # type: ignore[index]
    raw = f"```json\n{json.dumps(value)}\n```"

    with pytest.raises(ManualEvidenceValidationError) as caught:
        import_manual_evidence(raw, max_bytes=1_000_000)

    assert any(
        issue.path == "drawing.confidence" and issue.code == "INVALID_VALUE"
        for issue in caught.value.issues
    )


def test_normalization_metadata_and_checksums_are_auditable() -> None:
    raw = f"```json\n{valid_evidence_json()}\n```"
    normalized = normalize_manual_json_syntax(raw).normalized_json
    imported = import_manual_evidence(raw, max_bytes=1_000_000)
    metadata = imported.import_metadata

    assert metadata.normalization_occurred is True
    assert metadata.normalization_rules == [MARKDOWN_FENCE_REMOVED]
    assert metadata.normalization_warning is not None
    assert metadata.raw_json_sha256 == hashlib.sha256(raw.encode()).hexdigest()
    assert metadata.normalized_json_sha256 == hashlib.sha256(normalized.encode()).hexdigest()
    assert metadata.raw_json_sha256 != metadata.normalized_json_sha256


def test_normalized_import_never_invokes_provider(tmp_path: Path) -> None:
    client = create_app(
        settings=Settings(development_output_dir=tmp_path),
        provider=MockVisionProvider(failure=ProviderError("must not be invoked")),
    )
    response = TestClient(client).post(
        "/api/plans/evidence/import",
        json={"rawJson": f"```json\n{valid_evidence_json()}\n```"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["importMetadata"]["normalizationOccurred"] is True
    assert body["rawJson"] == f"```json\n{valid_evidence_json()}\n```"


def test_reconstruction_proposal_works_after_normalized_import() -> None:
    raw = FIXTURE_PATH.read_text(encoding="utf-8")
    imported = import_manual_evidence(raw, max_bytes=1_000_000)

    proposal = create_reconstruction_proposal(imported.evidence)

    assert proposal.version == "1.0"
    assert proposal.metadata.source_filename == "sanitized-customer-plan.png"


@pytest.mark.parametrize("measurement, expected", [
    ("6' 0 1/2\" x 8'-4\"", "6′ 0 1/2″ x 8′-4″"),
    ("17' 6.5\" x 13' 0\"", "17′ 6.5″ x 13′ 0″"),
    ('36" x 48"', '36″ x 48″'),
])
def test_spaced_fractional_and_standalone_inch_marks(measurement: str, expected: str) -> None:
    raw = '{"measurement":"' + measurement + '"}'
    result = normalize_manual_json_syntax(raw)
    assert json.loads(result.normalized_json) == {"measurement": expected}
    assert ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED in result.applied_rules


def test_quoted_numeric_string_is_not_an_inch_measurement() -> None:
    raw = '{"value":"36","code":"D1","text":"plain text"}'
    assert normalize_manual_json_syntax(raw).normalized_json == raw
