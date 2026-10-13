from __future__ import annotations

import re
from dataclasses import dataclass

UTF8_BOM_REMOVED = "UTF8_BOM_REMOVED"
MARKDOWN_FENCE_REMOVED = "MARKDOWN_FENCE_REMOVED"
SURROUNDING_COMMENTARY_REMOVED = "SURROUNDING_COMMENTARY_REMOVED"
SMART_JSON_DELIMITERS_NORMALIZED = "SMART_JSON_DELIMITERS_NORMALIZED"
ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED = (
    "ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED"
)
UNESCAPED_INCH_MARKS_ESCAPED = "UNESCAPED_INCH_MARKS_ESCAPED"
VISIBLE_QUOTE_SYMBOL_ESCAPED = "VISIBLE_QUOTE_SYMBOL_ESCAPED"
TRAILING_COMMAS_REMOVED = "TRAILING_COMMAS_REMOVED"

MAX_COMMENTARY_CHARS = 500
_FENCE_PATTERN = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.IGNORECASE | re.DOTALL)
_ASCII_FEET_INCHES_PATTERN = re.compile(
    r"(?<![\w′])(?P<feet>\d{1,3})['′](?P<separator>\s*-?\s*)"
    r"(?P<inches>\d{1,2}(?:\.\d+)?(?:\s+\d+/\d+)?|\d+/\d+|[½¼¾⅛⅜⅝⅞])\""
)
_ASCII_INCHES_PATTERN = re.compile(
    r"(?<![\w.])(?P<inches>\d{1,3}(?:\.\d+)?(?:\s+\d+/\d+)?|\d+/\d+)\""
    r'(?=\s*(?:[x×*]|WIDE\b|LONG\b|HIGH\b|DEEP\b|BY\b|"))',
    re.IGNORECASE,
)
_ASCII_FEET_ONLY_PATTERN = re.compile(
    r"(?<![\w′])(?P<feet>\d{1,3})'(?=\s*(?:[x×*]|WIDE\b|LONG\b|HIGH\b|DEEP\b|BY\b))",
    re.IGNORECASE,
)

ASCII_INCH_QUOTE_GUIDANCE = (
    "ASCII double quotes appear to have been used as inch symbols. Use Unicode "
    "prime symbols such as 17′6″ or escape inch quotes as \\\"."
)


class JsonNormalizationUnsafe(ValueError):
    """Raised when deterministic syntax-only repair cannot be proven safe."""


@dataclass(frozen=True)
class ManualJsonNormalizationResult:
    normalized_json: str
    applied_rules: tuple[str, ...]

    @property
    def occurred(self) -> bool:
        return bool(self.applied_rules)


def _previous_non_whitespace(value: str, index: int) -> str | None:
    cursor = index - 1
    while cursor >= 0 and value[cursor].isspace():
        cursor -= 1
    return value[cursor] if cursor >= 0 else None


def _next_non_whitespace(value: str, index: int) -> tuple[int | None, str | None]:
    cursor = index + 1
    while cursor < len(value) and value[cursor].isspace():
        cursor += 1
    return (cursor, value[cursor]) if cursor < len(value) else (None, None)


def _strip_markdown_fence(value: str) -> tuple[str, bool]:
    if "```" not in value:
        return value, False
    matches = list(_FENCE_PATTERN.finditer(value))
    if len(matches) != 1 or value.count("```") != 2:
        raise JsonNormalizationUnsafe("Multiple or incomplete Markdown fences are ambiguous.")
    match = matches[0]
    before = value[: match.start()].strip()
    after = value[match.end() :].strip()
    if len(before) > MAX_COMMENTARY_CHARS or len(after) > MAX_COMMENTARY_CHARS:
        raise JsonNormalizationUnsafe("Commentary around the JSON fence is too large.")
    candidate = match.group(1).strip()
    if not candidate:
        raise JsonNormalizationUnsafe("The Markdown fence contains no JSON object.")
    return candidate, True


def _extract_surrounded_object(value: str) -> tuple[str, bool]:
    stripped = value.strip()
    if stripped.startswith("{") and stripped.endswith("}"):
        return value, False
    first = stripped.find("{")
    last = stripped.rfind("}")
    if first < 0 or last <= first:
        raise JsonNormalizationUnsafe("No clearly delimited top-level JSON object was found.")
    before = stripped[:first].strip()
    after = stripped[last + 1 :].strip()
    if len(before) > MAX_COMMENTARY_CHARS or len(after) > MAX_COMMENTARY_CHARS:
        raise JsonNormalizationUnsafe("Surrounding commentary is too large to remove safely.")
    return stripped[first : last + 1], bool(before or after)


