from __future__ import annotations

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.domain.evidence import (
    ArchitecturalEvidence,
    DimensionEvidence,
    DimensionOrientation,
    EvidenceBasis,
    UnitCandidate,
)
from app.domain.reconstruction import (
    ConstraintKind,
    ConstraintStatus,
    DiagnosticSeverity,
    ProposalCreateRequest,
    ProposalStatus,
    ReconstructionProposal,
    ReconstructionReview,
    ReviewDecision,
    ReviewDecisionKind,
    ReviewedExteriorEdgeAddition,
    ReviewedOpeningAddition,
    ReviewedRoomAddition,
    ReviewedWallAddition,
    ReviewStatus,
    WallClassification,
)
from app.evaluation.reconstruction_evaluator import evaluate_golden_reconstruction
from app.services.reconstruction import (
    create_reconstruction_proposal,
    create_reviewed_proposal_preview,
    diagnose_walls,
    promote_proposal,
    reconcile_units,
    review_proposal,
)
from tests.conftest import make_pdf_bytes


def golden_evidence(client: TestClient) -> ArchitecturalEvidence:
    response = client.post(
        "/api/plans/evidence",
        files={
            "file": (
                "vue_exact_measurements.pdf",
                make_pdf_bytes([(100, 50)]),
                "application/pdf",
            )
        },
    )
    assert response.status_code == 200
    return ArchitecturalEvidence.model_validate(response.json()["evidence"])


def accepted_review(proposal_id: str, opening_id: str) -> ReconstructionReview:
    decisions = [
        ReviewDecision(
            id="accept",
            kind=ReviewDecisionKind.ACCEPT_PROPOSAL,
            note="Reviewed the deterministic subset.",
        ),
        ReviewDecision(
            id="accept-wall-estimates",
            kind=ReviewDecisionKind.ACCEPT_ESTIMATE,
            target_entity_id="wall-defaults",
            note="Accept documented wall defaults for this candidate.",
        ),
    ]
    for index, (field, value) in enumerate(
        (("offsetMm", 200.0), ("widthMm", 900.0), ("heightMm", 2100.0), ("sillHeightMm", 0.0)),
        start=1,
    ):
        decisions.append(
            ReviewDecision(
                id=f"opening-override-{index}",
                kind=ReviewDecisionKind.OVERRIDE_NUMERIC,
                target_entity_id=opening_id,
                target_field=field,
                numeric_value=value,
                note="Reviewer supplied a candidate value; this is not source evidence.",
            )
        )
    return ReconstructionReview(
        review_id="review-test",
        proposal_id=proposal_id,
        status=ReviewStatus.ACCEPTED,
        reviewer="test-reviewer",
        reviewed_at=datetime(2026, 7, 16, tzinfo=UTC),
        decisions=decisions,
    )


def unplaced_dimensioned_proposal(client: TestClient) -> ReconstructionProposal:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    room = next(
        item
        for item in proposal.rooms
        if not item.required_for_promotion
        and item.dimensions.side_a_mm.value is not None
        and item.dimensions.side_b_mm.value is not None
    )
    return proposal.model_copy(
        update={
            "coordinate_system": proposal.coordinate_system.model_copy(
                update={"origin_anchor_room_id": None},
                deep=True,
            ),
            "rooms": [room],
            "circulation_candidates": [],
            "constraints": [],
            "walls": [],
            "openings": [],
            "adjacencies": [],
            "diagnostics": [],
            "status": ProposalStatus.REVIEW_REQUIRED,
        },
        deep=True,
    )


def spatial_review(
    proposal_id: str,
    placements: dict[str, tuple[float, float, float]],
) -> ReconstructionReview:
    decisions = [
        ReviewDecision(
            id="accept-spatial-proposal",
            kind=ReviewDecisionKind.ACCEPT_PROPOSAL,
            note="Accept human-reviewed spatial placement.",
        ),
        ReviewDecision(
            id="accept-spatial-wall-estimates",
            kind=ReviewDecisionKind.ACCEPT_ESTIMATE,
            target_entity_id="wall-defaults",
            note="Accept documented wall defaults.",
        ),
    ]
    for room_id, (x_mm, y_mm, rotation_degrees) in sorted(placements.items()):
        for field, value in (
            ("xMm", x_mm),
            ("yMm", y_mm),
            ("rotationDegrees", rotation_degrees),
        ):
            decisions.append(
                ReviewDecision(
                    id=f"override-{room_id}-{field}",
                    kind=ReviewDecisionKind.OVERRIDE_NUMERIC,
                    target_entity_id=room_id,
                    target_field=field,
                    numeric_value=value,
                    note="Human-reviewed blueprint placement.",
                )
            )
    return ReconstructionReview(
        review_id="review-spatial",
        proposal_id=proposal_id,
        status=ReviewStatus.ACCEPTED,
        reviewer="test-reviewer",
        reviewed_at=datetime(2026, 7, 31, tzinfo=UTC),
        decisions=decisions,
    )


