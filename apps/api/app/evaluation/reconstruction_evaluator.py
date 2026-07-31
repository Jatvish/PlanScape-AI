from __future__ import annotations

from collections import Counter
from pathlib import Path
from statistics import median

from pydantic import Field

from app.domain.evidence import EvidenceModel, OpeningKind
from app.domain.reconstruction import (
    AdjacencyGeometryStatus,
    DiagnosticSeverity,
    ReconstructionProposal,
    RoomCandidate,
    WallClassification,
)


class GoldenRoomTarget(EvidenceModel):
    normalized_label: str
    x_mm: float
    y_mm: float
    width_mm: float = Field(gt=0)
    depth_mm: float = Field(gt=0)


class GoldenOpeningTarget(EvidenceModel):
    code: str
    kind: OpeningKind
    connected_room_labels: tuple[str, str]


class GoldenReconstructionBenchmark(EvidenceModel):
    version: str
    source: str
    rooms: list[GoldenRoomTarget]
    important_adjacencies: list[tuple[str, str]]
    expected_shared_wall_pairs: list[tuple[str, str]]
    expected_opening: GoldenOpeningTarget


class DimensionMetric(EvidenceModel):
    expected_count: int
    resolved_count: int
    ordered_match_count: int
    rotated_match_count: int
    mismatch_count: int
    median_absolute_error_mm: float | None


class PlacementMetric(EvidenceModel):
    matched_count: int
    translation_x_mm: float | None
    translation_y_mm: float | None
    median_centroid_error_mm: float | None
    maximum_centroid_error_mm: float | None
    median_edge_error_mm: float | None


class OrderingMetric(EvidenceModel):
    comparison_count: int
    correct_count: int


class RecallMetric(EvidenceModel):
    expected_count: int
    detected_expected_count: int
    detected_total_count: int
    recall: float
    false_positive_count: int


class WallMetric(EvidenceModel):
    total_count: int
    shared_count: int
    expected_shared_pair_recall: RecallMetric
    duplicate_count: int
    near_parallel_count: int
    zero_length_count: int


class OpeningMetric(EvidenceModel):
    expected_code_match: bool
    expected_kind_match: bool
    expected_connected_pair_match: bool
    expected_parent_wall_match: bool
    unresolved_required_count: int


class TopologyMetric(EvidenceModel):
    reachable_expected_room_count: int
    expected_room_count: int
    unresolved_room_count: int
    blocking_diagnostic_count: int


class GoldenReconstructionEvaluation(EvidenceModel):
    benchmark_version: str
    dimensions: DimensionMetric
    placement: PlacementMetric
    relative_ordering: OrderingMetric
    adjacency: RecallMetric
    walls: WallMetric
    openings: OpeningMetric
    topology: TopologyMetric
    notes: list[str]


def load_golden_reconstruction_benchmark() -> GoldenReconstructionBenchmark:
    path = Path(__file__).resolve().parents[1] / "benchmarks" / "golden_reconstruction_subset.json"
    return GoldenReconstructionBenchmark.model_validate_json(path.read_text(encoding="utf-8"))


def _proposal_room_map(proposal: ReconstructionProposal) -> dict[str, RoomCandidate]:
    return {
        room.normalized_label.value: room
        for room in proposal.rooms
        if room.normalized_label.value is not None
    }


def _pair(left: str, right: str) -> tuple[str, str]:
    return (left, right) if left <= right else (right, left)


def _recall(expected: set[tuple[str, str]], detected: set[tuple[str, str]]) -> RecallMetric:
    matched = len(expected.intersection(detected))
    return RecallMetric(
        expected_count=len(expected),
        detected_expected_count=matched,
        detected_total_count=len(detected),
        recall=matched / len(expected) if expected else 1.0,
        false_positive_count=len(detected - expected),
    )


