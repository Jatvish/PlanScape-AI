import type { Room } from '../domain/floorPlan';
import { getRoomSurfacePositionY } from '../geometry/roomGeometry';
import { mmToWorld } from '../geometry/scale';
import type { CeilingFeatureId } from './ceilingTypes';
import { isDetailedCeiling } from './premiumCeilingGeometry';

/** Detailed models originate at the ceiling; retained legacy models originate below it. */
export function getCeilingFeaturePositionY(
  room: Room, defaultCeilingHeightMm: number, featureId: CeilingFeatureId, dropMm: number,
): number {
  return getRoomSurfacePositionY(room, defaultCeilingHeightMm, 'ceiling')
    - (isDetailedCeiling(featureId) ? 0 : mmToWorld(dropMm));
}
