from __future__ import annotations

from io import BytesIO
from pathlib import Path

import pypdfium2 as pdfium
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.config import Settings
from app.main import create_app
from app.services.vision_provider import MockVisionProvider


def make_image_bytes(
    image_format: str = "PNG",
    *,
    size: tuple[int, int] = (80, 40),
) -> bytes:
    output = BytesIO()
    Image.new("RGB", size, "white").save(output, format=image_format)
    return output.getvalue()


def make_pdf_bytes(page_sizes: list[tuple[int, int]]) -> bytes:
    document = pdfium.PdfDocument.new()
    try:
        for width, height in page_sizes:
            page = document.new_page(width, height)
            page.close()
        output = BytesIO()
        document.save(output)
        return output.getvalue()
    finally:
        document.close()


@pytest.fixture
def client(tmp_path: Path) -> TestClient:
    settings = Settings(development_output_dir=tmp_path)
    return TestClient(create_app(settings=settings, provider=MockVisionProvider()))