def test_metric_units_reconcile_to_canonical_millimetres(client: TestClient) -> None:
    evidence = golden_evidence(client)
    assert reconcile_units(evidence).conversion_factor_to_mm == 1

    centimetres = evidence.model_copy(
        update={"units": evidence.units.model_copy(update={"detected_unit": UnitCandidate.CM})},
        deep=True,
    )
    metres = evidence.model_copy(
        update={"units": evidence.units.model_copy(update={"detected_unit": UnitCandidate.M})},
        deep=True,
    )
    assert reconcile_units(centimetres).conversion_factor_to_mm == 10
    assert reconcile_units(metres).conversion_factor_to_mm == 1000


def test_unresolved_unit_system_blocks_geometry(client: TestClient) -> None:
    evidence = golden_evidence(client).model_copy(deep=True)
    evidence.units.detected_unit = UnitCandidate.UNKNOWN
    proposal = create_reconstruction_proposal(evidence)

    assert proposal.unit_reconciliation.canonical_unit is None
    assert proposal.walls == []
    assert any(item.code == "UNRESOLVED_UNIT_SYSTEM" for item in proposal.diagnostics)


def test_imperial_units_use_exact_feet_to_millimetre_conversion(client: TestClient) -> None:
    evidence = golden_evidence(client).model_copy(deep=True)
    evidence.units.detected_unit = UnitCandidate.FT_IN
    room = evidence.rooms[0]
    assert room.printed_dimensions is not None
    room.printed_dimensions.units = UnitCandidate.FT_IN
    room.printed_dimensions.width = 11.0
    room.printed_dimensions.depth = 17.875

    units = reconcile_units(evidence)
    proposal = create_reconstruction_proposal(evidence)
    reconstructed = next(item for item in proposal.rooms if room.id in item.source_evidence_ids)

    assert units.canonical_unit == "mm"
    assert units.conversion_factor_to_mm == 304.8
    assert reconstructed.dimensions.side_a_mm.value == pytest.approx(3352.8)
    assert reconstructed.dimensions.side_b_mm.value == pytest.approx(5448.3)


def test_repeated_generic_labels_remain_distinct(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    dress_rooms = [room for room in proposal.rooms if room.normalized_label.value == "dress"]

    assert len(dress_rooms) == 2
    assert len({room.id for room in dress_rooms}) == 2
    assert all(room.identity_warnings for room in dress_rooms)


def test_dimensions_are_exact_but_axis_orientation_is_evidence_driven(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    living = next(room for room in proposal.rooms if room.normalized_label.value == "living")
    bed = next(room for room in proposal.rooms if room.normalized_label.value == "bedroom_1")

    assert {living.dimensions.side_a_mm.value, living.dimensions.side_b_mm.value} == {5120, 6480}
    assert living.dimensions.orientation_resolved
    assert not bed.dimensions.orientation_resolved
    assert bed.dimensions.selected_width_mm.value is None


def test_conflicting_associated_dimension_keeps_room_axes_unresolved(
    client: TestClient,
) -> None:
    evidence = golden_evidence(client).model_copy(deep=True)
    living = next(room for room in evidence.rooms if room.id.endswith("_living"))
    evidence.dimensions.append(
        DimensionEvidence(
            id="p0_conflicting_living_dimension",
            page_index=0,
            confidence=0.9,
            evidence_basis=[EvidenceBasis.VISIBLE_TEXT],
            raw_text="9999",
            parsed_value=9999,
            units=UnitCandidate.MM,
            likely_orientation=DimensionOrientation.HORIZONTAL,
            associated_room_ids=[living.id],
            parse_confidence=0.9,
        )
    )

    proposal = create_reconstruction_proposal(evidence)
    room = next(item for item in proposal.rooms if item.id.endswith("living"))
    assert room.dimensions.selected_width_mm.value is None
    assert room.dimensions.selected_width_mm.alternatives[0].value == 9999
    assert not room.required_for_promotion


def test_anchor_selection_is_scored_and_not_label_hardcoded(client: TestClient) -> None:
    evidence = golden_evidence(client).model_copy(deep=True)
    living = next(room for room in evidence.rooms if room.id.endswith("_living"))
    living.raw_label = "COMMON AREA"
    living.normalized_label = "common_area"
    proposal = create_reconstruction_proposal(evidence)

    assert proposal.coordinate_system.origin_anchor_room_id == "room-p0-p0-living"
    assert "confidence" in proposal.coordinate_system.origin_description


def test_same_evidence_produces_byte_stable_proposal(client: TestClient) -> None:
    evidence = golden_evidence(client)
    first = create_reconstruction_proposal(evidence).model_dump_json(by_alias=True)
    second = create_reconstruction_proposal(evidence).model_dump_json(by_alias=True)

    assert first == second


def test_golden_vertical_slice_leaves_unsupported_rooms_unresolved(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))

    assert sum(room.required_for_promotion for room in proposal.rooms) == 5
    assert sum(room.status.value == "UNRESOLVED" for room in proposal.rooms) == 20
    assert len(proposal.circulation_candidates) > 0
    assert all(
        "no final polygon" in candidate.notes[0] for candidate in proposal.circulation_candidates
    )


def test_constraints_are_explicit_and_no_overlap_is_checked(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))

    assert any(item.kind == ConstraintKind.ROOM_DIMENSION for item in proposal.constraints)
    assert any(item.kind == ConstraintKind.NO_OVERLAP for item in proposal.constraints)
    assert all(
        item.status == ConstraintStatus.SATISFIED
        for item in proposal.constraints
        if item.kind == ConstraintKind.NO_OVERLAP
    )


