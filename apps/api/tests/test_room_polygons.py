"""Synthetic human outlines, not reconstructed measurements or an accuracy benchmark."""

from copy import deepcopy

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.domain.reconstruction import (
    ReconstructionProposal,
    ReconstructionReview,
    ReviewedOpeningAddition,
    ReviewedRoomAddition,
)
from app.domain.room_polygons import polygon_bounds, polygons_overlap, validate_room_polygon
from app.services.reconstruction import (
    create_reconstruction_proposal,
    create_reviewed_proposal_preview,
    promote_proposal,
    review_proposal,
)
from tests.test_reconstruction_accuracy import AccuracyCase, evidence_for, review_for

L_SHAPE = [(0., 0.), (6000., 0.), (6000., 2000.), (2000., 2000.),
           (2000., 6000.), (0., 6000.)]
NOTCH = [(2000., 2000.), (6000., 2000.), (6000., 6000.), (2000., 6000.)]


def outline(points: list[tuple[float, float]], target: str | None = None,
            id: str = "outline") -> ReviewedRoomAddition:
    x1, y1, x2, y2 = polygon_bounds(points)
    return ReviewedRoomAddition(id=id, name="Synthetic L room", x_mm=x1, y_mm=y1,
                                width_mm=x2 - x1, depth_mm=y2 - y1,
                                polygon_mm=points, source_room_candidate_id=target)


def proposal_and_review() -> tuple[ReconstructionProposal, ReconstructionReview]:
    case = AccuracyCase.model_validate({
        "name": "reviewed-L", "unit": "mm", "factor": 1, "expected_walls": 6,
        "rooms": [{"id": "room", "label": "Living", "dimensions": None,
                   "review": [0, 0, 6000, 6000, 0]}], "openings": [],
    })
    proposal = create_reconstruction_proposal(evidence_for(case))
    review = review_for(case, proposal)
    # The outline itself resolves an unplaced, undimensioned source room.
    review.decisions = [d for d in review.decisions if d.target_entity_id != proposal.rooms[0].id]
    review.room_additions = [outline(L_SHAPE, proposal.rooms[0].id)]
    return proposal, review


def test_outline_preview_promotion_identity_and_immutability() -> None:
    proposal, review = proposal_and_review()
    snapshot = proposal.model_dump_json(), review.model_dump_json()
    assert review_proposal(proposal, review).promotion_ready
    result = promote_proposal(proposal, review)
    assert result.candidate.rooms[0].id == proposal.rooms[0].id
    assert result.candidate.rooms[0].name == proposal.rooms[0].normalized_label.value
    assert result.candidate.rooms[0].polygon == L_SHAPE
    assert len(result.candidate.walls) == 6
    for walls_only in (False, True):
        preview = create_reviewed_proposal_preview(proposal, review, walls_only=walls_only)
        assert preview.floor_plan.rooms == result.candidate.rooms
        assert preview.floor_plan.walls == result.candidate.walls
    assert promote_proposal(proposal, review).candidate == result.candidate
    assert (proposal.model_dump_json(), review.model_dump_json()) == snapshot
    assert ReconstructionReview.model_validate_json(review.model_dump_json()) == review


def test_notch_room_is_not_overlap_and_shared_walls_are_emitted_once() -> None:
    proposal, review = proposal_and_review()
    review.room_additions.append(outline(NOTCH, id="notch-room"))
    result = promote_proposal(proposal, review)
    assert len(result.candidate.rooms) == 2
    assert len(result.candidate.walls) == 8
    spans = {tuple(sorted((wall.start, wall.end))) for wall in result.candidate.walls}
    assert len(spans) == 8


def test_actual_interior_overlap_blocks_promotion() -> None:
    proposal, review = proposal_and_review()
    points = [(1000., 1000.), (4000., 1000.), (4000., 4000.), (1000., 4000.)]
    review.room_additions.append(outline(points, id="overlap"))
    result = review_proposal(proposal, review)
    assert not result.promotion_ready
    assert any(d.code == "REVIEWED_ROOM_OVERLAP" for d in result.diagnostics)
    with pytest.raises(ValueError, match="REVIEWED_ROOM_OVERLAP"):
        promote_proposal(proposal, review)


@pytest.mark.parametrize("points", [
    [(0., 0.), (1000., 0.), (1000., 1000.), (0., 1000.), (0., 0.)],
    [(0., 0.), (40., 0.), (40., 1000.), (0., 1000.)],
    [(0., 0.), (500., 0.), (1000., 0.), (1000., 1000.), (0., 1000.)],
    [(-1., 0.), (1000., 0.), (1000., 1000.), (-1., 1000.)],
    [(0., 0.), (float("nan"), 0.), (1000., 1000.), (0., 1000.)],
    [(0., 0.), (4000., 0.), (4000., 4000.), (1000., 4000.), (1000., 1000.),
     (5000., 1000.), (5000., 5000.), (0., 5000.)],  # crossing orthogonal edges
])
def test_invalid_outlines_are_rejected_at_boundary(points: list[tuple[float, float]]) -> None:
    with pytest.raises((ValueError, ValidationError)):
        outline(points)


def test_unknown_duplicate_rejected_and_conflicting_outline_targets_block() -> None:
    proposal, review = proposal_and_review()
    foreign = review.model_copy(deep=True)
    foreign.room_additions = [outline(L_SHAPE, "foreign-room")]
    assert any(d.code == "INVALID_ROOM_OUTLINE_TARGET"
               for d in review_proposal(proposal, foreign).diagnostics)
    duplicate = review.model_copy(deep=True)
    duplicate.room_additions.append(outline(L_SHAPE, proposal.rooms[0].id, id="second"))
    assert any(d.code == "INVALID_ROOM_OUTLINE_TARGET"
               for d in review_proposal(proposal, duplicate).diagnostics)
    conflict = review.model_copy(deep=True)
    conflict.room_additions[0].id = proposal.rooms[0].id
    assert any(d.code == "REVIEW_ADDITION_ID_CONFLICT"
               for d in review_proposal(proposal, conflict).diagnostics)


