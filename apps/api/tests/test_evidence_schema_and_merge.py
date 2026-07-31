from __future__ import annotations

import json
from pathlib import Path
from typing import cast

import pytest
from pydantic import ValidationError

from app.domain.evidence import PageEvidencePayload
from app.interpretation.merge import merge_page_payloads

FIXTURES = Path(__file__).resolve().parents[1] / "app" / "fixtures"


def load_generic_payload() -> dict[str, object]:
    return cast(
        dict[str, object],
        json.loads((FIXTURES / "generic_mock_page.json").read_text(encoding="utf-8")),
    )


def test_schema_forbids_unknown_fields_and_invalid_confidence() -> None:
    payload = load_generic_payload()
    payload["unknownGeometry"] = []
    drawing = payload["drawing"]
    assert isinstance(drawing, dict)
    drawing["confidence"] = 1.1

    with pytest.raises(ValidationError) as error:
        PageEvidencePayload.model_validate(payload)

    messages = str(error.value)
    assert "less than or equal to 1" in messages
    assert "Extra inputs are not permitted" in messages


def test_schema_requires_complete_printed_dimension_pair() -> None:
    payload = load_generic_payload()
    payload["rooms"] = [
        {
            "id": "room-1",
            "pageIndex": 0,
            "confidence": 0.7,
            "evidenceBasis": ["VISIBLE_TEXT"],
            "uncertaintyReasons": [],
            "rawLabel": "ROOM",
            "printedDimensions": {
                "raw": "3000 x ?",
                "width": 3000,
                "depth": None,
                "units": "mm",
                "parseConfidence": 0.4,
            },
        }
    ]

    with pytest.raises(ValidationError, match="both width and depth"):
        PageEvidencePayload.model_validate(payload)


def test_schema_rejects_invalid_enum_and_supports_explicit_unknowns() -> None:
    payload = load_generic_payload()
    units = payload["units"]
    assert isinstance(units, dict)
    units["detectedUnit"] = "pixels"

    with pytest.raises(ValidationError, match="mm"):
        PageEvidencePayload.model_validate(payload)

    units["detectedUnit"] = "unknown"
    payload["openings"] = [
        {
            "id": "ambiguous-opening",
            "pageIndex": 0,
            "confidence": 0.2,
            "evidenceBasis": ["VISIBLE_GEOMETRY"],
            "uncertaintyReasons": ["opening code unreadable"],
            "kind": "unknown_opening",
        }
    ]
    parsed = PageEvidencePayload.model_validate(payload)
    assert parsed.units.detected_unit.value == "unknown"
    assert parsed.openings[0].kind.value == "unknown_opening"


def test_merge_namespaces_ids_and_retains_possible_duplicates() -> None:
    payload_data = json.loads((FIXTURES / "golden_mock_page.json").read_text(encoding="utf-8"))
    first = PageEvidencePayload.model_validate(payload_data)
    second_data = json.loads(json.dumps(payload_data))
    second_data["units"]["detectedUnit"] = "unknown"
    second_data["units"]["confidence"] = 0.1
    second = PageEvidencePayload.model_validate(second_data)

    _, units, rooms, _, openings, adjacencies, _, warnings = merge_page_payloads([first, second])

    assert units.detected_unit.value == "mm"
    assert rooms[0].id.startswith("p0_")
    assert rooms[len(first.rooms)].id.startswith("p1_")
    assert rooms[len(first.rooms)].possible_duplicate_of == [rooms[0].id]
    assert openings[len(first.openings)].id.startswith("p1_")
    assert adjacencies[len(first.adjacency_candidates)].source_room_evidence_id.startswith("p1_")
    warning_codes = {warning.code for warning in warnings}
    assert "MULTI_PAGE_UNIT_DISAGREEMENT" in warning_codes
    assert "POSSIBLE_MULTI_PAGE_DUPLICATE" in warning_codes


def test_schema_rejects_adjacency_to_unknown_room() -> None:
    payload = json.loads((FIXTURES / "golden_mock_page.json").read_text(encoding="utf-8"))
    payload["adjacencyCandidates"][0]["targetRoomEvidenceId"] = "missing"

    with pytest.raises(ValidationError, match="target must reference"):
        PageEvidencePayload.model_validate(payload)
