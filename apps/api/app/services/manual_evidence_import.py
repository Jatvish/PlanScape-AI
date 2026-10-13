from __future__ import annotations

import hashlib
import json
import math
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from json import JSONDecodeError
from pathlib import Path
from typing import Any, NoReturn

from pydantic import ValidationError

from app.domain.evidence import ArchitecturalEvidence
from app.domain.manual_import import (
    ManualEvidenceImportMetadata,
    ManualEvidenceImportResponse,
    ManualEvidenceValidationIssue,
    ManualPromptPackage,
)
from app.services.manual_json_normalizer import (
    ASCII_INCH_QUOTE_GUIDANCE,
    JsonNormalizationUnsafe,
    normalize_manual_json_syntax,
)

MANUAL_INTERNAL_PROMPT_VERSION = "manual-architectural-evidence-v1"
SIMPLE_PROMPT_VERSION = "simple-architectural-evidence-v2"

SIMPLE_CHATGPT_PROMPT = """
PlanScape floor-plan evidence extraction
Analyze every attached floor-plan page as visible evidence only.
Return one compact SimpleArchitecturalEvidence JSON object.
Return JSON only, without Markdown fences or commentary.
Use Unicode prime symbols for dimensions: feet = ′ and inches = ″.
Never use a raw ASCII double quote as an inch symbol inside JSON.
Write measurements like 17′6″ x 13′0″, 4′4″ WIDE UTILITY, or 8′-4″.

Extract:
- the source filename, file type, and visible drawing title;
- the primary printed measurement unit and the text supporting it;
- every visible room or space label;
- printed room dimensions and standalone dimension text;
- door, sliding-door, window, and vent observations;
- likely room adjacencies;
- visible annotations, uncertainty, and warnings.

Rules:
- Preserve labels, codes, numeric digits and units exactly where legible.
- Normalize only feet/inch punctuation to Unicode ′ and ″, including spaces,
  hyphens, decimal inches and fractions: 6′ 0 1/2″, 8′-4″, 36″.
- Before returning, check that the complete response parses as JSON.
  All keys and string delimiters use ASCII double quotes; measurement marks
  inside strings use Unicode primes. Escape any other literal quote as \\".
- Do not invent measurements, room names, connections, or unsupported precision.
- Do not derive dimensions from codes such as D1, W1, V1, or SLD1.
- Do not generate walls, coordinates, polygons, meshes, or 3D geometry.
- Use null for an unknown optional value and [] when a category has no observations.
- Use "unknown" when a required unit, dimension orientation, or relationship is unclear.
- Every dimensions item requires text and units; orientation applies only to dimensions.
- Doors, slidingDoors, windows, and vents use only code, roomLabels, and notes.
- roomLabels contains visible room labels, not generated identifiers.
- Opening roomLabels may be empty when repeated labels make them ambiguous; add a warning.
- Every adjacency requires exactly two unambiguous roomLabels; otherwise omit it and warn.
- Numeric width/depth/value fields are optional; never calculate them from an image scale.
- For feet and inches, preserve digits/units, normalize measurement marks, and use ft_in.

Use exactly these field names; replace measurement marks with ′ and ″.
This concise example demonstrates the required shape only:
{
  "source": {
    "filename": "example-plan.pdf",
    "type": "pdf",
    "title": "GROUND FLOOR"
  },
  "units": {
    "primary": "ft_in",
    "evidence": "Room dimensions are printed in feet and inches."
  },
  "rooms": [
    {
      "label": "LIVING",
      "printedDimensions": {
        "raw": "17′6″ x 13′0″",
        "width": 17.5,
        "depth": 13,
        "units": "ft_in"
      },
      "notes": null
    }
  ],
  "dimensions": [],
  "doors": [
    {"code": "D1", "roomLabels": ["LIVING", "HALL"], "notes": null}
  ],
  "slidingDoors": [],
  "windows": [],
  "vents": [],
  "adjacencies": [
    {"roomLabels": ["LIVING", "HALL"], "relationship": "door", "notes": null}
  ],
  "annotations": [],
  "warnings": ["HALL label is partially obscured."]
}

Allowed source types: pdf, png, jpeg.
Allowed units: mm, cm, m, ft_in, unknown.
Allowed orientations: horizontal, vertical, unknown.
Allowed relationships: open, door, sliding_door, adjacent, unknown.
Return the complete JSON object now.
""".strip()

