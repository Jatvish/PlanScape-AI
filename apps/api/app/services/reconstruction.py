from __future__ import annotations

import hashlib
import json
import math
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from statistics import median

from app.domain.evidence import (
    ArchitecturalEvidence,
    DimensionEvidence,
    OpeningKind,
    RelationshipKind,
    RoomEvidence,
    UnitCandidate,
)
from app.domain.labels import normalize_label
from app.domain.reconstruction import (
    AdjacencyGeometryStatus,
    AdjacencyProposal,
    CandidateBuilding,
    CandidateDiagnostic,
    CandidateFloorPlan,
    CandidateManifest,
    CandidateOpening,
    CandidatePlanSource,
    CandidateRoom,
    CandidateStatus,
    CandidateWall,
    CirculationCandidate,
    ConstraintKind,
    ConstraintStatus,
    ConstraintStrength,
    CoordinateSystemProposal,
    DerivationKind,
    DiagnosticSeverity,
    HumanOverrideStatus,
    NormalizedImageRegion,
    NumericAlternative,
    NumericProposalField,
    OpeningCandidate,
    ParentWallCandidate,
    PointMm,
    PromotionResult,
    ProposalDiagnostic,
    ProposalMetadata,
    ProposalStatus,
    ProvenanceRecord,
    ReconstructionProposal,
    ReconstructionReview,
    ReviewDecision,
    ReviewDecisionKind,
    ReviewedExteriorEdgeAddition,
    ReviewedOpeningAddition,
    ReviewedProposalPreview,
    ReviewedRoomAddition,
    ReviewedWallAddition,
    ReviewResult,
    ReviewStatus,
    RoomCandidate,
    RoomDimensionProposal,
    RoomPlacementAlternative,
    RoomPlacementProposal,
    SpatialConstraint,
    TextProposalField,
    UnitReconciliation,
    WallCandidate,
    WallClassification,
)
from app.domain.reviewed_wall_spans import diagonal_wall_spans
from app.domain.room_polygons import polygons_overlap

ALGORITHM_VERSION = "phase-4b-deterministic-1"
DEFAULT_WALL_THICKNESS_MM = 150.0
DEFAULT_WALL_HEIGHT_MM = 3000.0
SHARED_WALL_TOLERANCE_MM = 250.0
MINIMUM_WALL_LENGTH_MM = 50.0
GENERIC_IDENTITY_TOKENS = {
    "balcony",
    "dress",
    "lobby",
    "passage",
    "toilet",
    "utility",
}


def _provenance(
    derivation: DerivationKind,
    confidence: float,
    summary: str,
    source_ids: list[str] | None = None,
    *,
    assumptions: list[str] | None = None,
    warnings: list[str] | None = None,
) -> ProvenanceRecord:
    return ProvenanceRecord(
        source_evidence_ids=source_ids or [],
        derivation_kind=derivation,
        confidence=max(0.0, min(1.0, confidence)),
        reasoning_summary=summary,
        assumption_ids=assumptions or [],
        human_override_status=HumanOverrideStatus.NONE,
        warnings=warnings or [],
    )


def _numeric(
    value: float | None,
    provenance: ProvenanceRecord,
    alternatives: list[NumericAlternative] | None = None,
) -> NumericProposalField:
    return NumericProposalField(
        value=None if value is None else round(value, 6),
        resolved=value is not None,
        alternatives=alternatives or [],
        provenance=provenance,
    )


def _unresolved_numeric(summary: str, source_ids: list[str]) -> NumericProposalField:
    return _numeric(
        None,
        _provenance(DerivationKind.UNRESOLVED, 0.0, summary, source_ids),
    )


def _stable_proposal_id(evidence: ArchitecturalEvidence) -> str:
    payload = evidence.model_dump(mode="json", by_alias=True)
    metadata = payload.get("extractionMetadata")
    if isinstance(metadata, dict):
        metadata.pop("extractionTimestamp", None)
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    return f"proposal-{hashlib.sha256(encoded).hexdigest()[:16]}"


def _unit_factor(unit: UnitCandidate) -> float | None:
    return {
        UnitCandidate.MM: 1.0,
        UnitCandidate.CM: 10.0,
        UnitCandidate.M: 1000.0,
        UnitCandidate.FT_IN: 304.8,
    }.get(unit)


def reconcile_units(evidence: ArchitecturalEvidence) -> UnitReconciliation:
    selected = evidence.units.detected_unit
    factor = _unit_factor(selected)
    warnings = list(evidence.units.uncertainty_reasons)
    if selected == UnitCandidate.UNKNOWN:
        warnings.append("No canonical metric unit can be selected from this evidence.")
    canonical_unit = "mm" if factor is not None else None
    rejected = [
        candidate for candidate in evidence.units.alternative_candidates if candidate != selected
    ]
    return UnitReconciliation(
        selected_source_unit=selected,
        canonical_unit=canonical_unit,
        conversion_factor_to_mm=factor,
        supporting_candidates=[selected],
        rejected_candidates=rejected,
        confidence=evidence.units.confidence if factor is not None else 0.0,
        warnings=warnings,
        provenance=_provenance(
            DerivationKind.DIRECT_EVIDENCE if factor is not None else DerivationKind.UNRESOLVED,
            evidence.units.confidence if factor is not None else 0.0,
            "Selected the reported primary unit and its exact supported conversion to millimetres.",
            [],
            warnings=warnings,
        ),
    )


def _room_candidate_id(room: RoomEvidence) -> str:
    token = re.sub(r"[^a-z0-9]+", "-", room.id.casefold()).strip("-") or "room"
    return f"room-p{room.page_index}-{token}"


def _dimension_proposal(
    room: RoomEvidence,
    unit_factor: float | None,
    associated_dimensions: list[DimensionEvidence],
) -> RoomDimensionProposal:
    printed = room.printed_dimensions
    source_ids = [room.id]
    if printed is None or printed.width is None or printed.depth is None or unit_factor is None:
        missing = _unresolved_numeric(
            "No complete metric dimension pair was available for this room.", source_ids
        )
        return RoomDimensionProposal(
            side_a_mm=missing,
            side_b_mm=missing.model_copy(deep=True),
            selected_width_mm=missing.model_copy(deep=True),
            selected_depth_mm=missing.model_copy(deep=True),
            orientation_resolved=False,
            raw_evidence=[] if printed is None else [printed.raw],
        )

    # Each printed pair carries its own unit. A plan-wide unit cannot turn an
    # unknown or differently labelled room pair into millimetres.
    pair_factor = _unit_factor(printed.units)
    if pair_factor is None:
        missing = _unresolved_numeric(
            "The printed dimension pair has unknown units; confirm them before placement.",
            source_ids,
        )
        return RoomDimensionProposal(
            side_a_mm=missing,
            side_b_mm=missing.model_copy(deep=True),
            selected_width_mm=missing.model_copy(deep=True),
            selected_depth_mm=missing.model_copy(deep=True),
            orientation_resolved=False,
            raw_evidence=[printed.raw],
        )
    side_a = printed.width * pair_factor
    side_b = printed.depth * pair_factor
    direct = _provenance(
        DerivationKind.DIRECT_EVIDENCE,
        printed.parse_confidence,
        "Converted the visible printed dimension pair to canonical millimetres.",
        source_ids,
    )
    orientation_resolved = room.approximate_region is not None
    conflicting = [
        dimension
        for dimension in associated_dimensions
        if dimension.parsed_value is not None
        and _unit_factor(dimension.units) is not None
        and all(
            abs(dimension.parsed_value * (_unit_factor(dimension.units) or 0) - side) > 1
            for side in (side_a, side_b)
        )
    ]
    if conflicting:
        conflict_alternatives = [
            NumericAlternative(
                value=dimension.parsed_value * (_unit_factor(dimension.units) or 0),
                label=f"conflicting dimension {dimension.raw_text}",
                confidence=dimension.parse_confidence,
            )
            for dimension in conflicting
            if dimension.parsed_value is not None
        ]
        conflict_provenance = _provenance(
            DerivationKind.UNRESOLVED,
            0.0,
            "Conflicting associated dimension evidence prevents axis selection.",
            source_ids + [dimension.id for dimension in conflicting],
            warnings=["A human must select or reject the conflicting measurement."],
        )
        return RoomDimensionProposal(
            side_a_mm=_numeric(side_a, direct),
            side_b_mm=_numeric(side_b, direct),
            selected_width_mm=_numeric(None, conflict_provenance, conflict_alternatives),
            selected_depth_mm=_numeric(None, conflict_provenance, conflict_alternatives),
            orientation_resolved=False,
            raw_evidence=[printed.raw] + [dimension.raw_text for dimension in conflicting],
        )
    selected_width: float | None = side_a
    selected_depth: float | None = side_b
    alternatives: list[NumericAlternative] = []
    orientation_provenance = direct
    if room.approximate_region is not None:
        region_ratio = room.approximate_region.width / room.approximate_region.height
        ordered_error = abs(math.log(max(side_a / side_b, 1e-9) / region_ratio))
        rotated_error = abs(math.log(max(side_b / side_a, 1e-9) / region_ratio))
        if rotated_error + 1e-9 < ordered_error:
            selected_width, selected_depth = side_b, side_a
        alternatives = [
            NumericAlternative(
                value=selected_depth,
                label="90-degree orientation",
                confidence=max(0.0, printed.parse_confidence - 0.2),
            )
        ]
        orientation_provenance = _provenance(
            DerivationKind.DERIVED_FROM_DIMENSION,
            min(room.confidence, printed.parse_confidence) * 0.9,
            "Selected dimension orientation by the closest normalized region aspect ratio.",
            source_ids,
            warnings=["Image-region bounds are approximate, so orientation remains reviewable."],
        )
    else:
        orientation_provenance = _provenance(
            DerivationKind.UNRESOLVED,
            0.0,
            "The pair is known but its plan-axis orientation is unresolved without a region.",
            source_ids,
        )
        selected_width = None
        selected_depth = None
        alternatives = [
            NumericAlternative(value=side_a, label="side A on plan X", confidence=0.5),
            NumericAlternative(value=side_b, label="side B on plan X", confidence=0.5),
        ]
    return RoomDimensionProposal(
        side_a_mm=_numeric(side_a, direct),
        side_b_mm=_numeric(side_b, direct),
        selected_width_mm=_numeric(selected_width, orientation_provenance, alternatives),
        selected_depth_mm=_numeric(selected_depth, orientation_provenance),
        orientation_resolved=orientation_resolved,
        raw_evidence=[printed.raw],
    )


def _identity_warning(room: RoomEvidence, token_counts: Counter[str]) -> list[str]:
    token = normalize_label(room.normalized_label or room.raw_label)
    generic = token in GENERIC_IDENTITY_TOKENS or any(
        token.startswith(f"{item}_") for item in GENERIC_IDENTITY_TOKENS
    )
    if generic and token_counts[token] > 1:
        return [
            "Repeated generic label retained as a distinct candidate; "
            "no automatic merge was applied."
        ]
    return []


