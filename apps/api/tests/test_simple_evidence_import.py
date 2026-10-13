from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.domain.errors import ProviderError
from app.domain.evidence import ArchitecturalEvidence, UnitCandidate
from app.domain.simple_evidence import SimpleArchitecturalEvidence
from app.main import create_app
from app.services.manual_evidence_import import build_manual_prompt_package
from app.services.manual_json_normalizer import (
    ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED,
    ASCII_INCH_QUOTE_GUIDANCE,
)
from app.services.reconstruction import create_reconstruction_proposal
from app.services.simple_evidence_import import import_simple_evidence, map_simple_evidence
from app.services.vision_provider import MockVisionProvider


def simple_evidence_dict() -> dict[str, object]:
    return {
        "source": {
            "filename": "customer-plan.pdf",
            "type": "pdf",
            "title": "GROUND FLOOR",
        },
        "units": {
            "primary": "mm",
            "evidence": "Dimensions are explicitly marked in millimetres.",
        },
        "rooms": [
            {
                "label": "LIVING",
                "printedDimensions": {
                    "raw": "4200 x 3600",
                    "width": 4200,
                    "depth": 3600,
                    "units": "mm",
                },
                "notes": "Visible label.",
            },
            {"label": "HALL", "printedDimensions": None, "notes": None},
        ],
        "dimensions": [
            {
                "text": "4200",
                "value": 4200,
                "units": "mm",
                "orientation": "horizontal",
                "roomLabels": ["LIVING"],
                "notes": None,
            }
        ],
        "doors": [{"code": "D1", "roomLabels": ["LIVING", "HALL"], "notes": None}],
        "slidingDoors": [],
        "windows": [{"code": "W1", "roomLabels": ["LIVING"], "notes": None}],
        "vents": [],
        "adjacencies": [
            {
                "roomLabels": ["LIVING", "HALL"],
                "relationship": "door",
                "notes": None,
            }
        ],
        "annotations": ["NORTH"],
        "warnings": ["One dimension is partially obscured."],
    }


def fixed_clock() -> datetime:
    return datetime(2026, 7, 17, 12, 0, tzinfo=UTC)


def make_client(tmp_path: Path, *, provider_failure: Exception | None = None) -> TestClient:
    return TestClient(
        create_app(
            settings=Settings(development_output_dir=tmp_path),
            provider=MockVisionProvider(failure=provider_failure),
        )
    )


def test_simple_architectural_evidence_validates_strictly() -> None:
    parsed = SimpleArchitecturalEvidence.model_validate_json(
        json.dumps(simple_evidence_dict()),
        strict=True,
    )

    assert parsed.source.filename == "customer-plan.pdf"
    assert parsed.rooms[0].label == "LIVING"
    assert parsed.rooms[0].printed_dimensions is not None
    assert parsed.rooms[0].printed_dimensions.width == 4200


def test_unicode_prime_measurements_import_without_normalization() -> None:
    value = simple_evidence_dict()
    value["units"] = {"primary": "ft_in", "evidence": "Feet and inches are visible."}
    value["rooms"] = [
        {
            "label": "4′4″ WIDE UTILITY",
            "printedDimensions": {
                "raw": "17′6″ x 13′0″",
                "width": None,
                "depth": None,
                "units": "ft_in",
            },
            "notes": None,
        }
    ]
    raw = json.dumps(value, ensure_ascii=False)

    imported = import_simple_evidence(raw, max_bytes=1_000_000, clock=fixed_clock)

    assert imported.import_metadata.normalization_occurred is False
    assert imported.raw_json == raw
    assert imported.evidence.rooms[0].raw_label == "4′4″ WIDE UTILITY"
    assert imported.evidence.rooms[0].printed_dimensions is not None
    assert imported.evidence.rooms[0].printed_dimensions.raw == "17′6″ x 13′0″"
    assert imported.evidence.rooms[0].printed_dimensions.width == 17.5
    assert imported.evidence.rooms[0].printed_dimensions.depth == 13.0