def test_bounds_cannot_silently_disagree_with_outline() -> None:
    data = outline(L_SHAPE).model_dump()
    data["width_mm"] = 5000
    with pytest.raises(ValidationError, match="Outline bounds"):
        ReviewedRoomAddition.model_validate(data)


def test_corner_winding_preserves_area_and_notch() -> None:
    validate_room_polygon(list(reversed(L_SHAPE)))
    assert not polygons_overlap(L_SHAPE, NOTCH)
    assert not polygons_overlap(list(reversed(L_SHAPE)), NOTCH)
    assert polygons_overlap(L_SHAPE, deepcopy(L_SHAPE))


def test_required_opening_is_relinked_to_reviewed_notch_wall() -> None:
    case = AccuracyCase.model_validate({
        "name": "L-with-door", "unit": "mm", "factor": 1, "expected_walls": 6,
        "rooms": [{"id": "room", "label": "Living", "dimensions": [6000, 6000],
                   "review": [0, 0, 6000, 6000, 0]}],
        "openings": [{"id": "door", "code": "D1", "kind": "door", "rooms": ["room"]}],
    })
    proposal = create_reconstruction_proposal(evidence_for(case))
    proposal.openings[0].required_for_promotion = True
    review = review_for(case, proposal)
    review.room_additions = [outline(L_SHAPE, proposal.rooms[0].id)]
    assert any(d.code == "ROOM_OUTLINE_OPENING_REVIEW_REQUIRED"
               for d in review_proposal(proposal, review).diagnostics)
    preview = create_reviewed_proposal_preview(proposal, review, walls_only=True).floor_plan
    wall = next(w for w in preview.walls if w.start == (2000, 2000) and w.end == (2000, 6000))
    review.opening_additions = [ReviewedOpeningAddition(
        id="reviewed-door", kind="door", code="D1",
        source_opening_candidate_id=proposal.openings[0].id,
        wall_id=wall.id, offset_mm=500, width_mm=900, height_mm=2100, sill_height_mm=0,
    )]
    result = promote_proposal(proposal, review)
    assert result.candidate.doors[0].wall_id == wall.id
    preview = create_reviewed_proposal_preview(proposal, review).floor_plan
    assert preview.doors == result.candidate.doors


def test_unknown_units_still_block_with_a_reviewed_outline() -> None:
    proposal, review = proposal_and_review()
    proposal.unit_reconciliation.canonical_unit = None
    proposal.unit_reconciliation.conversion_factor_to_mm = None
    result = review_proposal(proposal, review)
    assert not result.promotion_ready
    assert any(d.code == "UNRESOLVED_UNIT_SYSTEM" for d in result.diagnostics)


def test_polygon_http_contract_and_invalid_outline_rejection(client: TestClient) -> None:
    proposal, review = proposal_and_review()
    payload = {"proposal": proposal.model_dump(mode="json", by_alias=True),
               "review": review.model_dump(mode="json", by_alias=True)}
    response = client.post("/api/plans/reconstruction-proposals/promote", json=payload)
    assert response.status_code == 200
    assert response.json()["candidate"]["rooms"][0]["polygon"] == [list(p) for p in L_SHAPE]
    payload["review"]["roomAdditions"][0]["polygonMm"][2][0] = 6100
    invalid = client.post("/api/plans/reconstruction-proposals/promote", json=payload)
    assert invalid.status_code == 422


@pytest.mark.parametrize("points", [
    [(0., 0.), (4000., 0.), (2000., 4000.)],
    [(0., 0.), (4000., 0.), (3000., 4000.), (0., 4000.)],
    [(0., 0.), (3000., 0.), (3300., 750.), (3400., 1500.),
     (3300., 2250.), (3000., 3000.), (0., 3000.)],
])
def test_reviewed_angled_and_sampled_curved_boundaries_promote_exactly(
    points: list[tuple[float, float]],
) -> None:
    proposal, review = proposal_and_review()
    review.room_additions = [outline(points, proposal.rooms[0].id)]
    validate_room_polygon(points)
    result = promote_proposal(proposal, review)
    assert result.candidate.rooms[0].polygon == points
    expected = {tuple(sorted((a, b)))
                for a, b in zip(points, points[1:] + points[:1], strict=True)}
    assert {tuple(sorted((w.start, w.end))) for w in result.candidate.walls} == expected
    preview = create_reviewed_proposal_preview(proposal, review)
    assert preview.floor_plan.walls == result.candidate.walls
    assert ReconstructionReview.model_validate_json(review.model_dump_json()) == review


def test_diagonal_shared_spans_are_split_once_and_do_not_overlap_rooms() -> None:
    from app.domain.reviewed_wall_spans import diagonal_wall_spans
    left = [(0., 0.), (2000., 0.), (4000., 4000.), (0., 4000.)]
    right = [(2000., 0.), (5000., 0.), (5000., 2000.), (3000., 2000.)]
    assert not polygons_overlap(left, right)
    assert polygons_overlap(left, [(2000., 1000.), (4500., 1000.), (4500., 3000.)])
    spans = diagonal_wall_spans([("left", left), ("right", right)])
    assert spans == [((2000., 0.), (3000., 2000.), ["left", "right"]),
                     ((3000., 2000.), (4000., 4000.), ["left"])]
