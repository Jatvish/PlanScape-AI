from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.domain.evidence import ArchitecturalEvidence, OpeningKind, UnitCandidate, to_camel
from app.domain.room_polygons import polygon_bounds, validate_room_polygon


class ProposalModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        extra="forbid",
        populate_by_name=True,
        str_strip_whitespace=True,
        allow_inf_nan=False,
    )


Confidence = Annotated[float, Field(ge=0.0, le=1.0)]
PositiveMillimetres = Annotated[float, Field(gt=0)]


class DerivationKind(StrEnum):
    DIRECT_EVIDENCE = "DIRECT_EVIDENCE"
    NORMALIZED_TEXT = "NORMALIZED_TEXT"
    DERIVED_FROM_DIMENSION = "DERIVED_FROM_DIMENSION"
    DERIVED_FROM_ALIGNMENT = "DERIVED_FROM_ALIGNMENT"
    DERIVED_FROM_ADJACENCY = "DERIVED_FROM_ADJACENCY"
    DERIVED_FROM_OPENING = "DERIVED_FROM_OPENING"
    ESTIMATED = "ESTIMATED"
    HUMAN_CONFIRMED = "HUMAN_CONFIRMED"
    HUMAN_OVERRIDDEN = "HUMAN_OVERRIDDEN"
    UNRESOLVED = "UNRESOLVED"


class HumanOverrideStatus(StrEnum):
    NONE = "NONE"
    CONFIRMED = "CONFIRMED"
    OVERRIDDEN = "OVERRIDDEN"
    REJECTED = "REJECTED"


class ProposalStatus(StrEnum):
    DRAFT = "DRAFT"
    PARTIALLY_RESOLVED = "PARTIALLY_RESOLVED"
    REVIEW_REQUIRED = "REVIEW_REQUIRED"
    VALIDATED = "VALIDATED"
    REJECTED = "REJECTED"
    PROMOTABLE = "PROMOTABLE"


class CandidateStatus(StrEnum):
    RESOLVED = "RESOLVED"
    AMBIGUOUS = "AMBIGUOUS"
    UNRESOLVED = "UNRESOLVED"
    REJECTED = "REJECTED"


class DiagnosticSeverity(StrEnum):
    INFO = "INFO"
    WARNING = "WARNING"
    ERROR = "ERROR"
    BLOCKING = "BLOCKING"


class ConstraintStrength(StrEnum):
    HARD = "HARD"
    SOFT = "SOFT"


class ConstraintStatus(StrEnum):
    SATISFIED = "SATISFIED"
    VIOLATED = "VIOLATED"
    UNRESOLVED = "UNRESOLVED"


class ConstraintKind(StrEnum):
    ROOM_DIMENSION = "ROOM_DIMENSION"
    ADJACENT = "ADJACENT"
    CONNECTED_BY_OPENING = "CONNECTED_BY_OPENING"
    ALIGN_LEFT = "ALIGN_LEFT"
    ALIGN_RIGHT = "ALIGN_RIGHT"
    ALIGN_TOP = "ALIGN_TOP"
    ALIGN_BOTTOM = "ALIGN_BOTTOM"
    LEFT_OF = "LEFT_OF"
    RIGHT_OF = "RIGHT_OF"
    ABOVE = "ABOVE"
    BELOW = "BELOW"
    NO_OVERLAP = "NO_OVERLAP"


class WallClassification(StrEnum):
    EXTERIOR = "EXTERIOR"
    SHARED = "SHARED"
    PARTITION = "PARTITION"
    UNRESOLVED = "UNRESOLVED"


class AdjacencyGeometryStatus(StrEnum):
    SATISFIED = "SATISFIED"
    VIOLATED = "VIOLATED"
    UNRESOLVED = "UNRESOLVED"
    REJECTED = "REJECTED"


class ReviewStatus(StrEnum):
    DRAFT = "DRAFT"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"


