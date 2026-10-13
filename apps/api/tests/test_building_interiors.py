import copy
import json
from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from app.domain.building import BuildingModel


def furnished() -> dict[str, Any]:
    path = Path(__file__).resolve().parents[2] / "web/src/building/fixtures/two-floor.building.json"
    building: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    for storey in building["storeys"]:
        storey["interiors"] = {
            "furnitureItems": [{"id": "furniture-001", "kind": "single_bed",
                                "designId": "ivory_boucle", "bounds": {
                                    "width": 1000, "depth": 2000, "height": 900},
                                "elevation": 0, "position": [6000, 4000],
                                "rotationDegrees": 0, "playerCollision": False}],
            "wallFinishes": {"regions": [], "dividers": []},
            "floorFinishes": {"assignments": []},
            "ceilings": {"features": [{"id": "ceiling-room-fixture-1", "roomId": "room",
                                       "featureId": "ring-chandelier", "dropMm": 500,
                                       "position": [6000, 6500], "rotationDegrees": 0,
                                       "light": {"enabled": True, "brightnessPercent": 100,
                                                 "temperatureKelvin": 3000}}]},
        }
    return building


def test_independent_interiors_roundtrip_preserves_source() -> None:
    data = furnished()
    original = copy.deepcopy(data)
    parsed = BuildingModel.model_validate(data)
    assert parsed.storeys[0].interiors is not None
    assert parsed.storeys[1].interiors is not None
    assert parsed.storeys[0].interiors.furniture_items[0].id == (
        parsed.storeys[1].interiors.furniture_items[0].id)
    dumped = parsed.model_dump(mode="json", by_alias=True)
    assert "screenSizeInches" not in dumped["storeys"][0]["interiors"]["furnitureItems"][0]
    assert BuildingModel.model_validate(dumped) == parsed
    assert data == original


@pytest.mark.parametrize("position", [[2500, 4200], [2500, 1000], [2500, 7300], [200, 4000]])
def test_stairs_landings_and_walls_reject_furniture(position: list[int]) -> None:
    data = furnished()
    data["storeys"][0]["interiors"]["furnitureItems"][0]["position"] = position
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


@pytest.mark.parametrize("field,value", [
    ("elevation", 2500), ("elevation", "0"), ("rotationDegrees", True),
    ("playerCollision", True), ("position", [False, 4000]), ("extra", True),
])
def test_bad_furniture_metadata(field: str, value: Any) -> None:
    data = furnished()
    data["storeys"][0]["interiors"]["furnitureItems"][0][field] = value
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


@pytest.mark.parametrize("field,value", [
    ("position", [2500, 4200]), ("position", [3500, 4200]), ("position", [8000, 4000]),
    ("position", None), ("roomId", "missing"), ("dropMm", 3000),
    ("featureId", "unknown"), ("light", {"enabled": "yes"}),
])
def test_bad_ceiling_metadata(field: str, value: Any) -> None:
    data = furnished()
    data["storeys"][0]["interiors"]["ceilings"]["features"][0][field] = value
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


def test_false_ceiling_cannot_cover_stair_room() -> None:
    data = furnished()
    data["storeys"][0]["interiors"]["ceilings"] = {"features": [
        {"id": "ceiling-room-false_ceiling", "roomId": "room",
         "featureId": "floating-island", "dropMm": 200}]}
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


@pytest.mark.parametrize("collection,value", [
    ("floorFinishes", {"assignments": [{"roomId": "missing", "finishId": "wood"}]}),
    ("wallFinishes", {"regions": [], "dividers": [{"id": "d", "wallId": "missing",
                                                  "side": "left", "orientation": "vertical",
                                                  "offsetMm": 100}]}),
    ("furnitureItems", []),
])
def test_nested_references_and_duplicate_ids(collection: str, value: Any) -> None:
    data = furnished()
    if collection == "furnitureItems":
        items = data["storeys"][0]["interiors"][collection]
        items.append(copy.deepcopy(items[0]))
    else:
        data["storeys"][0]["interiors"][collection] = value
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


def test_alignment_checks_stair_clearance_in_building_coordinates() -> None:
    data = furnished()
    upper = data["storeys"][1]
    upper["alignment"] = {"offsetMm": [8000, 9000], "rotationDegrees": 180}
    item = upper["interiors"]["furnitureItems"][0]
    item["position"] = [2000, 5000]
    upper["interiors"]["ceilings"]["features"][0]["position"] = [2000, 2500]
    BuildingModel.model_validate(data)
    item["position"] = [5500, 4800]
    with pytest.raises(ValidationError):
        BuildingModel.model_validate(data)


def test_null_whole_state_and_oversized_collection_are_rejected() -> None:
    data = furnished()
    for state in [None, {**data["storeys"][0]["interiors"], "furnitureItems": [{}] * 501}]:
        data["storeys"][0]["interiors"] = state
        with pytest.raises(ValidationError):
            BuildingModel.model_validate(data)
