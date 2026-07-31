import type { FloorPlan, Point2D, Room } from '../domain/floorPlan';
import { assertSupportedRoomPolygon } from './roomGeometry';
import { mmToWorld } from './scale';

export interface PlayerSpawn {
  readonly headingRadians: number;
  readonly point: Point2D;
  readonly roomId: string;
}

export interface ValidatedPlayerSpawn {
  readonly headingRadians: number;
  readonly worldFloorPosition: [x: number, y: number, z: number];
}

function pointToSegmentDistance(
  point: Point2D,
  start: Point2D,
  end: Point2D,
): number {
  const deltaX = end[0] - start[0];
  const deltaY = end[1] - start[1];
  const squaredLength = deltaX * deltaX + deltaY * deltaY;
  const projection =
    ((point[0] - start[0]) * deltaX + (point[1] - start[1]) * deltaY) /
    squaredLength;
  const clampedProjection = Math.max(0, Math.min(1, projection));
  return Math.hypot(
    point[0] - (start[0] + clampedProjection * deltaX),
    point[1] - (start[1] + clampedProjection * deltaY),
  );
}

export function isPointStrictlyInsideRoom(point: Point2D, room: Room): boolean {
  let inside = false;

  for (
    let current = 0, previous = room.polygon.length - 1;
    current < room.polygon.length;
    previous = current, current += 1
  ) {
    const [currentX, currentY] = room.polygon[current];
    const [previousX, previousY] = room.polygon[previous];
    const crossesRay =
      currentY > point[1] !== previousY > point[1] &&
      point[0] <
        ((previousX - currentX) * (point[1] - currentY)) /
          (previousY - currentY) +
          currentX;

    if (crossesRay) {
      inside = !inside;
    }
  }

  return inside;
}

export function validatePlayerSpawn(
  floorPlan: FloorPlan,
  spawn: PlayerSpawn,
  minimumWallClearance: number,
): ValidatedPlayerSpawn {
  if (
    !Number.isFinite(spawn.point[0]) ||
    !Number.isFinite(spawn.point[1]) ||
    !Number.isFinite(spawn.headingRadians)
  ) {
    throw new TypeError('Player spawn coordinates and heading must be finite.');
  }

  if (!Number.isFinite(minimumWallClearance) || minimumWallClearance <= 0) {
    throw new RangeError('Player spawn wall clearance must be positive.');
  }

  const room = floorPlan.rooms.find((candidate) => candidate.id === spawn.roomId);
  if (!room) {
    throw new RangeError(`Player spawn references missing room "${spawn.roomId}".`);
  }

  assertSupportedRoomPolygon(room);
  if (!isPointStrictlyInsideRoom(spawn.point, room)) {
    throw new RangeError(
      `Player spawn point must lie strictly inside room "${room.id}".`,
    );
  }

  const nearestWallDistance = Math.min(
    ...room.polygon.map((point, index) =>
      pointToSegmentDistance(
        spawn.point,
        point,
        room.polygon[(index + 1) % room.polygon.length],
      ),
    ),
  );

  if (nearestWallDistance < minimumWallClearance) {
    throw new RangeError(
      `Player spawn in room "${room.id}" does not meet the required wall clearance.`,
    );
  }

  return {
    headingRadians: spawn.headingRadians,
    worldFloorPosition: [
      mmToWorld(spawn.point[0]),
      mmToWorld(room.floorElevation),
      mmToWorld(spawn.point[1]),
    ],
  };
}