INTERNAL_CORRECTION_PROMPT_TEMPLATE = """
Your previous JSON failed validation.

Correct only the JSON structure and fields using these validation errors:
[VALIDATION_ERRORS]

Use the original floor-plan image.
Do not add evidence not visibly supported.
Return corrected JSON only.
Do not include Markdown fences or explanations.
""".strip()

SIMPLE_CORRECTION_PROMPT_TEMPLATE = """
Your previous SimpleArchitecturalEvidence JSON failed validation.

Correct only the listed JSON fields and structure:
[VALIDATION_ERRORS]

Use the original floor-plan images and the original PlanScape prompt.
Use Unicode ′ and ″ for every feet/inch mark; keep all digits, fractions and
units unchanged. Check the whole response parses as JSON before returning.
Do not add evidence that is not visibly supported.
Return the complete corrected SimpleArchitecturalEvidence JSON object only.
Do not include Markdown fences or explanations.
""".strip()

PDF_TO_IMAGE_GUIDANCE = (
    "For consumer chat tools, render each PDF page as a high-resolution PNG or JPEG and "
    "upload the page images directly. Preserve page order, orientation, labels, dimensions, "
    "and schedules. Do not assume the chat tool visually reads embedded PDF pages."
)

NORMALIZATION_WARNING = (
    "JSON formatting was repaired automatically. Architectural accuracy was not "
    "verified; review the imported evidence against the source floor plan."
)


def deduplicate_validation_issues(
    issues: list[ManualEvidenceValidationIssue],
) -> list[ManualEvidenceValidationIssue]:
    unique: list[ManualEvidenceValidationIssue] = []
    seen: set[tuple[str, str, str, str | None]] = set()
    for issue in issues:
        key = (issue.path, issue.code, issue.message, issue.invalid_value_summary)
        if key not in seen:
            seen.add(key)
            unique.append(issue)
    return unique


def normalization_error_message(error: JsonNormalizationUnsafe) -> str:
    if str(error) == ASCII_INCH_QUOTE_GUIDANCE:
        return ASCII_INCH_QUOTE_GUIDANCE
    return "JSON formatting could not be normalized without guessing."


class ManualEvidenceValidationError(Exception):
    def __init__(
        self,
        issues: list[ManualEvidenceValidationIssue],
        *,
        http_status: int = 422,
    ) -> None:
        super().__init__("Manual evidence JSON failed strict validation.")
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


def _issue_from_validation_detail(detail: Mapping[str, Any]) -> ManualEvidenceValidationIssue:
    location = tuple(detail.get("loc", ()))
    path = _json_path(location)
    error_type = str(detail.get("type", "value_error"))
    if error_type == "extra_forbidden":
        code = "UNKNOWN_FIELD"
        message = "Field is not allowed by ArchitecturalEvidence 1.0."
    elif error_type == "missing":
        code = "REQUIRED_FIELD_MISSING"
        message = "Required ArchitecturalEvidence 1.0 field is missing."
    elif path in {"version", "extractionMetadata.evidenceSchemaVersion"}:
        code = "WRONG_SCHEMA_VERSION"
        message = "Schema version must be 1.0."
    elif error_type == "enum":
        code = "INVALID_ENUM"
        message = "Value is not an allowed ArchitecturalEvidence 1.0 enum member."
    elif path.endswith("confidence") and error_type in {
        "greater_than_equal",
        "less_than_equal",
    }:
        code = "VALUE_OUT_OF_RANGE"
        message = "Confidence must be between 0 and 1."
    elif error_type in {
        "greater_than",
        "greater_than_equal",
        "less_than",
        "less_than_equal",
    }:
        code = "VALUE_OUT_OF_RANGE"
        message = "Numeric value is outside the allowed range."
    elif "printedDimensions" in path or path.startswith("dimensions"):
        code = "MALFORMED_DIMENSIONS"
        message = "Dimension evidence does not satisfy the schema contract."
    elif error_type == "finite_number":
        code = "NON_FINITE_VALUE"
        message = "Numeric values must be finite."
    else:
        code = "INVALID_VALUE"
        message = "Value does not match ArchitecturalEvidence 1.0."
    return ManualEvidenceValidationIssue(
        path=path,
        code=code,
        message=message,
        invalid_value_summary=_invalid_value_summary(detail.get("input")),
    )