class ReviewDecisionKind(StrEnum):
    ACCEPT_PROPOSAL = "ACCEPT_PROPOSAL"
    REJECT_CANDIDATE = "REJECT_CANDIDATE"
    SELECT_ALTERNATIVE = "SELECT_ALTERNATIVE"
    OVERRIDE_NUMERIC = "OVERRIDE_NUMERIC"
    MARK_UNRESOLVED = "MARK_UNRESOLVED"
    ACCEPT_ESTIMATE = "ACCEPT_ESTIMATE"


class ProvenanceRecord(ProposalModel):
    source_evidence_ids: list[str] = Field(default_factory=list)
    derivation_kind: DerivationKind
    confidence: Confidence
    reasoning_summary: str = Field(min_length=1)
    assumption_ids: list[str] = Field(default_factory=list)
    human_override_status: HumanOverrideStatus = HumanOverrideStatus.NONE
    warnings: list[str] = Field(default_factory=list)


class NumericAlternative(ProposalModel):
    value: float
    label: str
    confidence: Confidence


class NumericProposalField(ProposalModel):
    value: float | None = None
    resolved: bool
    alternatives: list[NumericAlternative] = Field(default_factory=list)
    provenance: ProvenanceRecord

    @model_validator(mode="after")
    def resolved_requires_value(self) -> NumericProposalField:
        if self.resolved != (self.value is not None):
            raise ValueError("A resolved numeric proposal field requires a value.")
        return self


class TextAlternative(ProposalModel):
    value: str
    confidence: Confidence


class TextProposalField(ProposalModel):
    value: str | None = None
    resolved: bool
    alternatives: list[TextAlternative] = Field(default_factory=list)
    provenance: ProvenanceRecord

    @model_validator(mode="after")
    def resolved_requires_value(self) -> TextProposalField:
        if self.resolved != (self.value is not None):
            raise ValueError("A resolved text proposal field requires a value.")
        return self


class UnitReconciliation(ProposalModel):
    selected_source_unit: UnitCandidate
    canonical_unit: Literal["mm"] | None
    conversion_factor_to_mm: float | None = Field(default=None, gt=0)
    supporting_candidates: list[UnitCandidate]
    rejected_candidates: list[UnitCandidate]
    confidence: Confidence
    warnings: list[str]
    provenance: ProvenanceRecord


class NormalizedImageRegion(ProposalModel):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    width: float = Field(gt=0, le=1)
    height: float = Field(gt=0, le=1)


class RoomDimensionProposal(ProposalModel):
    side_a_mm: NumericProposalField
    side_b_mm: NumericProposalField
    selected_width_mm: NumericProposalField
    selected_depth_mm: NumericProposalField
    orientation_resolved: bool
    raw_evidence: list[str]


class RoomPlacementAlternative(ProposalModel):
    id: str
    x_mm: float
    y_mm: float
    rotation_degrees: Literal[0, 90, 180, 270]
    confidence: Confidence
    derivation_summary: str


class RoomPlacementProposal(ProposalModel):
    x_mm: NumericProposalField
    y_mm: NumericProposalField
    rotation_degrees: NumericProposalField
    alternatives: list[RoomPlacementAlternative] = Field(default_factory=list)


class RoomCandidate(ProposalModel):
    id: str
    source_evidence_ids: list[str]
    raw_labels: list[str]
    normalized_label: TextProposalField
    alternative_identity_candidates: list[str]
    identity_warnings: list[str]
    possible_duplicate_of: list[str]
    image_region: NormalizedImageRegion | None = None
    dimensions: RoomDimensionProposal
    placement: RoomPlacementProposal
    confidence: Confidence
    status: CandidateStatus
    required_for_promotion: bool


