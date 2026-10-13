"""Actual source-file contract checks, plus labelled mutations; never live AI accuracy."""

from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.domain.evidence import ArchitecturalEvidence, PageEvidencePayload, UnitCandidate
from app.evaluation.evaluator import evaluate_golden_evidence, load_golden_benchmark
from app.evaluation.plan_suite import (
    REPOSITORY_ROOT,
    PlanCatalog,
    _validate_visible_facts,
    evaluate_case,
    load_catalog,
    report_markdown,
)
from app.ingestion.uploads import IngestedUpload
from app.preprocessing.pages import preprocess_upload
from app.services.architectural_dimensions import dimension_value_mm
from app.services.architectural_extractor import ArchitecturalExtractor
from app.services.reconstruction import create_reconstruction_proposal
from app.services.vision_provider import MockVisionProvider


@pytest.fixture(scope="module")
def observations() -> ArchitecturalEvidence:
    case = load_catalog().cases[0]
    assert case.mock_payload_path is not None
    source = REPOSITORY_ROOT / case.source_path
    upload = IngestedUpload(
        filename=source.name,
        source_type=case.source_type,
        content=source.read_bytes(),
    )
    pages = preprocess_upload(upload, pdf_render_scale=2, max_image_dimension=2400)
    payload = PageEvidencePayload.model_validate_json(
        (REPOSITORY_ROOT / case.mock_payload_path).read_text(encoding="utf-8")
    )
    return ArchitecturalExtractor(
        MockVisionProvider(payloads=[payload]),
        clock=lambda: datetime(2026, 10, 6, tzinfo=UTC),
    ).extract(upload, pages)


def test_real_pdf_mock_report_is_repeatable_and_discloses_incomplete_reconstruction() -> None:
    catalog = load_catalog()
    first = evaluate_case(catalog.cases[0], missing_coverage=catalog.missing_coverage)
    second = evaluate_case(catalog.cases[0], missing_coverage=catalog.missing_coverage)
    assert first == second
    assert first.source_verified and first.source_page_count == 1
    assert first.observation_mode == "mock-contract-only"
    assert first.pipeline.resolved_room_count == 5
    assert first.pipeline.unresolved_room_ids
    assert len(first.pipeline.unmeasured_opening_ids) == first.pipeline.opening_candidate_count
    assert first.pipeline.blocking_diagnostic_codes
    assert first.missing_dataset_coverage
    assert "Surveyed" in first.pipeline.checks_without_source_truth[0]
    assert "not surveyed source error" in first.limits[-1]
    markdown = report_markdown(first)
    assert "mock-contract-only" in markdown and "1 independent source plan" in markdown
    assert "do not certify" in markdown


def test_evaluation_does_not_modify_observations_or_the_source(
    observations: ArchitecturalEvidence,
) -> None:
    before = observations.model_dump_json()
    case = load_catalog().cases[0]
    source = (REPOSITORY_ROOT / case.source_path).read_bytes()
    result = evaluate_case(case, evidence=observations)
    assert observations.model_dump_json() == before
    assert (REPOSITORY_ROOT / case.source_path).read_bytes() == source
    assert result.derived_fixture_comparison is not None


def test_altered_source_bytes_cannot_silently_keep_accepted_facts(tmp_path: Path) -> None:
    case = load_catalog().cases[0]
    source = tmp_path / case.source_path
    source.parent.mkdir(parents=True)
    source.write_bytes(b"not the accepted source")
    with pytest.raises(ValueError, match="SHA-256 mismatch"):
        evaluate_case(case, root=tmp_path)


@pytest.mark.parametrize("path", ["../outside.pdf", "C:/outside.pdf"])
def test_catalog_source_paths_cannot_escape_the_workspace(path: str) -> None:
    case = load_catalog().cases[0].model_copy(update={"source_path": path})
    with pytest.raises(ValueError, match="within the repository"):
        evaluate_case(case)


def test_catalog_rejects_duplicate_case_ids() -> None:
    data = load_catalog().model_dump()
    data["cases"] *= 2
    with pytest.raises(ValidationError, match="unique"):
        PlanCatalog.model_validate(data)


@pytest.mark.parametrize("defect", ["source", "unit", "duplicate", "infinite", "negative-count"])
def test_reference_facts_cannot_claim_invalid_source_measurements(defect: str) -> None:
    facts = load_golden_benchmark()
    if defect == "source":
        facts.source = "unrelated.pdf"
    elif defect == "unit":
        facts.primary_unit = UnitCandidate.UNKNOWN
    elif defect == "duplicate":
        facts.rooms[1].id = facts.rooms[0].id
    elif defect == "infinite":
        facts.rooms[0].width = float("inf")
    else:
        facts.opening_code_counts["D1"] = -1
    with pytest.raises(ValueError):
        _validate_visible_facts(facts, load_catalog().cases[0])


