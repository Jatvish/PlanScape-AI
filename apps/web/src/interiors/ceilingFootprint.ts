import type { Point2D, Room } from '../domain/floorPlan';
import { isPointStrictlyInsideRoom } from '../geometry/playerSpawn';

export function distanceToRoomEdgeMm(point: Point2D, room: Room): number {
  return Math.min(...room.polygon.map(([ax, ay], index) => {
    const [bx, by] = room.polygon[(index + 1) % room.polygon.length];
    const lengthSquared = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
      ((point[0] - ax) * (bx - ax) + (point[1] - ay) * (by - ay)) / lengthSquared));
    return Math.hypot(point[0] - ax - t * (bx - ax), point[1] - ay - t * (by - ay));
  }));
}

/** A mounting point on a wall boundary is not inside the ceiling footprint. */
export function isCeilingMountInsideRoom(point: Point2D, room: Room): boolean {
  return point.every(Number.isFinite) && isPointStrictlyInsideRoom(point, room)
    && distanceToRoomEdgeMm(point, room) > 0.001;
}