class CoordinateSystemProposal(ProposalModel):
    image_space: Literal["NORMALIZED_PAGE"] = "NORMALIZED_PAGE"
    plan_unit: Literal["mm"] | None
    origin_anchor_room_id: str | None
    origin_description: str
    x_axis: Literal["IMAGE_RIGHT"] = "IMAGE_RIGHT"
    y_axis: Literal["IMAGE_DOWN"] = "IMAGE_DOWN"
    page_index: int = Field(ge=0)
    provisional_scale_x_mm_per_normalized_unit: NumericProposalField
    provisional_scale_y_mm_per_normalized_unit: NumericProposalField
    warnings: list[str]
    provenance: ProvenanceRecord


class SpatialConstraint(ProposalModel):
    id: str
    kind: ConstraintKind
    entity_ids: list[str] = Field(min_length=1)
    strength: ConstraintStrength
    confidence: Confidence
    status: ConstraintStatus
    violation_mm: float | None = Field(default=None, ge=0)
    provenance: ProvenanceRecord


class CirculationCandidate(ProposalModel):
    id: str
    page_index: int = Field(ge=0)
    source_evidence_ids: list[str]
    adjacent_room_candidate_ids: list[str]
    confidence: Confidence
    status: CandidateStatus
    notes: list[str]
    provenance: ProvenanceRecord


class PointMm(ProposalModel):
    x: float
    y: float


class WallCandidate(ProposalModel):
    id: str
    start: PointMm
    end: PointMm
    thickness_mm: NumericProposalField
    height_mm: NumericProposalField
    classification: WallClassification
    source_room_candidate_ids: list[str]
    confidence: Confidence
    status: CandidateStatus
    provenance: ProvenanceRecord
    warnings: list[str]


class ParentWallCandidate(ProposalModel):
    wall_candidate_id: str
    rank: int = Field(gt=0)
    score: Confidence
    reasons: list[str]


class OpeningCandidate(ProposalModel):
    id: str
    source_evidence_ids: list[str]
    code: str | None
    kind: OpeningKind
    associated_room_candidate_ids: list[str]
    parent_wall_candidates: list[ParentWallCandidate]
    selected_parent_wall_id: str | None
    offset_mm: NumericProposalField
    width_mm: NumericProposalField
    height_mm: NumericProposalField
    sill_height_mm: NumericProposalField
    confidence: Confidence
    status: CandidateStatus
    required_for_promotion: bool
    provenance: ProvenanceRecord
    warnings: list[str]


class AdjacencyProposal(ProposalModel):
    id: str
    source_evidence_ids: list[str]
    room_candidate_ids: tuple[str, str]
    relationship_kind: str
    supporting_opening_candidate_id: str | None
    confidence: Confidence
    geometry_status: AdjacencyGeometryStatus
    provenance: ProvenanceRecord
    warnings: list[str]


class ProposalDiagnostic(ProposalModel):
    severity: DiagnosticSeverity
    code: str
    message: str
    entity_id: str | None = None


class ProposalMetadata(ProposalModel):
    proposal_id: str
    proposal_schema_version: Literal["1.0"] = "1.0"
    generated_at: datetime
    algorithm_version: Literal["phase-4b-deterministic-1"] = "phase-4b-deterministic-1"
    source_evidence_version: Literal["1.0"] = "1.0"
    source_filename: str


class ReconstructionProposal(ProposalModel):
    version: Literal["1.0"] = "1.0"
    metadata: ProposalMetadata
    source_evidence_summary: dict[str, int | str | float | None]
    unit_reconciliation: UnitReconciliation
    coordinate_system: CoordinateSystemProposal
    rooms: list[RoomCandidate]
    circulation_candidates: list[CirculationCandidate]
    constraints: list[SpatialConstraint]
    walls: list[WallCandidate]
    openings: list[OpeningCandidate]
    adjacencies: list[AdjacencyProposal]
    diagnostics: list[ProposalDiagnostic]
    status: ProposalStatus

    @model_validator(mode="after")
    def ids_are_unique(self) -> ReconstructionProposal:
        ids = [
            *(item.id for item in self.rooms),
            *(item.id for item in self.circulation_candidates),
            *(item.id for item in self.constraints),
            *(item.id for item in self.walls),
            *(item.id for item in self.openings),
            *(item.id for item in self.adjacencies),
        ]
        if len(ids) != len(set(ids)):
            raise ValueError("Proposal entity IDs must be globally unique.")
        return self


