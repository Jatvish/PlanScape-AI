from __future__ import annotations

import json
import math
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from json import JSONDecodeError
from pathlib import Path
from typing import Any, NoReturn

from pydantic import ValidationError

from app.domain.evidence import (
    AdjacencyCandidate,
    AnnotationEvidence,
    ArchitecturalEvidence,
    DimensionEvidence,
    DrawingEvidence,
    EvidenceBasis,
    EvidenceWarning,
    ExtractionMetadata,
    OpeningEvidence,
    OpeningKind,
    PreprocessingTransform,
    PrintedDimensions,
    RelationshipKind,
    RoomEvidence,
    SourceEvidence,
    SourcePage,
    UnitCandidate,
    UnitEvidence,
)
from app.domain.manual_import import (
    ManualEvidenceImportResponse,
    ManualEvidenceValidationIssue,
)
from app.domain.simple_evidence import (
    SimpleArchitecturalEvidence,
    SimpleOpening,
    SimpleRelationship,
)
from app.services.architectural_dimensions import (
    parse_imperial_dimension_pair,
    parse_imperial_length,
)
from app.services.manual_evidence_import import (
    SIMPLE_CORRECTION_PROMPT_TEMPLATE,
    SIMPLE_PROMPT_VERSION,
    build_manual_import_response,
    deduplicate_validation_issues,
    normalization_error_message,
    validation_error_summary,
)
from app.services.manual_json_normalizer import (
    JsonNormalizationUnsafe,
    normalize_manual_json_syntax,
)

DEFAULT_CONFIDENCE = 0.5
DEFAULT_CONFIDENCE_REASON = (
    "Confidence was assigned by the deterministic SimpleArchitecturalEvidence mapper; "
    "the external format does not claim confidence."
)
PLACEHOLDER_TRANSFORM = "manual_simple_evidence_source_geometry_unavailable"


class SimpleEvidenceValidationError(Exception):
    def __init__(
        self,
        issues: list[ManualEvidenceValidationIssue],
        *,
        http_status: int = 422,
    ) -> None:
        super().__init__("ChatGPT JSON failed SimpleArchitecturalEvidence validation.")
        self.issues = deduplicate_validation_issues(issues)
        self.http_status = http_status


def _json_path(location: tuple[int | str, ...]) -> str:
    path = ""
    for part in location:
        if isinstance(part, int):
            path += f"[{part}]"
        elif path:
            path += f".{part}"
        else:
            path = str(part)
    return path or "$"


def _invalid_value_summary(value: object) -> str | None:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return f"boolean({str(value).lower()})"
    if isinstance(value, int):
        return f"integer({value})"
    if isinstance(value, float):
        return "non-finite number" if not math.isfinite(value) else f"number({value})"
    if isinstance(value, str):
        return f"string(length={len(value)})"
    if isinstance(value, list):
        return f"array(length={len(value)})"
    if isinstance(value, dict):
        return f"object(fields={len(value)})"
    return type(value).__name__


def _simple_issue(detail: Mapping[str, Any]) -> ManualEvidenceValidationIssue:
    path = _json_path(tuple(detail.get("loc", ())))
    error_type = str(detail.get("type", "value_error"))
    if error_type == "extra_forbidden":
        code = "UNKNOWN_FIELD"
        message = "Field is not part of SimpleArchitecturalEvidence."
    elif error_type == "missing":
        code = "REQUIRED_FIELD_MISSING"
        message = "Required SimpleArchitecturalEvidence field is missing."
    elif error_type in {"enum", "literal_error"}:
        code = "INVALID_ENUM"
        message = "Value is not an allowed SimpleArchitecturalEvidence option."
    elif error_type == "finite_number":
        code = "NON_FINITE_VALUE"
        message = "Numeric values must be finite."
    elif "printedDimensions" in path:
        code = "MALFORMED_DIMENSIONS"
        message = "Printed dimensions require both width and depth or neither."
    elif error_type in {
        "greater_than",
        "greater_than_equal",
        "less_than",
        "less_than_equal",
    }:
        code = "VALUE_OUT_OF_RANGE"
        message = "Numeric value is outside the allowed range."
    else:
        code = "INVALID_VALUE"
        message = "Value does not match SimpleArchitecturalEvidence."
    return ManualEvidenceValidationIssue(
        path=path,
        code=code,
        message=message,
        invalid_value_summary=_invalid_value_summary(detail.get("input")),
    )


def simple_validation_issues(error: ValidationError) -> list[ManualEvidenceValidationIssue]:
    return [_simple_issue(detail) for detail in error.errors()]


