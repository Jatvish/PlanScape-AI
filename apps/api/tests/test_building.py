import json
from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from app.domain.building import BuildingModel, StoreyFloorPlan, inside


def fixture() -> dict[str, Any]:
    path = Path(__file__).resolve().parents[2] / "web/src/building/fixtures/two-floor.building.json"
    value: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    return value


def test_shared_building_round_trip() -> None:
    value = fixture()
    original = json.dumps(value)
    parsed = BuildingModel.model_validate(value)
    assert BuildingModel.model_validate_json(parsed.model_dump_json(by_alias=True)) == parsed
    assert json.dumps(value) == original
    assert parsed.storeys[1].elevation_mm == 3000
    assert parsed.stairs[0].footprint() == [(1900, 2000), (3100, 2000),
                                          (3100, 6800), (1900, 6800)]


@pytest.mark.parametrize("field,value", [
    ("direction", 45), ("origin", [float("nan"), 2000]), ("origin", [1e30, 0]),
    ("origin", [2500, 500]), ("risers", 10), ("risers", 18.5), ("runMm", 2000),
    ("widthMm", 800), ("upperStoreyId", "absent"), ("lowerStoreyId", "upper"),
    ("unexpected", True), ("widthMm", "1200"), ("direction", False),
])
def test_invalid_stair(field: str, value: Any) -> None:
    data = fixture()
    data["stairs"][0][field] = value
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


@pytest.mark.parametrize("case", ["overlap", "scale", "split", "wall", "duplicate", "notch",
                                 "polygon", "opening", "ceiling", "room_overlap"])
def test_invalid_structure(case: str) -> None:
    data = fixture()
    plan = data["storeys"][0]["plan"]
    if case == "overlap":
        data["storeys"][1]["elevationMm"] = 2900
    elif case == "scale":
        plan["source"]["scaleStatus"] = "unknown"
    elif case == "split":
        plan["rooms"][0]["floorElevation"] = 100
    elif case == "wall":
        plan["walls"].append({"id": "partition", "start": [2000, 4000], "end": [3000, 4000],
                              "thickness": 150, "height": 3000})
    elif case == "duplicate":
        data["stairs"].append({**data["stairs"][0], "id": "another"})
    elif case == "notch":
        plan["rooms"][0]["polygon"] = [[0, 0], [8000, 0], [8000, 4000], [2200, 4000],
                                         [2200, 4500], [8000, 4500], [8000, 9000], [0, 9000]]
    elif case == "polygon":
        plan["rooms"][0]["polygon"] = [[0, 0], [8000, 9000], [0, 9000], [8000, 0]]
    elif case == "opening":
        plan["doors"] = [{"id": "d", "wallId": "missing", "offset": 0, "width": 900,
                          "height": 2100, "sillHeight": 0}]
    elif case == "room_overlap":
        plan["rooms"].append({**plan["rooms"][0], "id": "overlap"})
    else:
        plan["rooms"][0]["ceilingHeight"] = 1000
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


@pytest.mark.parametrize("direction,origin", [(0, [2500, 2000]), (90, [1500, 4500]),
                                             (180, [2500, 7000]), (270, [6500, 4500])])
def test_quarter_turns(direction: int, origin: list[int]) -> None:
    data = fixture()
    data["stairs"][0].update(direction=direction, origin=origin)
    assert BuildingModel.model_validate(data).stairs[0].direction == direction


def turning_fixture(layout: str = "L", turn: str = "right") -> dict[str, Any]:
    data = fixture()
    data["stairs"][0].update(layout=layout, turn=turn, firstFlightRisers=9,
                             landingDepthMm=1200, runMm=2400, secondRunMm=2400,
                             origin=[4000, 4500])
    if layout == "U":
        data["stairs"][0]["flightGapMm"] = 300
    return data


@pytest.mark.parametrize("rotation,offset", [(0, [0, 0]), (90, [8000, 0]),
                                          (180, [8000, 9000]), (270, [0, 9000])])