def test_canonical_walls_have_no_zero_or_duplicate_segments(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))

    assert len(proposal.walls) > 0
    assert sum(wall.classification == WallClassification.SHARED for wall in proposal.walls) == 4
    assert not any(
        item.severity == DiagnosticSeverity.BLOCKING for item in diagnose_walls(proposal.walls)
    )
    assert len(
        {(wall.start.x, wall.start.y, wall.end.x, wall.end.y) for wall in proposal.walls}
    ) == len(proposal.walls)


def test_wall_diagnostics_find_reversed_duplicates_and_near_parallel_spans(
    client: TestClient,
) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    base = proposal.walls[0]
    reversed_duplicate = base.model_copy(
        update={"id": "reversed-duplicate", "start": base.end, "end": base.start},
        deep=True,
    )
    if base.start.y == base.end.y:
        near = base.model_copy(
            update={
                "id": "near-parallel",
                "start": base.start.model_copy(update={"y": base.start.y + 100}),
                "end": base.end.model_copy(update={"y": base.end.y + 100}),
            },
            deep=True,
        )
    else:
        near = base.model_copy(
            update={
                "id": "near-parallel",
                "start": base.start.model_copy(update={"x": base.start.x + 100}),
                "end": base.end.model_copy(update={"x": base.end.x + 100}),
            },
            deep=True,
        )

    codes = {item.code for item in diagnose_walls([base, reversed_duplicate, near])}
    assert "DUPLICATE_WALL" in codes
    assert "NEAR_PARALLEL_WALL" in codes


