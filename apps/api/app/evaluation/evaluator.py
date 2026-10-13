from __future__ import annotations

import json
from collections import Counter
from enum import StrEnum
from math import isclose
from pathlib import Path
from statistics import median

from pydantic import Field, model_validator

from app.domain.evidence import (
    ArchitecturalEvidence,
    EvidenceModel,
    OpeningKind,
    UnitCandidate,
)
from app.domain.labels import normalize_label as normalize_label
from app.services.architectural_dimensions import dimension_value_mm


def normalize_code(code: str | None) -> str | None:
    if code is None:
        return None
    normalized = " ".join(code.upper().split())
    return normalized or None


class DimensionComparison(StrEnum):
    ORDERED_MATCH = "ORDERED_MATCH"
    ROTATED_MATCH = "ROTATED_MATCH"
    MISMATCH = "MISMATCH"


class ExpectedRoom(EvidenceModel):
    """Accepted room label; width/depth, when known, are canonical millimetres."""

    id: str
    raw_label: str
    normalized_label: str
    width: float | None = Field(default=None, gt=0)
    depth: float | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def paired_dimensions(self) -> ExpectedRoom:
        if (self.width is None) != (self.depth is None):
            raise ValueError("Reference dimensions require a complete pair or neither value.")
        return self


class GoldenBenchmarkManifest(EvidenceModel):
    version: str
    source: str
    primary_unit: UnitCandidate
    rooms: list[ExpectedRoom]
    opening_code_counts: dict[str, int]
    window_code_counts: dict[str, int]
    vent_code_counts: dict[str, int]
    important_adjacencies: list[tuple[str, str]]
    excluded_reconstruction_data: list[str]


class RecallMetric(EvidenceModel):
    expected_count: int = Field(ge=0)
    detected_expected_count: int = Field(ge=0)
    detected_total_count: int = Field(ge=0)
    recall: float | None = Field(ge=0, le=1)
    false_positive_count: int | None = Field(ge=0)


class RoomMetric(RecallMetric):
    unexpected_room_candidates: list[str]


class DimensionResult(EvidenceModel):
    room_id: str
    comparison: DimensionComparison
    width_error_mm: float | None = Field(default=None, ge=0)
    depth_error_mm: float | None = Field(default=None, ge=0)


class DimensionMetric(EvidenceModel):
    expected_count: int
    parsed_candidate_count: int
    exact_match_count: int
    ordered_match_count: int
    rotated_match_count: int
    mismatch_count: int
    median_absolute_error_mm: float | None
    results: list[DimensionResult]


class GoldenEvaluationReport(EvidenceModel):
    benchmark_version: str
    source_matches_golden_filename: bool
    primary_unit_expected: UnitCandidate
    primary_unit_detected: UnitCandidate
    primary_unit_match: bool
    rooms: RoomMetric
    dimensions: DimensionMetric
    opening_codes: RecallMetric
    windows: RecallMetric
    vents: RecallMetric
    adjacency: RecallMetric
    notes: list[str]


def load_golden_benchmark() -> GoldenBenchmarkManifest:
    path = Path(__file__).resolve().parents[1] / "benchmarks" / "golden_visible_evidence.json"
    return GoldenBenchmarkManifest.model_validate_json(path.read_text(encoding="utf-8"))


def compare_dimensions(
    expected_width: float,
    expected_depth: float,
    actual_width: float,
    actual_depth: float,
) -> tuple[DimensionComparison, float, float]:
    # Decimal feet can introduce binary floating-point residue. This tolerance
    # covers only numerical representation (one millionth of a millimetre).
    def same(first: float, second: float) -> bool:
        return isclose(first, second, rel_tol=0, abs_tol=1e-6)

    if same(actual_width, expected_width) and same(actual_depth, expected_depth):
        return DimensionComparison.ORDERED_MATCH, 0, 0
    if same(actual_width, expected_depth) and same(actual_depth, expected_width):
        return DimensionComparison.ROTATED_MATCH, 0, 0
    ordered = (abs(actual_width - expected_width), abs(actual_depth - expected_depth))
    rotated = (abs(actual_depth - expected_width), abs(actual_width - expected_depth))
    errors = rotated if sum(rotated) < sum(ordered) else ordered
    return DimensionComparison.MISMATCH, errors[0], errors[1]


