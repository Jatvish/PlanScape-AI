import type { FloorPlan, Point2D } from '../domain/floorPlan';
import {
  isPointStrictlyInsideRoom,
  type PlayerSpawn,
} from './playerSpawn';
import {
  findPlayerSpawnGeometryConflict,
  hasPlayerHeadroom,
  validatePlayerSpawnAgainstSceneGeometry,
} from './playerSpawnCatalog';
import { worldToMm } from './scale';

export type CardinalHeading = 'east' | 'north' | 'south' | 'west';

export const CARDINAL_HEADING_RADIANS: Readonly<
  Record<CardinalHeading, number>
> = {
  north: 0,
  east: -Math.PI / 2,
  south: Math.PI,
  west: Math.PI / 2,
};

export type SpatialSpawnRejectionCode =
  | 'LOW_HEADROOM'
  | 'DOORWAY_THRESHOLD'
  | 'NON_FINITE'
  | 'NOT_ON_WALKABLE_FLOOR'
  | 'TOO_CLOSE_TO_WALL'
  | 'WALL_SOLID';

export type SpatialSpawnValidationResult =
  | {
      readonly message: string;
      readonly spawn: PlayerSpawn;
      readonly valid: true;
    }
  | {
      readonly code: SpatialSpawnRejectionCode;
      readonly message: string;
      readonly valid: false;
    };

export function worldClickToPlanPoint(
  point: readonly [x: number, y: number, z: number],
): Point2D {
  return [worldToMm(point[0]), worldToMm(point[2])];
}

export function resolveCardinalHeading(heading: CardinalHeading): number {
  return CARDINAL_HEADING_RADIANS[heading];
}

export function validateSpatialSpawnCandidate(
  floorPlan: FloorPlan,
  point: Point2D,
  heading: CardinalHeading,
  minimumWallClearance: number,
  heightMm?: number,
): SpatialSpawnValidationResult {
  if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
    return {
      code: 'NON_FINITE',
      message: 'Selected point must be finite.',
      valid: false,
    };
  }

  const containingRooms = floorPlan.rooms
    .filter((room) => isPointStrictlyInsideRoom(point, room))
    .sort((first, second) => first.id.localeCompare(second.id));
  if (containingRooms.length === 0) {
    return {
      code: 'NOT_ON_WALKABLE_FLOOR',
      message: 'Not on walkable apartment floor.',
      valid: false,
    };
  }

  const headingRadians = resolveCardinalHeading(heading);
  for (const room of containingRooms) {
    const spawn: PlayerSpawn = {
      headingRadians,
      point,
      roomId: room.id,
    };
    if (heightMm !== undefined && !hasPlayerHeadroom(floorPlan, spawn, heightMm)) {
      return { code: 'LOW_HEADROOM', message: 'Not enough headroom for this person height. Choose a taller room or reduce person height.', valid: false };
    }
    try {
      validatePlayerSpawnAgainstSceneGeometry(
        floorPlan,
        spawn,
        minimumWallClearance,
      );
      return {
        message: `Selected ${room.name}.`,
        spawn,
        valid: true,
      };
    } catch {
      const conflict = findPlayerSpawnGeometryConflict(
        floorPlan,
        spawn,
        minimumWallClearance,
      );
      if (conflict === 'WALL_SOLID') {
        return {
          code: 'WALL_SOLID',
          message: 'Too close to a solid wall.',
          valid: false,
        };
      }
      if (conflict === 'DOORWAY_THRESHOLD') {
        return {
          code: 'DOORWAY_THRESHOLD',
          message: 'Doorway thresholds cannot be start points.',
          valid: false,
        };
      }
    }
  }

  return {
    code: 'TOO_CLOSE_TO_WALL',
    message: 'Too close to a room boundary.',
    valid: false,
  };
}
