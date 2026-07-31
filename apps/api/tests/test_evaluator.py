from __future__ import annotations

from datetime import UTC, datetime

from app.domain.evidence import ArchitecturalEvidence, SourceType
from app.evaluation.evaluator import (
    DimensionComparison,
    compare_dimensions,
    evaluate_golden_evidence,
    load_golden_benchmark,
    normalize_label,
)
from app.ingestion.uploads import IngestedUpload
from app.preprocessing.pages import preprocess_upload
from app.services.architectural_extractor import ArchitecturalExtractor
from app.services.vision_provider import MockVisionProvider
from tests.conftest import make_image_bytes


def make_golden_mock_evidence() -> ArchitecturalEvidence:
    upload = IngestedUpload(
        filename="vue_exact_measurements.pdf",
        source_type=SourceType.PNG,
        content=make_image_bytes(),
    )
    pages = preprocess_upload(upload, pdf_render_scale=2, max_image_dimension=2400)
    return ArchitecturalExtractor(
        MockVisionProvider(),
        clock=lambda: datetime(2026, 1, 1, tzinfo=UTC),
    ).extract(upload, pages)


def test_golden_aliases_are_explicit_and_conservative() -> None:
    assert normalize_label("BED ROOM 1") == "bedroom_1"
    assert normalize_label("M TOI") == "maid_toilet"
    assert normalize_label("Unlisted Label") == "unlisted_label"


def test_dimension_comparison_handles_ordered_rotated_and_mismatch() -> None:
    assert compare_dimensions(3000, 4000, 3000, 4000) == (
        DimensionComparison.ORDERED_MATCH,
        0,
        0,
    )
    assert compare_dimensions(3000, 4000, 4000, 3000) == (
        DimensionComparison.ROTATED_MATCH,
        0,
        0,
    )
    assert compare_dimensions(3000, 4000, 3100, 4200) == (
        DimensionComparison.MISMATCH,
        100,
        200,
    )


def test_golden_mock_reaches_each_independent_benchmark_metric() -> None:
    evidence = make_golden_mock_evidence()
    report = evaluate_golden_evidence(evidence)

    assert report.primary_unit_match
    assert report.rooms.recall == 1
    assert report.rooms.false_positive_count == 0
    assert report.dimensions.exact_match_count == report.dimensions.expected_count
    assert report.dimensions.median_absolute_error_mm == 0
    assert report.opening_codes.recall == 1
    assert report.windows.recall == 1
    assert report.vents.recall == 1
    assert report.adjacency.recall == 1
    assert "aggregate accuracy" in report.notes[0]


def test_evaluator_reports_median_absolute_dimension_error() -> None:
    evidence = make_golden_mock_evidence()
    benchmark = load_golden_benchmark().model_copy(
        update={
            "rooms": [load_golden_benchmark().rooms[0]],
            "opening_code_counts": {},
            "window_code_counts": {},
            "vent_code_counts": {},
            "important_adjacencies": [],
        }
    )
    source_room = evidence.rooms[0]
    dimensions = source_room.printed_dimensions
    assert dimensions is not None
    assert dimensions.width is not None and dimensions.depth is not None
    changed_room = source_room.model_copy(
        update={
            "printed_dimensions": dimensions.model_copy(
                update={
                    "width": dimensions.width + 100,
                    "depth": dimensions.depth + 300,
                }
            )
        }
    )
    changed_evidence = evidence.model_copy(
        update={
            "rooms": [changed_room],
            "openings": [],
            "adjacency_candidates": [],
        }
    )

    report = evaluate_golden_evidence(changed_evidence, benchmark)

    assert report.dimensions.mismatch_count == 1
    assert report.dimensions.median_absolute_error_mm == 200
