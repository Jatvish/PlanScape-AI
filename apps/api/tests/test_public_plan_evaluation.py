"""Public source transcription checks; no live vision or source-geometry accuracy claim."""

from __future__ import annotations

from copy import deepcopy
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.domain.evidence import DimensionOrientation, UnitCandidate
from app.evaluation.evaluator import DimensionComparison, ExpectedRoom, compare_dimensions
from app.evaluation.plan_suite import (
    REPOSITORY_ROOT,
    PlanCase,
    PlanCatalog,
    PlanEvaluationReport,
    PlanVisibleFacts,
    RecordedObservation,
    evaluate_case,
    evaluate_printed_lengths,
    load_catalog,
    load_recorded_capture,
    report_markdown,
    suite_markdown,
)
from app.services.reconstruction import create_reconstruction_proposal


@pytest.fixture(scope="module")
def public_cases() -> list[PlanCase]:
    return [case for case in load_catalog().cases if case.recorded_capture_path is not None]


@pytest.fixture(scope="module")
def public_reports(public_cases: list[PlanCase]) -> list[PlanEvaluationReport]:
    return [evaluate_case(case, capture=load_recorded_capture(case)) for case in public_cases]


def test_catalog_contains_distinct_real_sources_with_rights_and_explicit_capture_methods(
    public_cases: list[PlanCase],
) -> None:
    assert {case.id for case in public_cases} == {"usda-7137", "usda-7213"}
    assert len({case.source_sha256 for case in load_catalog().cases}) == 3
    for case in public_cases:
        assert case.source_url is not None and case.source_record_url is not None
        assert case.source_rights and "public domain" in case.source_rights
        capture = load_recorded_capture(case)
        assert capture.method == "manual-source-transcription"
        assert capture.source_sha256 == case.source_sha256
        assert capture.evidence.extraction_metadata.provider == "manual_json"
        assert capture.evidence.extraction_metadata.pages_extracted == 1
        assert {room.page_index for room in capture.evidence.rooms} == {2}


def test_sparse_facts_are_unknown_not_perfect_scores(
    public_reports: list[PlanEvaluationReport],
) -> None:
    for report in public_reports:
        assert report.observation_method == "manual-source-transcription"
        assert report.visible_evidence.primary_unit_match
        assert report.visible_evidence.opening_codes.recall is None
        assert report.visible_evidence.windows.recall is None
        assert report.visible_evidence.vents.recall is None
        assert report.visible_evidence.adjacency.recall is None
        assert report.visible_evidence.windows.false_positive_count is None
        assert report.room_ids_without_dimension_truth
        assert report.pipeline.resolved_room_count == 0
        assert len(report.pipeline.unmeasured_opening_ids) == 1
        assert report.pipeline.blocking_diagnostic_codes
        assert "Not scored: no reference counts" in report_markdown(report)


def test_explicit_porch_pairs_and_outer_lengths_do_not_invent_interior_room_sizes(
    public_cases: list[PlanCase],
    public_reports: list[PlanEvaluationReport],
) -> None:
    cottage, farmhouse = public_reports
    assert cottage.visible_evidence.rooms.expected_count == 9
    assert cottage.visible_evidence.dimensions.expected_count == 2
    assert cottage.visible_evidence.dimensions.exact_match_count == 2
    assert len(cottage.room_ids_without_dimension_truth) == 7
    assert farmhouse.visible_evidence.rooms.expected_count == 11
    assert farmhouse.visible_evidence.dimensions.expected_count == 0
    assert not farmhouse.visible_evidence.dimensions.results
    assert len(farmhouse.room_ids_without_dimension_truth) == 11
    assert "Room dimensions: Not scored" in report_markdown(farmhouse)
    for report in public_reports:
        assert len(report.printed_lengths) == 2
        assert all(
            item.status == "matched" and item.error_mm == 0 for item in report.printed_lengths
        )
    proposal = create_reconstruction_proposal(load_recorded_capture(public_cases[1]).evidence)
    assert not proposal.walls
    assert all(room.dimensions.side_a_mm.value is None for room in proposal.rooms)


def test_capture_scoring_keeps_source_and_observations_immutable(
    public_cases: list[PlanCase],
) -> None:
    case = public_cases[0]
    capture = load_recorded_capture(case)
    before = capture.model_dump_json()
    source = (REPOSITORY_ROOT / case.source_path).read_bytes()
    evaluate_case(case, capture=capture)
    assert capture.model_dump_json() == before
    assert source == (REPOSITORY_ROOT / case.source_path).read_bytes()


