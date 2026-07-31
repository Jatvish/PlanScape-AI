from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO

import pypdfium2 as pdfium
from PIL import Image, ImageOps, UnidentifiedImageError

from app.domain.errors import PreprocessingError
from app.domain.evidence import PreprocessingTransform, SourcePage, SourceType
from app.ingestion.uploads import IngestedUpload


@dataclass(frozen=True)
class PreprocessedPage:
    metadata: SourcePage
    original_bytes: bytes
    processed_png_bytes: bytes


def _encode_png(image: Image.Image) -> bytes:
    output = BytesIO()
    image.save(output, format="PNG", compress_level=6, optimize=False)
    return output.getvalue()


def _normalize_image(
    image: Image.Image,
    *,
    page_index: int,
    source_type: SourceType,
    max_image_dimension: int,
    original_bytes: bytes,
) -> PreprocessedPage:
    original_width, original_height = image.size
    transformations: list[str] = []

    exif_orientation = image.getexif().get(274, 1)
    transposed = ImageOps.exif_transpose(image)
    if exif_orientation != 1:
        transformations.append("reliable_exif_orientation_normalized")
    normalized = transposed.convert("RGB")
    if transposed.mode != "RGB":
        transformations.append("color_normalized_to_rgb")

    longest_side = max(normalized.size)
    scale_factor = min(1.0, max_image_dimension / longest_side)
    if scale_factor < 1.0:
        processed_size = (
            max(1, round(normalized.width * scale_factor)),
            max(1, round(normalized.height * scale_factor)),
        )
        normalized = normalized.resize(processed_size, Image.Resampling.LANCZOS)
        transformations.append("aspect_preserving_downscale")
    transformations.append("format_normalized_to_png")

    processed_bytes = _encode_png(normalized)
    metadata = SourcePage(
        page_index=page_index,
        image_width=normalized.width,
        image_height=normalized.height,
        source_type=source_type,
        preprocessing=PreprocessingTransform(
            original_width=original_width,
            original_height=original_height,
            processed_width=normalized.width,
            processed_height=normalized.height,
            scale_factor=scale_factor,
            applied_transformations=transformations,
        ),
    )
    return PreprocessedPage(
        metadata=metadata,
        original_bytes=original_bytes,
        processed_png_bytes=processed_bytes,
    )


def _render_pdf_pages(
    upload: IngestedUpload,
    *,
    render_scale: float,
    max_image_dimension: int,
) -> list[PreprocessedPage]:
    try:
        document = pdfium.PdfDocument(upload.content)
    except Exception as error:
        raise PreprocessingError("Uploaded PDF could not be opened.") from error
    try:
        if len(document) == 0:
            raise PreprocessingError("Uploaded PDF contains no pages.")
        pages: list[PreprocessedPage] = []
        for page_index in range(len(document)):
            page = document[page_index]
            try:
                bitmap = page.render(scale=render_scale)
                try:
                    rendered = bitmap.to_pil()
                    original_bytes = _encode_png(rendered.convert("RGB"))
                    pages.append(
                        _normalize_image(
                            rendered,
                            page_index=page_index,
                            source_type=SourceType.PDF,
                            max_image_dimension=max_image_dimension,
                            original_bytes=original_bytes,
                        )
                    )
                finally:
                    bitmap.close()
            finally:
                page.close()
        return pages
    finally:
        document.close()


def _render_uploaded_image(
    upload: IngestedUpload,
    *,
    max_image_dimension: int,
) -> list[PreprocessedPage]:
    try:
        with Image.open(BytesIO(upload.content)) as image:
            image.load()
            page = _normalize_image(
                image,
                page_index=0,
                source_type=upload.source_type,
                max_image_dimension=max_image_dimension,
                original_bytes=upload.content,
            )
    except (UnidentifiedImageError, OSError, ValueError) as error:
        raise PreprocessingError("Uploaded image could not be decoded.") from error
    return [page]


def preprocess_upload(
    upload: IngestedUpload,
    *,
    pdf_render_scale: float,
    max_image_dimension: int,
) -> list[PreprocessedPage]:
    if upload.source_type is SourceType.PDF:
        return _render_pdf_pages(
            upload,
            render_scale=pdf_render_scale,
            max_image_dimension=max_image_dimension,
        )
    return _render_uploaded_image(upload, max_image_dimension=max_image_dimension)