def test_alignment_transforms_plan_without_changing_local_source(
    rotation: int, offset: list[int],
) -> None:
    data = fixture()
    for storey in data["storeys"]:
        storey["alignment"] = {"rotationDegrees": rotation, "offsetMm": offset}
    # The same room extent after any quarter-turn isolates world
    # containment from the local drawing's original orientation.
    if rotation in (90, 270):
        for storey in data["storeys"]:
            plan = storey["plan"]
            plan["rooms"][0]["polygon"] = [[0, 0], [9000, 0], [9000, 8000], [0, 8000]]
            plan["walls"] = []
    source_before = json.dumps(data)
    parsed = BuildingModel.model_validate(data)
    derived = parsed.storeys[1].aligned_plan()
    assert json.dumps(data) == source_before
    assert parsed.storeys[1].plan == StoreyFloorPlan.model_validate(data["storeys"][1]["plan"])
    assert all(inside(p, derived.rooms[0].polygon)
               for p in parsed.stairs[0].footprint(900, 150))
    assert BuildingModel.model_validate_json(parsed.model_dump_json(by_alias=True)) == parsed


def test_alignment_preserves_wall_relative_openings() -> None:
    data = fixture()
    data["stairs"] = []
    lower = data["storeys"][0]
    lower["alignment"] = {"offsetMm": [8000, 1000], "rotationDegrees": 90}
    lower["plan"]["doors"] = [{"id": "d", "wallId": "wall-0", "offset": 2100,
                                 "width": 900, "height": 2100, "sillHeight": 0}]
    parsed = BuildingModel.model_validate(data)
    aligned = parsed.storeys[0].aligned_plan()
    assert aligned.walls[0].start == (8000, 1000)
    assert aligned.walls[0].end == (8000, 9000)
    assert aligned.doors == parsed.storeys[0].plan.doors
    assert parsed.storeys[0].plan.walls[0].start == (0, 0)
    assert aligned.source == parsed.storeys[0].plan.source


@pytest.mark.parametrize("alignment", [
    None,
    {"offsetMm": [0, 0], "rotationDegrees": 45},
    {"offsetMm": ["0", 0], "rotationDegrees": 0},
    {"offsetMm": [False, 0], "rotationDegrees": 0},
    {"offsetMm": [float("nan"), 0], "rotationDegrees": 0},
    {"offsetMm": [float("inf"), 0], "rotationDegrees": 0},
    {"offsetMm": [0, 0], "rotationDegrees": False},
    {"offsetMm": [0, 0], "rotationDegrees": "90"},
    {"offsetMm": [100000, 0], "rotationDegrees": 0},
    {"offsetMm": [0, 0], "rotationDegrees": 0, "scale": 2},
])
def test_invalid_alignment(alignment: dict[str, Any] | None) -> None:
    data = fixture()
    data["stairs"] = []
    data["storeys"][1]["alignment"] = alignment
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


def test_stair_containment_uses_aligned_floor() -> None:
    data = fixture()
    data["storeys"][1]["alignment"] = {"offsetMm": [10000, 0], "rotationDegrees": 0}
    with pytest.raises(ValidationError, match="fit inside one room"):
        BuildingModel.model_validate(data)


def test_aligned_wall_intersection_blocks_stairs() -> None:
    data = fixture()
    upper = data["storeys"][1]
    # Rotated local plan still occupies the original 8 x 9 m world room.
    upper["alignment"] = {"offsetMm": [8000, 0], "rotationDegrees": 90}
    upper["plan"]["rooms"][0]["polygon"] = [[0, 0], [9000, 0], [9000, 8000], [0, 8000]]
    upper["plan"]["walls"] = [{"id": "partition", "start": [4000, 5000],
                                "end": [4000, 6000], "thickness": 150, "height": 3000}]
    with pytest.raises(ValidationError, match="intersect a wall"):
        BuildingModel.model_validate(data)


@pytest.mark.parametrize("layout", ["L", "U"])
@pytest.mark.parametrize("turn", ["left", "right"])
@pytest.mark.parametrize("direction", [0, 90, 180, 270])
def test_turning_stairs_round_trip_and_cardinal_directions(
    layout: str, turn: str, direction: int,
) -> None:
    data = turning_fixture(layout, turn)
    data["stairs"][0]["direction"] = direction
    original = json.dumps(data)
    parsed = BuildingModel.model_validate(data)
    assert BuildingModel.model_validate_json(parsed.model_dump_json(by_alias=True)) == parsed
    assert json.dumps(data) == original
    footprint = parsed.stairs[0].footprint()
    area = abs(sum(a[0] * b[1] - a[1] * b[0]
                   for a, b in zip(footprint, footprint[1:] + footprint[:1], strict=True))) / 2
    expected = 2 * 1200 * 2400 + 1200 * (1200 if layout == "L" else 2700)
    assert area == expected