def _normalize_smart_delimiters(value: str) -> tuple[str, bool]:
    output: list[str] = []
    changed = False
    for index, character in enumerate(value):
        previous = _previous_non_whitespace(value, index)
        _, following = _next_non_whitespace(value, index)
        if (character == "“" and (previous is None or previous in "{[,: ")) or (
            character == "”" and (following is None or following in ":,}]")
        ):
            output.append('"')
            changed = True
        else:
            output.append(character)
    return "".join(output), changed


def _normalize_architectural_measurement_primes(value: str) -> tuple[str, bool]:
    """Normalize only digit-delimited architectural feet/inch punctuation."""

    def replace_pair(match: re.Match[str]) -> str:
        return (
            f"{match.group('feet')}′{match.group('separator')}"
            f"{match.group('inches')}″"
        )

    value, pair_count = _ASCII_FEET_INCHES_PATTERN.subn(replace_pair, value)
    value, feet_count = _ASCII_FEET_ONLY_PATTERN.subn(
        lambda match: f"{match.group('feet')}′",
        value,
    )
    value, inch_count = _ASCII_INCHES_PATTERN.subn(
        lambda match: f"{match.group('inches')}″", value,
    )
    return value, bool(pair_count or feet_count or inch_count)


def _repair_unescaped_quotes(value: str) -> tuple[str, tuple[str, ...]]:
    output: list[str] = []
    in_string = False
    escaped = False
    content_length = 0
    rules: list[str] = []

    for index, character in enumerate(value):
        if not in_string:
            output.append(character)
            if character == '"':
                in_string = True
                content_length = 0
            continue

        if escaped:
            output.append(character)
            escaped = False
            content_length += 1
            continue
        if character == "\\":
            output.append(character)
            escaped = True
            continue
        if character != '"':
            output.append(character)
            content_length += 1
            continue

        next_index, following = _next_non_whitespace(value, index)
        if following is None or following in ":,}]":
            output.append(character)
            in_string = False
            continue

        if content_length == 0 and following == '"' and next_index is not None:
            _, after_following = _next_non_whitespace(value, next_index)
            if after_following is None or after_following in ",}]":
                output.append('\\"')
                if VISIBLE_QUOTE_SYMBOL_ESCAPED not in rules:
                    rules.append(VISIBLE_QUOTE_SYMBOL_ESCAPED)
                content_length += 1
                continue

        raise JsonNormalizationUnsafe(ASCII_INCH_QUOTE_GUIDANCE)

    if in_string or escaped:
        raise JsonNormalizationUnsafe("The JSON ends inside a string or escape sequence.")
    return "".join(output), tuple(rules)


def _remove_trailing_commas(value: str) -> tuple[str, bool]:
    output: list[str] = []
    in_string = False
    escaped = False
    changed = False

    for index, character in enumerate(value):
        if in_string:
            output.append(character)
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == '"':
                in_string = False
            continue
        if character == '"':
            in_string = True
            output.append(character)
            continue
        if character == ",":
            _, following = _next_non_whitespace(value, index)
            if following in {"}", "]"}:
                changed = True
                continue
        output.append(character)
    return "".join(output), changed


def normalize_manual_json_syntax(raw_json: str) -> ManualJsonNormalizationResult:
    """Apply only deterministic lexical repairs; schema content remains untouched."""

    value = raw_json
    rules: list[str] = []
    if value.startswith("\ufeff"):
        value = value.removeprefix("\ufeff")
        rules.append(UTF8_BOM_REMOVED)

    value, fence_removed = _strip_markdown_fence(value)
    if fence_removed:
        rules.append(MARKDOWN_FENCE_REMOVED)

    value, commentary_removed = _extract_surrounded_object(value)
    if commentary_removed:
        rules.append(SURROUNDING_COMMENTARY_REMOVED)

    value, smart_delimiters = _normalize_smart_delimiters(value)
    if smart_delimiters:
        rules.append(SMART_JSON_DELIMITERS_NORMALIZED)

    value, measurement_primes = _normalize_architectural_measurement_primes(value)
    if measurement_primes:
        rules.append(ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED)

    value, quote_rules = _repair_unescaped_quotes(value)
    rules.extend(rule for rule in quote_rules if rule not in rules)

    value, trailing_commas = _remove_trailing_commas(value)
    if trailing_commas:
        rules.append(TRAILING_COMMAS_REMOVED)

    return ManualJsonNormalizationResult(
        normalized_json=value,
        applied_rules=tuple(rules),
    )
