from __future__ import annotations

import json
from collections.abc import Callable
from contextlib import nullcontext
from datetime import UTC, datetime
from pathlib import Path

from app.domain.evidence import (
    ArchitecturalEvidence,
    ExtractionMetadata,
    SourceEvidence,
)
from app.ingestion.uploads import IngestedUpload
from app.interpretation.merge import merge_page_payloads
from app.interpretation.prompt import PROMPT_VERSION
from app.preprocessing.pages import PreprocessedPage
from app.services.vision_provider import ExtractionSessionVisionProvider, VisionProvider


class ArchitecturalExtractor:
    def __init__(
        self,
        provider: VisionProvider,
        *,
        clock: Callable[[], datetime] | None = None,
    ) -> None:
        self._provider = provider
        self._clock = clock or (lambda: datetime.now(UTC))

    def extract(
        self,
        upload: IngestedUpload,
        pages: list[PreprocessedPage],
    ) -> ArchitecturalEvidence:
        session = (
            self._provider.extraction_session()
            if isinstance(self._provider, ExtractionSessionVisionProvider)
            else nullcontext()
        )
        with session:
            payloads = [
                self._provider.extract_page(page, source_filename=upload.filename) for page in pages
            ]
        (
            drawing,
            units,
            rooms,
            dimensions,
            openings,
            adjacency_candidates,
            annotations,
            warnings,
        ) = merge_page_payloads(payloads)
        return ArchitecturalEvidence(
            source=SourceEvidence(
                filename=upload.filename,
                source_type=upload.source_type,
                pages=[page.metadata for page in pages],
            ),
            drawing=drawing,
            units=units,
            rooms=rooms,
            dimensions=dimensions,
            openings=openings,
            adjacency_candidates=adjacency_candidates,
            annotations=annotations,
            warnings=warnings,
            extraction_metadata=ExtractionMetadata(
                provider=self._provider.provider_name,
                model_identifier=self._provider.model_identifier,
                prompt_version=PROMPT_VERSION,
                extraction_timestamp=self._clock(),
                pages_extracted=len(pages),
                merge_strategy="page-namespaced conservative merge with duplicate warnings",
            ),
        )


def save_evidence_json(
    evidence: ArchitecturalEvidence,
    output_directory: Path,
) -> Path:
    output_directory.mkdir(parents=True, exist_ok=True)
    safe_stem = (
        "".join(
            character if character.isalnum() or character in {"-", "_"} else "_"
            for character in Path(evidence.source.filename).stem
        ).strip("_")
        or "plan"
    )
    output_path = output_directory / f"{safe_stem}_architectural_evidence.json"
    serialized = json.dumps(
        evidence.model_dump(mode="json", by_alias=True),
        indent=2,
        sort_keys=True,
        ensure_ascii=False,
    )
    output_path.write_text(f"{serialized}\n", encoding="utf-8")
    return output_path