def reconcile_room_identities(
    evidence: ArchitecturalEvidence,
    unit_factor: float | None,
) -> tuple[list[RoomCandidate], dict[str, str]]:
    tokens = [normalize_label(room.normalized_label or room.raw_label) for room in evidence.rooms]
    token_counts = Counter(tokens)
    evidence_to_candidate: dict[str, str] = {}
    candidates: list[RoomCandidate] = []
    for room, token in zip(evidence.rooms, tokens, strict=True):
        candidate_id = _room_candidate_id(room)
        evidence_to_candidate[room.id] = candidate_id
        warnings = _identity_warning(room, token_counts)
        associated_dimensions = [
            dimension
            for dimension in evidence.dimensions
            if room.id in dimension.associated_room_ids
        ]
        dimensions = _dimension_proposal(room, unit_factor, associated_dimensions)
        possible_duplicates = [
            _room_candidate_id(other)
            for other in evidence.rooms
            if other.id in room.possible_duplicate_of
        ]
        region = (
            NormalizedImageRegion.model_validate(room.approximate_region.model_dump(by_alias=True))
            if room.approximate_region is not None
            else None
        )
        unresolved = _unresolved_numeric(
            "Global plan placement has not yet been derived.", [room.id]
        )
        candidates.append(
            RoomCandidate(
                id=candidate_id,
                source_evidence_ids=[room.id],
                raw_labels=[room.raw_label],
                normalized_label=TextProposalField(
                    value=token,
                    resolved=True,
                    alternatives=[],
                    provenance=_provenance(
                        DerivationKind.NORMALIZED_TEXT,
                        room.confidence,
                        "Applied the documented conservative room-label normalization rules.",
                        [room.id],
                        warnings=warnings,
                    ),
                ),
                alternative_identity_candidates=possible_duplicates,
                identity_warnings=warnings,
                possible_duplicate_of=possible_duplicates,
                image_region=region,
                dimensions=dimensions,
                placement=RoomPlacementProposal(
                    x_mm=unresolved,
                    y_mm=unresolved.model_copy(deep=True),
                    rotation_degrees=unresolved.model_copy(deep=True),
                    alternatives=[],
                ),
                confidence=room.confidence,
                status=CandidateStatus.UNRESOLVED,
                required_for_promotion=False,
            )
        )
    return candidates, evidence_to_candidate


def _anchor_score(room: RoomCandidate, adjacency_degree: int) -> float:
    if (
        room.image_region is None
        or room.dimensions.selected_width_mm.value is None
        or room.dimensions.selected_depth_mm.value is None
    ):
        return -1.0
    area_score = min(
        1.0,
        room.dimensions.selected_width_mm.value
        * room.dimensions.selected_depth_mm.value
        / 50_000_000,
    )
    cx = room.image_region.x + room.image_region.width / 2
    cy = room.image_region.y + room.image_region.height / 2
    centrality = max(0.0, 1.0 - math.hypot(cx - 0.5, cy - 0.5))
    return room.confidence + area_score * 0.2 + adjacency_degree * 0.02 + centrality * 0.1


def place_rooms(
    rooms: list[RoomCandidate],
    evidence: ArchitecturalEvidence,
    evidence_to_candidate: dict[str, str],
) -> tuple[list[RoomCandidate], CoordinateSystemProposal]:
    scale_x_values: list[float] = []
    scale_y_values: list[float] = []
    for room in rooms:
        width = room.dimensions.selected_width_mm.value
        depth = room.dimensions.selected_depth_mm.value
        if room.image_region is not None and width is not None and depth is not None:
            scale_x_values.append(width / room.image_region.width)
            scale_y_values.append(depth / room.image_region.height)
    if not scale_x_values or not scale_y_values:
        missing = _unresolved_numeric(
            "No room combined metric dimensions with normalized image-space bounds.", []
        )
        return rooms, CoordinateSystemProposal(
            plan_unit=None,
            origin_anchor_room_id=None,
            origin_description="Unresolved: no reconstructable anchor room.",
            page_index=0,
            provisional_scale_x_mm_per_normalized_unit=missing,
            provisional_scale_y_mm_per_normalized_unit=missing.model_copy(deep=True),
            warnings=["Metric plan placement is unavailable."],
            provenance=_provenance(
                DerivationKind.UNRESOLVED,
                0.0,
                "The coordinate system remains partial because scale constraints are absent.",
            ),
        )

    scale_x = float(median(scale_x_values))
    scale_y = float(median(scale_y_values))
    degree: Counter[str] = Counter()
    for adjacency in evidence.adjacency_candidates:
        degree[evidence_to_candidate.get(adjacency.source_room_evidence_id, "")] += 1
        degree[evidence_to_candidate.get(adjacency.target_room_evidence_id, "")] += 1
    reconstructable = [room for room in rooms if _anchor_score(room, degree[room.id]) >= 0]
    anchor = max(reconstructable, key=lambda room: (_anchor_score(room, degree[room.id]), room.id))
    assert anchor.image_region is not None

    placed: list[RoomCandidate] = []
    by_id = {room.id: room for room in rooms}
    for room in rooms:
        if (
            room.image_region is not None
            and room.dimensions.selected_width_mm.value is not None
            and room.dimensions.selected_depth_mm.value is not None
        ):
            x = round((room.image_region.x - anchor.image_region.x) * scale_x)
            y = round((room.image_region.y - anchor.image_region.y) * scale_y)
            source_ids = room.source_evidence_ids
            placement_provenance = _provenance(
                DerivationKind.DERIVED_FROM_ALIGNMENT,
                min(room.confidence, 0.8),
                "Placed relative to the selected anchor using median room-dimension "
                "scale constraints.",
                source_ids,
                warnings=["Normalized image bounds are approximate and require review."],
            )
            placed.append(
                room.model_copy(
                    update={
                        "placement": RoomPlacementProposal(
                            x_mm=_numeric(x, placement_provenance),
                            y_mm=_numeric(y, placement_provenance),
                            rotation_degrees=_numeric(0, placement_provenance),
                            alternatives=[],
                        ),
                        "status": CandidateStatus.RESOLVED,
                        "required_for_promotion": True,
                    },
                    deep=True,
                )
            )
            continue

        alternatives: list[RoomPlacementAlternative] = []
        adjacent_placed: list[RoomCandidate] = []
        evidence_id = room.source_evidence_ids[0]
        for adjacency in evidence.adjacency_candidates:
            other_id: str | None = None
            if adjacency.source_room_evidence_id == evidence_id:
                other_id = evidence_to_candidate.get(adjacency.target_room_evidence_id)
            elif adjacency.target_room_evidence_id == evidence_id:
                other_id = evidence_to_candidate.get(adjacency.source_room_evidence_id)
            if other_id and other_id in by_id:
                other = by_id[other_id]
                if other.image_region is not None:
                    adjacent_placed.append(other)
        if adjacent_placed:
            neighbour = sorted(adjacent_placed, key=lambda item: item.id)[0]
            neighbour_width = neighbour.dimensions.selected_width_mm.value or 0
            neighbour_depth = neighbour.dimensions.selected_depth_mm.value or 0
            width = room.dimensions.side_a_mm.value or 0
            depth = room.dimensions.side_b_mm.value or 0
            positions = [
                (neighbour_width + 150, 0, "right"),
                (0, neighbour_depth + 150, "below"),
                (-width - 150, 0, "left"),
                (0, -depth - 150, "above"),
            ]
            for index, (alternative_x, alternative_y, label) in enumerate(positions, start=1):
                alternatives.append(
                    RoomPlacementAlternative(
                        id=f"{room.id}-placement-{index}",
                        x_mm=alternative_x,
                        y_mm=alternative_y,
                        rotation_degrees=0,
                        confidence=0.35,
                        derivation_summary=f"Ambiguous {label}-of-neighbour adjacency alternative.",
                    )
                )
        placement = room.placement.model_copy(update={"alternatives": alternatives}, deep=True)
        placed.append(room.model_copy(update={"placement": placement}, deep=True))

    scale_provenance = _provenance(
        DerivationKind.DERIVED_FROM_DIMENSION,
        0.75,
        "Used medians of room metric dimensions divided by approximate normalized "
        "bounds; not a claimed global drawing scale.",
        [item for room in reconstructable for item in room.source_evidence_ids],
        warnings=["The two provisional axis scales are independent and reviewable."],
    )
    coordinate_system = CoordinateSystemProposal(
        plan_unit="mm",
        origin_anchor_room_id=anchor.id,
        origin_description=(
            f"Top-left of {anchor.normalized_label.value or anchor.id}; selected by confidence, "
            "region availability, area, adjacency degree, and image centrality."
        ),
        page_index=0,
        provisional_scale_x_mm_per_normalized_unit=_numeric(scale_x, scale_provenance),
        provisional_scale_y_mm_per_normalized_unit=_numeric(scale_y, scale_provenance),
        warnings=[
            "The origin is proposal-local and intentionally independent from the "
            "frozen Golden origin."
        ],
        provenance=scale_provenance,
    )
    return placed, coordinate_system


class _ReviewedPolygonRoom(RoomCandidate):
    """Ephemeral review geometry; never added to extracted evidence or proposals."""

    reviewed_polygon_mm: list[tuple[float, float]]


def _rect(room: RoomCandidate) -> tuple[float, float, float, float] | None:
    x = room.placement.x_mm.value
    y = room.placement.y_mm.value
    width = room.dimensions.selected_width_mm.value
    depth = room.dimensions.selected_depth_mm.value
    if None in (x, y, width, depth):
        return None
    assert x is not None and y is not None and width is not None and depth is not None
    return x, y, x + width, y + depth


def _room_polygon(room: RoomCandidate) -> list[tuple[float, float]]:
    if isinstance(room, _ReviewedPolygonRoom):
        return room.reviewed_polygon_mm
    rect = _rect(room)
    if rect is None:
        return []
    x1, y1, x2, y2 = rect
    return [(x1, y1), (x2, y1), (x2, y2), (x1, y2)]


def _rooms_adjacent(left: RoomCandidate, right: RoomCandidate) -> bool:
    if not isinstance(left, _ReviewedPolygonRoom) and not isinstance(right, _ReviewedPolygonRoom):
        a, b = _rect(left), _rect(right)
        return a is not None and b is not None and _rectangles_adjacent(a, b)
    return any(
        a.orientation == b.orientation and abs(a.constant - b.constant) <= 1e-6
        and min(a.end, b.end) - max(a.start, b.start) >= MINIMUM_WALL_LENGTH_MM
        for a in _room_edges(left) for b in _room_edges(right)
    )


def _rectangles_overlap(
    a: tuple[float, float, float, float], b: tuple[float, float, float, float]
) -> tuple[float, float]:
    return max(0.0, min(a[2], b[2]) - max(a[0], b[0])), max(0.0, min(a[3], b[3]) - max(a[1], b[1]))


def _rectangles_adjacent(
    a: tuple[float, float, float, float], b: tuple[float, float, float, float]
) -> bool:
    x_overlap, y_overlap = _rectangles_overlap(a, b)
    horizontal_gap = min(abs(a[2] - b[0]), abs(b[2] - a[0]))
    vertical_gap = min(abs(a[3] - b[1]), abs(b[3] - a[1]))
    return (y_overlap >= MINIMUM_WALL_LENGTH_MM and horizontal_gap <= SHARED_WALL_TOLERANCE_MM) or (
        x_overlap >= MINIMUM_WALL_LENGTH_MM and vertical_gap <= SHARED_WALL_TOLERANCE_MM
    )


