import type { Room } from "../domain/floorPlan";
import {
  formatInteriorMeasurement,
  parseInteriorMeasurement,
  type InteriorMeasurementUnit,
} from "./interiorMeasurements";
import {
  getFloorFinishDesign,
  type FlooringLayout,
  type FlooringFinish,
} from "./floorCatalogue";
export {
  FLOOR_FINISH_DESIGNS,
  getFloorFinishDesign,
  LEGACY_FLOOR_DESIGNS,
} from "./floorCatalogue";
export type {
  FlooringLayout,
  FlooringFinish,
  FlooringCategory,
  FlooringDesign,
} from "./floorCatalogue";
export type FloorFinishId = string;
export interface FlooringConfig {
  readonly widthMm: number;
  readonly lengthMm: number;
  readonly units: InteriorMeasurementUnit;
  readonly rotation: 0 | 90 | 180 | 270;
  readonly groutMm: number;
  readonly groutColor: string;
  readonly layout: FlooringLayout;
  readonly finish: FlooringFinish;
}
export interface FloorFinishAssignment {
  readonly finishId: FloorFinishId;
  readonly roomId: string;
  readonly config?: FlooringConfig;
}
export interface FloorFinishState {
  readonly assignments: readonly FloorFinishAssignment[];
}
export const EMPTY_FLOOR_FINISH_STATE: FloorFinishState = { assignments: [] };
/** Display rounding (eighth inches) must never rescale an untouched physical dimension. */
export function readFlooringDimension(
  text: string,
  currentMm: number,
  unit: InteriorMeasurementUnit,
): number | null {
  return text === formatInteriorMeasurement(currentMm, unit)
    ? currentMm
    : parseInteriorMeasurement(text, unit);
}
export function defaultFlooringConfig(id: string): FlooringConfig {
  const d = getFloorFinishDesign(id);
  return {
    widthMm: d.widthMm,
    lengthMm: d.lengthMm,
    units: "mm",
    rotation: 0,
    groutMm: d.groutMm,
    groutColor: d.groutColor,
    layout: d.layout,
    finish: d.finish,
  };
}
export function allowedFloorLayouts(id: string): readonly FlooringLayout[] {
  const d = getFloorFinishDesign(id);
  return d.layout === "continuous"
    ? ["continuous"]
    : d.wood
      ? ["grid", "offset", "herringbone", "chevron"]
      : ["grid", "offset"];
}
export function parseFlooringConfig(
  value: unknown,
  id: string,
): FlooringConfig {
  if (!value || typeof value !== "object")
    throw new TypeError("Flooring configuration must be an object.");
  const v = value as Record<string, unknown>;
  for (const field of ["widthMm", "lengthMm"] as const)
    if (
      typeof v[field] !== "number" ||
      !Number.isFinite(v[field]) ||
      v[field] < 50 ||
      v[field] > 6000
    )
      throw new RangeError(
        "Flooring width and length must be between 50 and 6000 mm.",
      );
  if (v.units !== "mm" && v.units !== "ft_in")
    throw new TypeError("Choose millimetres or feet and inches.");
  if (![0, 90, 180, 270].includes(v.rotation as number))
    throw new RangeError("Floor orientation must be a quarter turn.");
  if (
    typeof v.groutMm !== "number" ||
    !Number.isFinite(v.groutMm) ||
    v.groutMm < 0 ||
    v.groutMm > 20 ||
    v.groutMm > Math.min(v.widthMm as number, v.lengthMm as number) / 5
  )
    throw new RangeError(
      "Grout width must be 0–20 mm and less than one fifth of the unit width.",
    );
  if (typeof v.groutColor !== "string" || !/^#[\da-f]{6}$/i.test(v.groutColor))
    throw new TypeError("Choose a valid grout colour.");
  if (!allowedFloorLayouts(id).includes(v.layout as FlooringLayout))
    throw new TypeError("This layout is not available for the selected floor.");
  if (!["matte", "satin", "polished"].includes(v.finish as string))
    throw new TypeError("Choose a supported surface finish.");
  if (v.layout === "herringbone") {
    const ratio = (v.lengthMm as number) / (v.widthMm as number);
    if (ratio < 2 || ratio > 12 || Math.abs(ratio - Math.round(ratio)) > 1e-6)
      throw new RangeError(
        "Herringbone length must be 2–12 whole widths (for example 120 × 600 mm).",
      );
  }
  return {
    widthMm: v.widthMm as number,
    lengthMm: v.lengthMm as number,
    units: v.units,
    rotation: v.rotation as FlooringConfig["rotation"],
    groutMm: v.groutMm,
    groutColor: v.groutColor,
    layout: v.layout as FlooringLayout,
    finish: v.finish as FlooringFinish,
  };
}
export function rotateFlooring(config: FlooringConfig): FlooringConfig {
  return {
    ...config,
    rotation: ((config.rotation + 90) % 360) as FlooringConfig["rotation"],
  };
}
export function assignFloorFinish(
  state: FloorFinishState,
  roomId: string,
  finishId: string,
  config?: FlooringConfig,
): FloorFinishState {
  getFloorFinishDesign(finishId);
  const assignment: FloorFinishAssignment = {
    roomId,
    finishId,
    ...(config ? { config: parseFlooringConfig(config, finishId) } : {}),
  };
  return {
    assignments: [
      ...state.assignments.filter((a) => a.roomId !== roomId),
      ...(finishId === "default" ? [] : [assignment]),
    ].sort((a, b) => a.roomId.localeCompare(b.roomId)),
  };
}
export function parseFloorFinishState(value: unknown): FloorFinishState {
  if (value === undefined || value === null) return EMPTY_FLOOR_FINISH_STATE;
  if (
    typeof value !== "object" ||
    !Array.isArray((value as FloorFinishState).assignments)
  )
    throw new TypeError("Invalid flooring assignments.");
  let state = EMPTY_FLOOR_FINISH_STATE;
  for (const item of (value as { assignments: unknown[] }).assignments) {
    if (!item || typeof item !== "object")
      throw new TypeError("Invalid flooring assignment.");
    const v = item as Record<string, unknown>;
    if (typeof v.roomId !== "string" || typeof v.finishId !== "string")
      throw new TypeError("Flooring needs a room and material.");
    state = assignFloorFinish(
      state,
      v.roomId,
      v.finishId,
      v.config === undefined
        ? undefined
        : parseFlooringConfig(v.config, v.finishId),
    );
  }
  return state;
}
export function validateFloorFinishState(
  value: unknown,
  rooms: readonly Room[],
): FloorFinishState {
  const parsed = parseFloorFinishState(value),
    ids = new Set(rooms.map((r) => r.id));
  return { assignments: parsed.assignments.filter((a) => ids.has(a.roomId)) };
}