def build_simple_repair_prompt(issues: list[ManualEvidenceValidationIssue]) -> str:
    return SIMPLE_CORRECTION_PROMPT_TEMPLATE.replace(
        "[VALIDATION_ERRORS]",
        validation_error_summary(issues),
    )


def _reject_non_finite_constant(value: str) -> NoReturn:
    raise ValueError(f"Non-finite JSON constant {value} is not allowed.")


def _parse_simple_evidence(
    raw_json: str,
    *,
    max_bytes: int,
) -> tuple[SimpleArchitecturalEvidence, str, tuple[str, ...]]:
    if len(raw_json.encode("utf-8")) > max_bytes:
        raise SimpleEvidenceValidationError(
            [
                ManualEvidenceValidationIssue(
                    path="$",
                    code="IMPORT_TOO_LARGE",
                    message=f"ChatGPT JSON exceeds the configured {max_bytes}-byte limit.",
                    invalid_value_summary=f"string(length={len(raw_json)})",
                )
            ],
            http_status=413,
        )
    normalized_json = raw_json
    normalization_rules: tuple[str, ...] = ()
    try:
        json.loads(raw_json, parse_constant=_reject_non_finite_constant)
    except JSONDecodeError:
        try:
            normalization = normalize_manual_json_syntax(raw_json)
            normalized_json = normalization.normalized_json
            normalization_rules = normalization.applied_rules
        except JsonNormalizationUnsafe as error:
            raise SimpleEvidenceValidationError(
                [
                    ManualEvidenceValidationIssue(
                        path="$",
                        code="JSON_NORMALIZATION_UNSAFE",
                        message=normalization_error_message(error),
                        invalid_value_summary=None,
                    )
                ]
            ) from error
    except ValueError as error:
        raise SimpleEvidenceValidationError(
            [
                ManualEvidenceValidationIssue(
                    path="$",
                    code="NON_FINITE_VALUE",
                    message="JSON numeric values must be finite.",
                    invalid_value_summary="non-finite number",
                )
            ]
        ) from error

    try:
        simple = SimpleArchitecturalEvidence.model_validate_json(
            normalized_json,
            strict=True,
        )
    except ValidationError as error:
        raise SimpleEvidenceValidationError(simple_validation_issues(error)) from error
    except ValueError as error:
        raise SimpleEvidenceValidationError(
            [
                ManualEvidenceValidationIssue(
                    path="$",
                    code="NON_FINITE_VALUE",
                    message="JSON numeric values must be finite.",
                    invalid_value_summary="non-finite number",
                )
            ]
        ) from error
    return simple, normalized_json, normalization_rules


def _notes_with_room_labels(notes: str | None, labels: list[str]) -> str | None:
    if not labels:
        return notes
    label_note = f"External room labels: {', '.join(labels)}."
    return f"{notes} {label_note}" if notes else label_note


def _relationship_kind(relationship: SimpleRelationship) -> RelationshipKind:
    return {
        SimpleRelationship.OPEN: RelationshipKind.OPEN_CONNECTION,
        SimpleRelationship.DOOR: RelationshipKind.DOOR_CONNECTION,
        SimpleRelationship.SLIDING_DOOR: RelationshipKind.SLIDING_CONNECTION,
        SimpleRelationship.ADJACENT: RelationshipKind.LIKELY_ADJACENT,
        SimpleRelationship.UNKNOWN: RelationshipKind.UNKNOWN,
    }[relationship]