def evaluate_golden_reconstruction(
    proposal: ReconstructionProposal,
    benchmark: GoldenReconstructionBenchmark | None = None,
) -> GoldenReconstructionEvaluation:
    benchmark = benchmark or load_golden_reconstruction_benchmark()
    room_map = _proposal_room_map(proposal)
    dimension_errors: list[float] = []
    ordered = 0
    rotated = 0
    mismatch = 0
    resolved = 0
    matched_placements: list[
        tuple[RoomCandidate, GoldenRoomTarget, float, float, float, float]
    ] = []
    for target in benchmark.rooms:
        room = room_map.get(target.normalized_label)
        if room is None:
            continue
        width = room.dimensions.selected_width_mm.value
        depth = room.dimensions.selected_depth_mm.value
        if width is not None and depth is not None:
            resolved += 1
            ordered_error = abs(width - target.width_mm) + abs(depth - target.depth_mm)
            rotated_error = abs(width - target.depth_mm) + abs(depth - target.width_mm)
            if ordered_error == 0:
                ordered += 1
            elif rotated_error == 0:
                rotated += 1
            else:
                mismatch += 1
            best = (
                (abs(width - target.width_mm), abs(depth - target.depth_mm))
                if ordered_error <= rotated_error
                else (abs(depth - target.width_mm), abs(width - target.depth_mm))
            )
            dimension_errors.extend(best)
        if (
            room.placement.x_mm.value is not None
            and room.placement.y_mm.value is not None
            and width is not None
            and depth is not None
        ):
            matched_placements.append(
                (
                    room,
                    target,
                    room.placement.x_mm.value,
                    room.placement.y_mm.value,
                    width,
                    depth,
                )
            )

    translations_x = [target.x_mm - x for _, target, x, _, _, _ in matched_placements]
    translations_y = [target.y_mm - y for _, target, _, y, _, _ in matched_placements]
    translation_x = float(median(translations_x)) if translations_x else None
    translation_y = float(median(translations_y)) if translations_y else None
    centroid_errors: list[float] = []
    edge_errors: list[float] = []
    if translation_x is not None and translation_y is not None:
        for _, target, x, y, width, depth in matched_placements:
            aligned_x = x + translation_x
            aligned_y = y + translation_y
            centroid_errors.append(
                (
                    (aligned_x + width / 2 - (target.x_mm + target.width_mm / 2)) ** 2
                    + (aligned_y + depth / 2 - (target.y_mm + target.depth_mm / 2)) ** 2
                )
                ** 0.5
            )
            edge_errors.extend(
                [
                    abs(aligned_x - target.x_mm),
                    abs(aligned_y - target.y_mm),
                    abs(aligned_x + width - target.x_mm - target.width_mm),
                    abs(aligned_y + depth - target.y_mm - target.depth_mm),
                ]
            )

    comparison_count = 0
    ordering_correct = 0
    for index, (_, left, left_x, left_y, _, _) in enumerate(matched_placements):
        for _, right, right_x, right_y, _, _ in matched_placements[index + 1 :]:
            comparison_count += 2
            ordering_correct += int((left_x < right_x) == (left.x_mm < right.x_mm))
            ordering_correct += int((left_y < right_y) == (left.y_mm < right.y_mm))

    labels_by_id = {room.id: room.normalized_label.value for room in proposal.rooms}
    detected_adjacencies = {
        _pair(
            labels_by_id.get(adjacency.room_candidate_ids[0]) or "",
            labels_by_id.get(adjacency.room_candidate_ids[1]) or "",
        )
        for adjacency in proposal.adjacencies
        if adjacency.geometry_status == AdjacencyGeometryStatus.SATISFIED
    }
    expected_adjacencies = {_pair(pair[0], pair[1]) for pair in benchmark.important_adjacencies}
    detected_shared_pairs = {
        _pair(
            labels_by_id.get(wall.source_room_candidate_ids[0]) or "",
            labels_by_id.get(wall.source_room_candidate_ids[1]) or "",
        )
        for wall in proposal.walls
        if wall.classification == WallClassification.SHARED
        and len(wall.source_room_candidate_ids) == 2
    }
    expected_shared_pairs = {
        _pair(pair[0], pair[1]) for pair in benchmark.expected_shared_wall_pairs
    }
    diagnostic_codes = Counter(item.code for item in proposal.diagnostics)

    expected_opening = next(
        (
            opening
            for opening in proposal.openings
            if opening.code == benchmark.expected_opening.code
        ),
        None,
    )
    connected_pair = (
        _pair(
            labels_by_id.get(expected_opening.associated_room_candidate_ids[0]) or "",
            labels_by_id.get(expected_opening.associated_room_candidate_ids[1]) or "",
        )
        if expected_opening and len(expected_opening.associated_room_candidate_ids) == 2
        else None
    )
    expected_pair = _pair(*benchmark.expected_opening.connected_room_labels)

    graph: dict[str, set[str]] = {target.normalized_label: set() for target in benchmark.rooms}
    for pair in detected_adjacencies:
        if pair[0] in graph and pair[1] in graph:
            graph[pair[0]].add(pair[1])
            graph[pair[1]].add(pair[0])
    visited: set[str] = set()
    if graph:
        pending = [benchmark.rooms[0].normalized_label]
        while pending:
            current = pending.pop()
            if current in visited:
                continue
            visited.add(current)
            pending.extend(graph.get(current, set()) - visited)

    return GoldenReconstructionEvaluation(
        benchmark_version=benchmark.version,
        dimensions=DimensionMetric(
            expected_count=len(benchmark.rooms),
            resolved_count=resolved,
            ordered_match_count=ordered,
            rotated_match_count=rotated,
            mismatch_count=mismatch,
            median_absolute_error_mm=float(median(dimension_errors)) if dimension_errors else None,
        ),
        placement=PlacementMetric(
            matched_count=len(matched_placements),
            translation_x_mm=translation_x,
            translation_y_mm=translation_y,
            median_centroid_error_mm=float(median(centroid_errors)) if centroid_errors else None,
            maximum_centroid_error_mm=max(centroid_errors) if centroid_errors else None,
            median_edge_error_mm=float(median(edge_errors)) if edge_errors else None,
        ),
        relative_ordering=OrderingMetric(
            comparison_count=comparison_count, correct_count=ordering_correct
        ),
        adjacency=_recall(expected_adjacencies, detected_adjacencies),
        walls=WallMetric(
            total_count=len(proposal.walls),
            shared_count=sum(
                wall.classification == WallClassification.SHARED for wall in proposal.walls
            ),
            expected_shared_pair_recall=_recall(expected_shared_pairs, detected_shared_pairs),
            duplicate_count=diagnostic_codes["DUPLICATE_WALL"],
            near_parallel_count=diagnostic_codes["NEAR_PARALLEL_WALL"],
            zero_length_count=diagnostic_codes["ZERO_LENGTH_WALL"],
        ),
        openings=OpeningMetric(
            expected_code_match=expected_opening is not None,
            expected_kind_match=expected_opening is not None
            and expected_opening.kind == benchmark.expected_opening.kind,
            expected_connected_pair_match=connected_pair == expected_pair,
            expected_parent_wall_match=expected_opening is not None
            and expected_opening.selected_parent_wall_id is not None,
            unresolved_required_count=sum(
                opening.required_for_promotion
                and (opening.selected_parent_wall_id is None or opening.width_mm.value is None)
                for opening in proposal.openings
            ),
        ),
        topology=TopologyMetric(
            reachable_expected_room_count=len(visited),
            expected_room_count=len(benchmark.rooms),
            unresolved_room_count=sum(room.status.value == "UNRESOLVED" for room in proposal.rooms),
            blocking_diagnostic_count=sum(
                item.severity == DiagnosticSeverity.BLOCKING for item in proposal.diagnostics
            ),
        ),
        notes=[
            "All placement metrics apply deterministic median translation alignment; "
            "no proposal coordinates are changed.",
            "The Golden benchmark is loaded only by this evaluator after proposal generation.",
        ],
    )