def validation_issues_from_pydantic(error: ValidationError) -> list[ManualEvidenceValidationIssue]:
    return [_issue_from_validation_detail(detail) for detail in error.errors()]


def validation_error_summary(issues: list[ManualEvidenceValidationIssue]) -> str:
    return "\n".join(f"{issue.path}\n{issue.code}\n{issue.message}" for issue in issues)


def build_repair_prompt(issues: list[ManualEvidenceValidationIssue]) -> str:
    return INTERNAL_CORRECTION_PROMPT_TEMPLATE.replace(
        "[VALIDATION_ERRORS]",
        validation_error_summary(issues),
    )


def _reject_non_finite_constant(value: str) -> NoReturn:
    raise ValueError(f"Non-finite JSON constant {value} is not allowed.")


def _canonical_json(evidence: ArchitecturalEvidence) -> str:
    return json.dumps(
        evidence.model_dump(mode="json", by_alias=True),
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
    )


def build_manual_import_response(
    evidence: ArchitecturalEvidence,
    *,
    raw_json: str,
    normalized_json: str,
    normalization_rules: tuple[str, ...],
    imported_filename: str | None,
    operator_note: str | None,
    original_source_plan_filename: str | None,
    clock: Callable[[], datetime] | None = None,
) -> ManualEvidenceImportResponse:
    canonical = _canonical_json(evidence)
    raw_hash = hashlib.sha256(raw_json.encode("utf-8")).hexdigest()
    normalized_hash = hashlib.sha256(normalized_json.encode("utf-8")).hexdigest()
    canonical_hash = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    safe_filename = Path(imported_filename or "pasted-evidence.json").name
    timestamp = (clock or (lambda: datetime.now(UTC)))()
    metadata = ManualEvidenceImportMetadata(
        imported_filename=safe_filename,
        import_timestamp=timestamp,
        operator_note=(operator_note.strip() if operator_note and operator_note.strip() else None),
        original_source_plan_filename=(
            Path(original_source_plan_filename).name
            if original_source_plan_filename and original_source_plan_filename.strip()
            else None
        ),
        normalization_occurred=bool(normalization_rules),
        normalization_rules=list(normalization_rules),
        normalization_warning=(NORMALIZATION_WARNING if normalization_rules else None),
        raw_json_sha256=raw_hash,
        normalized_json_sha256=normalized_hash,
        canonical_evidence_sha256=canonical_hash,
    )
    return ManualEvidenceImportResponse(
        evidence=evidence,
        import_metadata=metadata,
        warnings=evidence.warnings,
        raw_json=raw_json,
    )