def test_openings_retain_codes_but_not_invented_dimensions(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    d1 = next(
        opening
        for opening in proposal.openings
        if opening.code == "D1" and opening.required_for_promotion
    )

    assert d1.code == "D1"
    assert d1.selected_parent_wall_id is not None
    assert d1.width_mm.value is None
    assert d1.height_mm.value is None
    assert d1.required_for_promotion
    assert d1.parent_wall_candidates[0].score == 0.98
    assert [item.rank for item in d1.parent_wall_candidates] == list(
        range(1, len(d1.parent_wall_candidates) + 1)
    )


def test_provenance_is_field_level_and_estimates_are_explicit(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    living = next(room for room in proposal.rooms if room.normalized_label.value == "living")

    assert living.normalized_label.provenance.source_evidence_ids == ["p0_living"]
    assert living.dimensions.side_a_mm.provenance.derivation_kind.value == "DIRECT_EVIDENCE"
    assert living.placement.x_mm.provenance.derivation_kind.value == "DERIVED_FROM_ALIGNMENT"
    assert proposal.walls[0].thickness_mm.provenance.derivation_kind.value == "ESTIMATED"


def test_base_proposal_is_review_required_with_structured_blocker(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))

    assert proposal.status == ProposalStatus.REVIEW_REQUIRED
    assert any(item.code == "OPENING_DIMENSIONS_UNRESOLVED" for item in proposal.diagnostics)


def test_review_overlay_does_not_mutate_proposal(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    before = proposal.model_dump_json(by_alias=True)
    opening = next(item for item in proposal.openings if item.required_for_promotion)
    result = review_proposal(proposal, accepted_review(proposal.metadata.proposal_id, opening.id))

    assert result.promotion_ready
    assert result.effective_status == ProposalStatus.PROMOTABLE
    assert proposal.model_dump_json(by_alias=True) == before


def test_promotion_requires_explicit_acceptance_and_estimate_review(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    review = ReconstructionReview(
        review_id="draft",
        proposal_id=proposal.metadata.proposal_id,
        status=ReviewStatus.DRAFT,
        reviewer="test",
        reviewed_at=datetime(2026, 7, 16, tzinfo=UTC),
        decisions=[],
    )

    result = review_proposal(proposal, review)
    assert not result.promotion_ready
    assert {item.code for item in result.diagnostics}.issuperset(
        {"EXPLICIT_ACCEPTANCE_REQUIRED", "ESTIMATED_WALL_DEFAULTS_NOT_ACCEPTED"}
    )


def test_review_cannot_accept_a_structurally_empty_proposal(client: TestClient) -> None:
    evidence = golden_evidence(client).model_copy(deep=True)
    evidence.units.detected_unit = UnitCandidate.UNKNOWN
    proposal = create_reconstruction_proposal(evidence)
    review = ReconstructionReview(
        review_id="accept-empty",
        proposal_id=proposal.metadata.proposal_id,
        status=ReviewStatus.ACCEPTED,
        reviewer="test-reviewer",
        reviewed_at=datetime(2026, 7, 16, tzinfo=UTC),
        decisions=[
            ReviewDecision(
                id="accept",
                kind=ReviewDecisionKind.ACCEPT_PROPOSAL,
                note="Attempt to accept a proposal without reconstructable rooms.",
            ),
            ReviewDecision(
                id="accept-wall-estimates",
                kind=ReviewDecisionKind.ACCEPT_ESTIMATE,
                target_entity_id="wall-defaults",
                note="Accept documented wall defaults for this candidate.",
            ),
        ],
    )

    result = review_proposal(proposal, review)

    assert not result.promotion_ready
    assert {item.code for item in result.diagnostics}.issuperset(
        {"UNRESOLVED_UNIT_SYSTEM", "NO_RECONSTRUCTABLE_ROOMS"}
    )
    with pytest.raises(ValueError, match="NO_RECONSTRUCTABLE_ROOMS"):
        promote_proposal(proposal, review)


def test_spatial_review_requires_placement_for_each_dimensioned_room(
    client: TestClient,
) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    result = review_proposal(proposal, spatial_review(proposal.metadata.proposal_id, {}))

    assert not result.promotion_ready
    assert [item.code for item in result.diagnostics].count(
        "ROOM_PLACEMENT_REVIEW_REQUIRED"
    ) == 1


def test_spatial_review_generates_deterministic_preview_and_candidate(
    client: TestClient,
) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    room = proposal.rooms[0]
    side_a = room.dimensions.side_a_mm.value
    side_b = room.dimensions.side_b_mm.value
    assert side_a is not None and side_b is not None
    review = spatial_review(
        proposal.metadata.proposal_id,
        {room.id: (1250.0, 2750.0, 90.0)},
    )

    reviewed = review_proposal(proposal, review)
    preview = create_reviewed_proposal_preview(proposal, review)
    promoted = promote_proposal(proposal, review)

    assert reviewed.promotion_ready
    assert preview.floor_plan.rooms == promoted.candidate.rooms
    assert preview.floor_plan.walls == promoted.candidate.walls
    assert len(promoted.candidate.rooms) == 1
    assert len(promoted.candidate.walls) == 4
    assert promoted.candidate.rooms[0].polygon == [
        (1250.0, 2750.0),
        (1250.0 + side_b, 2750.0),
        (1250.0 + side_b, 2750.0 + side_a),
        (1250.0, 2750.0 + side_a),
    ]
    assert preview.floor_plan.diagnostics[0].code == (
        "UNVALIDATED_REVIEWED_SPATIAL_PREVIEW"
    )


def test_spatial_review_rejects_overlapping_room_placements(client: TestClient) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    original = proposal.rooms[0]
    duplicate = original.model_copy(
        update={
            "id": f"{original.id}-second",
            "source_evidence_ids": [f"{original.source_evidence_ids[0]}-second"],
        },
        deep=True,
    )
    proposal = proposal.model_copy(update={"rooms": [original, duplicate]}, deep=True)
    review = spatial_review(
        proposal.metadata.proposal_id,
        {
            original.id: (0.0, 0.0, 0.0),
            duplicate.id: (100.0, 100.0, 0.0),
        },
    )

    result = review_proposal(proposal, review)

    assert not result.promotion_ready
    assert any(item.code == "REVIEWED_ROOM_OVERLAP" for item in result.diagnostics)


def test_spatial_review_accepts_explicit_room_size_override(client: TestClient) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    room = proposal.rooms[0]
    review = spatial_review(
        proposal.metadata.proposal_id,
        {room.id: (250.0, 500.0, 0.0)},
    )
    review = review.model_copy(
        update={
            "decisions": [
                *review.decisions,
                ReviewDecision(
                    id="override-width",
                    kind=ReviewDecisionKind.OVERRIDE_NUMERIC,
                    target_entity_id=room.id,
                    target_field="widthMm",
                    numeric_value=4100.0,
                    note="Human-edited footprint width.",
                ),
                ReviewDecision(
                    id="override-depth",
                    kind=ReviewDecisionKind.OVERRIDE_NUMERIC,
                    target_entity_id=room.id,
                    target_field="depthMm",
                    numeric_value=3250.0,
                    note="Human-edited footprint depth.",
                ),
            ]
        },
        deep=True,
    )

    promoted = promote_proposal(proposal, review)

    assert promoted.candidate.rooms[0].polygon == [
        (250.0, 500.0),
        (4350.0, 500.0),
        (4350.0, 3750.0),
        (250.0, 3750.0),
    ]


def test_spatial_review_can_trace_an_incomplete_dimension_room(client: TestClient) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    source = proposal.rooms[0]
    incomplete = source.model_copy(
        update={
            "dimensions": source.dimensions.model_copy(
                update={
                    "side_b_mm": source.dimensions.side_b_mm.model_copy(
                        update={"value": None, "resolved": False},
                    ),
                    "selected_width_mm": source.dimensions.selected_width_mm.model_copy(
                        update={"value": None, "resolved": False},
                    ),
                    "selected_depth_mm": source.dimensions.selected_depth_mm.model_copy(
                        update={"value": None, "resolved": False},
                    ),
                    "raw_evidence": ["4′3″ WIDE UTILITY"],
                },
                deep=True,
            ),
        },
        deep=True,
    )
    proposal = proposal.model_copy(update={"rooms": [incomplete]}, deep=True)
    review = spatial_review(
        proposal.metadata.proposal_id,
        {incomplete.id: (100.0, 200.0, 0.0)},
    )
    review = review.model_copy(
        update={
            "decisions": [
                *review.decisions,
                ReviewDecision(
                    id="trace-utility-width",
                    kind=ReviewDecisionKind.OVERRIDE_NUMERIC,
                    target_entity_id=incomplete.id,
                    target_field="widthMm",
                    numeric_value=1295.4,
                    note="Human traced the printed utility width.",
                ),
                ReviewDecision(
                    id="trace-utility-depth",
                    kind=ReviewDecisionKind.OVERRIDE_NUMERIC,
                    target_entity_id=incomplete.id,
                    target_field="depthMm",
                    numeric_value=1800.0,
                    note="Human traced the missing utility depth.",
                ),
            ]
        },
        deep=True,
    )

    result = promote_proposal(proposal, review)

    assert result.candidate.rooms[0].polygon[2] == pytest.approx((1395.4, 2000.0))


def test_human_traced_missing_space_is_promoted_without_invented_evidence(
    client: TestClient,
) -> None:
    proposal = unplaced_dimensioned_proposal(client).model_copy(
        update={"rooms": []},
        deep=True,
    )
    review = spatial_review(proposal.metadata.proposal_id, {}).model_copy(
        update={
            "room_additions": [
                ReviewedRoomAddition(
                    id="manual-room-001",
                    name="Utility",
                    x_mm=100.0,
                    y_mm=200.0,
                    width_mm=1295.4,
                    depth_mm=1800.0,
                )
            ]
        },
        deep=True,
    )

    promoted = promote_proposal(proposal, review)

    assert promoted.candidate.rooms[0].name == "utility"
    assert promoted.candidate.rooms[0].polygon[2] == pytest.approx((1395.4, 2000.0))
    assert promoted.candidate.diagnostics[0].code == "HUMAN_TRACED_ROOM_FOOTPRINTS"
    assert "human-room-footprint:manual-room-001" in (
        promoted.manifest.accepted_assumption_ids
    )


def test_reviewed_structural_openings_preserve_preview_collider_geometry(
    client: TestClient,
) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    room = proposal.rooms[0]
    review = spatial_review(
        proposal.metadata.proposal_id,
        {room.id: (0.0, 0.0, 0.0)},
    )
    initial_preview = create_reviewed_proposal_preview(proposal, review)
    wall = initial_preview.floor_plan.walls[0]
    wall_length = ((wall.end[0] - wall.start[0]) ** 2 + (wall.end[1] - wall.start[1]) ** 2) ** 0.5
    review = review.model_copy(
        update={
            "opening_additions": [
                ReviewedOpeningAddition(
                    id="manual-opening-001",
                    kind="door",
                    wall_id=wall.id,
                    offset_mm=100.0,
                    width_mm=min(900.0, wall_length - 100.0),
                    height_mm=2100.0,
                    sill_height_mm=0.0,
                ),
                ReviewedOpeningAddition(
                    id="manual-opening-002",
                    kind="window",
                    wall_id=initial_preview.floor_plan.walls[1].id,
                    offset_mm=100.0,
                    width_mm=600.0,
                    height_mm=1000.0,
                    sill_height_mm=900.0,
                ),
                ReviewedOpeningAddition(
                    id="manual-opening-003",
                    kind="wall_opening",
                    wall_id=initial_preview.floor_plan.walls[2].id,
                    offset_mm=100.0,
                    width_mm=600.0,
                    height_mm=2100.0,
                    sill_height_mm=0.0,
                ),
            ]
        },
        deep=True,
    )

    preview = create_reviewed_proposal_preview(proposal, review)
    promoted = promote_proposal(proposal, review)

    assert preview.floor_plan.doors == promoted.candidate.doors
    assert preview.floor_plan.windows == promoted.candidate.windows
    assert preview.floor_plan.wall_openings == promoted.candidate.wall_openings
    assert len(promoted.candidate.doors) == 1
    assert len(promoted.candidate.windows) == 1
    assert len(promoted.candidate.wall_openings) == 1
    assert not any(item.id == "manual-opening-003" for item in promoted.candidate.doors)
    assert promoted.candidate.doors[0].wall_id == wall.id


def test_reviewed_manual_exterior_wall_and_exposed_edge_promote_deterministically(
    client: TestClient,
) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    room = proposal.rooms[0]
    review = spatial_review(proposal.metadata.proposal_id, {room.id: (0.0, 0.0, 0.0)}).model_copy(
        update={
            "wall_additions": [
                ReviewedWallAddition(
                    id="manual-wall-001",
                    start_x_mm=10_000.0,
                    start_y_mm=10_000.0,
                    end_x_mm=12_000.0,
                    end_y_mm=10_000.0,
                    thickness_mm=150.0,
                    height_mm=3_000.0,
                    classification=WallClassification.EXTERIOR,
                )
            ],
            "exterior_edge_additions": [
                ReviewedExteriorEdgeAddition(
                    id="exterior-edge-001",
                    wall_id="manual-wall-001",
                    space_name="Reviewed balcony",
                    classification="EXPOSED_EDGE",
                    access_opening_id=None,
                    curb_height_mm=150.0,
                    railing_height_mm=1100.0,
                )
            ],
        },
        deep=True,
    )

    result = review_proposal(proposal, review)
    promoted = promote_proposal(proposal, review)
    preview = create_reviewed_proposal_preview(proposal, review)

    assert result.promotion_ready
    candidate_wall = next(wall for wall in promoted.candidate.walls if wall.id == "manual-wall-001")
    assert candidate_wall.height == 150.0
    assert preview.floor_plan.walls == promoted.candidate.walls
    assert promoted.manifest.exterior_edges[0].wall_id == "manual-wall-001"
    assert "human-structural-wall:manual-wall-001" in promoted.manifest.accepted_assumption_ids


def test_reviewed_exterior_edge_rejects_a_non_exterior_wall(client: TestClient) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    room = proposal.rooms[0]
    review = spatial_review(proposal.metadata.proposal_id, {room.id: (0.0, 0.0, 0.0)}).model_copy(
        update={
            "wall_additions": [
                ReviewedWallAddition(
                    id="manual-wall-001",
                    start_x_mm=10_000.0,
                    start_y_mm=10_000.0,
                    end_x_mm=12_000.0,
                    end_y_mm=10_000.0,
                    thickness_mm=150.0,
                    height_mm=3_000.0,
                    classification=WallClassification.PARTITION,
                )
            ],
            "exterior_edge_additions": [
                ReviewedExteriorEdgeAddition(
                    id="exterior-edge-001",
                    wall_id="manual-wall-001",
                    space_name="Not a balcony",
                    classification="EXPOSED_EDGE",
                    access_opening_id=None,
                    curb_height_mm=150.0,
                    railing_height_mm=1100.0,
                )
            ],
        },
        deep=True,
    )

    result = review_proposal(proposal, review)

    assert not result.promotion_ready
    assert any(item.code == "REVIEWED_EXTERIOR_EDGE_NOT_EXTERIOR" for item in result.diagnostics)


def test_reviewed_opening_outside_wall_is_blocked(client: TestClient) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    room = proposal.rooms[0]
    review = spatial_review(
        proposal.metadata.proposal_id,
        {room.id: (0.0, 0.0, 0.0)},
    )
    wall = create_reviewed_proposal_preview(proposal, review).floor_plan.walls[0]
    review = review.model_copy(
        update={
            "opening_additions": [
                ReviewedOpeningAddition(
                    id="manual-opening-001",
                    kind="door",
                    wall_id=wall.id,
                    offset_mm=1_000_000.0,
                    width_mm=900.0,
                    height_mm=2100.0,
                    sill_height_mm=0.0,
                )
            ]
        },
        deep=True,
    )

    result = review_proposal(proposal, review)

    assert not result.promotion_ready
    assert any(
        item.code == "REVIEWED_OPENING_EXCEEDS_WALL_LENGTH"
        for item in result.diagnostics
    )


def test_review_blocks_opening_that_exceeds_parent_wall(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    opening = next(item for item in proposal.openings if item.required_for_promotion)
    review = accepted_review(proposal.metadata.proposal_id, opening.id)
    oversized = [
        decision.model_copy(update={"numeric_value": 1_000_000})
        if decision.target_field == "widthMm"
        else decision
        for decision in review.decisions
    ]
    review = review.model_copy(update={"decisions": oversized})

    result = review_proposal(proposal, review)
    assert not result.promotion_ready
    assert any(item.code == "OPENING_EXCEEDS_WALL_LENGTH" for item in result.diagnostics)


def test_review_cannot_drop_a_required_opening_to_force_promotion(
    client: TestClient,
) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    opening = next(item for item in proposal.openings if item.required_for_promotion)
    review = accepted_review(proposal.metadata.proposal_id, opening.id)
    review = review.model_copy(
        update={
            "decisions": [
                *review.decisions,
                ReviewDecision(
                    id="reject-required",
                    kind=ReviewDecisionKind.REJECT_CANDIDATE,
                    target_entity_id=opening.id,
                    note="Attempt to remove a required blocker.",
                ),
            ]
        }
    )

    result = review_proposal(proposal, review)
    assert not result.promotion_ready
    assert any(item.code == "REQUIRED_CANDIDATE_REJECTED" for item in result.diagnostics)


def test_successful_promotion_creates_new_floorplan_candidate(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    opening = next(item for item in proposal.openings if item.required_for_promotion)
    result = promote_proposal(proposal, accepted_review(proposal.metadata.proposal_id, opening.id))

    assert result.candidate.units == "mm"
    assert len(result.candidate.rooms) == 5
    assert len(result.candidate.walls) == len(proposal.walls)
    assert len(result.candidate.doors) == 1
    assert result.manifest.proposal_id == proposal.metadata.proposal_id
    assert result.manifest.candidate_id != "golden"


def test_golden_evaluation_is_translation_invariant(client: TestClient) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    baseline = evaluate_golden_reconstruction(proposal)
    shifted_rooms = []
    for room in proposal.rooms:
        placement = room.placement.model_copy(deep=True)
        if placement.x_mm.value is not None:
            placement.x_mm.value += 50_000
        if placement.y_mm.value is not None:
            placement.y_mm.value -= 20_000
        shifted_rooms.append(room.model_copy(update={"placement": placement}, deep=True))
    shifted = proposal.model_copy(update={"rooms": shifted_rooms}, deep=True)
    result = evaluate_golden_reconstruction(shifted)

    assert result.placement.median_centroid_error_mm == pytest.approx(
        baseline.placement.median_centroid_error_mm
    )
    assert result.placement.maximum_centroid_error_mm == pytest.approx(
        baseline.placement.maximum_centroid_error_mm
    )


def test_reconstruction_does_not_load_golden_benchmark(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    import app.evaluation.reconstruction_evaluator as evaluator

    monkeypatch.setattr(
        evaluator,
        "load_golden_reconstruction_benchmark",
        lambda: (_ for _ in ()).throw(AssertionError("benchmark loaded")),
    )

    proposal = create_reconstruction_proposal(golden_evidence(client))
    assert proposal.rooms


def test_proposal_schema_forbids_unknown_fields(client: TestClient) -> None:
    evidence = golden_evidence(client)
    payload = {"evidence": evidence.model_dump(mode="json", by_alias=True), "unexpected": True}

    with pytest.raises(ValidationError):
        ProposalCreateRequest.model_validate(payload)


def test_proposal_endpoints_and_structured_promotion_failure(client: TestClient) -> None:
    evidence = golden_evidence(client)
    created = client.post(
        "/api/plans/reconstruction-proposals",
        json={"evidence": evidence.model_dump(mode="json", by_alias=True)},
    )
    assert created.status_code == 200
    proposal = created.json()

    evaluated = client.post(
        "/api/plans/reconstruction-proposals/evaluate-golden",
        json=proposal,
    )
    assert evaluated.status_code == 200
    assert evaluated.json()["placement"]["matchedCount"] == 5

    review = {
        "version": "1.0",
        "reviewId": "draft",
        "proposalId": proposal["metadata"]["proposalId"],
        "status": "DRAFT",
        "reviewer": "api-test",
        "reviewedAt": "2026-07-16T00:00:00Z",
        "decisions": [],
    }
    reviewed = client.post(
        "/api/plans/reconstruction-proposals/review",
        json={"proposal": proposal, "review": review},
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["promotionReady"] is False

    failed = client.post(
        "/api/plans/reconstruction-proposals/promote",
        json={"proposal": proposal, "review": review},
    )
    assert failed.status_code == 409
    assert failed.json()["detail"]["code"] == "PROPOSAL_NOT_PROMOTABLE"


def test_successful_deterministic_mock_promotion_endpoint(client: TestClient) -> None:
    evidence = golden_evidence(client)
    created = client.post(
        "/api/plans/reconstruction-proposals",
        json={"evidence": evidence.model_dump(mode="json", by_alias=True)},
    )
    proposal = create_reconstruction_proposal(evidence)
    opening = next(item for item in proposal.openings if item.required_for_promotion)
    review = accepted_review(proposal.metadata.proposal_id, opening.id)

    promoted = client.post(
        "/api/plans/reconstruction-proposals/promote",
        json={
            "proposal": created.json(),
            "review": review.model_dump(mode="json", by_alias=True),
        },
    )

    assert promoted.status_code == 200
    assert promoted.json()["candidate"]["units"] == "mm"
    assert promoted.json()["manifest"]["candidateId"].startswith("candidate-")


def test_reviewed_spatial_preview_endpoint_returns_renderable_geometry(
    client: TestClient,
) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    room = proposal.rooms[0]
    review = spatial_review(
        proposal.metadata.proposal_id,
        {room.id: (500.0, 750.0, 0.0)},
    )

    response = client.post(
        "/api/plans/reconstruction-proposals/review-preview",
        json={
            "proposal": proposal.model_dump(mode="json", by_alias=True),
            "review": review.model_dump(mode="json", by_alias=True),
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["floorPlan"]["units"] == "mm"
    assert len(body["floorPlan"]["rooms"]) == 1
    assert len(body["floorPlan"]["walls"]) == 4


def test_reviewed_spatial_preview_endpoint_reports_incomplete_placement(
    client: TestClient,
) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    review = spatial_review(proposal.metadata.proposal_id, {})

    response = client.post(
        "/api/plans/reconstruction-proposals/review-preview",
        json={
            "proposal": proposal.model_dump(mode="json", by_alias=True),
            "review": review.model_dump(mode="json", by_alias=True),
        },
    )

    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "REVIEW_PREVIEW_UNAVAILABLE"
    assert "ROOM_PLACEMENT_REVIEW_REQUIRED" in response.json()["detail"]["message"]


def test_wall_only_preview_allows_opening_review_without_bypassing_promotion(
    client: TestClient,
) -> None:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    original = proposal.model_dump_json()
    opening = next(item for item in proposal.openings if item.required_for_promotion)
    review = accepted_review(proposal.metadata.proposal_id, opening.id)
    review = review.model_copy(update={"decisions": review.decisions[:2]}, deep=True)
    original_review = review.model_dump_json()
    body = {
        "proposal": proposal.model_dump(mode="json", by_alias=True),
        "review": review.model_dump(mode="json", by_alias=True),
        "wallsOnly": True,
    }
    response = client.post("/api/plans/reconstruction-proposals/review-preview", json=body)
    assert response.status_code == 200
    assert response.json()["floorPlan"]["walls"]
    assert response.json()["floorPlan"]["doors"] == []
    assert response.json()["floorPlan"]["windows"] == []
    assert not review_proposal(proposal, review).promotion_ready
    with pytest.raises(ValueError, match="OPENING_DIMENSIONS_UNRESOLVED"):
        promote_proposal(proposal, review)
    body["wallsOnly"] = False
    assert (
        client.post("/api/plans/reconstruction-proposals/review-preview", json=body).status_code
        == 409
    )
    assert proposal.model_dump_json() == original
    assert review.model_dump_json() == original_review


def linked_opening_review(
    client: TestClient,
) -> tuple[ReconstructionProposal, ReconstructionReview]:
    proposal = create_reconstruction_proposal(golden_evidence(client))
    opening = next(item for item in proposal.openings if item.required_for_promotion)
    assert opening.selected_parent_wall_id is not None
    review = accepted_review(proposal.metadata.proposal_id, opening.id)
    review = review.model_copy(
        update={
            "decisions": review.decisions[:2],
            "opening_additions": [
                ReviewedOpeningAddition(
                    id="measured-door",
                    kind="door",
                    code=opening.code,
                    source_opening_candidate_id=opening.id,
                    wall_id=opening.selected_parent_wall_id,
                    offset_mm=200,
                    width_mm=900,
                    height_mm=2100,
                    sill_height_mm=0,
                )
            ],
        },
        deep=True,
    )
    return proposal, review


def test_measured_suggestion_replaces_required_opening_once_and_roundtrips(
    client: TestClient,
) -> None:
    proposal, review = linked_opening_review(client)
    original = proposal.model_dump_json()
    restored = ReconstructionReview.model_validate_json(review.model_dump_json())
    assert review_proposal(proposal, restored).promotion_ready
    promoted = promote_proposal(proposal, restored)
    preview = create_reviewed_proposal_preview(proposal, restored)
    assert [door.id for door in promoted.candidate.doors] == ["measured-door"]
    assert promoted.candidate.doors == preview.floor_plan.doors
    assert proposal.model_dump_json() == original
    assert proposal.openings[0].offset_mm.value is None


@pytest.mark.parametrize("problem", ["unknown", "duplicate", "kind", "wall", "width", "height"])
def test_bad_measured_suggestion_cannot_resolve_required_opening(
    client: TestClient, problem: str
) -> None:
    proposal, review = linked_opening_review(client)
    opening = review.opening_additions[0]
    cases: dict[str, dict[str, object]] = {
        "unknown": {"source_opening_candidate_id": "missing"},
        "kind": {"kind": "window"},
        "wall": {"wall_id": "missing"},
        "width": {"width_mm": 100000},
        "height": {"height_mm": 100000},
    }
    updates = cases.get(problem, {})
    additions = [opening.model_copy(update=updates)]
    if problem == "duplicate":
        additions.append(opening.model_copy(update={"id": "second", "offset_mm": 1500}))
    review = review.model_copy(update={"opening_additions": additions})
    assert not review_proposal(proposal, review).promotion_ready
    with pytest.raises(ValueError):
        promote_proposal(proposal, review)


def test_added_opening_overlapping_original_numeric_review_blocks_build(
    client: TestClient,
) -> None:
    proposal, linked = linked_opening_review(client)
    source_id = linked.opening_additions[0].source_opening_candidate_id
    assert source_id is not None
    review = accepted_review(proposal.metadata.proposal_id, source_id)
    review = review.model_copy(update={"opening_additions": [
        linked.opening_additions[0].model_copy(update={"source_opening_candidate_id": None})
    ]})
    result = review_proposal(proposal, review)
    assert not result.promotion_ready
    assert "REVIEWED_OPENINGS_OVERLAP" in {item.code for item in result.diagnostics}


def test_wall_only_preview_still_requires_valid_room_placement(client: TestClient) -> None:
    proposal = unplaced_dimensioned_proposal(client)
    review = spatial_review(proposal.metadata.proposal_id, {})
    with pytest.raises(ValueError, match="ROOM_PLACEMENT_REVIEW_REQUIRED"):
        create_reviewed_proposal_preview(proposal, review, walls_only=True)