def test_json_escaped_ascii_inch_quotes_import_without_normalization() -> None:
    value = simple_evidence_dict()
    value["units"] = {"primary": "ft_in", "evidence": "Feet and inches are visible."}
    value["rooms"] = [
        {
            "label": '4\'4" WIDE UTILITY',
            "printedDimensions": {
                "raw": '17\'6" x 13\'0"',
                "width": None,
                "depth": None,
                "units": "ft_in",
            },
            "notes": None,
        }
    ]
    raw = json.dumps(value)
    assert '\\"' in raw

    imported = import_simple_evidence(raw, max_bytes=1_000_000, clock=fixed_clock)

    assert imported.import_metadata.normalization_occurred is False
    assert imported.evidence.rooms[0].raw_label == '4\'4" WIDE UTILITY'
    assert imported.evidence.rooms[0].printed_dimensions is not None
    assert imported.evidence.rooms[0].printed_dimensions.raw == '17\'6" x 13\'0"'


def test_real_unescaped_measurements_are_repaired_and_preserved_canonically() -> None:
    raw = '''{
      "source":{"filename":"real-plan.pdf","type":"pdf","title":null},
      "units":{"primary":"ft_in","evidence":"Feet and inches are visible."},
      "rooms":[
        {"label":"4'4" WIDE UTILITY",
         "printedDimensions":{"raw":"17'6" x 13'0"",
          "width":null,"depth":null,"units":"ft_in"},"notes":null},
        {"label":"6' * 6'6" BED",
         "printedDimensions":{"raw":"8'-4"",
          "width":null,"depth":null,"units":"ft_in"},"notes":null},
        {"label":"5' WIDE BALCONY","printedDimensions":null,"notes":null}
      ],
      "annotations":["17'0" × 22'6""]
    }'''

    imported = import_simple_evidence(raw, max_bytes=1_000_000, clock=fixed_clock)

    assert imported.raw_json == raw
    assert imported.import_metadata.normalization_rules == [
        ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED
    ]
    assert [room.raw_label for room in imported.evidence.rooms] == [
        "4′4″ WIDE UTILITY",
        "6′ * 6′6″ BED",
        "5′ WIDE BALCONY",
    ]
    assert imported.evidence.rooms[0].printed_dimensions is not None
    assert imported.evidence.rooms[0].printed_dimensions.raw == "17′6″ x 13′0″"
    assert imported.evidence.rooms[1].printed_dimensions is not None
    assert imported.evidence.rooms[1].printed_dimensions.raw == "8′-4″"
    assert imported.evidence.annotations[0].raw_text == "17′0″ × 22′6″"


def test_mapper_preserves_labels_dimensions_and_generates_deterministic_ids() -> None:
    simple = SimpleArchitecturalEvidence.model_validate_json(
        json.dumps(simple_evidence_dict()),
        strict=True,
    )

    first = map_simple_evidence(simple, timestamp=fixed_clock())
    second = map_simple_evidence(simple, timestamp=fixed_clock())

    assert [room.raw_label for room in first.rooms] == ["LIVING", "HALL"]
    assert [room.id for room in first.rooms] == ["simple_room_001", "simple_room_002"]
    assert first.rooms[0].printed_dimensions is not None
    assert first.rooms[0].printed_dimensions.raw == "4200 x 3600"
    assert first.rooms[0].printed_dimensions.width == 4200
    assert first.rooms[0].printed_dimensions.depth == 3600
    assert first.dimensions[0].raw_text == "4200"
    assert first.dimensions[0].parsed_value == 4200
    assert first.dimensions[0].associated_room_ids == ["simple_room_001"]
    assert first.model_dump(mode="json") == second.model_dump(mode="json")


def test_mapper_parses_real_imperial_fractions_without_changing_display_text() -> None:
    value = simple_evidence_dict()
    value["units"] = {"primary": "ft_in", "evidence": "Feet and inches are printed."}
    value["rooms"] = [
        {
            "label": "LIVING / DINING",
            "printedDimensions": {
                "raw": "11′0″X17′10½″",
                "width": None,
                "depth": None,
                "units": "ft_in",
            },
            "notes": None,
        }
    ]
    value["dimensions"] = [
        {
            "text": "4′3″ WIDE UTILITY",
            "value": None,
            "units": "ft_in",
            "orientation": "unknown",
            "roomLabels": [],
            "notes": None,
        }
    ]
    simple = SimpleArchitecturalEvidence.model_validate_json(json.dumps(value), strict=True)

    mapped = map_simple_evidence(simple, timestamp=fixed_clock())

    printed = mapped.rooms[0].printed_dimensions
    assert printed is not None
    assert printed.raw == "11′0″X17′10½″"
    assert printed.width == 11.0
    assert printed.depth == 17.875
    assert printed.units == UnitCandidate.FT_IN
    assert mapped.dimensions[0].raw_text == "4′3″ WIDE UTILITY"
    assert mapped.dimensions[0].parsed_value == 4.25