def create_constraints(
    rooms: list[RoomCandidate],
    evidence: ArchitecturalEvidence,
    evidence_to_candidate: dict[str, str],
) -> list[SpatialConstraint]:
    constraints: list[SpatialConstraint] = []
    by_id = {room.id: room for room in rooms}
    for room in rooms:
        resolved = _rect(room) is not None
        constraints.append(
            SpatialConstraint(
                id=f"constraint-dimension-{room.id}",
                kind=ConstraintKind.ROOM_DIMENSION,
                entity_ids=[room.id],
                strength=ConstraintStrength.HARD,
                confidence=room.confidence,
                status=ConstraintStatus.SATISFIED if resolved else ConstraintStatus.UNRESOLVED,
                provenance=_provenance(
                    DerivationKind.DIRECT_EVIDENCE if resolved else DerivationKind.UNRESOLVED,
                    room.confidence if resolved else 0.0,
                    "Room dimension constraint reflects the reconciled visible dimension pair.",
                    room.source_evidence_ids,
                ),
            )
        )
    for adjacency in evidence.adjacency_candidates:
        source = evidence_to_candidate[adjacency.source_room_evidence_id]
        target = evidence_to_candidate[adjacency.target_room_evidence_id]
        source_rect = _rect(by_id[source])
        target_rect = _rect(by_id[target])
        status = ConstraintStatus.UNRESOLVED
        violation = None
        if source_rect and target_rect:
            status = (
                ConstraintStatus.SATISFIED
                if _rectangles_adjacent(source_rect, target_rect)
                else ConstraintStatus.VIOLATED
            )
            if status == ConstraintStatus.VIOLATED:
                violation = round(
                    math.hypot(
                        max(source_rect[0], target_rect[0]) - min(source_rect[2], target_rect[2]),
                        max(source_rect[1], target_rect[1]) - min(source_rect[3], target_rect[3]),
                    )
                )
        kind = (
            ConstraintKind.CONNECTED_BY_OPENING
            if adjacency.supporting_opening_evidence_id
            else ConstraintKind.ADJACENT
        )
        constraints.append(
            SpatialConstraint(
                id=f"constraint-adjacency-{adjacency.id}",
                kind=kind,
                entity_ids=[source, target],
                strength=ConstraintStrength.HARD
                if adjacency.confidence >= 0.9
                else ConstraintStrength.SOFT,
                confidence=adjacency.confidence,
                status=status,
                violation_mm=violation,
                provenance=_provenance(
                    DerivationKind.DERIVED_FROM_OPENING
                    if adjacency.supporting_opening_evidence_id
                    else DerivationKind.DERIVED_FROM_ADJACENCY,
                    adjacency.confidence,
                    "Converted the extracted relationship into an explicit inspectable constraint.",
                    [adjacency.id]
                    + (
                        [adjacency.supporting_opening_evidence_id]
                        if adjacency.supporting_opening_evidence_id
                        else []
                    ),
                ),
            )
        )
    placed = [room for room in rooms if _rect(room) is not None]
    for left_index, left in enumerate(placed):
        left_rect = _rect(left)
        assert left_rect is not None
        for right in placed[left_index + 1 :]:
            right_rect = _rect(right)
            assert right_rect is not None
            overlap_x, overlap_y = _rectangles_overlap(left_rect, right_rect)
            violated = overlap_x > 0 and overlap_y > 0
            constraints.append(
                SpatialConstraint(
                    id=f"constraint-no-overlap-{left.id}-{right.id}",
                    kind=ConstraintKind.NO_OVERLAP,
                    entity_ids=[left.id, right.id],
                    strength=ConstraintStrength.HARD,
                    confidence=min(left.confidence, right.confidence),
                    status=ConstraintStatus.VIOLATED if violated else ConstraintStatus.SATISFIED,
                    violation_mm=round(min(overlap_x, overlap_y)) if violated else None,
                    provenance=_provenance(
                        DerivationKind.DERIVED_FROM_ALIGNMENT,
                        min(left.confidence, right.confidence),
                        "Checked that proposed rectangular room footprints do not overlap.",
                        left.source_evidence_ids + right.source_evidence_ids,
                    ),
                )
            )
            left_region = left.image_region
            right_region = right.image_region
            if left_region and right_region:
                kind = (
                    ConstraintKind.LEFT_OF
                    if left_region.x < right_region.x
                    else ConstraintKind.RIGHT_OF
                )
                constraints.append(
                    SpatialConstraint(
                        id=f"constraint-order-{left.id}-{right.id}",
                        kind=kind,
                        entity_ids=[left.id, right.id],
                        strength=ConstraintStrength.SOFT,
                        confidence=0.65,
                        status=ConstraintStatus.SATISFIED,
                        provenance=_provenance(
                            DerivationKind.DERIVED_FROM_ALIGNMENT,
                            0.65,
                            "Preserved the relative horizontal ordering visible in "
                            "normalized image space.",
                            left.source_evidence_ids + right.source_evidence_ids,
                        ),
                    )
                )
    return constraints


@dataclass(frozen=True)
class _Edge:
    id: str
    room_id: str
    orientation: str
    constant: float
    start: float
    end: float
    reviewed_polygon: bool = False


def _room_edges(room: RoomCandidate) -> list[_Edge]:
    if isinstance(room, _ReviewedPolygonRoom):
        points = room.reviewed_polygon_mm
        return [
            _Edge(f"{room.id}-edge-{index}", room.id,
                  "H" if a[1] == b[1] else "V",
                  a[1] if a[1] == b[1] else a[0],
                  min(a[0], b[0]) if a[1] == b[1] else min(a[1], b[1]),
                  max(a[0], b[0]) if a[1] == b[1] else max(a[1], b[1]), True)
            for index, (a, b) in enumerate(zip(points, points[1:] + points[:1], strict=True))
            if a[0] == b[0] or a[1] == b[1]
        ]
    rect = _rect(room)
    if rect is None:
        return []
    x1, y1, x2, y2 = rect
    return [
        _Edge(f"{room.id}-top", room.id, "H", y1, x1, x2),
        _Edge(f"{room.id}-bottom", room.id, "H", y2, x1, x2),
        _Edge(f"{room.id}-left", room.id, "V", x1, y1, y2),
        _Edge(f"{room.id}-right", room.id, "V", x2, y1, y2),
    ]


def _subtract_intervals(
    start: float, end: float, consumed: list[tuple[float, float]]
) -> list[tuple[float, float]]:
    merged: list[tuple[float, float]] = []
    for item_start, item_end in sorted(consumed):
        if not merged or item_start > merged[-1][1]:
            merged.append((item_start, item_end))
        else:
            merged[-1] = (merged[-1][0], max(merged[-1][1], item_end))
    result: list[tuple[float, float]] = []
    cursor = start
    for item_start, item_end in merged:
        if item_start > cursor:
            result.append((cursor, min(item_start, end)))
        cursor = max(cursor, item_end)
    if cursor < end:
        result.append((cursor, end))
    return [part for part in result if part[1] - part[0] >= MINIMUM_WALL_LENGTH_MM]


def generate_wall_candidates(rooms: list[RoomCandidate]) -> list[WallCandidate]:
    edges = [edge for room in rooms if room.required_for_promotion for edge in _room_edges(room)]
    consumed: defaultdict[str, list[tuple[float, float]]] = defaultdict(list)
    segments: list[tuple[str, float, float, float, list[str], WallClassification]] = []
    for index, edge in enumerate(edges):
        for other in edges[index + 1 :]:
            if edge.room_id == other.room_id or edge.orientation != other.orientation:
                continue
            tolerance = (
                1e-6 if edge.reviewed_polygon or other.reviewed_polygon
                else SHARED_WALL_TOLERANCE_MM
            )
            if abs(edge.constant - other.constant) > tolerance:
                continue
            overlap_start = max(edge.start, other.start)
            overlap_end = min(edge.end, other.end)
            if overlap_end - overlap_start < MINIMUM_WALL_LENGTH_MM:
                continue
            consumed[edge.id].append((overlap_start, overlap_end))
            consumed[other.id].append((overlap_start, overlap_end))
            segments.append(
                (
                    edge.orientation,
                    (edge.constant + other.constant) / 2,
                    overlap_start,
                    overlap_end,
                    sorted([edge.room_id, other.room_id]),
                    WallClassification.SHARED,
                )
            )
    for edge in edges:
        for start, end in _subtract_intervals(edge.start, edge.end, consumed[edge.id]):
            segments.append(
                (
                    edge.orientation,
                    edge.constant,
                    start,
                    end,
                    [edge.room_id],
                    WallClassification.EXTERIOR,
                )
            )

    unique: dict[
        tuple[object, ...], tuple[str, float, float, float, list[str], WallClassification]
    ] = {}
    for segment in segments:
        orientation, constant, start, end, room_ids, classification = segment
        key = (
            orientation,
            round(constant, 3),
            round(start, 3),
            round(end, 3),
            tuple(room_ids),
            classification,
        )
        unique[key] = segment
    ordered = sorted(
        unique.values(),
        key=lambda value: (
            value[0],
            round(value[1], 3),
            round(value[2], 3),
            round(value[3], 3),
            value[4],
        ),
    )
    result: list[WallCandidate] = []
    for index, (orientation, constant, start, end, room_ids, classification) in enumerate(
        ordered, start=1
    ):
        point_start = (
            PointMm(x=start, y=constant) if orientation == "H" else PointMm(x=constant, y=start)
        )
        point_end = PointMm(x=end, y=constant) if orientation == "H" else PointMm(x=constant, y=end)
        assumptions = ["wall-default-thickness-mm", "wall-default-height-mm"]
        provenance = _provenance(
            DerivationKind.DERIVED_FROM_ALIGNMENT,
            0.72 if classification == WallClassification.SHARED else 0.65,
            "Canonicalized room boundaries; shared physical spans are emitted once.",
            [
                source
                for room_id in room_ids
                for source in next(room.source_evidence_ids for room in rooms if room.id == room_id)
            ],
            assumptions=assumptions,
            warnings=[
                "Wall thickness and height are explicit estimates, not source-exact dimensions."
            ],
        )
        estimate_provenance = _provenance(
            DerivationKind.ESTIMATED,
            0.35,
            "Applied the documented Phase 4B structural default for preview and guarded promotion.",
            assumptions=assumptions,
            warnings=["Requires explicit reviewer acceptance before promotion."],
        )
        result.append(
            WallCandidate(
                id=f"wall-{index:03d}",
                start=point_start,
                end=point_end,
                thickness_mm=_numeric(DEFAULT_WALL_THICKNESS_MM, estimate_provenance),
                height_mm=_numeric(DEFAULT_WALL_HEIGHT_MM, estimate_provenance),
                classification=classification,
                source_room_candidate_ids=room_ids,
                confidence=provenance.confidence,
                status=CandidateStatus.RESOLVED,
                provenance=provenance,
                warnings=list(provenance.warnings),
            )
        )
    for a, b, room_ids in diagonal_wall_spans([
        (room.id, room.reviewed_polygon_mm) for room in rooms
        if room.required_for_promotion and isinstance(room, _ReviewedPolygonRoom)
    ]):
        assumptions = ["wall-default-thickness-mm", "wall-default-height-mm"]
        provenance = _provenance(
            DerivationKind.HUMAN_OVERRIDDEN, 1.0,
            "Wall follows the user's traced polygon; curves use reviewed straight chords.",
            [source for room in rooms if room.id in room_ids
             for source in room.source_evidence_ids], assumptions=assumptions,
        )
        estimate = _provenance(
            DerivationKind.ESTIMATED, .35,
            "Wall thickness/height defaults require explicit reviewer acceptance.",
            assumptions=assumptions,
        )
        result.append(WallCandidate(
            id=f"wall-{len(result)+1:03d}",
            start=PointMm(x=a[0], y=a[1]), end=PointMm(x=b[0], y=b[1]),
            thickness_mm=_numeric(DEFAULT_WALL_THICKNESS_MM, estimate),
            height_mm=_numeric(DEFAULT_WALL_HEIGHT_MM, estimate),
            classification=(WallClassification.SHARED if len(room_ids)>1
                            else WallClassification.EXTERIOR),
            source_room_candidate_ids=room_ids, confidence=1.0,
            status=CandidateStatus.RESOLVED, provenance=provenance,
            warnings=["Traced boundary; wall thickness/height remain estimates."],
        ))
    return result


