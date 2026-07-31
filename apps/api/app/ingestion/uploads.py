from dataclasses import dataclass
from pathlib import Path

from fastapi import UploadFile

from app.domain.errors import UploadValidationError
from app.domain.evidence import SourceType

SUPPORTED_UPLOADS: dict[str, tuple[SourceType, frozenset[str]]] = {
    ".pdf": (SourceType.PDF, frozenset({"application/pdf"})),
    ".png": (SourceType.PNG, frozenset({"image/png"})),
    ".jpg": (SourceType.JPEG, frozenset({"image/jpeg", "image/jpg"})),
    ".jpeg": (SourceType.JPEG, frozenset({"image/jpeg", "image/jpg"})),
}


def _content_matches_source_type(content: bytes, source_type: SourceType) -> bool:
    if source_type is SourceType.PDF:
        return content.startswith(b"%PDF-")
    if source_type is SourceType.PNG:
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    return content.startswith(b"\xff\xd8\xff")


@dataclass(frozen=True)
class IngestedUpload:
    filename: str
    source_type: SourceType
    content: bytes


async def ingest_upload(upload: UploadFile, max_upload_bytes: int) -> IngestedUpload:
    filename = Path(upload.filename or "").name
    if not filename:
        raise UploadValidationError("A source filename is required.")

    extension = Path(filename).suffix.lower()
    supported = SUPPORTED_UPLOADS.get(extension)
    if supported is None:
        raise UploadValidationError("Supported file extensions are PDF, PNG, JPG, and JPEG.")
    source_type, mime_types = supported
    if upload.content_type not in mime_types:
        raise UploadValidationError(
            f'Content type "{upload.content_type or "unknown"}" does not match {extension}.'
        )

    try:
        content = await upload.read(max_upload_bytes + 1)
    finally:
        await upload.close()
    if not content:
        raise UploadValidationError("Uploaded plan must not be empty.")
    if len(content) > max_upload_bytes:
        raise UploadValidationError(
            f"Uploaded plan exceeds the configured {max_upload_bytes}-byte limit."
        )
    if not _content_matches_source_type(content, source_type):
        raise UploadValidationError("Uploaded content does not match the declared file type.")
    return IngestedUpload(filename=filename, source_type=source_type, content=content)
