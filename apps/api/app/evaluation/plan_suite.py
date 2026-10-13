"""Offline, source-verified evaluation. No benchmark enters reconstruction input."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter
from datetime import UTC, datetime
from math import isclose
from pathlib import Path
from typing import Literal

from pydantic import Field, HttpUrl, model_validator

from app.domain.evidence import (
    ArchitecturalEvidence,
    DimensionOrientation,
    PageEvidencePayload,
    SourceType,
    UnitCandidate,
)
from app.domain.reconstruction import CandidateStatus, DiagnosticSeverity, ProposalModel
from app.evaluation.evaluator import (
    DimensionComparison,
    GoldenBenchmarkManifest,
    GoldenEvaluationReport,
    evaluate_golden_evidence,
    normalize_code,
)
from app.evaluation.reconstruction_evaluator import (
    GoldenReconstructionBenchmark,
    GoldenReconstructionEvaluation,
    evaluate_golden_reconstruction,
)
from app.ingestion.uploads import IngestedUpload
from app.preprocessing.pages import preprocess_upload
from app.services.architectural_dimensions import dimension_value_mm
from app.services.architectural_extractor import ArchitecturalExtractor
from app.services.reconstruction import create_reconstruction_proposal
from app.services.vision_provider import MockVisionProvider

REPOSITORY_ROOT = Path(__file__).resolve().parents[4]
CATALOG_PATH = REPOSITORY_ROOT / "apps/api/app/benchmarks/plan_evaluation_cases.json"


class PlanCase(ProposalModel):
    id: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    title: str = Field(min_length=1)
    source_path: str
    source_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    source_type: SourceType
    page_count: int = Field(gt=0)
    visible_facts_path: str
    derived_reference_path: str | None = None
    mock_payload_path: str | None = None
    recorded_capture_path: str | None = None
    source_url: HttpUrl | None = None
    source_record_url: HttpUrl | None = None
    source_rights: str | None = None
    basis: str = Field(min_length=1)
    limits: list[str]


class PlanCatalog(ProposalModel):
    version: Literal["1.0"]
    missing_coverage: list[str]
    cases: list[PlanCase] = Field(min_length=1)

    @model_validator(mode="after")
    def unique_cases(self) -> PlanCatalog:
        if len({case.id for case in self.cases}) != len(self.cases):
            raise ValueError("Evaluation case IDs must be unique.")
        if len({case.source_sha256 for case in self.cases}) != len(self.cases):
            raise ValueError("Independent source cases cannot reuse the same PDF bytes.")
        return self


ObservationMethod = Literal["manual-source-transcription", "model-observation"]


class RecordedObservation(ProposalModel):
    version: Literal["1.0"] = "1.0"
    case_id: str
    source_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    method: ObservationMethod
    notes: list[str] = Field(min_length=1)
    evidence: ArchitecturalEvidence

    @model_validator(mode="after")
    def disclose_provider(self) -> RecordedObservation:
        provider = self.evidence.extraction_metadata.provider
        if provider == "mock":
            raise ValueError("A recorded capture cannot relabel mock observations.")
        if self.method == "manual-source-transcription" and provider != "manual_json":
            raise ValueError("Manual transcriptions must retain the manual_json provider label.")
        return self


class ExpectedLength(ProposalModel):
    id: str
    page_index: int = Field(ge=0)
    raw_text: str = Field(min_length=1)
    value_mm: float = Field(gt=0)
    orientation: DimensionOrientation
    description: str


class PlanVisibleFacts(GoldenBenchmarkManifest):
    printed_lengths: list[ExpectedLength] = Field(default_factory=list)
    scope_notes: list[str] = Field(default_factory=list)


class LengthResult(ProposalModel):
    id: str
    status: Literal["matched", "missing", "unmeasured", "ambiguous", "mismatch"]
    expected_mm: float
    observed_mm: float | None = None
    error_mm: float | None = None
    evidence_ids: list[str] = Field(default_factory=list)


class OpeningCodeGap(ProposalModel):
    category: Literal["doors", "windows", "vents"]
    code: str
    expected: int
    detected: int
    missing: int
    unexpected: int


class PipelineCoverage(ProposalModel):
    room_candidate_count: int
    resolved_room_count: int
    unresolved_room_ids: list[str]
    opening_candidate_count: int
    unmeasured_opening_ids: list[str]
    blocking_diagnostic_codes: dict[str, int]
    checks_without_source_truth: list[str]


class PlanEvaluationReport(ProposalModel):
    version: Literal["1.0"] = "1.0"
    case_id: str
    title: str
    dataset_case_count: int
    source_path: str
    source_sha256: str
    source_verified: Literal[True] = True
    source_page_count: int
    evidence_sha256: str
    visible_facts_sha256: str
    observation_mode: Literal["mock-contract-only", "recorded-observation"]
    observation_method: ObservationMethod | None = None
    observation_notes: list[str] = Field(default_factory=list)
    provider: str
    model_identifier: str
    evidence_association: str
    visible_evidence: GoldenEvaluationReport
    room_ids_without_dimension_truth: list[str] = Field(default_factory=list)
    printed_lengths: list[LengthResult] = Field(default_factory=list)
    source_url: HttpUrl | None = None
    source_record_url: HttpUrl | None = None
    source_rights: str | None = None
    opening_code_gaps: list[OpeningCodeGap]
    dimension_issues: list[str]
    derived_fixture_comparison: GoldenReconstructionEvaluation | None
    pipeline: PipelineCoverage
    missing_dataset_coverage: list[str]
    limits: list[str]


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _canonical_hash(value: object) -> str:
    return _sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode())


def _repository_path(root: Path, relative: str) -> Path:
    path = (root / relative).resolve()
    if not path.is_relative_to(root.resolve()) or Path(relative).is_absolute():
        raise ValueError("Evaluation paths must stay within the repository.")
    return path


def load_catalog(path: Path = CATALOG_PATH) -> PlanCatalog:
    return PlanCatalog.model_validate_json(path.read_text(encoding="utf-8"))


def _validate_visible_facts(facts: GoldenBenchmarkManifest, case: PlanCase) -> None:
    if facts.source != case.source_path or facts.primary_unit is UnitCandidate.UNKNOWN:
        raise ValueError(
            "Reference facts must name the selected source and its known primary unit."
        )
    if not facts.rooms or len({room.id for room in facts.rooms}) != len(facts.rooms):
        raise ValueError("Reference rooms must be nonempty and have unique IDs.")
    if any(
        dimension_value_mm(value, UnitCandidate.MM) is None
        for room in facts.rooms
        for value in (room.width, room.depth)
        if value is not None
    ):
        raise ValueError("Reference dimensions must be finite positive millimetres.")
    if any(
        count < 0
        for counts in (facts.opening_code_counts, facts.window_code_counts, facts.vent_code_counts)
        for count in counts.values()
    ):
        raise ValueError("Reference opening counts cannot be negative.")


def load_recorded_capture(case: PlanCase, root: Path = REPOSITORY_ROOT) -> RecordedObservation:
    if case.recorded_capture_path is None:
        raise ValueError("This case has no recorded observation capture.")
    return RecordedObservation.model_validate_json(
        _repository_path(root, case.recorded_capture_path).read_text(encoding="utf-8")
    )


def _length_key(raw: str) -> str:
    return re.sub(r"\s+", "", raw.replace("′", "'").replace("″", '"')).casefold()


def evaluate_printed_lengths(
    evidence: ArchitecturalEvidence, expected: list[ExpectedLength]
) -> list[LengthResult]:
    results: list[LengthResult] = []
    for fact in expected:
        candidates = [
            item
            for item in evidence.dimensions
            if item.page_index == fact.page_index
            and item.likely_orientation is fact.orientation
            and _length_key(item.raw_text) == _length_key(fact.raw_text)
        ]
        result = LengthResult(
            id=fact.id,
            expected_mm=fact.value_mm,
            status="ambiguous" if len(candidates) > 1 else "missing",
            evidence_ids=[item.id for item in candidates],
        )
        if len(candidates) == 1:
            item = candidates[0]
            result.observed_mm = (
                dimension_value_mm(item.parsed_value, item.units)
                if item.parsed_value is not None
                else None
            )
            if result.observed_mm is None:
                result.status = "unmeasured"
            else:
                result.error_mm = abs(result.observed_mm - fact.value_mm)
                result.status = (
                    "matched"
                    if isclose(result.error_mm, 0, rel_tol=0, abs_tol=1e-6)
                    else "mismatch"
                )
                if result.status == "matched":
                    result.error_mm = 0
        results.append(result)
    return results


def _validate_observations(evidence: ArchitecturalEvidence, case: PlanCase) -> None:
    pages = {page.page_index for page in evidence.source.pages}
    if evidence.source.filename.casefold() != Path(case.source_path).name.casefold():
        raise ValueError("Evidence filename does not match the selected source case.")
    if evidence.source.source_type is not case.source_type:
        raise ValueError("Evidence source type does not match the selected source case.")
    if len(evidence.source.pages) != case.page_count or pages != set(range(case.page_count)):
        raise ValueError("Evidence pages do not match the source case.")
    entities = [
        *evidence.rooms,
        *evidence.dimensions,
        *evidence.openings,
        *evidence.adjacency_candidates,
        *evidence.annotations,
    ]
    if len({item.id for item in entities}) != len(entities):
        raise ValueError("Observation entity IDs must be unique.")
    if any(item.page_index not in pages for item in entities):
        raise ValueError("Observation refers to a page absent from the source.")
    room_ids = {room.id for room in evidence.rooms}
    opening_ids = {opening.id for opening in evidence.openings}
    if any(set(item.associated_room_ids) - room_ids for item in evidence.openings):
        raise ValueError("Opening observations reference missing rooms.")
    if any(set(item.associated_room_ids) - room_ids for item in evidence.dimensions):
        raise ValueError("Dimension observations reference missing rooms.")
    for adjacency in evidence.adjacency_candidates:
        if {adjacency.source_room_evidence_id, adjacency.target_room_evidence_id} - room_ids:
            raise ValueError("Adjacency observations reference missing rooms.")
        if adjacency.supporting_opening_evidence_id is not None and (
            adjacency.supporting_opening_evidence_id not in opening_ids
        ):
            raise ValueError("Adjacency observations reference a missing opening.")


def evaluate_case(
    case: PlanCase,
    *,
    root: Path = REPOSITORY_ROOT,
    evidence: ArchitecturalEvidence | None = None,
    capture: RecordedObservation | None = None,
    dataset_case_count: int = 1,
    missing_coverage: list[str] | None = None,
) -> PlanEvaluationReport:
    source = _repository_path(root, case.source_path).read_bytes()
    if _sha256(source) != case.source_sha256:
        raise ValueError("Source SHA-256 mismatch; re-audit the source facts before evaluation.")
    if capture is not None:
        if evidence is not None:
            raise ValueError("Supply a capture or plain evidence, not both.")
        if capture.case_id != case.id or capture.source_sha256 != case.source_sha256:
            raise ValueError("Recorded observation source/case binding does not match.")
        evidence = capture.evidence
    upload = IngestedUpload(
        filename=Path(case.source_path).name,
        source_type=case.source_type,
        content=source,
    )
    pages = preprocess_upload(upload, pdf_render_scale=2, max_image_dimension=2400)
    if len(pages) != case.page_count:
        raise ValueError("Rendered source page count does not match the evaluation case.")
    if evidence is None:
        if case.mock_payload_path is None or case.page_count != 1:
            raise ValueError("This case needs recorded evidence; no compatible mock is supplied.")
        payload = PageEvidencePayload.model_validate_json(
            _repository_path(root, case.mock_payload_path).read_text(encoding="utf-8")
        )
        evidence = ArchitecturalExtractor(
            MockVisionProvider(payloads=[payload]),
            clock=lambda: datetime(2026, 10, 6, tzinfo=UTC),
        ).extract(upload, pages)
    _validate_observations(evidence, case)
    # Generation is complete before reference facts are loaded. These facts
    # cannot improve a proposal or become silent review overrides.
    proposal = create_reconstruction_proposal(evidence)
    facts = PlanVisibleFacts.model_validate_json(
        _repository_path(root, case.visible_facts_path).read_text(encoding="utf-8")
    )
    _validate_visible_facts(facts, case)
    if len({item.id for item in facts.printed_lengths}) != len(facts.printed_lengths) or any(
        item.page_index >= case.page_count for item in facts.printed_lengths
    ):
        raise ValueError("Reference length IDs/pages must be unique and belong to the source.")
    visible = evaluate_golden_evidence(evidence, facts)
    derived = None
    if case.derived_reference_path is not None:
        reference = GoldenReconstructionBenchmark.model_validate_json(
            _repository_path(root, case.derived_reference_path).read_text(encoding="utf-8")
        )
        derived = evaluate_golden_reconstruction(proposal, reference)

    categories: dict[Literal["doors", "windows", "vents"], tuple[set[str], dict[str, int]]] = {
        "doors": ({"door", "sliding_door"}, facts.opening_code_counts),
        "windows": ({"window"}, facts.window_code_counts),
        "vents": ({"vent"}, facts.vent_code_counts),
    }
    gaps: list[OpeningCodeGap] = []
    for category, (kinds, expected) in categories.items():
        detected = Counter(
            code
            for item in evidence.openings
            if item.kind.value in kinds
            if (code := normalize_code(item.normalized_code or item.raw_architectural_code))
        )
        for code in sorted(set(expected) | set(detected)):
            count = expected.get(code, 0)
            gaps.append(
                OpeningCodeGap(
                    category=category,
                    code=code,
                    expected=count,
                    detected=detected[code],
                    missing=max(0, count - detected[code]),
                    unexpected=max(0, detected[code] - count),
                )
            )
    issues = [
        f"{item.room_id}: "
        + ("missing or unknown-unit pair" if item.width_error_mm is None else "dimension mismatch")
        for item in visible.dimensions.results
        if item.comparison is DimensionComparison.MISMATCH
    ]
    return PlanEvaluationReport(
        case_id=case.id,
        title=case.title,
        dataset_case_count=dataset_case_count,
        source_path=case.source_path,
        source_sha256=case.source_sha256,
        source_page_count=len(pages),
        evidence_sha256=_canonical_hash(evidence.model_dump(mode="json", by_alias=True)),
        visible_facts_sha256=_canonical_hash(facts.model_dump(mode="json", by_alias=True)),
        observation_mode=(
            "mock-contract-only"
            if evidence.extraction_metadata.provider == "mock"
            else "recorded-observation"
        ),
        observation_method=capture.method if capture is not None else None,
        observation_notes=capture.notes if capture is not None else [],
        source_url=case.source_url,
        source_record_url=case.source_record_url,
        source_rights=case.source_rights,
        provider=evidence.extraction_metadata.provider,
        model_identifier=evidence.extraction_metadata.model_identifier,
        evidence_association=(
            "The capture declares a matching source SHA-256 and case ID. "
            "This checks the recorded association, not independent extraction accuracy."
        )
        if capture is not None
        else (
            "Local source bytes are verified. The operator supplies the association between "
            "recorded observations and that source; evidence metadata has no source-content hash."
        ),
        visible_evidence=visible,
        room_ids_without_dimension_truth=[room.id for room in facts.rooms if room.width is None],
        printed_lengths=evaluate_printed_lengths(evidence, facts.printed_lengths),
        opening_code_gaps=gaps,
        dimension_issues=issues,
        derived_fixture_comparison=derived,
        pipeline=PipelineCoverage(
            room_candidate_count=len(proposal.rooms),
            resolved_room_count=sum(
                room.status is CandidateStatus.RESOLVED for room in proposal.rooms
            ),
            unresolved_room_ids=sorted(
                room.id for room in proposal.rooms if room.status is not CandidateStatus.RESOLVED
            ),
            opening_candidate_count=len(proposal.openings),
            unmeasured_opening_ids=sorted(
                item.id
                for item in proposal.openings
                if any(
                    field.value is None
                    for field in (
                        item.offset_mm,
                        item.width_mm,
                        item.height_mm,
                        item.sill_height_mm,
                    )
                )
            ),
            blocking_diagnostic_codes=dict(
                sorted(
                    Counter(
                        item.code
                        for item in proposal.diagnostics
                        if item.severity is DiagnosticSeverity.BLOCKING
                    ).items()
                )
            ),
            checks_without_source_truth=[
                "Surveyed global room/wall coordinates and wall thickness/height",
                "Opening offset, width, height and sill",
                "Independent exterior-edge and architectural-floor coverage",
            ],
        ),
        missing_dataset_coverage=missing_coverage or [],
        limits=case.limits
        + facts.scope_notes
        + [
            "No aggregate accuracy score. A mock is a contract check, not a vision result.",
            "Label/code counts do not prove instance locations; repeated labels use best "
            "dimension-pair matching in the legacy visible-evidence evaluator.",
            "Derived fixture placement errors are reference disagreement, "
            "not surveyed source error.",
        ],
    )


def report_markdown(report: PlanEvaluationReport) -> str:
    evidence = report.visible_evidence
    lines = [
        f"# {report.title}",
        "",
        f"Observation mode: **{report.observation_mode}**.",
        f"Observation method: **{report.observation_method or 'unspecified; see provider'}**.",
        f"Provider: `{report.provider}` / `{report.model_identifier}`.",
        f"Dataset: {report.dataset_case_count} independent source plan(s).",
        "",
        f"Verified source: `{report.source_path}` ({report.source_page_count} page(s)).",
        f"Source SHA-256: `{report.source_sha256}`.",
        report.evidence_association,
        "",
    ]
    if report.source_record_url is not None:
        lines.extend(
            [f"Source record and rights: [{report.title}]({report.source_record_url}).", ""]
        )
    lines.extend(report.observation_notes)
    lines.extend(
        [
            "",
            "## Visible-fact coverage",
            "",
            "| Category | Matched / expected | Unexpected |",
            "|---|---:|---:|",
        ]
    )
    for title, metric in (
        ("Rooms", evidence.rooms),
        ("Door codes", evidence.opening_codes),
        ("Window codes", evidence.windows),
        ("Vent codes", evidence.vents),
    ):
        if metric.recall is None:
            lines.append(f"| {title} | Not scored: no reference counts | n/a |")
        else:
            lines.append(
                f"| {title} | {metric.detected_expected_count} / {metric.expected_count} "
                f"| {metric.false_positive_count} |"
            )
    dimensions = evidence.dimensions
    lines.extend(
        [
            "",
            (
                f"Dimensions: {dimensions.exact_match_count} matching pairs "
                f"of {dimensions.expected_count}. Error values use canonical mm; "
                "unknown-unit pairs are unmeasured."
                if dimensions.expected_count
                else "Room dimensions: Not scored; no printed pairs."
            ),
            f"Rooms without dimension ground truth: "
            f"{len(report.room_ids_without_dimension_truth)}. These are not dimension failures.",
            f"Primary source unit: {evidence.primary_unit_detected.value}; "
            f"expected {evidence.primary_unit_expected.value}; "
            f"match: {evidence.primary_unit_match}.",
        ]
    )
    if report.opening_code_gaps:
        lines.extend(
            [
                "",
                "| Opening code | Expected | Detected | Missing | Unexpected |",
                "|---|---:|---:|---:|---:|",
            ]
        )
    lines.extend(
        f"| {item.category}: {item.code} | {item.expected} | {item.detected} "
        f"| {item.missing} | {item.unexpected} |"
        for item in report.opening_code_gaps
    )
    if report.printed_lengths:
        lines.extend(
            [
                "",
                "## Printed length checks (not room footprints)",
                "",
                "| Source length | Result | Expected mm | Observed mm | Error mm |",
                "|---|---|---:|---:|---:|",
            ]
        )
        lines.extend(
            f"| {item.id} | {item.status} | {item.expected_mm} "
            f"| {round(item.observed_mm, 6) if item.observed_mm is not None else 'n/a'} "
            f"| {item.error_mm if item.error_mm is not None else 'n/a'} |"
            for item in report.printed_lengths
        )
    lines.extend(
        [
            "",
            "Dimension issues: "
            + ("; ".join(report.dimension_issues) or "None in this observation set."),
            "",
            "## Reconstruction coverage",
            "",
            f"Resolved rooms: {report.pipeline.resolved_room_count} "
            f"/ {report.pipeline.room_candidate_count}.",
            f"Unmeasured openings: {len(report.pipeline.unmeasured_opening_ids)} "
            f"/ {report.pipeline.opening_candidate_count}.",
            "Blocking diagnostics: "
            + (json.dumps(report.pipeline.blocking_diagnostic_codes, sort_keys=True)),
            "",
            "The JSON report contains unresolved IDs for follow-up. These numbers do not certify "
            "a complete/traversable reconstruction.",
            "",
            "## Checks needing source ground truth",
            "",
        ]
    )
    lines.extend(f"- {item}" for item in report.pipeline.checks_without_source_truth)
    lines.extend(["", "## Dataset gaps and limits", ""])
    lines.extend(f"- {item}" for item in report.missing_dataset_coverage + report.limits)
    return "\n".join(lines) + "\n"


def suite_markdown(reports: list[PlanEvaluationReport]) -> str:
    lines = [
        "# Source-plan evaluation suite",
        "",
        "The cases below exercise recorded manual transcriptions or the explicit Vue mock. "
        "They are not live model accuracy results. No aggregate score is produced.",
        "",
        "| Case | Observations | Resolved rooms | Printed room pairs | Unmeasured openings |",
        "|---|---|---:|---:|---:|",
    ]
    for report in reports:
        pipeline = report.pipeline
        dimensions = report.visible_evidence.dimensions
        pairs = (
            f"{dimensions.exact_match_count}/{dimensions.expected_count}"
            if dimensions.expected_count
            else "Not scored"
        )
        lines.append(
            f"| [{report.case_id}]({report.case_id}.md) "
            f"| {report.observation_method or report.observation_mode} "
            f"| {pipeline.resolved_room_count}/{pipeline.room_candidate_count} "
            f"| {pairs} | {len(pipeline.unmeasured_opening_ids)}"
            f"/{pipeline.opening_candidate_count} |"
        )
    lines.extend(
        [
            "",
            "Missing room dimensions, opening counts and surveyed coordinates remain unscored. "
            "Matching a transcription does not validate detector recall or source geometry.",
            "",
            "See each report for source identity, provenance, blockers and dataset limitations.",
            "",
        ]
    )
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    selection = parser.add_mutually_exclusive_group(required=True)
    selection.add_argument("--case")
    selection.add_argument(
        "--suite", action="store_true", help="Use each case's disclosed capture."
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--mock", action="store_true", help="Offline contract check; no AI call.")
    mode.add_argument(
        "--recorded", action="store_true", help="Use the catalog's source-bound capture."
    )
    mode.add_argument(
        "--evidence", type=Path, help="Existing canonical ArchitecturalEvidence JSON."
    )
    parser.add_argument("--output", type=Path, required=True, help="Explicit report directory.")
    args = parser.parse_args()
    try:
        catalog = load_catalog()
        if args.suite and (args.mock or args.evidence or args.recorded):
            raise ValueError("Suite mode uses catalog captures; do not override its input mode.")
        if not args.suite and not (args.mock or args.evidence or args.recorded):
            raise ValueError("Choose --mock, --recorded or --evidence for a single case.")
        cases = [item for item in catalog.cases if args.suite or item.id == args.case]
        if not cases:
            raise ValueError(
                f"Unknown case {args.case}; choose {[item.id for item in catalog.cases]}."
            )
        evidence = (
            ArchitecturalEvidence.model_validate_json(args.evidence.read_text(encoding="utf-8"))
            if args.evidence
            else None
        )
        reports = [
            evaluate_case(
                case,
                evidence=evidence,
                capture=(
                    load_recorded_capture(case)
                    if args.recorded or (args.suite and case.recorded_capture_path is not None)
                    else None
                ),
                dataset_case_count=len(catalog.cases),
                missing_coverage=catalog.missing_coverage,
            )
            for case in cases
        ]
        args.output.mkdir(parents=True, exist_ok=True)
        for report in reports:
            (args.output / f"{report.case_id}.json").write_text(
                json.dumps(report.model_dump(mode="json", by_alias=True), indent=2, sort_keys=True)
                + "\n",
                encoding="utf-8",
            )
            (args.output / f"{report.case_id}.md").write_text(
                report_markdown(report), encoding="utf-8"
            )
            print(
                f"{report.case_id}: {report.observation_method or report.observation_mode}; "
                f"{report.pipeline.resolved_room_count}/{report.pipeline.room_candidate_count} "
                f"rooms resolved. Reports: {args.output}"
            )
        if args.suite:
            (args.output / "index.md").write_text(suite_markdown(reports), encoding="utf-8")
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