@pytest.mark.parametrize("defect", ["case", "source"])
def test_captures_must_declare_the_correct_source_binding(
    public_cases: list[PlanCase],
    defect: str,
) -> None:
    case = public_cases[0]
    capture = load_recorded_capture(case)
    if defect == "case":
        capture.case_id = "unrelated"
    else:
        capture.source_sha256 = "0" * 64
    with pytest.raises(ValueError, match="binding"):
        evaluate_case(case, capture=capture)


@pytest.mark.parametrize("provider", ["mock", "openai"])
def test_manual_capture_cannot_claim_a_different_provider(
    public_cases: list[PlanCase],
    provider: str,
) -> None:
    data = load_recorded_capture(public_cases[0]).model_dump(mode="json", by_alias=True)
    data["evidence"]["extractionMetadata"]["provider"] = provider
    with pytest.raises(ValidationError):
        RecordedObservation.model_validate(data)


def test_catalog_cannot_count_the_same_source_as_two_independent_plans() -> None:
    data = load_catalog().model_dump()
    duplicate = deepcopy(data["cases"][0])
    duplicate["id"] = "duplicate-source"
    data["cases"].append(duplicate)
    with pytest.raises(ValidationError, match="same PDF bytes"):
        PlanCatalog.model_validate(data)


def test_reference_room_sizes_cannot_be_half_a_pair() -> None:
    with pytest.raises(ValidationError, match="complete pair"):
        ExpectedRoom(id="room", raw_label="ROOM", normalized_label="room", width=3000)


@pytest.mark.parametrize("defect", ["missing", "unknown-unit", "wrong-value", "duplicate", "page"])
def test_printed_length_checks_expose_missing_ambiguous_and_mismeasured_observations(
    public_cases: list[PlanCase],
    defect: str,
) -> None:
    case = public_cases[0]
    evidence = load_recorded_capture(case).evidence
    facts = PlanVisibleFacts.model_validate_json(
        (REPOSITORY_ROOT / case.visible_facts_path).read_text(encoding="utf-8")
    )
    target = evidence.dimensions[0]
    expected_status = "missing"
    if defect == "missing":
        evidence.dimensions.remove(target)
    elif defect == "unknown-unit":
        target.units = UnitCandidate.UNKNOWN
        expected_status = "unmeasured"
    elif defect == "wrong-value":
        assert target.parsed_value is not None
        target.parsed_value += 1
        expected_status = "mismatch"
    elif defect == "duplicate":
        evidence.dimensions.append(target.model_copy(update={"id": "other"}, deep=True))
        expected_status = "ambiguous"
    else:
        target.page_index = 1
    result = evaluate_printed_lengths(evidence, facts.printed_lengths)[0]
    assert result.status == expected_status
    if defect == "wrong-value":
        assert result.error_mm == pytest.approx(304.8)
    elif expected_status != "matched":
        assert result.observed_mm is None and result.error_mm is None


def test_length_identity_accepts_quote_spelling_but_not_the_wrong_orientation(
    public_cases: list[PlanCase],
) -> None:
    case = public_cases[0]
    evidence = load_recorded_capture(case).evidence
    facts = PlanVisibleFacts.model_validate_json(
        (REPOSITORY_ROOT / case.visible_facts_path).read_text(encoding="utf-8")
    )
    evidence.dimensions[0].raw_text = "26' - 0\""
    assert evaluate_printed_lengths(evidence, facts.printed_lengths)[0].status == "matched"
    evidence.dimensions[0].likely_orientation = DimensionOrientation.VERTICAL
    assert evaluate_printed_lengths(evidence, facts.printed_lengths)[0].status == "missing"


def test_binary_feet_residue_is_not_a_real_dimension_error() -> None:
    assert compare_dimensions(1828.8, 6553.2, 6 * 304.8, 21.5 * 304.8)[0] is (
        DimensionComparison.ORDERED_MATCH
    )
    assert compare_dimensions(3000, 4000, 3000.00001, 4000)[0] is DimensionComparison.MISMATCH


def test_suite_summary_discloses_manual_and_mock_results(
    public_reports: list[PlanEvaluationReport],
) -> None:
    vue = evaluate_case(load_catalog().cases[0])
    result = suite_markdown([vue, *public_reports])
    assert "mock-contract-only" in result
    assert result.count("manual-source-transcription") == 2
    assert "Not scored" in result
    assert "not live model accuracy" in result


def test_case_without_a_capture_cannot_silently_use_recorded_mode() -> None:
    with pytest.raises(ValueError, match="no recorded"):
        load_recorded_capture(load_catalog().cases[0])


def test_recorded_path_cannot_escape_the_repository(
    public_cases: list[PlanCase], tmp_path: Path
) -> None:
    case = public_cases[0].model_copy(update={"recorded_capture_path": "../outside.json"})
    with pytest.raises(ValueError, match="within the repository"):
        load_recorded_capture(case, root=tmp_path)