def diagnose_walls(walls: list[WallCandidate]) -> list[ProposalDiagnostic]:
    diagnostics: list[ProposalDiagnostic] = []
    seen: dict[tuple[tuple[float, float], tuple[float, float]], str] = {}
    for wall in walls:
        start = (wall.start.x, wall.start.y)
        end = (wall.end.x, wall.end.y)
        length = math.dist(start, end)
        if length == 0:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="ZERO_LENGTH_WALL",
                    message="Wall endpoints are identical.",
                    entity_id=wall.id,
                )
            )
        elif length < MINIMUM_WALL_LENGTH_MM:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.ERROR,
                    code="TINY_WALL_FRAGMENT",
                    message=f"Wall is only {length:.1f} mm long.",
                    entity_id=wall.id,
                )
            )
        key = (start, end) if start <= end else (end, start)
        if key in seen:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="DUPLICATE_WALL",
                    message=f"Duplicates {seen[key]}.",
                    entity_id=wall.id,
                )
            )
        seen[key] = wall.id
    for index, wall in enumerate(walls):
        wall_horizontal = wall.start.y == wall.end.y
        wall_vertical = wall.start.x == wall.end.x
        if not (wall_horizontal or wall_vertical):
            continue
        wall_constant = wall.start.y if wall_horizontal else wall.start.x
        wall_interval = sorted(
            (wall.start.x, wall.end.x) if wall_horizontal else (wall.start.y, wall.end.y)
        )
        for other in walls[index + 1 :]:
            other_horizontal = other.start.y == other.end.y
            other_vertical = other.start.x == other.end.x
            if (wall_horizontal, wall_vertical) != (other_horizontal, other_vertical):
                continue
            other_constant = other.start.y if other_horizontal else other.start.x
            other_interval = sorted(
                (other.start.x, other.end.x) if other_horizontal else (other.start.y, other.end.y)
            )
            overlap = min(wall_interval[1], other_interval[1]) - max(
                wall_interval[0], other_interval[0]
            )
            constant_gap = abs(wall_constant - other_constant)
            if constant_gap == 0 and overlap > 0:
                diagnostics.append(
                    ProposalDiagnostic(
                        severity=DiagnosticSeverity.ERROR,
                        code="COLLINEAR_WALL_OVERLAP",
                        message=f"Wall span overlaps {other.id} by {overlap:.1f} mm.",
                        entity_id=wall.id,
                    )
                )
            elif 0 < constant_gap <= SHARED_WALL_TOLERANCE_MM and overlap > 0:
                diagnostics.append(
                    ProposalDiagnostic(
                        severity=DiagnosticSeverity.WARNING,
                        code="NEAR_PARALLEL_WALL",
                        message=(
                            f"Wall runs {constant_gap:.1f} mm parallel to {other.id} "
                            "over an overlapping span."
                        ),
                        entity_id=wall.id,
                    )
                )
            elif constant_gap == 0:
                gap = max(wall_interval[0], other_interval[0]) - min(
                    wall_interval[1], other_interval[1]
                )
                if 0 < gap <= SHARED_WALL_TOLERANCE_MM:
                    diagnostics.append(
                        ProposalDiagnostic(
                            severity=DiagnosticSeverity.WARNING,
                            code="WALL_ENDPOINT_GAP",
                            message=f"Collinear endpoint gap to {other.id} is {gap:.1f} mm.",
                            entity_id=wall.id,
                        )
                    )
    endpoint_degree: Counter[tuple[float, float]] = Counter()
    for wall in walls:
        endpoint_degree[(round(wall.start.x, 3), round(wall.start.y, 3))] += 1
        endpoint_degree[(round(wall.end.x, 3), round(wall.end.y, 3))] += 1
    high_degree = sum(1 for degree in endpoint_degree.values() if degree > 4)
    if high_degree:
        diagnostics.append(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.WARNING,
                code="HIGH_DEGREE_JUNCTIONS",
                message=f"{high_degree} wall junctions have degree greater than four.",
                entity_id=None,
            )
        )
    return diagnostics


def reconcile_adjacencies(
    evidence: ArchitecturalEvidence,
    evidence_to_candidate: dict[str, str],
    rooms: list[RoomCandidate],
    walls: list[WallCandidate],
) -> list[AdjacencyProposal]:
    room_by_id = {room.id: room for room in rooms}
    shared_pairs = {
        tuple(wall.source_room_candidate_ids)
        for wall in walls
        if wall.classification == WallClassification.SHARED
    }
    result: list[AdjacencyProposal] = []
    for adjacency in evidence.adjacency_candidates:
        pair = tuple(
            sorted(
                (
                    evidence_to_candidate[adjacency.source_room_evidence_id],
                    evidence_to_candidate[adjacency.target_room_evidence_id],
                )
            )
        )
        resolved = all(_rect(room_by_id[item]) is not None for item in pair)
        if not resolved:
            geometry_status = AdjacencyGeometryStatus.UNRESOLVED
        elif pair in shared_pairs:
            geometry_status = AdjacencyGeometryStatus.SATISFIED
        elif adjacency.confidence < 0.75:
            geometry_status = AdjacencyGeometryStatus.REJECTED
        else:
            geometry_status = AdjacencyGeometryStatus.VIOLATED
        result.append(
            AdjacencyProposal(
                id=f"proposal-adjacency-{adjacency.id}",
                source_evidence_ids=[adjacency.id],
                room_candidate_ids=pair,
                relationship_kind=adjacency.relationship_kind,
                supporting_opening_candidate_id=f"opening-{adjacency.supporting_opening_evidence_id}"
                if adjacency.supporting_opening_evidence_id
                else None,
                confidence=adjacency.confidence,
                geometry_status=geometry_status,
                provenance=_provenance(
                    DerivationKind.DERIVED_FROM_ADJACENCY,
                    adjacency.confidence,
                    "Compared the extracted relationship with canonical shared-wall geometry.",
                    [adjacency.id],
                ),
                warnings=[]
                if geometry_status == AdjacencyGeometryStatus.SATISFIED
                else ["Relationship is not yet supported by a proposed shared wall."],
            )
        )
    return result


def _opening_room_ids(
    opening_id: str,
    evidence: ArchitecturalEvidence,
    evidence_to_candidate: dict[str, str],
) -> list[str]:
    opening = next(item for item in evidence.openings if item.id == opening_id)
    room_ids = {
        evidence_to_candidate[item]
        for item in opening.associated_room_ids
        if item in evidence_to_candidate
    }
    for pair in opening.probable_adjacency_candidates:
        room_ids.update(
            evidence_to_candidate[item] for item in pair if item in evidence_to_candidate
        )
    for adjacency in evidence.adjacency_candidates:
        if adjacency.supporting_opening_evidence_id == opening_id:
            room_ids.add(evidence_to_candidate[adjacency.source_room_evidence_id])
            room_ids.add(evidence_to_candidate[adjacency.target_room_evidence_id])
    return sorted(room_ids)


def reconcile_openings(
    evidence: ArchitecturalEvidence,
    evidence_to_candidate: dict[str, str],
    rooms: list[RoomCandidate],
    walls: list[WallCandidate],
    coordinate_system: CoordinateSystemProposal,
) -> list[OpeningCandidate]:
    required_rooms = {room.id for room in rooms if room.required_for_promotion}
    room_by_id = {room.id: room for room in rooms}
    anchor = (
        room_by_id.get(coordinate_system.origin_anchor_room_id)
        if coordinate_system.origin_anchor_room_id
        else None
    )
    scale_x = coordinate_system.provisional_scale_x_mm_per_normalized_unit.value
    scale_y = coordinate_system.provisional_scale_y_mm_per_normalized_unit.value
    result: list[OpeningCandidate] = []
    for opening in evidence.openings:
        associated_rooms = _opening_room_ids(opening.id, evidence, evidence_to_candidate)
        ranking_data: dict[str, tuple[float, list[str]]] = {}
        opening_point: tuple[float, float] | None = None
        if (
            opening.approximate_region is not None
            and anchor is not None
            and anchor.image_region is not None
            and scale_x is not None
            and scale_y is not None
        ):
            opening_point = (
                (
                    opening.approximate_region.x
                    + opening.approximate_region.width / 2
                    - anchor.image_region.x
                )
                * scale_x,
                (
                    opening.approximate_region.y
                    + opening.approximate_region.height / 2
                    - anchor.image_region.y
                )
                * scale_y,
            )
        for wall in walls:
            shared = set(wall.source_room_candidate_ids)
            associated = set(associated_rooms)
            if len(associated) >= 2 and shared == associated:
                score = 0.98
                reasons = ["Wall separates both rooms linked by the opening evidence."]
            elif associated and associated.issubset(shared):
                score = 0.75
                reasons = ["Wall includes all rooms explicitly associated with this opening."]
            elif associated.intersection(shared):
                score = 0.45
                reasons = ["Wall is incident to one associated room; parent remains ambiguous."]
            else:
                score = 0.0
                reasons = []
            if opening_point is not None:
                wall_dx = wall.end.x - wall.start.x
                wall_dy = wall.end.y - wall.start.y
                length_squared = wall_dx * wall_dx + wall_dy * wall_dy
                if length_squared > 0:
                    projection = max(
                        0.0,
                        min(
                            1.0,
                            (
                                (opening_point[0] - wall.start.x) * wall_dx
                                + (opening_point[1] - wall.start.y) * wall_dy
                            )
                            / length_squared,
                        ),
                    )
                    nearest = (
                        wall.start.x + projection * wall_dx,
                        wall.start.y + projection * wall_dy,
                    )
                    distance = math.dist(opening_point, nearest)
                    if distance <= 1000:
                        score = max(score, 0.65 * (1 - distance / 1000))
                        reasons.append(
                            f"Approximate opening-region centre is {distance:.1f} mm "
                            "from this wall under provisional scale constraints."
                        )
            if score > 0:
                ranking_data[wall.id] = (score, reasons)
        rankings = [
            ParentWallCandidate(
                wall_candidate_id=wall_id,
                rank=1,
                score=min(score, 1.0),
                reasons=reasons,
            )
            for wall_id, (score, reasons) in ranking_data.items()
        ]
        rankings.sort(key=lambda item: (-item.score, item.wall_candidate_id))
        rankings = [
            item.model_copy(update={"rank": index}) for index, item in enumerate(rankings, start=1)
        ]
        selected = (
            rankings[0].wall_candidate_id
            if rankings
            and (len(rankings) == 1 or rankings[0].score > rankings[1].score)
            and rankings[0].score >= 0.9
            else None
        )
        required = len(associated_rooms) >= 2 and set(associated_rooms).issubset(required_rooms)
        unresolved = _unresolved_numeric(
            "No source-exact opening dimension was present; schedule codes do not "
            "imply dimensions.",
            [opening.id],
        )
        warnings = list(opening.uncertainty_reasons)
        warnings.append("Opening dimensions remain null until an explicit review override.")
        if selected is None:
            warnings.append(
                "Parent wall remains unresolved because ranking was not uniquely strong."
            )
        result.append(
            OpeningCandidate(
                id=f"opening-{opening.id}",
                source_evidence_ids=[opening.id],
                code=opening.normalized_code or opening.raw_architectural_code,
                kind=opening.kind,
                associated_room_candidate_ids=associated_rooms,
                parent_wall_candidates=rankings,
                selected_parent_wall_id=selected,
                offset_mm=unresolved,
                width_mm=unresolved.model_copy(deep=True),
                height_mm=unresolved.model_copy(deep=True),
                sill_height_mm=unresolved.model_copy(deep=True),
                confidence=opening.confidence,
                status=CandidateStatus.AMBIGUOUS if selected else CandidateStatus.UNRESOLVED,
                required_for_promotion=required,
                provenance=_provenance(
                    DerivationKind.DERIVED_FROM_OPENING,
                    opening.confidence,
                    "Retained visible opening identity and ranked geometric parent "
                    "walls without inventing dimensions.",
                    [opening.id],
                    warnings=warnings,
                ),
                warnings=warnings,
            )
        )
    return result


def create_circulation_candidates(
    evidence: ArchitecturalEvidence,
    evidence_to_candidate: dict[str, str],
) -> list[CirculationCandidate]:
    candidates: list[CirculationCandidate] = []
    for adjacency in evidence.adjacency_candidates:
        if adjacency.relationship_kind != RelationshipKind.OPEN_CONNECTION:
            continue
        candidates.append(
            CirculationCandidate(
                id=f"circulation-{adjacency.id}",
                page_index=adjacency.page_index,
                source_evidence_ids=[adjacency.id],
                adjacent_room_candidate_ids=[
                    evidence_to_candidate[adjacency.source_room_evidence_id],
                    evidence_to_candidate[adjacency.target_room_evidence_id],
                ],
                confidence=adjacency.confidence,
                status=CandidateStatus.UNRESOLVED,
                notes=[
                    "Possible circulation/open connection only; no final polygon has "
                    "been generated."
                ],
                provenance=_provenance(
                    DerivationKind.DERIVED_FROM_ADJACENCY,
                    adjacency.confidence,
                    "Retained an unlabelled circulation hypothesis without filling plan gaps.",
                    [adjacency.id],
                ),
            )
        )
    return candidates


