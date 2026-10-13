"""Accepted multi-storey documents. Independent of evidence/reconstruction proposals.

No extraction service creates these dimensions. Geometry remains canonical mm;
each storey contains an unchanged local FloorPlan and explicit placement.
"""
import math
from typing import Annotated, Any, Literal, Self

from pydantic import (
    Field,
    SerializerFunctionWrapHandler,
    field_validator,
    model_serializer,
    model_validator,
)

from app.domain.building_interiors import FALSE_CEILINGS, StoreyInteriors
from app.domain.reconstruction import (
    CandidateBuilding,
    CandidateDiagnostic,
    CandidateOpening,
    CandidateRoom,
    CandidateWall,
    ProposalModel,
)

Name = Annotated[str, Field(min_length=1, max_length=200)]
Coordinate = Annotated[float, Field(ge=-100000, le=100000)]
Point = tuple[Coordinate, Coordinate]
Rectangle = tuple[float, float, float, float]


def cross(a: Point, b: Point, c: Point) -> float:
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def edges(p: list[Point]) -> list[tuple[Point, Point]]:
    return list(zip(p, p[1:] + p[:1], strict=True))


def segments_touch(a: Point, b: Point, c: Point, d: Point) -> bool:
    return (cross(a, b, c) * cross(a, b, d) <= 0
            and cross(c, d, a) * cross(c, d, b) <= 0
            and all(max(min(a[i], b[i]), min(c[i], d[i]))
                    <= min(max(a[i], b[i]), max(c[i], d[i])) for i in (0, 1)))


def inside(p: Point, polygon: list[Point]) -> bool:
    result = False
    for a, b in edges(polygon):
        if ((a[1] > p[1]) != (b[1] > p[1])
                and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]):
            result = not result
    return result


def boundaries_touch(a: list[Point], b: list[Point]) -> bool:
    return any(segments_touch(p, q, r, s) for p, q in edges(a) for r, s in edges(b))


def polygons_touch(a: list[Point], b: list[Point]) -> bool:
    return boundaries_touch(a, b) or inside(a[0], b) or inside(b[0], a)


def unique(ids: list[str]) -> None:
    if len(ids) != len(set(ids)) or any(not i.strip() or len(i) > 200 for i in ids):
        raise ValueError("Entity IDs must be non-empty and unique within their scope.")


def rectangle_union(rectangles: list[Rectangle]) -> list[Point]:
    """Trace the simple orthogonal boundary of connected stair rectangles.

    Partitioning at every rectangle edge retains the empty notch between U
    flights, instead of treating the bounding rectangle as occupied stairs.
    """
    xs = sorted({x for x0, x1, _, _ in rectangles for x in (x0, x1)})
    ys = sorted({y for _, _, y0, y1 in rectangles for y in (y0, y1)})
    boundary: set[tuple[Point, Point]] = set()
    for x0, x1 in zip(xs, xs[1:], strict=False):
        for y0, y1 in zip(ys, ys[1:], strict=False):
            if not any(a <= (x0 + x1) / 2 <= b and c <= (y0 + y1) / 2 <= d
                       for a, b, c, d in rectangles):
                continue
            cell = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            for a, b in edges(cell):
                if (b, a) in boundary:
                    boundary.remove((b, a))
                else:
                    boundary.add((a, b))
    following = dict(boundary)
    first = min(following)
    polygon = [first]
    point = following[first]
    while point != first:
        polygon.append(point)
        point = following[point]
    return [point for i, point in enumerate(polygon)
            if cross(polygon[i - 1], point, polygon[(i + 1) % len(polygon)]) != 0]


class BuildingPlanSource(ProposalModel):
    kind: Literal["fixture", "pdf", "image"]
    scale_status: Literal["confirmed", "calibrated", "estimated"]
    filename: str | None = None
    page_index: int | None = None
    scale_evidence: str | None = None