def test_manual_imperial_evidence_resolves_size_but_not_unsupported_placement() -> None:
    value = simple_evidence_dict()
    value["units"] = {"primary": "ft_in", "evidence": "Feet and inches are printed."}
    value["rooms"] = [
        {
            "label": "LIVING / DINING",
            "printedDimensions": {
                "raw": "11′0″X17′10½″",
                "width": None,
                "depth": None,
                "units": "ft_in",
            },
            "notes": None,
        }
    ]
    value["dimensions"] = []
    value["doors"] = []
    value["adjacencies"] = []

    imported = import_simple_evidence(
        json.dumps(value, ensure_ascii=False),
        max_bytes=1_000_000,
        clock=fixed_clock,
    )
    proposal = create_reconstruction_proposal(imported.evidence)
    room = proposal.rooms[0]
    codes = {diagnostic.code for diagnostic in proposal.diagnostics}

    assert proposal.unit_reconciliation.canonical_unit == "mm"
    assert proposal.unit_reconciliation.conversion_factor_to_mm == 304.8
    assert room.dimensions.side_a_mm.value == pytest.approx(3352.8)
    assert room.dimensions.side_b_mm.value == pytest.approx(5448.3)
    assert room.dimensions.selected_width_mm.value is None
    assert room.dimensions.selected_depth_mm.value is None
    assert proposal.coordinate_system.origin_anchor_room_id is None
    assert "UNRESOLVED_UNIT_SYSTEM" not in codes
    assert "NO_RECONSTRUCTABLE_ROOMS" in codes
    assert any(
        "human-reviewed coordinates are required" in diagnostic.message
        for diagnostic in proposal.diagnostics
        if diagnostic.code == "NO_RECONSTRUCTABLE_ROOMS"
    )


def test_mapper_populates_canonical_defaults_metadata_and_empty_arrays() -> None:
    minimal = SimpleArchitecturalEvidence.model_validate_json(
        json.dumps(
            {
                "source": {"filename": "minimal.png", "type": "png", "title": None},
                "units": {"primary": "unknown", "evidence": None},
            }
        ),
        strict=True,
    )

    mapped = map_simple_evidence(minimal, timestamp=fixed_clock())
    validated = ArchitecturalEvidence.model_validate(
        mapped.model_dump(mode="python"),
        strict=True,
    )

    assert validated.rooms == []
    assert validated.dimensions == []
    assert validated.openings == []
    assert validated.adjacency_candidates == []
    assert validated.annotations == []
    assert validated.extraction_metadata.provider == "manual_json"
    assert validated.extraction_metadata.prompt_version == "simple-architectural-evidence-v2"
    assert validated.extraction_metadata.extraction_timestamp == fixed_clock()
    assert validated.source.pages[0].page_index == 0
    assert "manual_simple_evidence_source_geometry_unavailable" in (
        validated.source.pages[0].preprocessing.applied_transformations
    )
    assert validated.units.confidence == 0


def test_import_endpoint_maps_simple_json_then_reuses_existing_proposal_path(
    tmp_path: Path,
) -> None:
    client = make_client(tmp_path)
    raw_json = json.dumps(simple_evidence_dict())

    imported = client.post(
        "/api/plans/evidence/import-simple",
        json={
            "rawJson": raw_json,
            "importedFilename": "chatgpt-output.json",
            "originalSourcePlanFilename": "customer-plan.pdf",
        },
    )

    assert imported.status_code == 200
    body = imported.json()
    assert body["rawJson"] == raw_json
    assert body["evidence"]["rooms"][0]["rawLabel"] == "LIVING"
    assert body["evidence"]["extractionMetadata"]["provider"] == "manual_json"
    assert body["importMetadata"]["importedFilename"] == "chatgpt-output.json"

    proposal = client.post(
        "/api/plans/reconstruction-proposals",
        json={"evidence": body["evidence"]},
    )
    assert proposal.status_code == 200
    assert proposal.json()["version"] == "1.0"
    assert proposal.json()["metadata"]["sourceFilename"] == "customer-plan.pdf"


def test_existing_reconstruction_service_accepts_mapped_canonical_evidence() -> None:
    imported = import_simple_evidence(
        json.dumps(simple_evidence_dict()),
        max_bytes=1_000_000,
        clock=fixed_clock,
    )

    proposal = create_reconstruction_proposal(imported.evidence)

    assert proposal.version == "1.0"
    assert proposal.metadata.source_filename == "customer-plan.pdf"
    assert imported.evidence.rooms[0].raw_label == "LIVING"