def _recall_metric(expected: Counter[str], detected: Counter[str]) -> RecallMetric:
    matched = sum(min(count, detected[code]) for code, count in expected.items())
    expected_total = sum(expected.values())
    detected_total = sum(detected.values())
    return RecallMetric(
        expected_count=expected_total,
        detected_expected_count=matched,
        detected_total_count=detected_total,
        recall=matched / expected_total if expected_total else None,
        false_positive_count=max(0, detected_total - matched) if expected_total else None,
    )


def evaluate_golden_evidence(
    evidence: ArchitecturalEvidence,
    benchmark: GoldenBenchmarkManifest | None = None,
) -> GoldenEvaluationReport:
    benchmark = benchmark or load_golden_benchmark()
    expected_labels = Counter(room.normalized_label for room in benchmark.rooms)
    detected_room_tokens = [
        normalize_label(room.normalized_label or room.raw_label) for room in evidence.rooms
    ]
    detected_labels = Counter(detected_room_tokens)
    room_matches = sum(
        min(count, detected_labels[label]) for label, count in expected_labels.items()
    )
    unexpected = list(detected_room_tokens)
    for label, count in expected_labels.items():
        for _ in range(min(count, detected_labels[label])):
            unexpected.remove(label)

    dimension_results: list[DimensionResult] = []
    used_room_indices: set[int] = set()
    absolute_errors: list[float] = []
    for expected_room in benchmark.rooms:
        if expected_room.width is None or expected_room.depth is None:
            continue
        candidates = [
            (index, room)
            for index, room in enumerate(evidence.rooms)
            if index not in used_room_indices
            and normalize_label(room.normalized_label or room.raw_label)
            == expected_room.normalized_label
            and room.printed_dimensions is not None
            and room.printed_dimensions.width is not None
            and room.printed_dimensions.depth is not None
            and dimension_value_mm(room.printed_dimensions.width, room.printed_dimensions.units)
            is not None
            and dimension_value_mm(room.printed_dimensions.depth, room.printed_dimensions.units)
            is not None
        ]
        if not candidates:
            dimension_results.append(
                DimensionResult(
                    room_id=expected_room.id,
                    comparison=DimensionComparison.MISMATCH,
                )
            )
            continue
        ranked: list[tuple[int, float, int, DimensionComparison, float, float]] = []
        for index, room in candidates:
            dimensions = room.printed_dimensions
            assert dimensions is not None
            assert dimensions.width is not None and dimensions.depth is not None
            width_mm = dimension_value_mm(dimensions.width, dimensions.units)
            depth_mm = dimension_value_mm(dimensions.depth, dimensions.units)
            assert width_mm is not None and depth_mm is not None
            comparison, width_error, depth_error = compare_dimensions(
                expected_room.width,
                expected_room.depth,
                width_mm,
                depth_mm,
            )
            priority = 0 if comparison is not DimensionComparison.MISMATCH else 1
            ranked.append(
                (
                    priority,
                    width_error + depth_error,
                    index,
                    comparison,
                    width_error,
                    depth_error,
                )
            )
        _, _, index, comparison_value, width_error, depth_error = sorted(ranked)[0]
        used_room_indices.add(index)
        comparison = comparison_value
        if comparison is DimensionComparison.MISMATCH:
            absolute_errors.extend([width_error, depth_error])
        else:
            absolute_errors.extend([0, 0])
        dimension_results.append(
            DimensionResult(
                room_id=expected_room.id,
                comparison=comparison,
                width_error_mm=width_error,
                depth_error_mm=depth_error,
            )
        )

    opening_codes = Counter(
        code
        for opening in evidence.openings
        if opening.kind in {OpeningKind.DOOR, OpeningKind.SLIDING_DOOR}
        and (code := normalize_code(opening.normalized_code or opening.raw_architectural_code))
    )
    window_codes = Counter(
        code
        for opening in evidence.openings
        if opening.kind is OpeningKind.WINDOW
        and (code := normalize_code(opening.normalized_code or opening.raw_architectural_code))
    )
    vent_codes = Counter(
        code
        for opening in evidence.openings
        if opening.kind is OpeningKind.VENT
        and (code := normalize_code(opening.normalized_code or opening.raw_architectural_code))
    )

    room_by_id = {
        room.id: normalize_label(room.normalized_label or room.raw_label) for room in evidence.rooms
    }
    detected_adjacencies = {
        frozenset(
            {
                room_by_id.get(adjacency.source_room_evidence_id, ""),
                room_by_id.get(adjacency.target_room_evidence_id, ""),
            }
        )
        for adjacency in evidence.adjacency_candidates
    }
    expected_adjacencies = [frozenset(pair) for pair in benchmark.important_adjacencies]
    adjacency_matches = sum(pair in detected_adjacencies for pair in expected_adjacencies)

    ordered_count = sum(
        result.comparison is DimensionComparison.ORDERED_MATCH for result in dimension_results
    )
    rotated_count = sum(
        result.comparison is DimensionComparison.ROTATED_MATCH for result in dimension_results
    )
    mismatch_count = len(dimension_results) - ordered_count - rotated_count
    parsed_candidate_count = sum(
        room.printed_dimensions is not None
        and room.printed_dimensions.width is not None
        and room.printed_dimensions.depth is not None
        and dimension_value_mm(room.printed_dimensions.width, room.printed_dimensions.units)
        is not None
        and dimension_value_mm(room.printed_dimensions.depth, room.printed_dimensions.units)
        is not None
        for room in evidence.rooms
    )

    return GoldenEvaluationReport(
        benchmark_version=benchmark.version,
        source_matches_golden_filename="vue_exact_measurements" in evidence.source.filename.lower(),
        primary_unit_expected=benchmark.primary_unit,
        primary_unit_detected=evidence.units.detected_unit,
        primary_unit_match=evidence.units.detected_unit is benchmark.primary_unit,
        rooms=RoomMetric(
            expected_count=sum(expected_labels.values()),
            detected_expected_count=room_matches,
            detected_total_count=len(evidence.rooms),
            recall=room_matches / sum(expected_labels.values()) if expected_labels else None,
            false_positive_count=len(unexpected) if expected_labels else None,
            unexpected_room_candidates=unexpected,
        ),
        dimensions=DimensionMetric(
            expected_count=len(dimension_results),
            parsed_candidate_count=parsed_candidate_count,
            exact_match_count=ordered_count + rotated_count,
            ordered_match_count=ordered_count,
            rotated_match_count=rotated_count,
            mismatch_count=mismatch_count,
            median_absolute_error_mm=median(absolute_errors) if absolute_errors else None,
            results=dimension_results,
        ),
        opening_codes=_recall_metric(Counter(benchmark.opening_code_counts), opening_codes),
        windows=_recall_metric(Counter(benchmark.window_code_counts), window_codes),
        vents=_recall_metric(Counter(benchmark.vent_code_counts), vent_codes),
        adjacency=RecallMetric(
            expected_count=len(expected_adjacencies),
            detected_expected_count=adjacency_matches,
            detected_total_count=len(detected_adjacencies),
            recall=(
                adjacency_matches / len(expected_adjacencies) if expected_adjacencies else None
            ),
            false_positive_count=(
                max(0, len(detected_adjacencies) - adjacency_matches)
                if expected_adjacencies
                else None
            ),
        ),
        notes=[
            "Metrics evaluate visible evidence only; no single aggregate accuracy is reported.",
            (
                "Dimension pairs accept ordered or rotated exact matches without inferring "
                "plan orientation."
            ),
            "Golden reconstruction estimates are deliberately excluded from this benchmark.",
        ],
    )


def golden_benchmark_json() -> str:
    return json.dumps(
        load_golden_benchmark().model_dump(mode="json", by_alias=True),
        indent=2,
        sort_keys=True,
    )
