"""Deterministic, reviewed simple polygon footprints in canonical millimetres."""

import math

Point = tuple[float, float]
EPSILON = 1e-6


def validate_room_polygon(points: list[Point]) -> None:
    if not 3 <= len(points) <= 64:
        raise ValueError("An outline needs 3–64 corners, without repeating the first corner.")
    if any(not math.isfinite(value) or value < 0 for point in points for value in point):
        raise ValueError("Outline coordinates must be finite, non-negative millimetres.")
    if len(set(points)) != len(points):
        raise ValueError("Outline corners must be distinct; do not repeat the first corner.")
    edges = list(zip(points, points[1:] + points[:1], strict=True))
    for index, (start, end) in enumerate(edges):
        if math.dist(start, end) < 50:
            raise ValueError("Each outline edge must be at least 50 mm long.")
        previous = points[index - 1]
        if abs(cross(previous, start, end)) <= EPSILON:
            raise ValueError("Use one corner per turn; consecutive collinear edges are ambiguous.")
        for other_index, (other_start, other_end) in enumerate(edges):
            if other_index <= index or other_index == index + 1:
                continue
            if index == 0 and other_index == len(edges) - 1:
                continue
            if segments_touch(start, end, other_start, other_end):
                raise ValueError("An outline must not cross or touch itself.")
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in edges)
    if abs(area) <= EPSILON:
        raise ValueError("An outline must enclose a positive area.")


def polygon_bounds(points: list[Point]) -> tuple[float, float, float, float]:
    return (
        min(p[0] for p in points),
        min(p[1] for p in points),
        max(p[0] for p in points),
        max(p[1] for p in points),
    )


def polygons_overlap(left: list[Point], right: list[Point]) -> bool:
    """Test positive interior area, without mistaking an L's empty notch for floor."""
    bounds_a, bounds_b = polygon_bounds(left), polygon_bounds(right)
    if any(
        min(bounds_a[axis + 2], bounds_b[axis + 2]) <= max(bounds_a[axis], bounds_b[axis])
        for axis in (0, 1)
    ):
        return False
    events = {p[1] for p in [*left, *right]}
    for a, b in zip(left, left[1:] + left[:1], strict=True):
        for c, d in zip(right, right[1:] + right[:1], strict=True):
            denominator = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
            if abs(denominator) <= EPSILON:
                continue
            t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / denominator
            u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / denominator
            if 0 < t < 1 and 0 < u < 1:
                events.add(a[1] + t * (b[1] - a[1]))
    ys = sorted(events)
    for lower, upper in zip(ys, ys[1:], strict=False):
        y = (lower + upper) / 2
        spans: list[list[tuple[float, float]]] = []
        for points in (left, right):
            xs = sorted(
                a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])
                for a, b in zip(points, points[1:] + points[:1], strict=True)
                if min(a[1], b[1]) < y < max(a[1], b[1])
            )
            spans.append(list(zip(xs[::2], xs[1::2], strict=True)))
        if any(min(a[1], b[1]) - max(a[0], b[0]) > EPSILON for a in spans[0] for b in spans[1]):
            return True
    return False


def cross(a: Point, b: Point, c: Point) -> float:
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def segments_touch(a: Point, b: Point, c: Point, d: Point) -> bool:
    if any(
        max(min(a[i], b[i]), min(c[i], d[i])) > min(max(a[i], b[i]), max(c[i], d[i])) + EPSILON
        for i in (0, 1)
    ):
        return False
    return cross(a, b, c) * cross(a, b, d) <= EPSILON and cross(c, d, a) * cross(c, d, b) <= EPSILON