def test_invalid_simple_fields_fail_before_canonical_mapping(tmp_path: Path) -> None:
    invalid = simple_evidence_dict()
    invalid["confidence"] = 0.9
    client = make_client(tmp_path)

    response = client.post(
        "/api/plans/evidence/import-simple",
        json={"rawJson": json.dumps(invalid)},
    )

    assert response.status_code == 422
    body = response.json()
    assert body["code"] == "SIMPLE_EVIDENCE_INVALID"
    assert body["errors"][0]["path"] == "confidence"
    assert body["errors"][0]["code"] == "UNKNOWN_FIELD"
    assert "SimpleArchitecturalEvidence" in body["repairPrompt"]
    assert "Traceback" not in response.text


def test_unsafe_ascii_inch_quote_returns_one_clear_error(tmp_path: Path) -> None:
    raw = '''{
      "source":{"filename":"ambiguous.pdf","type":"pdf","title":null},
      "units":{"primary":"ft_in","evidence":null},
      "rooms":[{"label":"UTILITY 4" approx","printedDimensions":null,"notes":null}]
    }'''
    client = make_client(tmp_path)

    response = client.post(
        "/api/plans/evidence/import-simple",
        json={"rawJson": raw},
    )

    assert response.status_code == 422
    body = response.json()
    assert body["code"] == "SIMPLE_EVIDENCE_INVALID"
    assert len(body["errors"]) == 1
    assert body["errors"][0]["code"] == "JSON_NORMALIZATION_UNSAFE"
    assert body["errors"][0]["message"] == ASCII_INCH_QUOTE_GUIDANCE


def test_ambiguous_repeated_labels_are_not_guessed() -> None:
    value = simple_evidence_dict()
    value["rooms"] = [
        {"label": "TOILET", "printedDimensions": None, "notes": None},
        {"label": "TOILET", "printedDimensions": None, "notes": None},
    ]
    value["adjacencies"] = [
        {
            "roomLabels": ["TOILET", "TOILET"],
            "relationship": "adjacent",
            "notes": None,
        }
    ]
    simple = SimpleArchitecturalEvidence.model_validate_json(json.dumps(value), strict=True)

    mapped = map_simple_evidence(simple, timestamp=fixed_clock())

    assert mapped.adjacency_candidates == []
    assert any(
        warning.code == "SIMPLE_REFERENCE_UNRESOLVED"
        and "matched multiple rooms" in warning.message
        for warning in mapped.warnings
    )


def test_simple_import_never_invokes_configured_provider(tmp_path: Path) -> None:
    client = make_client(
        tmp_path,
        provider_failure=ProviderError("Provider must not be called during simple import."),
    )

    response = client.post(
        "/api/plans/evidence/import-simple",
        json={"rawJson": json.dumps(simple_evidence_dict())},
    )

    assert response.status_code == 200
    assert response.json()["evidence"]["extractionMetadata"]["provider"] == "manual_json"


def test_chatgpt_prompt_is_compact_and_contains_no_internal_schema_export() -> None:
    prompt = build_manual_prompt_package().prompt_text
    lines = prompt.splitlines()

    assert 40 <= len(lines) <= 80
    assert "SimpleArchitecturalEvidence" in prompt
    assert '"rooms"' in prompt
    assert '"slidingDoors"' in prompt
    assert "ArchitecturalEvidence 1.0" not in prompt
    assert "JSON Schema" not in prompt
    assert "Pydantic" not in prompt
    assert '"pageIndex"' not in prompt
    assert '"confidence"' not in prompt
    assert '"ids"' not in prompt
    assert "feet = ′ and inches = ″" in prompt
    assert "Never use a raw ASCII double quote" in prompt
    assert "decimal inches and fractions" in prompt
    assert "complete response parses as JSON" in prompt
    assert "17′6″ x 13′0″" in prompt
    assert "4′4″ WIDE UTILITY" in prompt
    assert "8′-4″" in prompt
    assert "Every dimensions item requires text and units" in prompt
    assert "orientation applies only to dimensions" in prompt
    assert "windows, and vents use only code, roomLabels, and notes" in prompt
    assert "Every adjacency requires exactly two unambiguous roomLabels" in prompt
    assert "otherwise omit it and warn" in prompt
    example = prompt.split("This concise example demonstrates the required shape only:", 1)[1]
    assert "17'-6" not in example
    assert "13'-0" not in example
