"""Synthetic evidence/review cases; no benchmark coordinates enter source interpretation."""

from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

import pytest
from pydantic import BaseModel, ConfigDict

from app.domain.evidence import (
    AdjacencyCandidate,
    ArchitecturalEvidence,
    DrawingEvidence,
    EvidenceBasis,
    ExtractionMetadata,
    ImageRegion,
    OpeningEvidence,
    OpeningKind,
    PreprocessingTransform,
    PrintedDimensions,
    RelationshipKind,
    RoomEvidence,
    SourceEvidence,
    SourcePage,
    SourceType,
    UnitCandidate,
    UnitEvidence,
)
from app.domain.reconstruction import (
    ConstraintKind,
    ReconstructionProposal,
    ReconstructionReview,
    ReviewDecision,
    ReviewDecisionKind,
    ReviewedOpeningAddition,
    ReviewStatus,
)
from app.services.reconstruction import (
    create_reconstruction_proposal,
    create_reviewed_proposal_preview,
    promote_proposal,
    review_proposal,
)


class FixtureModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class FixtureRoom(FixtureModel):
    id: str
    label: str
    dimensions: tuple[float, float] | None
    region: tuple[float, float, float, float] | None = None
    page: int = 0
    review: tuple[float, float, float, float, Literal[0, 90, 180, 270]]


class FixtureOpening(FixtureModel):
    id: str
    code: str | None
    kind: OpeningKind
    rooms: list[str]
    region: tuple[float, float, float, float] | None = None
    page: int = 0
    wall: tuple[tuple[float, float], tuple[float, float]] | None = None
    span: tuple[float, float, float, float] | None = None


class AccuracyCase(FixtureModel):
    name: str
    unit: UnitCandidate
    factor: float | None
    blocking: str | None = None
    expected_walls: int
    rooms: list[FixtureRoom]
    openings: list[FixtureOpening]


class AccuracySuite(FixtureModel):
    description: str
    cases: list[AccuracyCase]


SUITE = AccuracySuite.model_validate_json(
    (Path(__file__).parent / "fixtures/reconstruction_accuracy.json").read_text(encoding="utf-8")
)
DATE = datetime(2026, 10, 6, tzinfo=UTC)


def region(values: tuple[float, float, float, float] | None) -> ImageRegion | None:
    if not values:
        return None
    return ImageRegion(x=values[0], y=values[1], width=values[2], height=values[3])


def evidence_for(case: AccuracyCase) -> ArchitecturalEvidence:
    page_count = max(room.page for room in case.rooms) + 1
    return ArchitecturalEvidence(
        source=SourceEvidence(
            filename=f"synthetic-{case.name}.png",
            source_type=SourceType.PNG,
            pages=[
                SourcePage(
                    page_index=page,
                    image_width=1000,
                    image_height=1000,
                    source_type=SourceType.PNG,
                    preprocessing=PreprocessingTransform(
                        original_width=1000,
                        original_height=1000,
                        processed_width=1000,
                        processed_height=1000,
                        scale_factor=1,
                        applied_transformations=[],
                    ),
                )
                for page in range(page_count)
            ],
        ),
        drawing=DrawingEvidence(title=case.name, confidence=1),
        units=UnitEvidence(
            detected_unit=case.unit,
            confidence=1,
            source_evidence_description="Explicitly authored synthetic unit case.",
        ),
        rooms=[
            RoomEvidence(
                id=room.id,
                raw_label=room.label,
                page_index=room.page,
                confidence=1,
                evidence_basis=[EvidenceBasis.VISIBLE_TEXT],
                approximate_region=region(room.region),
                printed_dimensions=PrintedDimensions(
                    raw=f"Synthetic {room.dimensions}",
                    width=room.dimensions[0],
                    depth=room.dimensions[1],
                    units=case.unit,
                    parse_confidence=1,
                )
                if room.dimensions
                else None,
            )
            for room in case.rooms
        ],
        openings=[
            OpeningEvidence(
                id=item.id,
                page_index=item.page,
                confidence=1,
                kind=item.kind,
                raw_architectural_code=item.code,
                normalized_code=item.code,
                associated_room_ids=item.rooms,
                approximate_region=region(item.region),
                evidence_basis=[EvidenceBasis.VISIBLE_SYMBOL],
            )
            for item in case.openings
        ],
        adjacency_candidates=[
            AdjacencyCandidate(
                id=f"adjacency-{item.id}",
                page_index=item.page,
                confidence=1,
                source_room_evidence_id=item.rooms[0],
                target_room_evidence_id=item.rooms[1],
                supporting_opening_evidence_id=item.id,
                relationship_kind=RelationshipKind.SLIDING_CONNECTION
                if item.kind == OpeningKind.SLIDING_DOOR
                else RelationshipKind.DOOR_CONNECTION,
                evidence_basis=[EvidenceBasis.VISIBLE_SYMBOL],
            )
            for item in case.openings
            if len(item.rooms) == 2
        ],
        extraction_metadata=ExtractionMetadata(
            provider="manual_json",
            model_identifier="authored-synthetic-fixture",
            prompt_version="synthetic-accuracy-v1",
            extraction_timestamp=DATE,
            pages_extracted=page_count,
            merge_strategy="Explicitly authored page identities.",
        ),
    )


