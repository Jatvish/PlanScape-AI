from datetime import datetime
from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


def to_camel(value: str) -> str:
    first, *rest = value.split("_")
    return first + "".join(part.capitalize() for part in rest)


class EvidenceModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        extra="forbid",
        populate_by_name=True,
        str_strip_whitespace=True,
    )


Confidence = Annotated[float, Field(ge=0.0, le=1.0)]
NormalizedCoordinate = Annotated[float, Field(ge=0.0, le=1.0)]


class SourceType(StrEnum):
    PDF = "pdf"
    PNG = "png"
    JPEG = "jpeg"


class UnitCandidate(StrEnum):
    MM = "mm"
    CM = "cm"
    M = "m"
    FT_IN = "ft_in"
    UNKNOWN = "unknown"


class EvidenceBasis(StrEnum):
    VISIBLE_TEXT = "VISIBLE_TEXT"
    VISIBLE_SYMBOL = "VISIBLE_SYMBOL"
    VISIBLE_GEOMETRY = "VISIBLE_GEOMETRY"
    INFERRED_RELATIONSHIP = "INFERRED_RELATIONSHIP"


class OpeningKind(StrEnum):
    DOOR = "door"
    SLIDING_DOOR = "sliding_door"
    WINDOW = "window"
    VENT = "vent"
    UNKNOWN_OPENING = "unknown_opening"


class RelationshipKind(StrEnum):
    OPEN_CONNECTION = "OPEN_CONNECTION"
    DOOR_CONNECTION = "DOOR_CONNECTION"
    SLIDING_CONNECTION = "SLIDING_CONNECTION"
    LIKELY_ADJACENT = "LIKELY_ADJACENT"
    UNKNOWN = "UNKNOWN"


class DimensionOrientation(StrEnum):
    HORIZONTAL = "horizontal"
    VERTICAL = "vertical"
    UNKNOWN = "unknown"


class ImageRegion(EvidenceModel):
    """Image-space bounds normalized to [0, 1] after preprocessing."""

    x: NormalizedCoordinate
    y: NormalizedCoordinate
    width: NormalizedCoordinate
    height: NormalizedCoordinate

    @model_validator(mode="after")
    def must_fit_image(self) -> "ImageRegion":
        if self.x + self.width > 1.0 or self.y + self.height > 1.0:
            raise ValueError("Image region must fit within normalized image bounds.")
        return self


class PreprocessingTransform(EvidenceModel):
    original_width: int = Field(gt=0)
    original_height: int = Field(gt=0)
    processed_width: int = Field(gt=0)
    processed_height: int = Field(gt=0)
    scale_factor: float = Field(gt=0)
    applied_transformations: list[str] = Field(default_factory=list)


class SourcePage(EvidenceModel):
    page_index: int = Field(ge=0)
    image_width: int = Field(gt=0)
    image_height: int = Field(gt=0)
    source_type: SourceType
    preprocessing: PreprocessingTransform


class SourceEvidence(EvidenceModel):
    filename: str = Field(min_length=1)
    source_type: SourceType
    pages: list[SourcePage] = Field(min_length=1)


class UnitEvidence(EvidenceModel):
    detected_unit: UnitCandidate
    confidence: Confidence
    source_evidence_description: str
    alternative_candidates: list[UnitCandidate] = Field(default_factory=list)
    uncertainty_reasons: list[str] = Field(default_factory=list)


class DrawingEvidence(EvidenceModel):
    title: str | None = None
    orientation_evidence: str | None = None
    scale_annotations: list[str] = Field(default_factory=list)
    confidence: Confidence
    uncertainty_reasons: list[str] = Field(default_factory=list)


class EvidenceEntity(EvidenceModel):
    id: str = Field(min_length=1)
    page_index: int = Field(ge=0)
    confidence: Confidence
    evidence_basis: list[EvidenceBasis] = Field(min_length=1)
    uncertainty_reasons: list[str] = Field(default_factory=list)
    notes: str | None = None


class PrintedDimensions(EvidenceModel):
    raw: str = Field(min_length=1)
    width: float | None = Field(default=None, gt=0)
    depth: float | None = Field(default=None, gt=0)
    units: UnitCandidate
    parse_confidence: Confidence

    @model_validator(mode="after")
    def parsed_pair_is_complete_or_unknown(self) -> "PrintedDimensions":
        if (self.width is None) != (self.depth is None):
            raise ValueError("Printed dimensions require both width and depth or neither.")
        return self