class ReviewDecision(ProposalModel):
    id: str
    kind: ReviewDecisionKind
    target_entity_id: str | None = None
    target_field: str | None = None
    numeric_value: float | None = None
    selected_alternative_id: str | None = None
    note: str = Field(min_length=1)


class ReviewedRoomAddition(ProposalModel):
    id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    x_mm: Annotated[float, Field(ge=0)]
    y_mm: Annotated[float, Field(ge=0)]
    width_mm: PositiveMillimetres
    depth_mm: PositiveMillimetres
    polygon_mm: list[tuple[float, float]] | None = Field(default=None, min_length=3, max_length=64)
    source_room_candidate_id: str | None = Field(default=None, min_length=1)

    @model_validator(mode="after")
    def consistent_outline(self) -> ReviewedRoomAddition:
        if self.source_room_candidate_id and self.polygon_mm is None:
            raise ValueError("Replacing a source room requires an explicit reviewed outline.")
        if self.polygon_mm is not None:
            validate_room_polygon(self.polygon_mm)
            x1, y1, x2, y2 = polygon_bounds(self.polygon_mm)
            if any(abs(actual - expected) > 1e-6 for actual, expected in zip(
                (self.x_mm, self.y_mm, self.width_mm, self.depth_mm),
                (x1, y1, x2 - x1, y2 - y1), strict=True,
            )):
                raise ValueError("Outline bounds must match xMm, yMm, widthMm and depthMm.")
        return self


class ReviewedOpeningAddition(ProposalModel):
    id: str = Field(min_length=1)
    kind: Literal["door", "sliding_door", "wall_opening", "window", "vent"]
    source_opening_candidate_id: str | None = Field(default=None, min_length=1)
    code: str | None = None
    wall_id: str = Field(min_length=1)
    offset_mm: Annotated[float, Field(ge=0)]
    width_mm: PositiveMillimetres
    height_mm: PositiveMillimetres
    sill_height_mm: Annotated[float, Field(ge=0)]


class ReviewedWallAddition(ProposalModel):
    id: str = Field(min_length=1)
    start_x_mm: float
    start_y_mm: float
    end_x_mm: float
    end_y_mm: float
    thickness_mm: PositiveMillimetres
    height_mm: PositiveMillimetres
    classification: Literal[WallClassification.EXTERIOR, WallClassification.PARTITION]

    @model_validator(mode="after")
    def requires_non_zero_length(self) -> ReviewedWallAddition:
        if self.start_x_mm == self.end_x_mm and self.start_y_mm == self.end_y_mm:
            raise ValueError("Reviewed wall endpoints must not be identical.")
        return self


class ReviewedExteriorEdgeAddition(ProposalModel):
    id: str = Field(min_length=1)
    wall_id: str = Field(min_length=1)
    space_name: str = Field(min_length=1)
    classification: Literal[
        "ACCESS_OPENING", "CONNECTED_TO_BUILDING", "EXPOSED_EDGE", "STRUCTURAL_WALL"
    ]
    access_opening_id: str | None = None
    curb_height_mm: PositiveMillimetres = 150
    railing_height_mm: PositiveMillimetres = 1100

    @model_validator(mode="after")
    def classification_requires_consistent_access(self) -> ReviewedExteriorEdgeAddition:
        if self.classification == "ACCESS_OPENING" and not self.access_opening_id:
            raise ValueError("An ACCESS_OPENING edge requires an accepted opening ID.")
        if self.classification == "EXPOSED_EDGE" and self.access_opening_id:
            raise ValueError("An EXPOSED_EDGE cannot also carry an access opening ID.")
        if self.railing_height_mm <= self.curb_height_mm:
            raise ValueError("Railing height must be greater than curb height.")
        return self

