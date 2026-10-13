import type { FloorPlan } from '../domain/floorPlan';
import { parseRoomLook, type RoomLookSettings } from './roomLook';
import { parseWalkthroughSettings, type WalkthroughSettings } from '../controls/walkthroughSettings';

export const DEFAULT_SCENE_PRESENTATION: ScenePresentationSettings = {
  wallAndCeilingHeightMm: null,
};

export const MINIMUM_DISPLAY_HEIGHT_MM = 2100;
export const MAXIMUM_DISPLAY_HEIGHT_MM = 6000;

/**
 * Presentation-only viewer settings. They do not alter the source FloorPlan
 * or claim that a reviewed height came from the supplied architectural plan.
 */
export interface ScenePresentationSettings {
  readonly wallAndCeilingHeightMm: number | null;
  /** Optional for backwards-compatible project files; enabled unless false. */
  readonly materialLighting?: boolean;
  /** Visual leaf/panel state, open by default in legacy project files. */
  readonly doorsOpen?: boolean;
  readonly roomLook?: RoomLookSettings;
  readonly walkthrough?: WalkthroughSettings;
}

export function parseScenePresentationSettings(value: unknown): ScenePresentationSettings {
  if (value === undefined) return DEFAULT_SCENE_PRESENTATION;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Scene presentation settings must be an object.');
  }

  const record = value as Record<string, unknown>;
  const lighting = record.materialLighting;
  const doorsOpen = record.doorsOpen;
  if (doorsOpen !== undefined && typeof doorsOpen !== 'boolean') throw new TypeError('Doors open must be a boolean.');
  if (lighting !== undefined && typeof lighting !== 'boolean') throw new TypeError('Material lighting must be a boolean.');
  const presentation = {
    ...(record.walkthrough === undefined ? {} : { walkthrough: parseWalkthroughSettings(record.walkthrough) }),
    ...(doorsOpen === undefined ? {} : { doorsOpen }),
    ...(lighting === undefined ? {} : { materialLighting: lighting }),
    ...(record.roomLook === undefined ? {} : { roomLook: parseRoomLook(record.roomLook) }),
  };
  const height = record.wallAndCeilingHeightMm;
  if (height === null || height === undefined) return { ...DEFAULT_SCENE_PRESENTATION, ...presentation };
  if (
    typeof height !== 'number' ||
    !Number.isFinite(height) ||
    height < MINIMUM_DISPLAY_HEIGHT_MM ||
    height > MAXIMUM_DISPLAY_HEIGHT_MM
  ) {
    throw new RangeError(
      `Wall and ceiling display height must be between ${MINIMUM_DISPLAY_HEIGHT_MM} and ${MAXIMUM_DISPLAY_HEIGHT_MM} mm.`,
    );
  }

  return { wallAndCeilingHeightMm: Math.round(height * 1000) / 1000, ...presentation };
}

/** Returns a deterministic display copy; the canonical source plan is never mutated. */
export function applyScenePresentationSettings(
  floorPlan: FloorPlan,
  settings: ScenePresentationSettings,
): FloorPlan {
  const height = settings.wallAndCeilingHeightMm;
  if (height === null) return floorPlan;

  return {
    ...floorPlan,
    building: { ...floorPlan.building, defaultCeilingHeight: height },
    walls: floorPlan.walls.map((wall) => ({ ...wall, height })),
    rooms: floorPlan.rooms.map((room) => ({ ...room, ceilingHeight: height })),
  };
}