class RoomEvidence(EvidenceEntity):
    raw_label: str = Field(min_length=1)
    normalized_label: str | None = None
    approximate_region: ImageRegion | None = None
    printed_dimensions: PrintedDimensions | None = None
    possible_duplicate_of: list[str] = Field(default_factory=list)


class DimensionEvidence(EvidenceEntity):
    raw_text: str = Field(min_length=1)
    parsed_value: float | None = Field(default=None, gt=0)
    units: UnitCandidate
    approximate_region: ImageRegion | None = None
    likely_orientation: DimensionOrientation = DimensionOrientation.UNKNOWN
    associated_room_ids: list[str] = Field(default_factory=list)
    parse_confidence: Confidence


class OpeningEvidence(EvidenceEntity):
    raw_architectural_code: str | None = None
    normalized_code: str | None = None
    kind: OpeningKind
    approximate_region: ImageRegion | None = None
    associated_room_ids: list[str] = Field(default_factory=list)
    probable_adjacency_candidates: list[tuple[str, str]] = Field(default_factory=list)
    visible_swing_evidence: str | None = None


class AdjacencyCandidate(EvidenceEntity):
    source_room_evidence_id: str
    target_room_evidence_id: str
    relationship_kind: RelationshipKind
    supporting_opening_evidence_id: str | None = None


class AnnotationEvidence(EvidenceEntity):
    raw_text: str = Field(min_length=1)
    interpretation: str | None = None
    approximate_region: ImageRegion | None = None


class EvidenceWarning(EvidenceModel):
    code: str = Field(min_length=1)
    message: str = Field(min_length=1)
    page_index: int | None = Field(default=None, ge=0)


class PageEvidencePayload(EvidenceModel):
    drawing: DrawingEvidence
    units: UnitEvidence
    rooms: list[RoomEvidence] = Field(default_factory=list)
    dimensions: list[DimensionEvidence] = Field(default_factory=list)
    openings: list[OpeningEvidence] = Field(default_factory=list)
    adjacency_candidates: list[AdjacencyCandidate] = Field(default_factory=list)
    annotations: list[AnnotationEvidence] = Field(default_factory=list)
    warnings: list[EvidenceWarning] = Field(default_factory=list)

    @model_validator(mode="after")
    def references_known_page_entities(self) -> "PageEvidencePayload":
        room_ids = {room.id for room in self.rooms}
        opening_ids = {opening.id for opening in self.openings}
        all_ids = [
            *(room.id for room in self.rooms),
            *(dimension.id for dimension in self.dimensions),
            *(opening.id for opening in self.openings),
            *(adjacency.id for adjacency in self.adjacency_candidates),
            *(annotation.id for annotation in self.annotations),
        ]
        if len(all_ids) != len(set(all_ids)):
            raise ValueError("Evidence entity IDs must be unique within a page.")
        for adjacency in self.adjacency_candidates:
            if adjacency.source_room_evidence_id not in room_ids:
                raise ValueError("Adjacency source must reference a room on the page.")
            if adjacency.target_room_evidence_id not in room_ids:
                raise ValueError("Adjacency target must reference a room on the page.")
            if (
                adjacency.supporting_opening_evidence_id is not None
                and adjacency.supporting_opening_evidence_id not in opening_ids
            ):
                raise ValueError("Adjacency opening must reference an opening on the page.")
        return self


class ExtractionMetadata(EvidenceModel):
    provider: Literal["mock", "openai", "gemini", "local_qwen", "manual_json"]
    model_identifier: str
    evidence_schema_version: Literal["1.0"] = "1.0"
    prompt_version: str
    extraction_timestamp: datetime
    pages_extracted: int = Field(gt=0)
    merge_strategy: str


class ArchitecturalEvidence(EvidenceModel):
    version: Literal["1.0"] = "1.0"
    source: SourceEvidence
    drawing: DrawingEvidence
    units: UnitEvidence
    rooms: list[RoomEvidence] = Field(default_factory=list)
    dimensions: list[DimensionEvidence] = Field(default_factory=list)
    openings: list[OpeningEvidence] = Field(default_factory=list)
    adjacency_candidates: list[AdjacencyCandidate] = Field(default_factory=list)
    annotations: list[AnnotationEvidence] = Field(default_factory=list)
    warnings: list[EvidenceWarning] = Field(default_factory=list)
    extraction_metadata: ExtractionMetadata


class PreprocessingSummary(EvidenceModel):
    pages: list[SourcePage]
