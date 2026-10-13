from __future__ import annotations

import re
from math import isfinite

from app.domain.evidence import UnitCandidate


def dimension_value_mm(value: float, unit: UnitCandidate) -> float | None:
    """Convert an explicitly unit-labelled value; unknown units stay unknown."""
    factor = {
        UnitCandidate.MM: 1.0,
        UnitCandidate.CM: 10.0,
        UnitCandidate.M: 1000.0,
        UnitCandidate.FT_IN: 304.8,
    }.get(unit)
    if factor is None or not isfinite(value) or value <= 0:
        return None
    converted = value * factor
    return converted if isfinite(converted) else None


_UNICODE_FRACTIONS = {
    "¼": 0.25,
    "½": 0.5,
    "¾": 0.75,
}

def _imperial_length_pattern(prefix: str) -> str:
    return rf"""
        (?P<{prefix}feet>\d{{1,3}})\s*[′']
        (?:\s*-?\s*(?P<{prefix}inches>\d{{1,2}})
        (?P<{prefix}fraction>[¼½¾])?\s*[″\"])?
    """

_IMPERIAL_PAIR = re.compile(
    rf"^\s*{_imperial_length_pattern('first_')}\s*[xX×]\s*"
    rf"{_imperial_length_pattern('second_')}\s*$",
    re.VERBOSE,
)

_IMPERIAL_SINGLE = re.compile(
    rf"^\s*{_imperial_length_pattern('length_')}\s*$",
    re.VERBOSE,
)

_IMPERIAL_LABELLED_LENGTH = re.compile(
    rf"^\s*{_imperial_length_pattern('length_')}\s+"
    r"(?:WIDE|LONG|HIGH|DEEP)\b.*$",
    re.IGNORECASE | re.VERBOSE,
)


def _decimal_feet(match: re.Match[str], prefix: str = "") -> float | None:
    feet = int(match.group(f"{prefix}feet"))
    inches_text = match.group(f"{prefix}inches")
    fraction_text = match.group(f"{prefix}fraction")
    inches = float(inches_text) if inches_text is not None else 0.0
    inches += _UNICODE_FRACTIONS.get(fraction_text or "", 0.0)
    if inches >= 12:
        return None
    value = feet + inches / 12
    return value if value > 0 else None


def parse_imperial_dimension_pair(raw: str) -> tuple[float, float] | None:
    """Parse one explicit feet/inches pair as decimal feet without altering raw text."""

    match = _IMPERIAL_PAIR.fullmatch(raw)
    if match is None:
        return None
    first = _decimal_feet(match, "first_")
    second = _decimal_feet(match, "second_")
    if first is None or second is None:
        return None
    return first, second


def parse_imperial_length(raw: str) -> float | None:
    """Parse one explicit or labelled feet/inches length as decimal feet."""

    match = _IMPERIAL_SINGLE.fullmatch(raw) or _IMPERIAL_LABELLED_LENGTH.fullmatch(raw)
    if match is None:
        return None
    return _decimal_feet(match, "length_")