def validate_proposal(proposal: ReconstructionProposal) -> list[ProposalDiagnostic]:
    diagnostics = list(proposal.diagnostics)
    if proposal.unit_reconciliation.canonical_unit != "mm":
        diagnostics.append(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="UNRESOLVED_UNIT_SYSTEM",
                message="Canonical millimetres must be resolved before geometry or promotion.",
            )
        )
    required_rooms = [room for room in proposal.rooms if room.required_for_promotion]
    if not required_rooms:
        has_resolved_dimension_pairs = any(
            room.dimensions.side_a_mm.value is not None
            and room.dimensions.side_b_mm.value is not None
            for room in proposal.rooms
        )
        diagnostics.append(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="NO_RECONSTRUCTABLE_ROOMS",
                message=(
                    "Room dimensions were resolved, but no defensible placement is available; "
                    "normalized image regions or human-reviewed coordinates are required."
                    if has_resolved_dimension_pairs
                    else "No room has both dimensions and a defensible placement."
                ),
            )
        )
    for room in required_rooms:
        rect = _rect(room)
        if rect is None:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REQUIRED_ROOM_UNRESOLVED",
                    message="Required room dimensions or placement are unresolved.",
                    entity_id=room.id,
                )
            )
        rotation = room.placement.rotation_degrees.value
        if rotation not in {0, 90, 180, 270}:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="IMPOSSIBLE_ROOM_ROTATION",
                    message="Resolved room rotation must be 0, 90, 180, or 270 degrees.",
                    entity_id=room.id,
                )
            )
    for constraint in proposal.constraints:
        if (
            constraint.strength == ConstraintStrength.HARD
            and constraint.status == ConstraintStatus.VIOLATED
        ):
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="HARD_CONSTRAINT_VIOLATION",
                    message=f"{constraint.kind} is violated.",
                    entity_id=constraint.id,
                )
            )
    for opening in proposal.openings:
        if opening.required_for_promotion:
            if opening.selected_parent_wall_id is None:
                diagnostics.append(
                    ProposalDiagnostic(
                        severity=DiagnosticSeverity.BLOCKING,
                        code="OPENING_PARENT_UNRESOLVED",
                        message="Required opening has no uniquely selected parent wall.",
                        entity_id=opening.id,
                    )
                )
            if any(
                field.value is None
                for field in (
                    opening.offset_mm,
                    opening.width_mm,
                    opening.height_mm,
                    opening.sill_height_mm,
                )
            ):
                diagnostics.append(
                    ProposalDiagnostic(
                        severity=DiagnosticSeverity.BLOCKING,
                        code="OPENING_DIMENSIONS_UNRESOLVED",
                        message=(
                            "Required opening needs explicit offset, width, height, "
                            "and sill values."
                        ),
                        entity_id=opening.id,
                    )
                )
    unresolved_rooms = sum(
        1 for room in proposal.rooms if room.status == CandidateStatus.UNRESOLVED
    )
    if unresolved_rooms:
        diagnostics.append(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.WARNING,
                code="UNRESOLVED_ROOM_CANDIDATES",
                message=f"{unresolved_rooms} room candidates remain explicitly unresolved.",
            )
        )
    return diagnostics


def create_reconstruction_proposal(evidence: ArchitecturalEvidence) -> ReconstructionProposal:
    unit_reconciliation = reconcile_units(evidence)
    rooms, evidence_to_candidate = reconcile_room_identities(
        evidence, unit_reconciliation.conversion_factor_to_mm
    )
    rooms, coordinate_system = place_rooms(rooms, evidence, evidence_to_candidate)
    constraints = create_constraints(rooms, evidence, evidence_to_candidate)
    walls = generate_wall_candidates(rooms)
    wall_diagnostics = diagnose_walls(walls)
    openings = reconcile_openings(
        evidence,
        evidence_to_candidate,
        rooms,
        walls,
        coordinate_system,
    )
    adjacencies = reconcile_adjacencies(evidence, evidence_to_candidate, rooms, walls)
    metadata = ProposalMetadata(
        proposal_id=_stable_proposal_id(evidence),
        generated_at=evidence.extraction_metadata.extraction_timestamp,
        source_filename=evidence.source.filename,
    )
    proposal = ReconstructionProposal(
        metadata=metadata,
        source_evidence_summary={
            "rooms": len(evidence.rooms),
            "dimensions": len(evidence.dimensions),
            "openings": len(evidence.openings),
            "adjacencies": len(evidence.adjacency_candidates),
            "sourceFilename": evidence.source.filename,
            "evidenceUnitConfidence": evidence.units.confidence,
        },
        unit_reconciliation=unit_reconciliation,
        coordinate_system=coordinate_system,
        rooms=rooms,
        circulation_candidates=create_circulation_candidates(evidence, evidence_to_candidate),
        constraints=constraints,
        walls=walls,
        openings=openings,
        adjacencies=adjacencies,
        diagnostics=wall_diagnostics,
        status=ProposalStatus.DRAFT,
    )
    diagnostics = validate_proposal(proposal)
    status = (
        ProposalStatus.REVIEW_REQUIRED
        if any(item.severity == DiagnosticSeverity.BLOCKING for item in diagnostics)
        else ProposalStatus.VALIDATED
    )
    return proposal.model_copy(update={"diagnostics": diagnostics, "status": status}, deep=True)


OPENING_NUMERIC_REVIEW_FIELDS = {
    "offsetMm": "offset_mm",
    "widthMm": "width_mm",
    "heightMm": "height_mm",
    "sillHeightMm": "sill_height_mm",
}

ROOM_NUMERIC_REVIEW_FIELDS = {
    "depthMm",
    "widthMm",
    "xMm",
    "yMm",
    "rotationDegrees",
}

# These proposal blockers can be resolved by values supplied in the review
# overlay. Every other blocking proposal diagnostic must survive review; an
# explicit acceptance is not permission to promote structurally empty or
# otherwise invalid geometry.
REVIEW_RESOLVABLE_PROPOSAL_BLOCKERS = {
    "NO_RECONSTRUCTABLE_ROOMS",
    "OPENING_DIMENSIONS_UNRESOLVED",
}


def _deduplicate_diagnostics(
    diagnostics: list[ProposalDiagnostic],
) -> list[ProposalDiagnostic]:
    unique: list[ProposalDiagnostic] = []
    seen: set[tuple[DiagnosticSeverity, str, str, str | None]] = set()
    for diagnostic in diagnostics:
        key = (
            diagnostic.severity,
            diagnostic.code,
            diagnostic.message,
            diagnostic.entity_id,
        )
        if key not in seen:
            seen.add(key)
            unique.append(diagnostic)
    return unique


def _review_override_map(review: ReconstructionReview) -> dict[tuple[str, str], float]:
    overrides: dict[tuple[str, str], float] = {}
    for decision in review.decisions:
        if (
            decision.kind == ReviewDecisionKind.OVERRIDE_NUMERIC
            and decision.target_entity_id
            and decision.target_field
            and decision.numeric_value is not None
        ):
            overrides[(decision.target_entity_id, decision.target_field)] = decision.numeric_value
    return overrides


def _reviewed_room_candidates(
    proposal: ReconstructionProposal,
    overrides: dict[tuple[str, str], float],
    rejected: set[str | None],
) -> tuple[list[RoomCandidate], list[ProposalDiagnostic]]:
    rooms: list[RoomCandidate] = []
    diagnostics: list[ProposalDiagnostic] = []
    spatial_review_mode = not any(room.required_for_promotion for room in proposal.rooms)
    for room in proposal.rooms:
        if room.id in rejected:
            rooms.append(
                room.model_copy(
                    update={"status": CandidateStatus.REJECTED, "required_for_promotion": False},
                    deep=True,
                )
            )
            continue
        side_a = room.dimensions.side_a_mm.value
        side_b = room.dimensions.side_b_mm.value
        has_spatial_override = any(
            (room.id, field) in overrides for field in ROOM_NUMERIC_REVIEW_FIELDS
        )
        has_dimension_pair = side_a is not None and side_b is not None
        requires_spatial_review = has_spatial_override or (
            spatial_review_mode and has_dimension_pair
        )
        if not requires_spatial_review:
            rooms.append(room.model_copy(deep=True))
            continue
        values = {
            "xMm": overrides.get((room.id, "xMm"), room.placement.x_mm.value),
            "yMm": overrides.get((room.id, "yMm"), room.placement.y_mm.value),
            "rotationDegrees": overrides.get(
                (room.id, "rotationDegrees"),
                room.placement.rotation_degrees.value,
            ),
            "widthMm": overrides.get(
                (room.id, "widthMm"),
                room.dimensions.selected_width_mm.value,
            ),
            "depthMm": overrides.get(
                (room.id, "depthMm"),
                room.dimensions.selected_depth_mm.value,
            ),
        }
        required_placement_fields = ("xMm", "yMm", "rotationDegrees")
        missing = sorted(
            field for field in required_placement_fields if values[field] is None
        )
        if missing:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="ROOM_PLACEMENT_REVIEW_REQUIRED",
                    message=(
                        "Human-reviewed room placement requires xMm, yMm, and "
                        f"rotationDegrees; missing {', '.join(missing)}."
                    ),
                    entity_id=room.id,
                )
            )
            rooms.append(room.model_copy(deep=True))
            continue
        x = values["xMm"]
        y = values["yMm"]
        rotation = values["rotationDegrees"]
        assert x is not None and y is not None and rotation is not None
        if rotation not in {0, 90, 180, 270}:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="INVALID_ROOM_ROTATION",
                    message="Room rotation must be exactly 0, 90, 180, or 270 degrees.",
                    entity_id=room.id,
                )
            )
            rooms.append(room.model_copy(deep=True))
            continue
        width = values["widthMm"]
        depth = values["depthMm"]
        if width is None or depth is None:
            if side_a is not None and side_b is not None:
                width, depth = (
                    (side_a, side_b) if rotation in {0, 180} else (side_b, side_a)
                )
            else:
                diagnostics.append(
                    ProposalDiagnostic(
                        severity=DiagnosticSeverity.BLOCKING,
                        code="ROOM_FOOTPRINT_SIZE_REVIEW_REQUIRED",
                        message=(
                            "Room has no complete printed dimension pair; draw or enter "
                            "a reviewed width and depth."
                        ),
                        entity_id=room.id,
                    )
                )
                rooms.append(room.model_copy(deep=True))
                continue
        if width <= 0 or depth <= 0:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="ROOM_FOOTPRINT_SIZE_INVALID",
                    message="Reviewed room width and depth must both be positive.",
                    entity_id=room.id,
                )
            )
            rooms.append(room.model_copy(deep=True))
            continue
        provenance = _provenance(
            DerivationKind.HUMAN_OVERRIDDEN,
            1.0,
            "Room orientation and plan placement were supplied by the human spatial "
            "review overlay.",
            room.source_evidence_ids,
            warnings=["Placement is a human review decision, not extracted source evidence."],
        ).model_copy(update={"human_override_status": HumanOverrideStatus.OVERRIDDEN})
        rooms.append(
            room.model_copy(
                update={
                    "dimensions": room.dimensions.model_copy(
                        update={
                            "selected_width_mm": _numeric(width, provenance),
                            "selected_depth_mm": _numeric(depth, provenance),
                            "orientation_resolved": True,
                        },
                        deep=True,
                    ),
                    "placement": RoomPlacementProposal(
                        x_mm=_numeric(x, provenance),
                        y_mm=_numeric(y, provenance),
                        rotation_degrees=_numeric(rotation, provenance),
                        alternatives=[],
                    ),
                    "status": CandidateStatus.RESOLVED,
                    "required_for_promotion": True,
                },
                deep=True,
            )
        )
    return rooms, diagnostics