class StoreyFloorPlan(ProposalModel):
    version: Literal["1.0"]
    units: Literal["mm"]
    building: CandidateBuilding
    source: BuildingPlanSource
    rooms: list[CandidateRoom] = Field(min_length=1, max_length=500)
    walls: list[CandidateWall] = Field(max_length=2000)
    doors: list[CandidateOpening]
    wall_openings: list[CandidateOpening]
    windows: list[CandidateOpening]
    vents: list[CandidateOpening]
    diagnostics: list[CandidateDiagnostic]

    @model_validator(mode="after")
    def valid_plan(self) -> Self:
        if not 2100 <= self.building.default_ceiling_height <= 10000:
            raise ValueError("Ceiling height must be 2100–10000 mm.")
        unique([r.id for r in self.rooms])
        unique([w.id for w in self.walls])
        for room in self.rooms:
            p = room.polygon
            if (room.floor_elevation != 0 or not room.name.strip()
                    or not 2100 <= (room.ceiling_height or self.building.default_ceiling_height)
                    <= 10000 or not 3 <= len(p) <= 256
                    or any(abs(v) > 100000 for point in p for v in point)):
                raise ValueError("Invalid storey room or unsupported split-level floor.")
            segments = edges(p)
            if (any(a == b for a, b in segments)
                    or abs(sum(a[0] * b[1] - a[1] * b[0] for a, b in segments)) < 1e-9
                    or any(segments_touch(a, b, c, d)
                           for i, (a, b) in enumerate(segments)
                           for j, (c, d) in enumerate(segments)
                           if j > i + 1 and not (i == 0 and j == len(segments) - 1))):
                raise ValueError("Invalid simple room polygon.")
        openings = self.doors + self.wall_openings + self.windows + self.vents
        unique([o.id for o in openings])
        walls = {w.id: w for w in self.walls}
        for wall in self.walls:
            if (math.dist(wall.start, wall.end) == 0 or wall.height > 10000
                    or wall.thickness > 3000
                    or any(abs(v) > 100000 for p in (wall.start, wall.end) for v in p)):
                raise ValueError("Invalid wall dimensions.")
        for opening in openings:
            parent_wall = walls.get(opening.wall_id)
            if (parent_wall is None or opening.offset + opening.width
                    > math.dist(parent_wall.start, parent_wall.end)
                    or opening.sill_height + opening.height > parent_wall.height):
                raise ValueError("Opening must fit its parent wall.")
            if any(other.id != opening.id and other.wall_id == opening.wall_id
                   and min(opening.offset + opening.width, other.offset + other.width)
                   > max(opening.offset, other.offset) for other in openings):
                raise ValueError("Wall openings must not overlap.")
        return self


class StoreyAlignment(ProposalModel):
    offset_mm: Point
    rotation_degrees: Literal[0, 90, 180, 270]

    def transform(self, point: Point) -> Point:
        x, y = point
        rotated = {0: (x, y), 90: (-y, x), 180: (-x, -y), 270: (y, -x)}[
            self.rotation_degrees]
        return (rotated[0] + self.offset_mm[0], rotated[1] + self.offset_mm[1])