def map_simple_evidence(
    simple: SimpleArchitecturalEvidence,
    *,
    timestamp: datetime | None = None,
) -> ArchitecturalEvidence:
    mapped_at = timestamp or datetime.now(UTC)
    room_ids_by_label: dict[str, list[str]] = {}
    rooms: list[RoomEvidence] = []
    mapping_warnings: list[str] = []

    for index, room in enumerate(simple.rooms, start=1):
        room_id = f"simple_room_{index:03d}"
        room_ids_by_label.setdefault(room.label, []).append(room_id)
        printed = room.printed_dimensions
        parsed_pair = (
            parse_imperial_dimension_pair(printed.raw)
            if printed is not None
            and printed.units == UnitCandidate.FT_IN
            and printed.width is None
            and printed.depth is None
            else None
        )
        parsed_width = printed.width if printed is not None else None
        parsed_depth = printed.depth if printed is not None else None
        if parsed_pair is not None:
            parsed_width, parsed_depth = parsed_pair
        rooms.append(
            RoomEvidence(
                id=room_id,
                page_index=0,
                confidence=DEFAULT_CONFIDENCE,
                evidence_basis=[EvidenceBasis.VISIBLE_TEXT],
                uncertainty_reasons=[DEFAULT_CONFIDENCE_REASON],
                notes=room.notes,
                raw_label=room.label,
                normalized_label=None,
                approximate_region=None,
                printed_dimensions=(
                    PrintedDimensions(
                        raw=printed.raw,
                        width=parsed_width,
                        depth=parsed_depth,
                        units=printed.units,
                        parse_confidence=(
                            DEFAULT_CONFIDENCE if parsed_width is not None else 0.0
                        ),
                    )
                    if printed is not None
                    else None
                ),
                possible_duplicate_of=[],
            )
        )

    def resolve_room_labels(labels: list[str], context: str) -> tuple[list[str], list[str]]:
        resolved: list[str] = []
        reasons: list[str] = []
        for label in labels:
            matches = room_ids_by_label.get(label, [])
            if len(matches) == 1:
                if matches[0] not in resolved:
                    resolved.append(matches[0])
                continue
            reason = f"{context} room label {label!r} was not mapped because it " + (
                "was not found." if not matches else "matched multiple rooms."
            )
            reasons.append(reason)
            mapping_warnings.append(reason)
        return resolved, reasons

    dimensions: list[DimensionEvidence] = []
    for index, dimension in enumerate(simple.dimensions, start=1):
        room_ids, reference_reasons = resolve_room_labels(
            dimension.room_labels,
            f"Dimension {index}",
        )
        parsed_value = dimension.value
        if parsed_value is None and dimension.units == UnitCandidate.FT_IN:
            parsed_value = parse_imperial_length(dimension.text)
        dimensions.append(
            DimensionEvidence(
                id=f"simple_dimension_{index:03d}",
                page_index=0,
                confidence=DEFAULT_CONFIDENCE,
                evidence_basis=[EvidenceBasis.VISIBLE_TEXT],
                uncertainty_reasons=[DEFAULT_CONFIDENCE_REASON, *reference_reasons],
                notes=_notes_with_room_labels(dimension.notes, dimension.room_labels),
                raw_text=dimension.text,
                parsed_value=parsed_value,
                units=dimension.units,
                approximate_region=None,
                likely_orientation=dimension.orientation,
                associated_room_ids=room_ids,
                parse_confidence=(DEFAULT_CONFIDENCE if parsed_value is not None else 0.0),
            )
        )

    def map_openings(
        observations: list[SimpleOpening],
        *,
        kind: OpeningKind,
        prefix: str,
    ) -> list[OpeningEvidence]:
        mapped: list[OpeningEvidence] = []
        for index, opening in enumerate(observations, start=1):
            room_ids, reference_reasons = resolve_room_labels(
                opening.room_labels,
                f"{kind.value} {index}",
            )
            mapped.append(
                OpeningEvidence(
                    id=f"simple_{prefix}_{index:03d}",
                    page_index=0,
                    confidence=DEFAULT_CONFIDENCE,
                    evidence_basis=[
                        EvidenceBasis.VISIBLE_TEXT
                        if opening.code is not None
                        else EvidenceBasis.VISIBLE_GEOMETRY
                    ],
                    uncertainty_reasons=[DEFAULT_CONFIDENCE_REASON, *reference_reasons],
                    notes=_notes_with_room_labels(opening.notes, opening.room_labels),
                    raw_architectural_code=opening.code,
                    normalized_code=None,
                    kind=kind,
                    approximate_region=None,
                    associated_room_ids=room_ids,
                    probable_adjacency_candidates=(
                        [(room_ids[0], room_ids[1])] if len(room_ids) == 2 else []
                    ),
                    visible_swing_evidence=None,
                )
            )
        return mapped

    openings = [
        *map_openings(simple.doors, kind=OpeningKind.DOOR, prefix="door"),
        *map_openings(
            simple.sliding_doors,
            kind=OpeningKind.SLIDING_DOOR,
            prefix="sliding_door",
        ),
        *map_openings(simple.windows, kind=OpeningKind.WINDOW, prefix="window"),
        *map_openings(simple.vents, kind=OpeningKind.VENT, prefix="vent"),
    ]

    adjacencies: list[AdjacencyCandidate] = []
    for index, adjacency in enumerate(simple.adjacencies, start=1):
        room_ids, reference_reasons = resolve_room_labels(
            adjacency.room_labels,
            f"Adjacency {index}",
        )
        if len(room_ids) != 2:
            mapping_warnings.append(
                f"Adjacency {index} was preserved as a warning because its two room "
                "references could not be resolved without guessing."
            )
            continue
        adjacencies.append(
            AdjacencyCandidate(
                id=f"simple_adjacency_{index:03d}",
                page_index=0,
                confidence=DEFAULT_CONFIDENCE,
                evidence_basis=[EvidenceBasis.INFERRED_RELATIONSHIP],
                uncertainty_reasons=[DEFAULT_CONFIDENCE_REASON, *reference_reasons],
                notes=_notes_with_room_labels(adjacency.notes, adjacency.room_labels),
                source_room_evidence_id=room_ids[0],
                target_room_evidence_id=room_ids[1],
                relationship_kind=_relationship_kind(adjacency.relationship),
                supporting_opening_evidence_id=None,
            )
        )

    annotations = [
        AnnotationEvidence(
            id=f"simple_annotation_{index:03d}",
            page_index=0,
            confidence=DEFAULT_CONFIDENCE,
            evidence_basis=[EvidenceBasis.VISIBLE_TEXT],
            uncertainty_reasons=[DEFAULT_CONFIDENCE_REASON],
            notes=None,
            raw_text=text,
            interpretation=None,
            approximate_region=None,
        )
        for index, text in enumerate(simple.annotations, start=1)
    ]
    warnings = [
        EvidenceWarning(code="EXTERNAL_AI_WARNING", message=message, page_index=0)
        for message in simple.warnings
    ]
    warnings.extend(
        EvidenceWarning(code="SIMPLE_REFERENCE_UNRESOLVED", message=message, page_index=0)
        for message in dict.fromkeys(mapping_warnings)
    )
    warnings.append(
        EvidenceWarning(
            code="SIMPLE_MAPPER_DEFAULTS",
            message=(
                "Entity confidence and source-page geometry are mapper-owned defaults; "
                "review all imported observations against the original plan."
            ),
            page_index=None,
        )
    )

    source_filename = Path(simple.source.filename).name
    canonical = ArchitecturalEvidence(
        source=SourceEvidence(
            filename=source_filename,
            source_type=simple.source.source_type,
            pages=[
                SourcePage(
                    page_index=0,
                    image_width=1,
                    image_height=1,
                    source_type=simple.source.source_type,
                    preprocessing=PreprocessingTransform(
                        original_width=1,
                        original_height=1,
                        processed_width=1,
                        processed_height=1,
                        scale_factor=1.0,
                        applied_transformations=[PLACEHOLDER_TRANSFORM],
                    ),
                )
            ],
        ),
        drawing=DrawingEvidence(
            title=simple.source.title,
            orientation_evidence=None,
            scale_annotations=[],
            confidence=DEFAULT_CONFIDENCE if simple.source.title is not None else 0.0,
            uncertainty_reasons=[DEFAULT_CONFIDENCE_REASON],
        ),
        units=UnitEvidence(
            detected_unit=simple.units.primary,
            confidence=(
                0.0 if simple.units.primary == UnitCandidate.UNKNOWN else DEFAULT_CONFIDENCE
            ),
            source_evidence_description=(
                simple.units.evidence or "No visible unit evidence was supplied."
            ),
            alternative_candidates=[],
            uncertainty_reasons=[DEFAULT_CONFIDENCE_REASON],
        ),
        rooms=rooms,
        dimensions=dimensions,
        openings=openings,
        adjacency_candidates=adjacencies,
        annotations=annotations,
        warnings=warnings,
        extraction_metadata=ExtractionMetadata(
            provider="manual_json",
            model_identifier="external-ai-operator-supplied",
            prompt_version=SIMPLE_PROMPT_VERSION,
            extraction_timestamp=mapped_at,
            pages_extracted=1,
            merge_strategy="deterministic SimpleArchitecturalEvidence mapping v1",
        ),
    )
    return ArchitecturalEvidence.model_validate(
        canonical.model_dump(mode="python"),
        strict=True,
    )


def import_simple_evidence(
    raw_json: str,
    *,
    imported_filename: str | None = None,
    operator_note: str | None = None,
    original_source_plan_filename: str | None = None,
    max_bytes: int,
    clock: Callable[[], datetime] | None = None,
) -> ManualEvidenceImportResponse:
    simple, normalized_json, normalization_rules = _parse_simple_evidence(
        raw_json,
        max_bytes=max_bytes,
    )
    timestamp = (clock or (lambda: datetime.now(UTC)))()
    evidence = map_simple_evidence(simple, timestamp=timestamp)
    return build_manual_import_response(
        evidence,
        raw_json=raw_json,
        normalized_json=normalized_json,
        normalization_rules=normalization_rules,
        imported_filename=imported_filename,
        operator_note=operator_note,
        original_source_plan_filename=original_source_plan_filename,
        clock=lambda: timestamp,
    )