def _reviewed_room_addition_candidates(
    additions: list[ReviewedRoomAddition],
    reserved_ids: set[str],
) -> tuple[list[RoomCandidate], list[ProposalDiagnostic]]:
    rooms: list[RoomCandidate] = []
    diagnostics: list[ProposalDiagnostic] = []
    for addition in additions:
        if addition.id in reserved_ids:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REVIEW_ADDITION_ID_CONFLICT",
                    message="Reviewed room ID conflicts with an existing proposal entity.",
                    entity_id=addition.id,
                )
            )
            continue
        reserved_ids.add(addition.id)
        provenance = _provenance(
            DerivationKind.HUMAN_OVERRIDDEN,
            0.5,
            "Room name, size, and placement were explicitly traced by a human reviewer.",
            warnings=[
                "This footprint is human-traced from the calibrated image and is not "
                "model-extracted or source-exact geometry."
            ],
        ).model_copy(update={"human_override_status": HumanOverrideStatus.OVERRIDDEN})
        rooms.append(
            RoomCandidate(
                id=addition.id,
                source_evidence_ids=[],
                raw_labels=[addition.name],
                normalized_label=TextProposalField(
                    value=normalize_label(addition.name),
                    resolved=True,
                    alternatives=[],
                    provenance=provenance,
                ),
                alternative_identity_candidates=[],
                identity_warnings=["Human-added room; no extracted room evidence exists."],
                possible_duplicate_of=[],
                image_region=None,
                dimensions=RoomDimensionProposal(
                    side_a_mm=_numeric(addition.width_mm, provenance),
                    side_b_mm=_numeric(addition.depth_mm, provenance),
                    selected_width_mm=_numeric(addition.width_mm, provenance),
                    selected_depth_mm=_numeric(addition.depth_mm, provenance),
                    orientation_resolved=True,
                    raw_evidence=["Human-traced calibrated footprint."],
                ),
                placement=RoomPlacementProposal(
                    x_mm=_numeric(addition.x_mm, provenance),
                    y_mm=_numeric(addition.y_mm, provenance),
                    rotation_degrees=_numeric(0, provenance),
                    alternatives=[],
                ),
                confidence=0.5,
                status=CandidateStatus.RESOLVED,
                required_for_promotion=True,
            )
        )
        if addition.polygon_mm is not None:
            rooms[-1] = _ReviewedPolygonRoom.model_validate({
                **rooms[-1].model_dump(), "reviewed_polygon_mm": addition.polygon_mm,
            })
    return rooms, diagnostics


def _effective_reviewed_rooms(
    proposal: ReconstructionProposal,
    review: ReconstructionReview,
    overrides: dict[tuple[str, str], float],
    rejected: set[str | None],
) -> tuple[list[RoomCandidate], list[ProposalDiagnostic]]:
    rooms, diagnostics = _reviewed_room_candidates(proposal, overrides, rejected)
    by_id = {room.id: room for room in proposal.rooms}
    replacements: set[str] = set()
    valid_additions: list[ReviewedRoomAddition] = []
    for addition in review.room_additions:
        target = addition.source_room_candidate_id
        if target is not None and (
            target not in by_id or target in rejected or target in replacements
        ):
            diagnostics.append(ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING, code="INVALID_ROOM_OUTLINE_TARGET",
                message="An outline must replace one existing, unrejected room exactly once.",
                entity_id=addition.id,
            ))
            continue
        if target is not None:
            replacements.add(target)
        valid_additions.append(addition)
    reserved_ids = {
        *(item.id for item in proposal.rooms),
        *(item.id for item in proposal.walls),
        *(item.id for item in proposal.openings),
        *(item.id for item in proposal.constraints),
        *(item.id for item in proposal.adjacencies),
        *(item.id for item in proposal.circulation_candidates),
    }
    additions, addition_diagnostics = _reviewed_room_addition_candidates(
        valid_additions,
        reserved_ids,
    )
    addition_candidates = {room.id: room for room in additions}
    for addition in valid_additions:
        candidate = addition_candidates.get(addition.id)
        if candidate is None:
            continue
        target = addition.source_room_candidate_id
        if target is None:
            rooms.append(candidate)
        else:
            source = by_id[target]
            candidate = candidate.model_copy(update={
                "id": target, "source_evidence_ids": list(source.source_evidence_ids),
                "raw_labels": list(source.raw_labels),
                "normalized_label": source.normalized_label.model_copy(deep=True),
                "identity_warnings": ["Human-reviewed outline replaces the proposed rectangle."],
            }, deep=True)
            rooms = [candidate if room.id == target else room for room in rooms]
    valid_replacements = {room.id for room in rooms if isinstance(room, _ReviewedPolygonRoom)}
    diagnostics = [item for item in diagnostics if not (
        item.entity_id in valid_replacements and item.code in {
            "ROOM_PLACEMENT_REVIEW_REQUIRED", "INVALID_ROOM_ROTATION",
            "ROOM_FOOTPRINT_SIZE_REVIEW_REQUIRED", "ROOM_FOOTPRINT_SIZE_INVALID",
        }
    )]
    diagnostics.extend(addition_diagnostics)
    return rooms, diagnostics


def _reviewed_room_geometry_diagnostics(
    rooms: list[RoomCandidate],
) -> list[ProposalDiagnostic]:
    diagnostics: list[ProposalDiagnostic] = []
    resolved = [room for room in rooms if room.required_for_promotion and _rect(room) is not None]
    if not resolved:
        diagnostics.append(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="NO_RECONSTRUCTABLE_ROOMS",
                message="At least one dimensioned room requires human-reviewed placement.",
            )
        )
        return diagnostics
    for index, left in enumerate(resolved):
        for right in resolved[index + 1 :]:
            if polygons_overlap(_room_polygon(left), _room_polygon(right)):
                diagnostics.append(
                    ProposalDiagnostic(
                        severity=DiagnosticSeverity.BLOCKING,
                        code="REVIEWED_ROOM_OVERLAP",
                        message=(
                            "Reviewed room interiors overlap. Check their outlines and placement."
                        ),
                        entity_id=f"{left.id}|{right.id}",
                    )
                )
    walls = generate_wall_candidates(resolved)
    diagnostics.extend(
        item for item in diagnose_walls(walls) if item.severity == DiagnosticSeverity.BLOCKING
    )
    return diagnostics


def _reviewed_wall_addition_candidates(
    additions: list[ReviewedWallAddition],
    reserved_ids: set[str],
) -> tuple[list[WallCandidate], list[ProposalDiagnostic]]:
    walls: list[WallCandidate] = []
    diagnostics: list[ProposalDiagnostic] = []
    for addition in additions:
        if addition.id in reserved_ids:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REVIEW_WALL_ID_CONFLICT",
                    message="Reviewed wall ID conflicts with an existing proposal entity.",
                    entity_id=addition.id,
                )
            )
            continue
        reserved_ids.add(addition.id)
        provenance = _provenance(
            DerivationKind.HUMAN_OVERRIDDEN,
            0.5,
            "Explicit human-reviewed wall segment; it is not extracted source geometry.",
            assumptions=["human-reviewed-structural-wall"],
            warnings=["Confirm this segment against the source plan before promotion."],
        )
        walls.append(
            WallCandidate(
                id=addition.id,
                start=PointMm(x=addition.start_x_mm, y=addition.start_y_mm),
                end=PointMm(x=addition.end_x_mm, y=addition.end_y_mm),
                thickness_mm=_numeric(addition.thickness_mm, provenance),
                height_mm=_numeric(addition.height_mm, provenance),
                classification=addition.classification,
                source_room_candidate_ids=[],
                confidence=0.5,
                status=CandidateStatus.RESOLVED,
                provenance=provenance,
                warnings=list(provenance.warnings),
            )
        )
    return walls, diagnostics


def _effective_reviewed_walls(
    rooms: list[RoomCandidate], review: ReconstructionReview
) -> tuple[list[WallCandidate], list[ProposalDiagnostic]]:
    generated = generate_wall_candidates(rooms)
    reserved_ids = {item.id for item in generated}
    additions, diagnostics = _reviewed_wall_addition_candidates(
        review.wall_additions, reserved_ids
    )
    walls = [*generated, *additions]
    for item in diagnose_walls(walls):
        if item.severity == DiagnosticSeverity.BLOCKING:
            diagnostics.append(item)
        elif item.severity == DiagnosticSeverity.ERROR:
            # A manually authored wall must never promote while it overlaps or
            # otherwise conflicts with the deterministic room-wall layout.
            diagnostics.append(item.model_copy(update={"severity": DiagnosticSeverity.BLOCKING}))
    return walls, diagnostics


def _reviewed_exterior_edge_diagnostics(
    additions: list[ReviewedExteriorEdgeAddition],
    walls: list[WallCandidate],
    openings: list[OpeningCandidate],
    reviewed_openings: list[ReviewedOpeningAddition],
) -> list[ProposalDiagnostic]:
    diagnostics: list[ProposalDiagnostic] = []
    walls_by_id = {wall.id: wall for wall in walls}
    opening_by_id = {opening.id: opening.selected_parent_wall_id for opening in openings}
    opening_by_id.update({item.id: item.wall_id for item in reviewed_openings})
    seen_wall_ids: set[str] = set()
    for edge in additions:
        if edge.wall_id in seen_wall_ids:
            diagnostics.append(ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="REVIEWED_EXTERIOR_EDGE_DUPLICATE_WALL",
                message="Only one exterior-edge classification is allowed per wall.",
                entity_id=edge.id,
            ))
        seen_wall_ids.add(edge.wall_id)
        wall = walls_by_id.get(edge.wall_id)
        if wall is None:
            diagnostics.append(ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="REVIEWED_EXTERIOR_EDGE_WALL_NOT_FOUND",
                message="Reviewed exterior edge references a wall outside the effective layout.",
                entity_id=edge.id,
            ))
            continue
        if wall.classification != WallClassification.EXTERIOR:
            diagnostics.append(ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="REVIEWED_EXTERIOR_EDGE_NOT_EXTERIOR",
                message="Only an exterior wall can be classified as a reviewed exterior edge.",
                entity_id=edge.id,
            ))
        if edge.classification == "ACCESS_OPENING":
            opening_wall_id = opening_by_id.get(edge.access_opening_id or "")
            if opening_wall_id is None:
                diagnostics.append(ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REVIEWED_EXTERIOR_ACCESS_NOT_FOUND",
                    message="Reviewed access edge references an unknown structural opening.",
                    entity_id=edge.id,
                ))
            elif opening_wall_id != edge.wall_id:
                diagnostics.append(ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REVIEWED_EXTERIOR_ACCESS_WALL_MISMATCH",
                    message=(
                        "The reviewed access opening must belong to its classified exterior wall."
                    ),
                    entity_id=edge.id,
                ))
    return diagnostics


def _reviewed_opening_addition_diagnostics(
    additions: list[ReviewedOpeningAddition],
    walls: list[WallCandidate],
    reserved_ids: set[str],
) -> list[ProposalDiagnostic]:
    diagnostics: list[ProposalDiagnostic] = []
    walls_by_id = {wall.id: wall for wall in walls}
    valid_intervals: defaultdict[str, list[tuple[float, float, str]]] = defaultdict(list)
    for addition in additions:
        if addition.id in reserved_ids:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REVIEW_ADDITION_ID_CONFLICT",
                    message="Reviewed opening ID conflicts with another proposal entity.",
                    entity_id=addition.id,
                )
            )
            continue
        reserved_ids.add(addition.id)
        wall = walls_by_id.get(addition.wall_id)
        if wall is None:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REVIEWED_OPENING_WALL_NOT_FOUND",
                    message="Reviewed opening references a wall outside the effective layout.",
                    entity_id=addition.id,
                )
            )
            continue
        wall_length = math.dist(
            (wall.start.x, wall.start.y),
            (wall.end.x, wall.end.y),
        )
        if addition.offset_mm + addition.width_mm > wall_length:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REVIEWED_OPENING_EXCEEDS_WALL_LENGTH",
                    message=(
                        "Reviewed opening offset plus width exceeds its selected wall "
                        f"length of {wall_length:.1f} mm."
                    ),
                    entity_id=addition.id,
                )
            )
        wall_height = wall.height_mm.value
        if (
            wall_height is not None
            and addition.sill_height_mm + addition.height_mm > wall_height
        ):
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REVIEWED_OPENING_EXCEEDS_WALL_HEIGHT",
                    message=(
                        "Reviewed opening sill plus height exceeds its selected wall "
                        f"height of {wall_height:.1f} mm."
                    ),
                    entity_id=addition.id,
                )
            )
        valid_intervals[addition.wall_id].append(
            (
                addition.offset_mm,
                addition.offset_mm + addition.width_mm,
                addition.id,
            )
        )
    for intervals in valid_intervals.values():
        ordered = sorted(intervals)
        for index, (start, end, opening_id) in enumerate(ordered):
            for other_start, other_end, other_id in ordered[index + 1 :]:
                if other_start >= end:
                    break
                if min(end, other_end) > max(start, other_start):
                    diagnostics.append(
                        ProposalDiagnostic(
                            severity=DiagnosticSeverity.BLOCKING,
                            code="REVIEWED_OPENINGS_OVERLAP",
                            message=f"Reviewed opening overlaps {other_id} on the same wall.",
                            entity_id=opening_id,
                        )
                    )
    return diagnostics