def test_u_shape_retains_unoccupied_gap() -> None:
    parsed = BuildingModel.model_validate(turning_fixture("U"))
    polygon = parsed.stairs[0].footprint()
    assert inside((4000, 5000), polygon)
    assert inside((5500, 5000), polygon)
    assert not inside((4750, 5000), polygon)
    assert inside((4750, 7500), polygon)  # Intermediate landing bridges the flights.


@pytest.mark.parametrize("layout,field,value", [
    ("L", "turn", None), ("L", "turn", "back"), ("L", "firstFlightRisers", None),
    ("L", "firstFlightRisers", 1), ("L", "firstFlightRisers", 17),
    ("L", "firstFlightRisers", 9.5), ("L", "firstFlightRisers", "9"),
    ("L", "landingDepthMm", None), ("L", "landingDepthMm", 1199),
    ("L", "landingDepthMm", "1200"), ("L", "secondRunMm", None),
    ("L", "secondRunMm", 2249), ("L", "runMm", 2249),
    ("L", "secondRunMm", float("inf")), ("L", "flightGapMm", 300),
    ("U", "flightGapMm", None), ("U", "flightGapMm", 149),
    ("U", "flightGapMm", 3001), ("U", "flightGapMm", "300"),
    ("U", "landingDepthMm", False), ("U", "layout", "spiral"),
    ("straight", "turn", "right"), ("straight", "secondRunMm", 2400),
])
def test_invalid_turning_fields(layout: str, field: str, value: Any) -> None:
    data = fixture() if layout == "straight" else turning_fixture(layout)
    data["stairs"][0][field] = value
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


def test_turning_top_landing_must_fit() -> None:
    data = turning_fixture()
    data["stairs"][0]["origin"] = [4300, 4500]
    with pytest.raises(ValidationError, match="fit inside one room"):
        BuildingModel.model_validate(data)


def test_turning_stairwell_conflicts_on_shared_storey() -> None:
    data = turning_fixture("U")
    data["stairs"].append({**data["stairs"][0], "id": "second"})
    with pytest.raises(ValidationError, match="stairwells and landings must not overlap"):
        BuildingModel.model_validate(data)


def test_turning_second_flight_intersects_wall() -> None:
    data = turning_fixture()
    data["storeys"][1]["plan"]["walls"].append({
        "id": "partition", "start": [5900, 6900], "end": [5900, 8000],
        "height": 3000, "thickness": 150,
    })
    with pytest.raises(ValidationError, match="intersect a wall"):
        BuildingModel.model_validate(data)


def test_legacy_building_serialization_omits_new_unused_fields() -> None:
    parsed = BuildingModel.model_validate(fixture())
    for by_alias in (True, False):
        output = parsed.model_dump(by_alias=by_alias)
        assert "alignment" not in output["storeys"][0]
        assert "turn" not in output["stairs"][0]
        assert "firstFlightRisers" not in output["stairs"][0]
        assert "first_flight_risers" not in output["stairs"][0]
        assert BuildingModel.model_validate(output) == parsed


@pytest.mark.parametrize("layout", ["L", "U"])
@pytest.mark.parametrize("turn", ["left", "right"])
def test_unequal_turning_flights_and_minimum_u_gap(layout: str, turn: str) -> None:
    data = turning_fixture(layout, turn)
    for storey in data["storeys"]:
        storey["plan"]["walls"] = []
        storey["plan"]["rooms"][0]["polygon"] = [[0, 0], [13000, 0],
                                                 [13000, 13000], [0, 13000]]
    data["stairs"][0].update(origin=[6500, 6500], secondRunMm=3000)
    if layout == "U":
        data["stairs"][0]["flightGapMm"] = 150
    parsed = BuildingModel.model_validate(data)
    footprint = parsed.stairs[0].footprint()
    area = abs(sum(a[0] * b[1] - a[1] * b[0]
                   for a, b in zip(footprint, footprint[1:] + footprint[:1], strict=True))) / 2
    landing_width = 1200 if layout == "L" else 2550
    assert area == 1200 * (2400 + 3000) + 1200 * landing_width
    # 75 mm clearance on each inner side touches at the supported minimum gap.
    assert len(parsed.stairs[0].footprint(900, 150)) >= 4


