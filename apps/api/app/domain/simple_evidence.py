from __future__ import annotations

from enum import StrEnum
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, model_validator

from app.domain.evidence import (
    DimensionOrientation,
    EvidenceModel,
    SourceType,
    UnitCandidate,
)
from app.domain.manual_import import ManualEvidenceValidationIssue

ObservationText = Annotated[str, StringConstraints(min_length=1)]


class SimpleRelationship(StrEnum):
    OPEN = "open"
    DOOR = "door"
    SLIDING_DOOR = "sliding_door"
    ADJACENT = "adjacent"
    UNKNOWN = "unknown"


class SimpleSource(EvidenceModel):
    filename: str = Field(min_length=1, max_length=255)
    source_type: SourceType = Field(alias="type")
    title: str | None = None


class SimpleUnits(EvidenceModel):
    primary: UnitCandidate
    evidence: str | None = None


class SimplePrintedDimensions(EvidenceModel):
    raw: str = Field(min_length=1)
    width: float | None = Field(default=None, gt=0)
    depth: float | None = Field(default=None, gt=0)
    units: UnitCandidate

    @model_validator(mode="after")
    def parsed_pair_is_complete_or_absent(self) -> SimplePrintedDimensions:
        if (self.width is None) != (self.depth is None):
            raise ValueError("Printed dimensions require both width and depth or neither.")
        return self


class SimpleRoom(EvidenceModel):
    label: str = Field(min_length=1)
    printed_dimensions: SimplePrintedDimensions | None = None
    notes: str | None = None


class SimpleDimension(EvidenceModel):
    text: str = Field(min_length=1)
    value: float | None = Field(default=None, gt=0)
    units: UnitCandidate
    orientation: DimensionOrientation = DimensionOrientation.UNKNOWN
    room_labels: list[ObservationText] = Field(default_factory=list)
    notes: str | None = None


class SimpleOpening(EvidenceModel):
    code: ObservationText | None = None
    room_labels: list[ObservationText] = Field(default_factory=list, max_length=2)
    notes: str | None = None


class SimpleAdjacency(EvidenceModel):
    room_labels: list[ObservationText] = Field(min_length=2, max_length=2)
    relationship: SimpleRelationship = SimpleRelationship.UNKNOWN
    notes: str | None = None


class SimpleArchitecturalEvidence(EvidenceModel):
    source: SimpleSource
    units: SimpleUnits
    rooms: list[SimpleRoom] = Field(default_factory=list)
    dimensions: list[SimpleDimension] = Field(default_factory=list)
    doors: list[SimpleOpening] = Field(default_factory=list)
    sliding_doors: list[SimpleOpening] = Field(default_factory=list)
    windows: list[SimpleOpening] = Field(default_factory=list)
    vents: list[SimpleOpening] = Field(default_factory=list)
    adjacencies: list[SimpleAdjacency] = Field(default_factory=list)
    annotations: list[ObservationText] = Field(default_factory=list)
    warnings: list[ObservationText] = Field(default_factory=list)


class SimpleEvidenceValidationErrorResponse(EvidenceModel):
    code: Literal["SIMPLE_EVIDENCE_INVALID"] = "SIMPLE_EVIDENCE_INVALID"
    message: str = "ChatGPT JSON failed SimpleArchitecturalEvidence validation."
    errors: list[ManualEvidenceValidationIssue] = Field(min_length=1)
    validation_error_summary: str
    repair_prompt: str
