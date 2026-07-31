from __future__ import annotations

import pytest

from app.services.architectural_dimensions import (
    parse_imperial_dimension_pair,
    parse_imperial_length,
)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("11′0″X17′10½″", (11.0, 17.875)),
        ("11′0″ x 13′7½″", (11.0, 13.625)),
        ("11′0″ × 8′4½″", (11.0, 8.375)),
        ('17\'6" x 13\'0"', (17.5, 13.0)),
        ("5′6″X5′0″", (5.5, 5.0)),
    ],
)
def test_explicit_imperial_dimension_pairs_parse_deterministically(
    raw: str,
    expected: tuple[float, float],
) -> None:
    assert parse_imperial_dimension_pair(raw) == expected


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("4′3″ WIDE UTILITY", 4.25),
        ("8′-4″", 8 + 4 / 12),
        ("5′ WIDE BALCONY", 5.0),
        ("7′3¾″", 7.3125),
        ("6′2¼″ HIGH", 6.1875),
    ],
)
def test_explicit_or_labelled_imperial_lengths_parse_deterministically(
    raw: str,
    expected: float,
) -> None:
    assert parse_imperial_length(raw) == pytest.approx(expected)


@pytest.mark.parametrize(
    "raw",
    [
        "11 feet by 13 feet",
        "about 11′0″",
        "11′12″X13′0″",
        "11′0″X13′12½″",
        "UTILITY WIDTH UNKNOWN",
        "11′0″X17′10½″ extra prose",
    ],
)
def test_unsupported_or_ambiguous_dimension_text_remains_unparsed(raw: str) -> None:
    assert parse_imperial_dimension_pair(raw) is None
    assert parse_imperial_length(raw) is None