def review_for(case: AccuracyCase, proposal: ReconstructionProposal) -> ReconstructionReview:
    decisions = [
        ReviewDecision(
            id="accept",
            kind=ReviewDecisionKind.ACCEPT_PROPOSAL,
            note="Explicit review of authored synthetic geometry.",
        ),
        ReviewDecision(
            id="walls",
            kind=ReviewDecisionKind.ACCEPT_ESTIMATE,
            target_entity_id="wall-defaults",
            note="Accept documented wall estimates.",
        ),
    ]
    for room in case.rooms:
        candidate = next(item for item in proposal.rooms if room.id in item.source_evidence_ids)
        for field, value in zip(
            ("xMm", "yMm", "widthMm", "depthMm", "rotationDegrees"), room.review, strict=True
        ):
            decisions.append(
                ReviewDecision(
                    id=f"{room.id}-{field}",
                    kind=ReviewDecisionKind.OVERRIDE_NUMERIC,
                    target_entity_id=candidate.id,
                    target_field=field,
                    numeric_value=value,
                    note="Authored human review, not extracted coordinates.",
                )
            )
    return ReconstructionReview(
        review_id=f"review-{case.name}",
        proposal_id=proposal.metadata.proposal_id,
        reviewed_at=DATE,
        reviewer="synthetic-qa",
        status=ReviewStatus.ACCEPTED,
        decisions=decisions,
    )


@pytest.mark.parametrize("case", SUITE.cases, ids=lambda case: case.name)
def test_synthetic_proposals_preserve_units_identity_and_unknown_apertures(
    case: AccuracyCase,
) -> None:
    evidence = evidence_for(case)
    snapshot = evidence.model_dump_json()
    proposal = create_reconstruction_proposal(evidence)
    assert proposal.model_dump_json() == create_reconstruction_proposal(evidence).model_dump_json()
    assert evidence.model_dump_json() == snapshot
    assert proposal.unit_reconciliation.conversion_factor_to_mm == case.factor
    assert len(proposal.rooms) == len(case.rooms)
    assert len(proposal.openings) == len(case.openings)
    for room in case.rooms:
        candidate = next(item for item in proposal.rooms if room.id in item.source_evidence_ids)
        if room.dimensions and case.factor:
            assert candidate.dimensions.side_a_mm.value == pytest.approx(
                room.dimensions[0] * case.factor
            )
            assert candidate.dimensions.side_b_mm.value == pytest.approx(
                room.dimensions[1] * case.factor
            )
    for item in case.openings:
        opening_candidate = next(
            opening
            for opening in proposal.openings
            if item.id in opening.provenance.source_evidence_ids
        )
        assert opening_candidate.code == item.code
        assert opening_candidate.kind == item.kind
        assert opening_candidate.width_mm.value is None
        assert opening_candidate.offset_mm.value is None
        assert opening_candidate.height_mm.value is None
    assert len({item.id for item in proposal.openings}) == len(case.openings)


