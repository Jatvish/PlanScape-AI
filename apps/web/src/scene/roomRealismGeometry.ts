import type { FloorPlan, Point2D, Room, Wall } from '../domain/floorPlan';
import { isPointStrictlyInsideRoom } from '../geometry/playerSpawn';
import { getRoomBounds } from '../geometry/planBounds';
import type { WallSolid } from '../geometry/wallSegmentation';
import { getWallSolidBoundsOnWall } from '../interiors/wallFinishGeometry';

type V3 = readonly [number, number, number];
export interface SkirtingRun { readonly id: string; readonly position: V3; readonly dimensions: V3; readonly rotationY: number }
export interface WindowDaylight { readonly id: string; readonly roomId: string; readonly position: V3; readonly target: V3; readonly distance: number; readonly intensity: number }

function frame(wall: Wall) {
  const length = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
  return { length, dx: (wall.end[0] - wall.start[0]) / length, dy: (wall.end[1] - wall.start[1]) / length };
}

/** Clip a wall-parallel face to a reviewed room polygon, including diagonal edges. */
export function roomFaceIntervals(wall: Wall, room: Room, offsetMm: number): readonly (readonly [number, number])[] {
  const { length, dx, dy } = frame(wall);
  const start: Point2D = [wall.start[0] - dy * offsetMm, wall.start[1] + dx * offsetMm];
  const cuts = [0, length];
  for (let i = 0; i < room.polygon.length; i += 1) {
    const a = room.polygon[i], b = room.polygon[(i + 1) % room.polygon.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const denominator = dx * ey - dy * ex;
    if (Math.abs(denominator) < 1e-8) continue;
    const ax = a[0] - start[0], ay = a[1] - start[1];
    const u = (ax * ey - ay * ex) / denominator;
    const t = (ax * dy - ay * dx) / denominator;
    if (u > 0 && u < length && t >= 0 && t <= 1) cuts.push(u);
  }
  const sorted = [...new Set(cuts)].sort((a, b) => a - b);
  return sorted.slice(0, -1).flatMap((a, index) => {
    const b = sorted[index + 1], middle = (a + b) / 2;
    return b - a > 1 && isPointStrictlyInsideRoom([start[0] + dx * middle, start[1] + dy * middle], room)
      ? [[a, b] as const] : [];
  });
}

/** Visual trim only: uses the shared segmented solids, never changes colliders. */
export function createSkirtingRuns(plan: FloorPlan, solids: readonly WallSolid[]): readonly SkirtingRun[] {
  const result: SkirtingRun[] = [];
  const walls = new Map(plan.walls.map(wall => [wall.id, wall]));
  for (const solid of solids) {
    const wall = walls.get(solid.wallId);
    if (!wall || wall.height < 600) continue; // reviewed low balcony curbs are not interior walls
    const { dx, dy } = frame(wall);
    const [u0, u1, v0, v1] = getWallSolidBoundsOnWall(wall, solid);
    for (const side of [-1, 1]) {
      const offset = side * (wall.thickness / 2 + 7);
      const covered: [number, number, number][] = [];
      for (const room of plan.rooms) {
        const floor = room.floorElevation;
        // No partial trim suspended over windows, headers or openings.
        if (v0 > floor + 0.1 || v1 < floor + 120) continue;
        for (const [a, b] of roomFaceIntervals(wall, room, offset)) {
          const left = Math.max(u0, a), right = Math.min(u1, b);
          if (right - left < 5 || covered.some(([x, y, z]) => z === floor && left >= x && right <= y)) continue;
          covered.push([left, right, floor]);
          const mid = (left + right) / 2;
          result.push({ id: `${solid.id}:${side}:${room.id}:${a}`, rotationY: -Math.atan2(dy, dx),
            dimensions: [(right - left) / 1000, 0.12, 0.014],
            position: [(wall.start[0] + dx * mid - dy * offset) / 1000,
              (floor + 60) / 1000, (wall.start[1] + dy * mid + dx * offset) / 1000] });
        }
      }
    }
  }
  return result;
}

/** Bounded daylight approximation anchored to real validated window apertures. */
export function createWindowDaylights(plan: FloorPlan, focusedRoomId: string | null): readonly WindowDaylight[] {
  const walls = new Map(plan.walls.map(wall => [wall.id, wall]));
  const lights = plan.windows.flatMap(window => {
    const wall = walls.get(window.wallId);
    if (!wall) return [];
    const { dx, dy } = frame(wall);
    const u = window.offset + window.width / 2;
    const x = wall.start[0] + dx * u, z = wall.start[1] + dy * u;
    for (const side of [-1, 1]) {
      const offset = side * (wall.thickness / 2 + 180);
      const room = plan.rooms.find(room => (!focusedRoomId || room.id === focusedRoomId) &&
        isPointStrictlyInsideRoom([x - dy * offset, z + dx * offset], room));
      if (!room) continue;
      const bounds = getRoomBounds(room);
      const inward = side * (wall.thickness / 2 + 8);
      return [{ id: window.id, roomId: room.id,
        position: [(x - dy * inward) / 1000, (window.sillHeight + window.height / 2) / 1000, (z + dx * inward) / 1000] as V3,
        target: [(bounds.minX + bounds.maxX) / 2000, room.floorElevation / 1000 + 0.25, (bounds.minY + bounds.maxY) / 2000] as V3,
        distance: Math.hypot(bounds.width, bounds.depth) / 1000 + 1,
        intensity: Math.min(32, Math.max(8, window.width * window.height / 1e6 * 10)) }];
    }
    return [];
  });
  return lights.sort((a, b) => b.intensity - a.intensity || a.id.localeCompare(b.id)).slice(0, 2);
}
