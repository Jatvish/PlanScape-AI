import type { FloorPlan, Point2D } from '../domain/floorPlan';
import { getRoomSurfacePositionY } from '../geometry/roomGeometry';
import { isPointStrictlyInsideRoom } from '../geometry/playerSpawn';
import { mmToWorld } from '../geometry/scale';
import { getCeilingFeaturePlanPosition } from '../interiors/ceilingEditing';
import type { CeilingState } from '../interiors/ceilingTypes';
import { DEFAULT_FIXTURE_LIGHT, fixtureLightColour, hasCeilingLamp } from '../interiors/fixtureLightSettings';
import { getRoomFocusBounds } from '../interiors/roomFocus';
import { isDetailedCeiling } from '../interiors/premiumCeilingGeometry';
import type { RoomLookSettings } from './roomLook';

export const FIXTURE_LIGHT_LIMITS = { editing: 2, presentation: 4 } as const;
export interface FixtureRoomLight {
  readonly id: string; readonly roomId: string;
  readonly position: [number, number, number]; readonly target: [number, number, number];
  readonly colour: string; readonly intensity: number; readonly distance: number; readonly shadowMapSize: number;
}

// Retained authored models extend below their legacy origin; detailed models use the mounting plane.
const LEGACY_BODY_DEPTH = { 'ring-chandelier': 0.285, 'classic-chandelier': 0.325,
  'pendant-cluster': 0.695, 'crystal-cascade': 0.67 } as const;

export function createFixtureRoomLights(plan: FloorPlan, state: CeilingState, options: {
  readonly quality: RoomLookSettings['quality']; readonly focusedRoomId?: string | null;
  readonly viewerPoint?: Point2D | null; readonly selectedId?: string | null;
}): readonly FixtureRoomLight[] {
  const viewerRoom = options.viewerPoint ? plan.rooms.find(room => isPointStrictlyInsideRoom(options.viewerPoint!, room)) : null;
  const candidates = state.features.flatMap(feature => {
    const settings = feature.light ?? DEFAULT_FIXTURE_LIGHT;
    if (!hasCeilingLamp(feature.featureId) || !settings.enabled || settings.brightnessPercent <= 0) return [];
    const room = plan.rooms.find(item => item.id === feature.roomId);
    if (!room || (options.focusedRoomId && room.id !== options.focusedRoomId)) return [];
    const point = getCeilingFeaturePlanPosition(feature, room);
    if (!isPointStrictlyInsideRoom(point, room)) return [];
    const minimumDrop = feature.featureId === 'four-blade-fan' || feature.featureId === 'fandelier' ? 0.24 : 0.55;
    const bodyDepth = isDetailedCeiling(feature.featureId) ? Math.max(mmToWorld(feature.dropMm), minimumDrop)
      : mmToWorld(feature.dropMm) + LEGACY_BODY_DEPTH[feature.featureId as keyof typeof LEGACY_BODY_DEPTH];
    const floor = getRoomSurfacePositionY(room, plan.building.defaultCeilingHeight, 'floor');
    // One broad downward source just below the body avoids opaque shades blocking their own lamp.
    const y = getRoomSurfacePositionY(room, plan.building.defaultCeilingHeight, 'ceiling') - bodyDepth - 0.03;
    if (y <= floor + 0.25) return []; // An invalid head-clearance placement must not illuminate from below the floor.
    const bounds = getRoomFocusBounds(room);
    return [{ id: feature.id, roomId: room.id, position: [mmToWorld(point[0]), y, mmToWorld(point[1])] as [number, number, number],
      target: [mmToWorld(point[0]), floor + 0.1, mmToWorld(point[1])] as [number, number, number],
      colour: fixtureLightColour(settings.temperatureKelvin), intensity: 40 * settings.brightnessPercent / 100,
      distance: Math.min(14, Math.max(2, Math.hypot(mmToWorld(bounds.width), mmToWorld(bounds.depth), y - floor))),
      shadowMapSize: options.quality === 'presentation' ? 1024 : 512 }];
  });
  return candidates.sort((a, b) => {
    const priority = (light: FixtureRoomLight) => (light.roomId === viewerRoom?.id ? 2 : 0) + (light.id === options.selectedId ? 1 : 0);
    const proximity = (light: FixtureRoomLight) => options.viewerPoint
      ? Math.hypot(light.position[0] - mmToWorld(options.viewerPoint[0]), light.position[2] - mmToWorld(options.viewerPoint[1])) : 0;
    return priority(b) - priority(a) || proximity(a) - proximity(b) || a.id.localeCompare(b.id);
  }).slice(0, FIXTURE_LIGHT_LIMITS[options.quality]);
}