@pytest.mark.parametrize("case", SUITE.cases, ids=lambda case: case.name)
def test_explicit_review_preview_and_promotion_match_known_synthetic_structure(
    case: AccuracyCase,
) -> None:
    proposal = create_reconstruction_proposal(evidence_for(case))
    review = review_for(case, proposal)
    if case.blocking:
        result = review_proposal(proposal, review)
        assert not result.promotion_ready
        assert case.blocking in {item.code for item in result.diagnostics}
        with pytest.raises(ValueError, match=case.blocking):
            promote_proposal(proposal, review)
        with pytest.raises(ValueError, match=case.blocking):
            create_reviewed_proposal_preview(proposal, review, walls_only=True)
        return
    guide = create_reviewed_proposal_preview(proposal, review, walls_only=True)
    assert guide is not None
    assert len(guide.floor_plan.walls) == case.expected_walls
    for item in case.openings:
        assert item.wall is not None and item.span is not None
        wall = next(
            wall for wall in guide.floor_plan.walls if {wall.start, wall.end} == set(item.wall)
        )
        opening_candidate = next(
            opening
            for opening in proposal.openings
            if item.id in opening.provenance.source_evidence_ids
        )
        review.opening_additions.append(
            ReviewedOpeningAddition(
                id=f"measured-{item.id}",
                source_opening_candidate_id=opening_candidate.id,
                kind=item.kind.value,
                code=item.code,
                wall_id=wall.id,
                offset_mm=item.span[0],
                width_mm=item.span[1],
                height_mm=item.span[2],
                sill_height_mm=item.span[3],
            )
        )
    review_snapshot = review.model_dump_json()
    proposal_snapshot = proposal.model_dump_json()
    promoted = promote_proposal(proposal, review)
    preview = create_reviewed_proposal_preview(proposal, review)
    assert promoted is not None and preview is not None
    assert promoted.candidate.rooms == preview.floor_plan.rooms
    assert promoted.candidate.walls == preview.floor_plan.walls
    assert promoted.candidate.doors == preview.floor_plan.doors
    assert promoted.candidate.windows == preview.floor_plan.windows
    assert promoted.candidate.vents == preview.floor_plan.vents
    assert proposal.model_dump_json() == proposal_snapshot
    assert review.model_dump_json() == review_snapshot
    assert len(promoted.candidate.walls) == case.expected_walls
    for room in case.rooms:
        candidate = next(item for item in proposal.rooms if room.id in item.source_evidence_ids)
        output = next(item for item in promoted.candidate.rooms if item.id == candidate.id)
        x, y, width, depth, _ = room.review
        assert output.polygon == [(x, y), (x + width, y), (x + width, y + depth), (x, y + depth)]
    apertures = [*promoted.candidate.doors, *promoted.candidate.windows, *promoted.candidate.vents]
    assert len(apertures) == len(case.openings)
    for item in case.openings:
        aperture = next(opening for opening in apertures if opening.id == f"measured-{item.id}")
        assert item.span is not None
        assert (aperture.offset, aperture.width, aperture.height, aperture.sill_height) == item.span


def test_review_correction_clears_only_stale_geometry_and_requires_opening_replacement() -> None:
    case = next(item for item in SUITE.cases if item.name == "imprecise_regions_explicit_review")
    proposal = create_reconstruction_proposal(evidence_for(case))
    snapshot = proposal.model_dump_json()
    assert any(item.code == "HARD_CONSTRAINT_VIOLATION" for item in proposal.diagnostics)
    review = review_for(case, proposal)
    assert create_reviewed_proposal_preview(proposal, review, walls_only=True)
    result = review_proposal(proposal, review)
    assert not result.promotion_ready
    assert "HARD_CONSTRAINT_VIOLATION" not in {item.code for item in result.diagnostics}
    assert "OPENING_PARENT_UNRESOLVED" in {item.code for item in result.diagnostics}
    assert proposal.model_dump_json() == snapshot


@pytest.mark.parametrize(
    "x_mm,code", [(3500, "REVIEWED_ROOM_OVERLAP"), (4500, "REVIEWED_ADJACENCY_VIOLATION")]
)
def test_new_review_overlap_or_separated_required_connection_blocks(x_mm: float, code: str) -> None:
    case = next(item for item in SUITE.cases if item.name == "metric_sheet_margins")
    proposal = create_reconstruction_proposal(evidence_for(case))
    assert all(
        item.status != "VIOLATED"
        for item in proposal.constraints
        if item.kind in {ConstraintKind.NO_OVERLAP, ConstraintKind.CONNECTED_BY_OPENING}
    )
    review = review_for(case, proposal)
    second_room = next(item for item in proposal.rooms if "kitchen" in item.source_evidence_ids)
    decision = next(
        item
        for item in review.decisions
        if item.target_entity_id == second_room.id and item.target_field == "xMm"
    )
    decision.numeric_value = x_mm
    assert code in {item.code for item in review_proposal(proposal, review).diagnostics}
    with pytest.raises(ValueError, match=code):
        promote_proposal(proposal, review)
    with pytest.raises(ValueError, match=code):
        create_reviewed_proposal_preview(proposal, review, walls_only=True)
