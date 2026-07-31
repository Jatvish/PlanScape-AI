from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from app.domain.evidence import ArchitecturalEvidence, EvidenceModel, EvidenceWarning

RawJson = Annotated[str, StringConstraints(min_length=1, strip_whitespace=False)]


class ManualEvidenceTextImportRequest(EvidenceModel):
    raw_json: RawJson
    imported_filename: str | None = Field(default=None, max_length=255)
    operator_note: str | None = Field(default=None, max_length=1000)
    original_source_plan_filename: str | None = Field(default=None, max_length=255)


class ManualEvidenceValidationIssue(EvidenceModel):
    path: str = Field(min_length=1)
    code: str = Field(min_length=1)
    message: str = Field(min_length=1)
    invalid_value_summary: str | None = None


class ManualEvidenceValidationErrorResponse(EvidenceModel):
    code: Literal["MANUAL_EVIDENCE_INVALID"] = "MANUAL_EVIDENCE_INVALID"
    message: str = "Manual evidence JSON failed strict validation."
    errors: list[ManualEvidenceValidationIssue] = Field(min_length=1)
    validation_error_summary: str
    repair_prompt: str


class ManualEvidenceImportMetadata(EvidenceModel):
    import_method: Literal["manual_json"] = "manual_json"
    imported_filename: str
    import_timestamp: datetime
    evidence_schema_version: Literal["1.0"] = "1.0"
    operator_note: str | None = None
    original_source_plan_filename: str | None = None
    normalization_occurred: bool
    normalization_rules: list[str] = Field(default_factory=list)
    normalization_warning: str | None = None
    raw_json_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    normalized_json_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    canonical_evidence_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class ManualEvidenceImportResponse(EvidenceModel):
    evidence: ArchitecturalEvidence
    import_metadata: ManualEvidenceImportMetadata
    warnings: list[EvidenceWarning]
    raw_json: RawJson


class ManualPromptPackage(EvidenceModel):
    package_version: Literal["1.0"] = "1.0"
    prompt_version: str
    prompt_text: str
    correction_prompt_template: str
    pdf_to_image_guidance: str