def test_l_stair_can_occupy_room_with_unoccupied_notch() -> None:
    data = turning_fixture()
    plan = data["storeys"][0]["plan"]
    plan["rooms"][0]["polygon"] = [[0, 0], [8000, 0], [8000, 6000], [5000, 6000],
                                     [5000, 6500], [8000, 6500], [8000, 9000], [0, 9000]]
    assert BuildingModel.model_validate(data).stairs[0].layout == "L"
    # Extending the notch into the second flight blocks the same connection.
    plan["rooms"][0]["polygon"][4][1] = 7000
    plan["rooms"][0]["polygon"][5][1] = 7000
    with pytest.raises(ValidationError, match="fit inside one room"):
        BuildingModel.model_validate(data)


def test_u_gap_does_not_consume_other_room_or_wall() -> None:
    data = turning_fixture("U")
    plan = data["storeys"][0]["plan"]
    plan["rooms"].append({"id": "gap-room", "name": "Gap", "floorElevation": 0,
                          "polygon": [[4700, 5000], [4800, 5000],
                                      [4800, 6000], [4700, 6000]]})
    plan["walls"].append({"id": "gap-wall", "start": [4750, 5100], "end": [4750, 5900],
                          "height": 3000, "thickness": 50})
    assert BuildingModel.model_validate(data).stairs[0].layout == "U"
    plan["rooms"][-1]["polygon"][0][0] = 4600
    plan["rooms"][-1]["polygon"][3][0] = 4600
    with pytest.raises(ValidationError, match="overlaps another room"):
        BuildingModel.model_validate(data)


def test_aligned_other_room_intersection_blocks_stairs() -> None:
    data = fixture()
    upper = data["storeys"][1]
    upper["alignment"] = {"offsetMm": [8000, 9000], "rotationDegrees": 180}
    upper["plan"]["rooms"].append({
        "id": "other", "name": "Other room", "floorElevation": 0,
        "polygon": [[5100, 4200], [5200, 4200], [5200, 4300], [5100, 4300]],
    })
    with pytest.raises(ValidationError, match="overlaps another room"):
        BuildingModel.model_validate(data)


@pytest.mark.parametrize("layout,spacing", [("straight", 1275), ("U", 2775)])
def test_shared_stair_guard_clearance_blocks_nearby_stairs(layout: str, spacing: int) -> None:
    data = fixture() if layout == "straight" else turning_fixture("U")
    for storey in data["storeys"]:
        storey["plan"]["walls"] = []
        storey["plan"]["rooms"][0]["polygon"] = [[0, 0], [12000, 0],
                                                 [12000, 12000], [0, 12000]]
    first = data["stairs"][0]
    first["origin"] = [3000, 4000] if layout == "U" else [4000, 2000]
    second = {**first, "id": "second",
              "origin": [first["origin"][0] + spacing, first["origin"][1]]}
    data["stairs"].append(second)
    with pytest.raises(ValidationError, match="stairwells and landings must not overlap"):
        BuildingModel.model_validate(data)
    # An additional 125 mm creates a positive gap between the 75 mm side buffers.
    second["origin"][0] += 125
    assert len(BuildingModel.model_validate(data).stairs) == 2


def test_shared_stair_can_fit_inside_open_u_gap() -> None:
    data = turning_fixture("U")
    for storey in data["storeys"]:
        storey["plan"]["walls"] = []
        storey["plan"]["rooms"][0]["polygon"] = [[0, 0], [16000, 0],
                                                 [16000, 16000], [0, 16000]]
    # Both flight tips are below the intermediate landing, leaving an explicit
    # wide gap for a different stair on the same pair of floors.
    data["stairs"][0].update(origin=[4000, 3000], runMm=6000, secondRunMm=6000,
                             flightGapMm=3000)
    data["stairs"].append({"id": "gap-stair", "name": "Independent gap stairs",
                           "lowerStoreyId": "ground", "upperStoreyId": "upper",
                           "origin": [6100, 3000], "direction": 0, "widthMm": 1200,
                           "runMm": 4800, "risers": 18})
    assert len(BuildingModel.model_validate(data).stairs) == 2
