from typing import Literal

from app.domain.evidence import (
    ArchitecturalEvidence,
    EvidenceModel,
    EvidenceWarning,
    PreprocessingSummary,
)
from app.evaluation.evaluator import GoldenEvaluationReport

ProviderName = Literal["mock", "openai", "gemini", "local_qwen"]


class HealthResponse(EvidenceModel):
    status: Literal["ok"] = "ok"
    service: Literal["planscape-api"] = "planscape-api"
    evidence_schema_version: Literal["1.0"] = "1.0"
    provider: ProviderName
    model: str
    provider_configured: bool
    endpoint_reachable: bool | None = None
    model_available: bool | None = None


class ProviderErrorResponse(EvidenceModel):
    code: str
    message: str
    provider: ProviderName
    retryable: bool
    request_id: str | None = None


class EvidenceExtractionResponse(EvidenceModel):
    evidence: ArchitecturalEvidence
    preprocessing: PreprocessingSummary
    warnings: list[EvidenceWarning]
    evaluation: GoldenEvaluationReport | None = None
    saved_output_path: str | None = None