class Storey(ProposalModel):
    id: Name
    name: Name
    elevation_mm: Coordinate
    plan: StoreyFloorPlan
    alignment: StoreyAlignment | None = None
    interiors: StoreyInteriors | None = None

    @field_validator("alignment", "interiors", mode="before")
    @classmethod
    def nonnull_alignment(cls, value: object) -> object:
        if value is None:
            raise ValueError("Omit optional alignment/interiors fields rather than supplying null.")
        return value

    @model_serializer(mode="wrap")
    def serialize(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        result: dict[str, Any] = handler(self)
        if self.alignment is None:
            result.pop("alignment", None)
        if self.interiors is None:
            result.pop("interiors", None)
        return result

    def aligned_plan(self) -> StoreyFloorPlan:
        """Derive world-horizontal geometry without rewriting local evidence."""
        result = self.plan.model_copy(deep=True)
        if self.alignment is not None:
            for room in result.rooms:
                room.polygon = [self.alignment.transform(p) for p in room.polygon]
            for wall in result.walls:
                wall.start = self.alignment.transform(wall.start)
                wall.end = self.alignment.transform(wall.end)
        return result

    @model_validator(mode="after")
    def aligned_bounds(self) -> Self:
        derived = self.aligned_plan()
        points = [point for r in derived.rooms for point in r.polygon]
        points += [point for w in derived.walls for point in (w.start, w.end)]
        if any(abs(coordinate) > 100000 for point in points for coordinate in point):
            raise ValueError("Aligned room and wall coordinates must stay within ±100000 mm.")
        return self


class StraightStair(ProposalModel):
    id: Name
    name: Name
    lower_storey_id: Name
    upper_storey_id: Name
    origin: Point
    direction: Literal[0, 90, 180, 270]
    width_mm: Annotated[float, Field(ge=900, le=3000)]
    run_mm: Annotated[float, Field(gt=0)]
    risers: Annotated[int, Field(ge=2, le=40, strict=True)]
    layout: Literal["straight", "L", "U"] = "straight"
    turn: Literal["left", "right"] | None = None
    first_flight_risers: Annotated[int, Field(ge=2, le=38, strict=True)] | None = None
    landing_depth_mm: Annotated[float, Field(ge=900)] | None = None
    second_run_mm: Annotated[float, Field(gt=0)] | None = None
    flight_gap_mm: Annotated[float, Field(ge=150, le=3000)] | None = None

    @field_validator("turn", "first_flight_risers", "landing_depth_mm", "second_run_mm",
                     "flight_gap_mm", mode="before")
    @classmethod
    def nonnull_turning_fields(cls, value: object) -> object:
        if value is None:
            raise ValueError("Omit unused turning-flight fields; null is unsupported.")
        return value

    @model_serializer(mode="wrap")
    def serialize(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        result: dict[str, Any] = handler(self)
        for snake, camel, value in [
            ("turn", "turn", self.turn),
            ("first_flight_risers", "firstFlightRisers", self.first_flight_risers),
            ("landing_depth_mm", "landingDepthMm", self.landing_depth_mm),
            ("second_run_mm", "secondRunMm", self.second_run_mm),
            ("flight_gap_mm", "flightGapMm", self.flight_gap_mm),
        ]:
            if value is None:
                result.pop(snake, None)
                result.pop(camel, None)
        return result

    @model_validator(mode="after")
    def valid_layout(self) -> Self:
        turning = [self.turn, self.first_flight_risers, self.landing_depth_mm,
                   self.second_run_mm, self.flight_gap_mm]
        if self.layout == "straight":
            if any(value is not None for value in turning):
                raise ValueError("Straight stairs must not contain turning-flight fields.")
        elif (self.turn is None or self.first_flight_risers is None
              or self.landing_depth_mm is None or self.second_run_mm is None
              or self.risers - self.first_flight_risers < 2
              or self.landing_depth_mm < self.width_mm
              or self.run_mm / self.first_flight_risers < 250
              or self.second_run_mm / (self.risers - self.first_flight_risers) < 250):
            raise ValueError("Turning stairs require explicit flights and a full-width landing.")
        if self.layout == "U" and self.flight_gap_mm is None:
            raise ValueError("U stairs require an explicit 150–3000 mm flight gap.")
        if self.layout == "L" and self.flight_gap_mm is not None:
            raise ValueError("A flight gap is only supported for U stairs.")
        return self

    def footprint(self, landing: float = 0, padding: float = 0) -> list[Point]:
        dx, dy = {0: (0, 1), 90: (1, 0), 180: (0, -1), 270: (-1, 0)}[self.direction]
        half = (self.width_mm + padding) / 2
        if self.layout == "straight":
            local = [(-half, -landing), (half, -landing),
                     (half, self.run_mm + landing), (-half, self.run_mm + landing)]
        else:
            assert self.landing_depth_mm is not None and self.second_run_mm is not None
            w, run, depth = self.width_mm, self.run_mm, self.landing_depth_mm
            pad = padding / 2
            rectangles = [(-half, half, -landing, run)]
            if self.layout == "L":
                rectangles += [(-half, half, run - pad, run + depth + pad),
                               (w / 2, w / 2 + self.second_run_mm + landing,
                                run + depth - w - pad, run + depth + pad)]
            else:
                assert self.flight_gap_mm is not None
                gap = self.flight_gap_mm
                rectangles += [(-half, 1.5 * w + gap + pad, run - pad,
                                run + depth + pad),
                               (w / 2 + gap - pad, 1.5 * w + gap + pad,
                                run - self.second_run_mm - landing, run)]
            local = rectangle_union(rectangles)
            if self.turn == "left":
                local = [(-x, y) for x, y in reversed(local)]
        return [(self.origin[0] + dy * x + dx * y, self.origin[1] - dx * x + dy * y)
                for x, y in local]


class BuildingModel(ProposalModel):
    format: Literal["PlanScapeBuilding"]
    version: Literal["1.0"]
    units: Literal["mm"]
    name: Name
    storeys: list[Storey] = Field(min_length=1, max_length=12)
    stairs: list[StraightStair] = Field(max_length=36)

    @model_validator(mode="before")
    @classmethod
    def numeric_boundary(cls, value: object) -> object:
        numeric = {"elevationMm", "elevation_mm", "defaultCeilingHeight",
                   "default_ceiling_height", "floorElevation", "floor_elevation",
                   "ceilingHeight", "ceiling_height", "height", "thickness", "offset",
                   "width", "sillHeight", "sill_height", "direction", "widthMm", "width_mm",
                   "runMm", "run_mm", "risers", "rotationDegrees", "rotation_degrees",
                   "firstFlightRisers", "first_flight_risers", "landingDepthMm",
                   "landing_depth_mm", "secondRunMm", "second_run_mm", "flightGapMm",
                   "flight_gap_mm", "elevation", "depth", "dropMm", "drop_mm",
                   "lengthMm", "length_mm", "groutMm", "grout_mm", "rotation",
                   "brightnessPercent", "brightness_percent", "temperatureKelvin",
                   "temperature_kelvin", "screenSizeInches", "screen_size_inches",
                   "uStartMm", "u_start_mm", "uEndMm", "u_end_mm",
                   "vStartMm", "v_start_mm", "vEndMm", "v_end_mm"}

        def require_number(item: object) -> None:
            if isinstance(item, bool) or not isinstance(item, (float, int)):
                raise ValueError("Dimensions must be numbers, not strings or booleans.")

        def visit(item: object) -> None:
            if isinstance(item, dict):
                for key, child in item.items():
                    if key in numeric:
                        if child is not None:  # Optional room ceiling height uses the default.
                            require_number(child)
                    elif (key in {"origin", "start", "end", "offsetMm", "offset_mm", "position"}
                          and isinstance(child, (list, tuple))):
                        for coordinate in child:
                            require_number(coordinate)
                    elif key == "polygon" and isinstance(child, list):
                        for point in child:
                            if isinstance(point, (list, tuple)):
                                for coordinate in point:
                                    require_number(coordinate)
                    visit(child)
            elif isinstance(item, list):
                for child in item:
                    visit(child)

        visit(value)
        return value

    @model_validator(mode="after")
    def valid_connections(self) -> Self:
        unique([s.id for s in self.storeys])
        unique([s.id for s in self.stairs])
        levels = sorted(self.storeys, key=lambda s: s.elevation_mm)
        for lower, upper in zip(levels, levels[1:], strict=False):
            height = max([lower.plan.building.default_ceiling_height]
                         + [w.height for w in lower.plan.walls]
                         + [r.ceiling_height or lower.plan.building.default_ceiling_height
                            for r in lower.plan.rooms])
            if upper.elevation_mm - lower.elevation_mm < height:
                raise ValueError("Storeys must not overlap vertically.")
        for stair in self.stairs:
            index = next((i for i, s in enumerate(levels) if s.id == stair.lower_storey_id), -1)
            if (index < 0 or index + 1 == len(levels)
                    or levels[index + 1].id != stair.upper_storey_id):
                raise ValueError("Stairs must connect adjacent storeys from lower to upper.")
            lower, upper = levels[index:index + 2]
            if (not 100 <= (upper.elevation_mm - lower.elevation_mm) / stair.risers <= 200
                    or (stair.layout == "straight" and stair.run_mm / stair.risers < 250)):
                raise ValueError("Unsupported riser height or tread depth.")
            area = stair.footprint(900, 150)
            for storey in (lower, upper):
                plan = storey.aligned_plan()
                room = next((r for r in plan.rooms if all(inside(p, r.polygon) for p in area)
                             and not boundaries_touch(area, r.polygon)), None)
                if room is None:
                    raise ValueError("Stairs and landings must fit inside one room on each storey.")
                if any(r.id != room.id and polygons_touch(area, r.polygon)
                       for r in plan.rooms):
                    raise ValueError("Stair area overlaps another room footprint.")
                for wall in plan.walls:
                    dx, dy = wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]
                    length = math.hypot(dx, dy)
                    nx, ny = -dy / length * wall.thickness / 2, dx / length * wall.thickness / 2
                    rectangle = [(wall.start[0] + nx, wall.start[1] + ny),
                                 (wall.end[0] + nx, wall.end[1] + ny),
                                 (wall.end[0] - nx, wall.end[1] - ny),
                                 (wall.start[0] - nx, wall.start[1] - ny)]
                    if polygons_touch(area, rectangle):
                        raise ValueError("Stairs or landings intersect a wall.")
        for i, a in enumerate(self.stairs):
            for b in self.stairs[i + 1:]:
                if ({a.lower_storey_id, a.upper_storey_id}
                        & {b.lower_storey_id, b.upper_storey_id}
                        and polygons_touch(a.footprint(900, 150), b.footprint(900, 150))):
                    raise ValueError("Shared-storey stairwells and landings must not overlap.")
        for storey in self.storeys:
            self.validate_interiors(storey)
        return self


    def validate_interiors(self, storey: Storey) -> None:
        state = storey.interiors
        if state is None:
            return
        unique([i.id for i in state.furniture_items])
        unique([i.id for i in state.ceilings.features])
        unique([i.room_id for i in state.floor_finishes.assignments])
        unique([i.id for i in state.wall_finishes.regions]
               + [i.id for i in state.wall_finishes.dividers])
        rooms = {r.id: r for r in storey.plan.rooms}
        walls = {w.id: w for w in storey.plan.walls}
        if any(a.room_id not in rooms for a in state.floor_finishes.assignments):
            raise ValueError("Floor finish references an absent room.")
        for region in state.wall_finishes.regions:
            wall = walls.get(region.wall_id)
            if wall is None:
                raise ValueError("Wall finish references an absent wall.")
            length = math.dist(wall.start, wall.end)
            if (region.u_end_mm - region.u_start_mm < 25
                    or region.v_end_mm - region.v_start_mm < 25
                    or region.u_end_mm > length or region.v_end_mm > wall.height):
                raise ValueError("Wall finish exceeds its wall or has an undersized region.")
        for divider in state.wall_finishes.dividers:
            wall = walls.get(divider.wall_id)
            if wall is None:
                raise ValueError("Divider references an absent wall.")
            maximum = (math.dist(wall.start, wall.end)
                       if divider.orientation == "vertical" else wall.height)
            if not 25 <= divider.offset_mm <= maximum - 25:
                raise ValueError("Divider must remain inside its wall.")
        transform = storey.alignment.transform if storey.alignment else lambda p: p
        routes = [stair.footprint(900, 150) for stair in self.stairs
                  if storey.id in {stair.lower_storey_id, stair.upper_storey_id}]
        for item in state.furniture_items:
            sideways = item.rotation_degrees in {90, 270}
            x = (item.bounds.depth if sideways else item.bounds.width) / 2
            y = (item.bounds.width if sideways else item.bounds.depth) / 2
            footprint = [(item.position[0] + a, item.position[1] + b)
                         for a, b in [(-x, -y), (x, -y), (x, y), (-x, y)]]
            room = next((r for r in rooms.values() if all(inside(p, r.polygon) for p in footprint)
                         and not boundaries_touch(footprint, r.polygon)), None)
            if room is None or item.elevation + item.bounds.height > (
                    room.ceiling_height or storey.plan.building.default_ceiling_height):
                raise ValueError("Furniture must fit wholly inside a room below its ceiling.")
            if any(polygons_touch([transform(p) for p in footprint], route) for route in routes):
                raise ValueError("Furniture obstructs stairs or landings.")
            for wall in walls.values():
                dx, dy = wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]
                length = math.hypot(dx, dy)
                nx, ny = -dy / length * wall.thickness / 2, dx / length * wall.thickness / 2
                polygon = [(wall.start[0] + nx, wall.start[1] + ny),
                           (wall.end[0] + nx, wall.end[1] + ny),
                           (wall.end[0] - nx, wall.end[1] - ny),
                           (wall.start[0] - nx, wall.start[1] - ny)]
                if polygons_touch(footprint, polygon):
                    raise ValueError("Furniture intersects a structural wall.")
        for feature in state.ceilings.features:
            room = rooms.get(feature.room_id)
            if room is None or feature.drop_mm >= (
                    room.ceiling_height or storey.plan.building.default_ceiling_height):
                raise ValueError("Invalid ceiling room or fixture drop.")
            if feature.feature_id in FALSE_CEILINGS:
                if len(room.polygon) != 4:
                    raise ValueError("Fitted false ceilings require a rectangular room.")
                if any(polygons_touch([transform(p) for p in room.polygon], route)
                       for route in routes):
                    raise ValueError("False ceiling would cover a stair room.")
            elif feature.position is not None:
                if not inside(feature.position, room.polygon) or any(
                        cross(a, b, feature.position) == 0 and all(
                            min(a[i], b[i]) <= feature.position[i] <= max(a[i], b[i])
                            for i in (0, 1))
                        for a, b in edges(room.polygon)):
                    raise ValueError("Fixture mount must remain inside its room.")
                x, y = feature.position
                envelope = [transform(p) for p in [(x-650, y-650), (x+650, y-650),
                                                 (x+650, y+650), (x-650, y+650)]]
                if any(polygons_touch(envelope, route) for route in routes):
                    raise ValueError("Fixture is too close to the stairs or landings.")
            else:
                raise ValueError("Point fixtures need an explicit mounting point.")