class ReconstructionReview(ProposalModel):
    version: Literal["1.0"] = "1.0"
    review_id: str
    proposal_id: str
    status: ReviewStatus
    reviewer: str = Field(min_length=1)
    reviewed_at: datetime
    decisions: list[ReviewDecision]
    room_additions: list[ReviewedRoomAddition] = Field(default_factory=list)
    opening_additions: list[ReviewedOpeningAddition] = Field(default_factory=list)
    wall_additions: list[ReviewedWallAddition] = Field(default_factory=list)
    exterior_edge_additions: list[ReviewedExteriorEdgeAddition] = Field(default_factory=list)

    @model_validator(mode="after")
    def addition_ids_are_unique(self) -> ReconstructionReview:
        ids = [
            *(item.id for item in self.room_additions),
            *(item.id for item in self.opening_additions),
            *(item.id for item in self.wall_additions),
            *(item.id for item in self.exterior_edge_additions),
        ]
        if len(ids) != len(set(ids)):
            raise ValueError("Reviewed room and opening addition IDs must be globally unique.")
        return self


class ReviewResult(ProposalModel):
    proposal_id: str
    review_id: str
    original_proposal_status: ProposalStatus
    effective_status: ProposalStatus
    promotion_ready: bool
    diagnostics: list[ProposalDiagnostic]
    applied_decision_ids: list[str]


class CandidatePlanSource(ProposalModel):
    kind: Literal["pdf", "image"]
    scale_status: Literal["confirmed", "calibrated", "estimated", "unknown"]
    filename: str
    scale_evidence: str


class CandidateBuilding(ProposalModel):
    name: str
    default_ceiling_height: PositiveMillimetres


class CandidateRoom(ProposalModel):
    id: str
    name: str
    polygon: list[tuple[float, float]] = Field(min_length=3)
    floor_elevation: float
    ceiling_height: PositiveMillimetres | None = None


class CandidateWall(ProposalModel):
    id: str
    start: tuple[float, float]
    end: tuple[float, float]
    thickness: PositiveMillimetres
    height: PositiveMillimetres


class CandidateOpening(ProposalModel):
    id: str
    code: str | None = None
    wall_id: str
    offset: Annotated[float, Field(ge=0)]
    width: PositiveMillimetres
    height: PositiveMillimetres
    sill_height: Annotated[float, Field(ge=0)]


class CandidateDiagnostic(ProposalModel):
    severity: Literal["info", "warning", "error"]
    code: str
    message: str
    entity_id: str | None = None


class CandidateFloorPlan(ProposalModel):
    version: Literal["1.0"] = "1.0"
    units: Literal["mm"] = "mm"
    building: CandidateBuilding
    source: CandidatePlanSource
    walls: list[CandidateWall]
    rooms: list[CandidateRoom]
    doors: list[CandidateOpening]
    wall_openings: list[CandidateOpening]
    windows: list[CandidateOpening]
    vents: list[CandidateOpening]
    diagnostics: list[CandidateDiagnostic]


class CandidateManifest(ProposalModel):
    version: Literal["1.0"] = "1.0"
    candidate_id: str
    proposal_id: str
    review_id: str
    promoted_at: datetime
    confidence: Confidence
    excluded_entity_ids: list[str]
    accepted_assumption_ids: list[str]
    exterior_edges: list[ReviewedExteriorEdgeAddition] = Field(default_factory=list)
    source_evidence_filename: str


class PromotionResult(ProposalModel):
    candidate: CandidateFloorPlan
    manifest: CandidateManifest


class ReviewedProposalPreview(ProposalModel):
    floor_plan: CandidateFloorPlan
    diagnostics: list[ProposalDiagnostic]


class ProposalCreateRequest(ProposalModel):
    evidence: ArchitecturalEvidence


class ProposalReviewRequest(ProposalModel):
    proposal: ReconstructionProposal
    review: ReconstructionReview


class ProposalPromotionRequest(ProposalReviewRequest):
    pass


class ProposalPreviewRequest(ProposalReviewRequest):
    walls_only: bool = False
