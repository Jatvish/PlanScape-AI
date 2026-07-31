from __future__ import annotations

from io import BytesIO

import pytest
from fastapi import UploadFile
from starlette.datastructures import Headers

from app.domain.errors import PreprocessingError, UploadValidationError
from app.domain.evidence import SourceType
from app.ingestion.uploads import IngestedUpload, ingest_upload
from app.preprocessing.pages import preprocess_upload
from tests.conftest import make_image_bytes, make_pdf_bytes


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("filename", "content_type", "content", "expected_type"),
    [
        ("plan.png", "image/png", make_image_bytes(), SourceType.PNG),
        (
            "plan.jpg",
            "image/jpeg",
            make_image_bytes("JPEG"),
            SourceType.JPEG,
        ),
        (
            "plan.pdf",
            "application/pdf",
            make_pdf_bytes([(100, 50)]),
            SourceType.PDF,
        ),
    ],
)
async def test_accepts_supported_uploads(
    filename: str,
    content_type: str,
    content: bytes,
    expected_type: SourceType,
) -> None:
    upload = UploadFile(
        filename=filename,
        file=BytesIO(content),
        headers=Headers({"content-type": content_type}),
    )

    ingested = await ingest_upload(upload, 1_000_000)

    assert ingested.source_type is expected_type
    assert ingested.content == content


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("filename", "content_type", "content", "message"),
    [
        ("plan.gif", "image/gif", b"GIF89a", "extensions"),
        ("plan.png", "image/jpeg", make_image_bytes(), "does not match"),
        ("plan.png", "image/png", b"", "must not be empty"),
        ("plan.png", "image/png", b"not-png", "does not match"),
    ],
)
async def test_rejects_invalid_uploads(
    filename: str,
    content_type: str,
    content: bytes,
    message: str,
) -> None:
    upload = UploadFile(
        filename=filename,
        file=BytesIO(content),
        headers=Headers({"content-type": content_type}),
    )

    with pytest.raises(UploadValidationError, match=message):
        await ingest_upload(upload, 1_000_000)


@pytest.mark.anyio
async def test_rejects_upload_larger_than_configured_limit() -> None:
    content = make_image_bytes()
    upload = UploadFile(
        filename="plan.png",
        file=BytesIO(content),
        headers=Headers({"content-type": "image/png"}),
    )

    with pytest.raises(UploadValidationError, match="exceeds"):
        await ingest_upload(upload, len(content) - 1)


def test_preprocesses_multi_page_pdf_in_source_order_and_preserves_aspect_ratio() -> None:
    upload = IngestedUpload(
        filename="two-pages.pdf",
        source_type=SourceType.PDF,
        content=make_pdf_bytes([(200, 100), (100, 200)]),
    )

    pages = preprocess_upload(
        upload,
        pdf_render_scale=2,
        max_image_dimension=240,
    )

    assert [page.metadata.page_index for page in pages] == [0, 1]
    assert [(page.metadata.image_width, page.metadata.image_height) for page in pages] == [
        (240, 120),
        (120, 240),
    ]
    assert all(page.metadata.preprocessing.scale_factor == pytest.approx(0.6) for page in pages)
    assert all(page.processed_png_bytes.startswith(b"\x89PNG") for page in pages)


def test_preprocesses_image_without_claiming_unused_exif_transform() -> None:
    upload = IngestedUpload(
        filename="plan.png",
        source_type=SourceType.PNG,
        content=make_image_bytes(size=(80, 40)),
    )

    [page] = preprocess_upload(
        upload,
        pdf_render_scale=2,
        max_image_dimension=2400,
    )

    assert page.metadata.preprocessing.scale_factor == 1
    assert "reliable_exif_orientation_normalized" not in (
        page.metadata.preprocessing.applied_transformations
    )
    assert page.metadata.preprocessing.applied_transformations == ["format_normalized_to_png"]


def test_rejects_corrupt_image_during_preprocessing() -> None:
    upload = IngestedUpload(
        filename="plan.png",
        source_type=SourceType.PNG,
        content=b"\x89PNG\r\n\x1a\ncorrupt",
    )

    with pytest.raises(PreprocessingError, match="could not be decoded"):
        preprocess_upload(
            upload,
            pdf_render_scale=2,
            max_image_dimension=2400,
        )
