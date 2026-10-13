"""Optional decoration metadata. Catalogue resolution remains with the renderer."""
from typing import Annotated, Any, Literal, Self

from pydantic import Field, SerializerFunctionWrapHandler, model_serializer, model_validator

from app.domain.reconstruction import ProposalModel

Name = Annotated[str, Field(min_length=1, max_length=200)]
Number = Annotated[float, Field(strict=True)]
Positive = Annotated[float, Field(gt=0, le=100000, strict=True)]
Nonnegative = Annotated[float, Field(ge=0, le=100000, strict=True)]
Point = tuple[Number, Number]
Quarter = Literal[0, 90, 180, 270]
FALSE_CEILINGS = {"atelier-cove", "heritage-coffers", "walnut-slat-island", "oval-cove",
                  "recessed-tray", "floating-island", "geometric-panel", "coffered-walnut"}
LAMPS = {"beaumont-crystal", "veneto-glass", "alabaster-linear", "camellia-petal",
         "ring-chandelier", "classic-chandelier", "pendant-cluster", "crystal-cascade",
         "four-blade-fan", "fandelier"}
CEILINGS = FALSE_CEILINGS | LAMPS | {"three-blade-fan", "palm-leaf-fan"}


class InteriorModel(ProposalModel):
    @model_serializer(mode="wrap")
    def serialize(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        return {key: value for key, value in handler(self).items() if value is not None}


class FurnitureBounds(InteriorModel):
    width: Positive
    depth: Positive
    height: Positive


class FurnitureItem(InteriorModel):
    id: Name
    kind: Name
    design_id: Name
    bounds: FurnitureBounds
    elevation: Nonnegative
    position: Point
    rotation_degrees: Quarter
    player_collision: Literal[False]
    screen_size_inches: Literal[43, 50, 55, 65, 75, 85] | None = None


class FixtureLight(InteriorModel):
    enabled: Annotated[bool, Field(strict=True)]
    brightness_percent: Annotated[float, Field(ge=0, le=200, strict=True)]
    temperature_kelvin: Annotated[float, Field(ge=2000, le=6500, strict=True)]


class CeilingFeature(InteriorModel):
    id: Name
    room_id: Name
    feature_id: Name
    drop_mm: Nonnegative
    position: Point | None = None
    rotation_degrees: Quarter | None = None
    light: FixtureLight | None = None

    @model_validator(mode="after")
    def supported(self) -> Self:
        if self.feature_id not in CEILINGS:
            raise ValueError("Unknown ceiling design.")
        if self.feature_id in FALSE_CEILINGS and self.position is not None:
            raise ValueError("False ceilings are room fitted.")
        if self.light is not None and self.feature_id not in LAMPS:
            raise ValueError("This fixture has no controllable lamp.")
        return self


class CeilingState(InteriorModel):
    features: list[CeilingFeature] = Field(max_length=500)


class FloorConfig(InteriorModel):
    width_mm: Annotated[float, Field(ge=50, le=6000, strict=True)]
    length_mm: Annotated[float, Field(ge=50, le=6000, strict=True)]
    units: Literal["mm", "ft_in"]
    rotation: Quarter
    grout_mm: Annotated[float, Field(ge=0, le=20, strict=True)]
    grout_color: Annotated[str, Field(pattern=r"^#[\da-fA-F]{6}$")]
    layout: Literal["grid", "offset", "herringbone", "chevron", "continuous"]
    finish: Literal["matte", "satin", "polished"]

    @model_validator(mode="after")
    def grout(self) -> Self:
        if self.grout_mm > min(self.width_mm, self.length_mm) / 5:
            raise ValueError("Grout is too wide for the flooring units.")
        return self


class FloorAssignment(InteriorModel):
    room_id: Name
    finish_id: Name
    config: FloorConfig | None = None


class FloorFinishes(InteriorModel):
    assignments: list[FloorAssignment] = Field(max_length=500)


class WallRegion(InteriorModel):
    id: Name
    wall_id: Name
    side: Literal["left", "right"]
    finish_id: Name
    u_start_mm: Nonnegative
    u_end_mm: Positive
    v_start_mm: Nonnegative
    v_end_mm: Positive


class WallDivider(InteriorModel):
    id: Name
    wall_id: Name
    side: Literal["left", "right"]
    orientation: Literal["horizontal", "vertical"]
    offset_mm: Positive


class WallFinishes(InteriorModel):
    regions: list[WallRegion] = Field(max_length=500)
    dividers: list[WallDivider] = Field(max_length=500)


class StoreyInteriors(InteriorModel):
    furniture_items: list[FurnitureItem] = Field(max_length=500)
    wall_finishes: WallFinishes
    floor_finishes: FloorFinishes
    ceilings: CeilingState