def import_manual_evidence(
    raw_json: str,
    *,
    imported_filename: str | None = None,
    operator_note: str | None = None,
    original_source_plan_filename: str | None = None,
    max_bytes: int,
    clock: Callable[[], datetime] | None = None,
) -> ManualEvidenceImportResponse:
    if len(raw_json.encode("utf-8")) > max_bytes:
        raise ManualEvidenceValidationError(
            [
                ManualEvidenceValidationIssue(
                    path="$",
                    code="IMPORT_TOO_LARGE",
                    message=f"Manual evidence JSON exceeds the configured {max_bytes}-byte limit.",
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
            raise ManualEvidenceValidationError(
                [
                    ManualEvidenceValidationIssue(
                        path="$",
                        code="JSON_NORMALIZATION_UNSAFE",
                        message=normalization_error_message(error),
                        invalid_value_summary=None,
                    )
                ]
            ) from error
        try:
            json.loads(normalized_json, parse_constant=_reject_non_finite_constant)
        except JSONDecodeError as error:
            raise ManualEvidenceValidationError(
                [
                    ManualEvidenceValidationIssue(
                        path="$",
                        code="JSON_NORMALIZATION_UNSAFE",
                        message=("JSON formatting could not be normalized without guessing."),
                        invalid_value_summary=None,
                    )
                ]
            ) from error
        except ValueError as error:
            raise ManualEvidenceValidationError(
                [
                    ManualEvidenceValidationIssue(
                        path="$",
                        code="NON_FINITE_VALUE",
                        message="JSON numeric values must be finite.",
                        invalid_value_summary="non-finite number",
                    )
                ]
            ) from error
    except ValueError as error:
        raise ManualEvidenceValidationError(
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
        evidence = ArchitecturalEvidence.model_validate_json(normalized_json, strict=True)
    except ValidationError as error:
        raise ManualEvidenceValidationError(validation_issues_from_pydantic(error)) from error

    if evidence.extraction_metadata.provider != "manual_json":
        raise ManualEvidenceValidationError(
            [
                ManualEvidenceValidationIssue(
                    path="extractionMetadata.provider",
                    code="MANUAL_ORIGIN_REQUIRED",
                    message="Manually imported evidence must identify its provider as manual_json.",
                    invalid_value_summary="non-manual provider identifier",
                )
            ]
        )

    return build_manual_import_response(
        evidence,
        raw_json=raw_json,
        normalized_json=normalized_json,
        normalization_rules=normalization_rules,
        imported_filename=imported_filename,
        operator_note=operator_note,
        original_source_plan_filename=original_source_plan_filename,
        clock=clock,
    )


def _synthetic_example() -> ArchitecturalEvidence:
    return ArchitecturalEvidence.model_validate(
        {
            "version": "1.0",
            "source": {
                "filename": "synthetic-example.png",
                "sourceType": "png",
                "pages": [
                    {
                        "pageIndex": 0,
                        "imageWidth": 1200,
                        "imageHeight": 800,
                        "sourceType": "png",
                        "preprocessing": {
                            "originalWidth": 1200,
                            "originalHeight": 800,
                            "processedWidth": 1200,
                            "processedHeight": 800,
                            "scaleFactor": 1.0,
                            "appliedTransformations": [],
                        },
                    }
                ],
            },
            "drawing": {
                "title": "SYNTHETIC EXAMPLE",
                "orientationEvidence": None,
                "scaleAnnotations": [],
                "confidence": 0.5,
                "uncertaintyReasons": ["Synthetic example; not extracted from a customer plan."],
            },
            "units": {
                "detectedUnit": "unknown",
                "confidence": 0.0,
                "sourceEvidenceDescription": "No visible unit in this synthetic example.",
                "alternativeCandidates": [],
                "uncertaintyReasons": ["Unit intentionally unknown."],
            },
            "rooms": [
                {
                    "id": "room_1",
                    "pageIndex": 0,
                    "confidence": 0.75,
                    "evidenceBasis": ["VISIBLE_TEXT"],
                    "uncertaintyReasons": [],
                    "notes": "Synthetic evidence only.",
                    "rawLabel": "SYNTHETIC ROOM",
                    "normalizedLabel": "Synthetic Room",
                    "approximateRegion": None,
                    "printedDimensions": None,
                    "possibleDuplicateOf": [],
                }
            ],
            "dimensions": [],
            "openings": [],
            "adjacencyCandidates": [],
            "annotations": [],
            "warnings": [
                {
                    "code": "SYNTHETIC_EXAMPLE",
                    "message": "This example is instructional and contains no real plan evidence.",
                    "pageIndex": 0,
                }
            ],
            "extractionMetadata": {
                "provider": "manual_json",
                "modelIdentifier": "manual-operator-example",
                "evidenceSchemaVersion": "1.0",
                "promptVersion": MANUAL_INTERNAL_PROMPT_VERSION,
                "extractionTimestamp": "2000-01-01T00:00:00Z",
                "pagesExtracted": 1,
                "mergeStrategy": "manual operator supplied ArchitecturalEvidence 1.0",
            },
        }
    )


def build_manual_prompt_package() -> ManualPromptPackage:
    return ManualPromptPackage(
        prompt_version=SIMPLE_PROMPT_VERSION,
        prompt_text=SIMPLE_CHATGPT_PROMPT,
        correction_prompt_template=SIMPLE_CORRECTION_PROMPT_TEMPLATE,
        pdf_to_image_guidance=PDF_TO_IMAGE_GUIDANCE,
    )


def build_synthetic_internal_evidence() -> ArchitecturalEvidence:
    return _synthetic_example()