@pytest.mark.parametrize("defect", ["filename", "page", "duplicate-id", "missing-room"])
def test_recorded_observation_identity_is_checked_before_scoring(
    observations: ArchitecturalEvidence,
    defect: str,
) -> None:
    changed = observations.model_copy(deep=True)
    if defect == "filename":
        changed.source.filename = "unrelated.pdf"
    elif defect == "page":
        changed.rooms[0].page_index = 1
    elif defect == "duplicate-id":
        changed.rooms[1].id = changed.rooms[0].id
    else:
        changed.openings[0].associated_room_ids = ["missing"]
    with pytest.raises(ValueError):
        evaluate_case(load_catalog().cases[0], evidence=changed)


def test_recorded_evidence_is_labelled_and_missing_symbols_are_reported(
    observations: ArchitecturalEvidence,
) -> None:
    changed = observations.model_copy(deep=True)
    changed.extraction_metadata.provider = "manual_json"
    removed = next(opening for opening in changed.openings if opening.kind.value == "window")
    changed.openings = [opening for opening in changed.openings if opening.id != removed.id]
    result = evaluate_case(load_catalog().cases[0], evidence=changed)
    assert result.observation_mode == "recorded-observation"
    assert sum(item.missing for item in result.opening_code_gaps if item.category == "windows") == 1
    assert "operator supplies" in result.evidence_association


@pytest.mark.parametrize(
    "unit,factor", [(UnitCandidate.CM, 10), (UnitCandidate.M, 1000), (UnitCandidate.FT_IN, 304.8)]
)
def test_each_printed_pair_uses_its_own_unit_for_reconstruction_and_evaluation(
    observations: ArchitecturalEvidence,
    unit: UnitCandidate,
    factor: float,
) -> None:
    changed = observations.model_copy(deep=True)
    printed = changed.rooms[0].printed_dimensions
    assert printed is not None and printed.width is not None and printed.depth is not None
    expected = (printed.width, printed.depth)
    printed.width /= factor
    printed.depth /= factor
    printed.units = unit
    proposal = create_reconstruction_proposal(changed)
    room = next(item for item in proposal.rooms if changed.rooms[0].id in item.source_evidence_ids)
    assert room.dimensions.side_a_mm.value == pytest.approx(expected[0])
    assert room.dimensions.side_b_mm.value == pytest.approx(expected[1])
    assert room.dimensions.side_a_mm.provenance.source_evidence_ids == [changed.rooms[0].id]
    report = evaluate_golden_evidence(changed)
    assert report.dimensions.exact_match_count == len(load_golden_benchmark().rooms)


def test_primary_unit_does_not_invent_units_for_an_unknown_room_pair(
    observations: ArchitecturalEvidence,
) -> None:
    changed = observations.model_copy(deep=True)
    printed = changed.rooms[0].printed_dimensions
    assert printed is not None
    printed.units = UnitCandidate.UNKNOWN
    proposal = create_reconstruction_proposal(changed)
    room = next(item for item in proposal.rooms if changed.rooms[0].id in item.source_evidence_ids)
    assert room.dimensions.side_a_mm.value is None
    report = evaluate_golden_evidence(changed)
    item = next(result for result in report.dimensions.results if result.room_id == "bed_1")
    assert item.width_error_mm is None and item.depth_error_mm is None
    assert report.dimensions.parsed_candidate_count == 24


def test_a_known_pair_does_not_clear_unknown_plan_scale(
    observations: ArchitecturalEvidence,
) -> None:
    changed = observations.model_copy(deep=True)
    changed.units.detected_unit = UnitCandidate.UNKNOWN
    proposal = create_reconstruction_proposal(changed)
    assert not proposal.walls
    assert any(item.code == "UNRESOLVED_UNIT_SYSTEM" for item in proposal.diagnostics)


@pytest.mark.parametrize("value", [float("nan"), float("inf"), 0, -1])
def test_unsafe_dimension_values_never_become_accuracy_measurements(value: float) -> None:
    assert dimension_value_mm(value, UnitCandidate.MM) is None


def test_unknown_unit_never_falls_back_to_mm() -> None:
    assert dimension_value_mm(4000, UnitCandidate.UNKNOWN) is None