def _reviewed_opening_link_diagnostics(
    proposal: ReconstructionProposal, review: ReconstructionReview
) -> tuple[set[str], list[ProposalDiagnostic]]:
    """A measured replacement resolves one suggestion without altering source evidence."""
    candidates = {opening.id: opening for opening in proposal.openings}
    linked: set[str] = set()
    diagnostics: list[ProposalDiagnostic] = []
    rejected = {
        item.target_entity_id
        for item in review.decisions
        if item.kind == ReviewDecisionKind.REJECT_CANDIDATE
    }
    for addition in review.opening_additions:
        source_id = addition.source_opening_candidate_id
        if source_id is None:
            continue
        candidate = candidates.get(source_id)
        if candidate is None or source_id in linked or source_id in rejected:
            message = "Choose one existing, non-rejected suggestion per measured opening."
        elif (
            candidate.kind != OpeningKind.UNKNOWN_OPENING
            and addition.kind != candidate.kind.value
        ):
            message = "Measured opening type must match its detected suggestion."
        else:
            linked.add(source_id)
            continue
        diagnostics.append(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="INVALID_REVIEWED_OPENING_LINK",
                message=message,
                entity_id=addition.id,
            )
        )
    return linked, diagnostics


def review_proposal(proposal: ReconstructionProposal, review: ReconstructionReview) -> ReviewResult:
    diagnostics = [
        diagnostic
        for diagnostic in validate_proposal(proposal)
        if diagnostic.severity == DiagnosticSeverity.BLOCKING
        and diagnostic.code not in REVIEW_RESOLVABLE_PROPOSAL_BLOCKERS
    ]
    applied: list[str] = []
    if review.proposal_id != proposal.metadata.proposal_id:
        diagnostics.append(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="REVIEW_PROPOSAL_MISMATCH",
                message="Review does not target this proposal.",
            )
        )
    entity_ids = {item.id for item in proposal.rooms}
    room_ids = set(entity_ids)
    entity_ids.update(item.id for item in proposal.walls)
    opening_ids = {item.id for item in proposal.openings}
    entity_ids.update(opening_ids)
    seen_decisions: set[str] = set()
    for decision in review.decisions:
        if decision.id in seen_decisions:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="DUPLICATE_REVIEW_DECISION",
                    message="Review decision IDs must be unique.",
                    entity_id=decision.id,
                )
            )
            continue
        seen_decisions.add(decision.id)
        if (
            decision.target_entity_id
            and decision.target_entity_id not in entity_ids
            and decision.target_entity_id != "wall-defaults"
        ):
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="UNKNOWN_REVIEW_TARGET",
                    message="Review decision targets an unknown proposal entity.",
                    entity_id=decision.id,
                )
            )
            continue
        if decision.kind == ReviewDecisionKind.OVERRIDE_NUMERIC:
            allowed_fields = (
                ROOM_NUMERIC_REVIEW_FIELDS
                if decision.target_entity_id in room_ids
                else set(OPENING_NUMERIC_REVIEW_FIELDS)
                if decision.target_entity_id in opening_ids
                else set()
            )
            if (
                decision.target_field not in allowed_fields
                or decision.numeric_value is None
            ):
                diagnostics.append(
                    ProposalDiagnostic(
                        severity=DiagnosticSeverity.BLOCKING,
                        code="INVALID_NUMERIC_OVERRIDE",
                        message="Numeric override field or value is invalid.",
                        entity_id=decision.id,
                    )
                )
                continue
            if decision.numeric_value < 0:
                diagnostics.append(
                    ProposalDiagnostic(
                        severity=DiagnosticSeverity.BLOCKING,
                        code="NEGATIVE_NUMERIC_OVERRIDE",
                        message="Spatial and opening override values cannot be negative.",
                        entity_id=decision.id,
                    )
                )
                continue
        applied.append(decision.id)
    accepted = review.status == ReviewStatus.ACCEPTED and any(
        decision.kind == ReviewDecisionKind.ACCEPT_PROPOSAL for decision in review.decisions
    )
    overrides = _review_override_map(review)
    accepted_estimates = any(
        decision.kind == ReviewDecisionKind.ACCEPT_ESTIMATE
        and decision.target_entity_id == "wall-defaults"
        for decision in review.decisions
    )
    rejected = {
        decision.target_entity_id
        for decision in review.decisions
        if decision.kind == ReviewDecisionKind.REJECT_CANDIDATE
    }
    effective_rooms, room_diagnostics = _effective_reviewed_rooms(
        proposal,
        review,
        overrides,
        rejected,
    )
    diagnostics.extend(room_diagnostics)
    diagnostics.extend(_reviewed_room_geometry_diagnostics(effective_rooms))
    # Source constraint statuses describe approximate proposal placement, not the review.
    # Recheck only supported hard relations whose participating rooms are present/resolved.
    by_room_id = {room.id: room for room in effective_rooms if room.required_for_promotion}
    rechecked_constraints: set[str] = set()
    for constraint in proposal.constraints:
        if constraint.strength != ConstraintStrength.HARD or constraint.kind not in {
            ConstraintKind.NO_OVERLAP, ConstraintKind.ADJACENT, ConstraintKind.CONNECTED_BY_OPENING
        } or len(constraint.entity_ids) != 2:
            continue
        left_room = by_room_id.get(constraint.entity_ids[0])
        right_room = by_room_id.get(constraint.entity_ids[1])
        left = _rect(left_room) if left_room else None
        right = _rect(right_room) if right_room else None
        if left is None or right is None:
            continue
        rechecked_constraints.add(constraint.id)
        if constraint.kind == ConstraintKind.NO_OVERLAP:
            # All reviewed room overlaps, including newly introduced ones, are checked above.
            continue
        assert left_room is not None and right_room is not None
        if not _rooms_adjacent(left_room, right_room):
            diagnostics.append(ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING, code="REVIEWED_ADJACENCY_VIOLATION",
                message=("Reviewed rooms no longer share the required boundary. "
                         "Check room placement."),
                entity_id=constraint.id,
            ))
    diagnostics = [
        item for item in diagnostics
        if not (item.code == "HARD_CONSTRAINT_VIOLATION"
                and item.entity_id in rechecked_constraints)
    ]
    effective_walls, reviewed_wall_diagnostics = _effective_reviewed_walls(
        effective_rooms, review
    )
    diagnostics.extend(reviewed_wall_diagnostics)
    reserved_addition_ids = {
        *(item.id for item in proposal.rooms),
        *(item.id for item in proposal.walls),
        *(item.id for item in proposal.openings),
        *(item.id for item in effective_rooms),
        *(item.id for item in effective_walls),
    }
    diagnostics.extend(
        _reviewed_opening_addition_diagnostics(
            review.opening_additions,
            effective_walls,
            reserved_addition_ids,
        )
    )
    linked_opening_ids, link_diagnostics = _reviewed_opening_link_diagnostics(proposal, review)
    if any(isinstance(room, _ReviewedPolygonRoom) for room in effective_rooms):
        diagnostics.extend(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="ROOM_OUTLINE_OPENING_REVIEW_REQUIRED",
                message=("Room outlines changed wall spans. Mark this required opening "
                         "on the reviewed drawing before building."),
                entity_id=opening.id,
            )
            for opening in proposal.openings
            if opening.required_for_promotion and opening.id not in linked_opening_ids
        )
    diagnostics = [
        item for item in diagnostics
        if not (item.code == "OPENING_PARENT_UNRESOLVED"
                and item.entity_id in linked_opening_ids)
    ]
    diagnostics.extend(link_diagnostics)
    diagnostics.extend(
        _reviewed_exterior_edge_diagnostics(
            review.exterior_edge_additions,
            effective_walls,
            proposal.openings,
            review.opening_additions,
        )
    )
    if not accepted:
        diagnostics.append(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="EXPLICIT_ACCEPTANCE_REQUIRED",
                message="Review must be ACCEPTED and include ACCEPT_PROPOSAL.",
            )
        )
    if not accepted_estimates:
        diagnostics.append(
            ProposalDiagnostic(
                severity=DiagnosticSeverity.BLOCKING,
                code="ESTIMATED_WALL_DEFAULTS_NOT_ACCEPTED",
                message="Estimated wall thickness and height require explicit acceptance.",
            )
        )
    for opening in proposal.openings:
        if opening.required_for_promotion and opening.id in rejected:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="REQUIRED_CANDIDATE_REJECTED",
                    message=(
                        "A required opening cannot be silently dropped to force "
                        "promotion; resolve or replace it explicitly."
                    ),
                    entity_id=opening.id,
                )
            )
            continue
        if opening.id in linked_opening_ids or not opening.required_for_promotion:
            continue
        if opening.selected_parent_wall_id is None:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="OPENING_PARENT_UNRESOLVED",
                    message="Required opening parent wall remains unresolved.",
                    entity_id=opening.id,
                )
            )
        values = {
            field: overrides.get((opening.id, field), getattr(opening, attribute).value)
            for field, attribute in OPENING_NUMERIC_REVIEW_FIELDS.items()
        }
        if any(value is None for value in values.values()):
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="OPENING_DIMENSIONS_UNRESOLVED",
                    message="Required opening fields remain unresolved after review.",
                    entity_id=opening.id,
                )
            )
        elif values["widthMm"] == 0 or values["heightMm"] == 0:
            diagnostics.append(
                ProposalDiagnostic(
                    severity=DiagnosticSeverity.BLOCKING,
                    code="OPENING_DIMENSIONS_INVALID",
                    message="Opening width and height must be positive.",
                    entity_id=opening.id,
                )
            )
        elif opening.selected_parent_wall_id is not None:
            parent = next(
                (wall for wall in effective_walls if wall.id == opening.selected_parent_wall_id),
                None,
            )
            if parent is None:
                diagnostics.append(
                    ProposalDiagnostic(
                        severity=DiagnosticSeverity.BLOCKING,
                        code="OPENING_PARENT_NOT_FOUND",
                        message="Selected opening parent wall does not exist.",
                        entity_id=opening.id,
                    )
                )
            else:
                wall_length = math.dist(
                    (parent.start.x, parent.start.y),
                    (parent.end.x, parent.end.y),
                )
                assert all(value is not None for value in values.values())
                if float(values["offsetMm"]) + float(values["widthMm"]) > wall_length:
                    diagnostics.append(
                        ProposalDiagnostic(
                            severity=DiagnosticSeverity.BLOCKING,
                            code="OPENING_EXCEEDS_WALL_LENGTH",
                            message="Opening offset plus width exceeds its parent wall span.",
                            entity_id=opening.id,
                        )
                    )
                parent_height = parent.height_mm.value
                if (
                    parent_height is not None
                    and float(values["sillHeightMm"]) + float(values["heightMm"]) > parent_height
                ):
                    diagnostics.append(
                        ProposalDiagnostic(
                            severity=DiagnosticSeverity.BLOCKING,
                            code="OPENING_EXCEEDS_WALL_HEIGHT",
                            message="Opening sill plus height exceeds its parent wall height.",
                            entity_id=opening.id,
                        )
                    )
    intervals: defaultdict[str, list[tuple[float, float, str]]] = defaultdict(list)
    for addition in review.opening_additions:
        intervals[addition.wall_id].append(
            (addition.offset_mm, addition.offset_mm + addition.width_mm, addition.id)
        )
    for opening in proposal.openings:
        if (
            not opening.required_for_promotion
            or opening.id in linked_opening_ids
            or opening.selected_parent_wall_id is None
        ):
            continue
        offset = overrides.get((opening.id, "offsetMm"), opening.offset_mm.value)
        width = overrides.get((opening.id, "widthMm"), opening.width_mm.value)
        if offset is not None and width is not None:
            intervals[opening.selected_parent_wall_id].append((offset, offset + width, opening.id))
    for wall_intervals in intervals.values():
        ordered = sorted(wall_intervals)
        for index, (start, end, opening_id) in enumerate(ordered):
            for other_start, other_end, other_id in ordered[index + 1 :]:
                if other_start >= end:
                    break
                if min(end, other_end) > max(start, other_start):
                    diagnostics.append(
                        ProposalDiagnostic(
                            severity=DiagnosticSeverity.BLOCKING,
                            code="REVIEWED_OPENINGS_OVERLAP",
                            message=f"Opening overlaps {other_id} on the same wall.",
                            entity_id=opening_id,
                        )
                    )
    diagnostics = _deduplicate_diagnostics(diagnostics)
    promotion_ready = not any(item.severity == DiagnosticSeverity.BLOCKING for item in diagnostics)
    effective = (
        ProposalStatus.PROMOTABLE
        if promotion_ready
        else (
            ProposalStatus.REJECTED
            if review.status == ReviewStatus.REJECTED
            else ProposalStatus.REVIEW_REQUIRED
        )
    )
    return ReviewResult(
        proposal_id=proposal.metadata.proposal_id,
        review_id=review.review_id,
        original_proposal_status=proposal.status,
        effective_status=effective,
        promotion_ready=promotion_ready,
        diagnostics=diagnostics,
        applied_decision_ids=applied,
    )


