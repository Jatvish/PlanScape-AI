import type { FloorPlan } from '../domain/floorPlan';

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
}

export function parseScenePresentationSettings(value: unknown): ScenePresentationSettings {
  if (value === undefined) return DEFAULT_SCENE_PRESENTATION;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Scene presentation settings must be an object.');
  }

  const height = (value as Record<string, unknown>).wallAndCeilingHeightMm;
  if (height === null || height === undefined) return DEFAULT_SCENE_PRESENTATION;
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

  return { wallAndCeilingHeightMm: Math.round(height * 1000) / 1000 };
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
