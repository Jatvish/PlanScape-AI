"""Split only user-reviewed diagonal edges into unique physical wall spans."""

import math

from app.domain.room_polygons import Point, cross


def diagonal_wall_spans(
    rooms: list[tuple[str, list[Point]]],
) -> list[tuple[Point, Point, list[str]]]:
    edges = [
        (room, a, b)
        for room, points in rooms
        for a, b in zip(points, points[1:] + points[:1], strict=True)
        if a[0] != b[0] and a[1] != b[1]
    ]
    result: dict[tuple[Point, Point], set[str]] = {}
    for room, a, b in edges:
        length = math.dist(a, b)
        ux, uy = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        cuts = {0.0, length}
        aligned: list[tuple[str, float, float]] = []
        for other_room, c, d in edges:
            if abs(cross(a, b, c)) / length > 1e-6 or abs(cross(a, b, d)) / length > 1e-6:
                continue
            lo, hi = sorted(
                ((c[0] - a[0]) * ux + (c[1] - a[1]) * uy, (d[0] - a[0]) * ux + (d[1] - a[1]) * uy)
            )
            aligned.append((other_room, lo, hi))
            cuts.update(v for v in (lo, hi) if 0 < v < length)
        ordered = sorted(cuts)
        for lo, hi in zip(ordered, ordered[1:], strict=False):
            if hi - lo < 1e-6:
                continue
            start = (round(a[0] + lo * ux, 6), round(a[1] + lo * uy, 6))
            end = (round(a[0] + hi * ux, 6), round(a[1] + hi * uy, 6))
            key = tuple(sorted((start, end)))
            owners = {
                owner for owner, low, high in aligned if low - 1e-6 <= (lo + hi) / 2 <= high + 1e-6
            }
            result.setdefault((key[0], key[1]), set()).update(owners | {room})
    return [(a, b, sorted(owners)) for (a, b), owners in sorted(result.items())]