def promote_proposal(
    proposal: ReconstructionProposal, review: ReconstructionReview
) -> PromotionResult:
    review_result = review_proposal(proposal, review)
    if not review_result.promotion_ready:
        reasons = "; ".join(f"{item.code}: {item.message}" for item in review_result.diagnostics)
        raise ValueError(reasons)
    overrides = _review_override_map(review)
    rejected = {
        decision.target_entity_id
        for decision in review.decisions
        if decision.kind == ReviewDecisionKind.REJECT_CANDIDATE
    }
    effective_rooms, room_diagnostics = _effective_reviewed_rooms(
        proposal,
        review,
        overrides,
        rejected,
    )
    if room_diagnostics:
        raise ValueError("Reviewed room placement remains incomplete.")
    rooms: list[CandidateRoom] = []
    for room in effective_rooms:
        if not room.required_for_promotion or room.id in rejected:
            continue
        rect = _rect(room)
        if rect is None:
            raise ValueError(f"Required room {room.id} is unresolved.")
        rooms.append(
            CandidateRoom(
                id=room.id,
                name=room.normalized_label.value or room.raw_labels[0],
                polygon=_room_polygon(room),
                floor_elevation=0,
                ceiling_height=DEFAULT_WALL_HEIGHT_MM,
            )
        )
    reviewed_walls, reviewed_wall_diagnostics = _effective_reviewed_walls(
        effective_rooms, review
    )
    if reviewed_wall_diagnostics:
        raise ValueError("Reviewed wall geometry remains invalid.")
    edge_by_wall_id = {
        edge.wall_id: edge
        for edge in review.exterior_edge_additions
        if edge.classification == "EXPOSED_EDGE"
    }
    walls = [
        CandidateWall(
            id=wall.id,
            start=(wall.start.x, wall.start.y),
            end=(wall.end.x, wall.end.y),
            thickness=wall.thickness_mm.value or DEFAULT_WALL_THICKNESS_MM,
            height=(
                edge_by_wall_id[wall.id].curb_height_mm
                if wall.id in edge_by_wall_id
                else wall.height_mm.value or DEFAULT_WALL_HEIGHT_MM
            ),
        )
        for wall in reviewed_walls
        if wall.id not in rejected
    ]
    opening_groups: dict[OpeningKind, list[CandidateOpening]] = defaultdict(list)
    wall_openings: list[CandidateOpening] = []
    linked_opening_ids, _ = _reviewed_opening_link_diagnostics(proposal, review)
    for opening in proposal.openings:
        if (
            not opening.required_for_promotion
            or opening.id in rejected
            or opening.id in linked_opening_ids
        ):
            continue
        parent = opening.selected_parent_wall_id
        if parent is None:
            raise ValueError(f"Required opening {opening.id} lacks a parent wall.")
        values = {
            field: overrides.get((opening.id, field), getattr(opening, attribute).value)
            for field, attribute in OPENING_NUMERIC_REVIEW_FIELDS.items()
        }
        if any(value is None for value in values.values()):
            raise ValueError(f"Required opening {opening.id} remains incomplete.")
        opening_groups[opening.kind].append(
            CandidateOpening(
                id=opening.id,
                code=opening.code,
                wall_id=parent,
                offset=float(values["offsetMm"]),
                width=float(values["widthMm"]),
                height=float(values["heightMm"]),
                sill_height=float(values["sillHeightMm"]),
            )
        )
    for reviewed_opening in review.opening_additions:
        candidate_opening = CandidateOpening(
            id=reviewed_opening.id,
            code=reviewed_opening.code,
            wall_id=reviewed_opening.wall_id,
            offset=reviewed_opening.offset_mm,
            width=reviewed_opening.width_mm,
            height=reviewed_opening.height_mm,
            sill_height=reviewed_opening.sill_height_mm,
        )
        if reviewed_opening.kind == "wall_opening":
            wall_openings.append(candidate_opening)
        else:
            opening_groups[OpeningKind(reviewed_opening.kind)].append(candidate_opening)
    source_kind = (
        "pdf" if proposal.metadata.source_filename.casefold().endswith(".pdf") else "image"
    )
    candidate = CandidateFloorPlan(
        building=CandidateBuilding(
            name=f"Reconstruction candidate: {proposal.metadata.source_filename}",
            default_ceiling_height=DEFAULT_WALL_HEIGHT_MM,
        ),
        source=CandidatePlanSource(
            kind=source_kind,
            scale_status="estimated",
            filename=proposal.metadata.source_filename,
            scale_evidence=(
                "Dimensions converted to mm; placement uses either deterministic "
                "normalized-region constraints or explicit human review coordinates."
            ),
        ),
        walls=walls,
        rooms=rooms,
        doors=opening_groups[OpeningKind.DOOR] + opening_groups[OpeningKind.SLIDING_DOOR],
        wall_openings=wall_openings,
        windows=opening_groups[OpeningKind.WINDOW],
        vents=opening_groups[OpeningKind.VENT],
        diagnostics=[
            *(
                [
                    CandidateDiagnostic(
                        severity="warning",
                        code="HUMAN_TRACED_ROOM_FOOTPRINTS",
                        message=(
                            f"{len(review.room_additions)} room footprint(s) were added "
                            "through explicit calibrated human review."
                        ),
                    )
                ]
                if review.room_additions
                else []
            ),
            *(
                [
                    CandidateDiagnostic(
                        severity="warning",
                        code="HUMAN_REVIEWED_STRUCTURAL_WALLS",
                        message=(
                            f"{len(review.wall_additions)} wall segment(s) use "
                            "explicit human-reviewed millimetre geometry."
                        ),
                    )
                ]
                if review.wall_additions
                else []
            ),
            *(
                [
                    CandidateDiagnostic(
                        severity="warning",
                        code="HUMAN_REVIEWED_EXTERIOR_EDGES",
                        message=(
                            f"{len(review.exterior_edge_additions)} exterior edge "
                            "classification(s) were explicitly reviewed."
                        ),
                    )
                ]
                if review.exterior_edge_additions
                else []
            ),
            *(
                [
                    CandidateDiagnostic(
                        severity="warning",
                        code="HUMAN_REVIEWED_STRUCTURAL_OPENINGS",
                        message=(
                            f"{len(review.opening_additions)} structural opening(s) use "
                            "explicit human-reviewed wall-relative geometry."
                        ),
                    )
                ]
                if review.opening_additions
                else []
            ),
        ],
    )
    confidence_values = [
        room.confidence for room in effective_rooms if room.required_for_promotion
    ] + [wall.confidence for wall in reviewed_walls]
    candidate_id = f"candidate-{proposal.metadata.proposal_id.removeprefix('proposal-')}"
    manifest = CandidateManifest(
        candidate_id=candidate_id,
        proposal_id=proposal.metadata.proposal_id,
        review_id=review.review_id,
        promoted_at=review.reviewed_at,
        confidence=sum(confidence_values) / len(confidence_values) if confidence_values else 0,
        excluded_entity_ids=sorted(item for item in rejected if item is not None),
        accepted_assumption_ids=[
            "wall-default-thickness-mm",
            "wall-default-height-mm",
            *(f"human-room-footprint:{item.id}" for item in review.room_additions),
            *(f"human-structural-opening:{item.id}" for item in review.opening_additions),
            *(f"human-structural-wall:{item.id}" for item in review.wall_additions),
            *(f"human-exterior-edge:{item.id}" for item in review.exterior_edge_additions),
        ],
        source_evidence_filename=proposal.metadata.source_filename,
        exterior_edges=review.exterior_edge_additions,
    )
    return PromotionResult(candidate=candidate, manifest=manifest)


def create_reviewed_proposal_preview(
    proposal: ReconstructionProposal,
    review: ReconstructionReview,
    walls_only: bool = False,
) -> ReviewedProposalPreview:
    if walls_only:
        # Prepare walls for drawing review before opening measurements exist.
        # This temporary subset never participates in candidate promotion.
        opening_ids = {opening.id for opening in proposal.openings}
        proposal = proposal.model_copy(update={
            "openings": [],
            "diagnostics": [item for item in proposal.diagnostics
                            if item.entity_id not in opening_ids],
        }, deep=True)
        review = review.model_copy(
            update={
                "decisions": [
                    item for item in review.decisions if item.target_entity_id not in opening_ids
                ],
                "opening_additions": [],
                "exterior_edge_additions": [],
            },
            deep=True,
        )
    decisions = list(review.decisions)
    if not any(item.kind == ReviewDecisionKind.ACCEPT_PROPOSAL for item in decisions):
        decisions.append(
            ReviewDecision(
                id="preview-accept-proposal",
                kind=ReviewDecisionKind.ACCEPT_PROPOSAL,
                note="Temporary acceptance used only to construct an unvalidated preview.",
            )
        )
    if not any(
        item.kind == ReviewDecisionKind.ACCEPT_ESTIMATE
        and item.target_entity_id == "wall-defaults"
        for item in decisions
    ):
        decisions.append(
            ReviewDecision(
                id="preview-accept-wall-defaults",
                kind=ReviewDecisionKind.ACCEPT_ESTIMATE,
                target_entity_id="wall-defaults",
                note="Temporary wall-default acceptance used only for preview geometry.",
            )
        )
    preview_review = review.model_copy(
        update={"status": ReviewStatus.ACCEPTED, "decisions": decisions},
        deep=True,
    )
    reviewed = review_proposal(proposal, preview_review)
    if not reviewed.promotion_ready:
        reasons = "; ".join(
            f"{item.code}: {item.message}"
            for item in reviewed.diagnostics
            if item.severity == DiagnosticSeverity.BLOCKING
        )
        raise ValueError(reasons or "Reviewed geometry is not available for preview.")
    promoted = promote_proposal(proposal, preview_review)
    preview_floor_plan = promoted.candidate.model_copy(
        update={
            "building": CandidateBuilding(
                name=f"Unvalidated reviewed preview: {proposal.metadata.source_filename}",
                default_ceiling_height=DEFAULT_WALL_HEIGHT_MM,
            ),
            "diagnostics": [
                CandidateDiagnostic(
                    severity="warning",
                    code="UNVALIDATED_REVIEWED_SPATIAL_PREVIEW",
                    message=(
                        "Wall-only drawing guide; openings and balcony edges require review."
                        if walls_only
                        else "Room placement comes from the current human review draft; "
                        "this preview has not been promoted."
                    ),
                )
            ],
        },
        deep=True,
    )
    return ReviewedProposalPreview(
        floor_plan=preview_floor_plan,
        diagnostics=reviewed.diagnostics,
    )
