import type { Point2D, Room } from '../domain/floorPlan';
import { ShapeUtils, Vector2 } from 'three';
import { getRoomBounds } from './planBounds';
import { isPointStrictlyInsideRoom } from './playerSpawn';

export function isRectangularRoom(room: Room): boolean {
  const bounds = getRoomBounds(room);
  return room.polygon.length === 4 && new Set(room.polygon.map(p => p.join(','))).size === 4
    && room.polygon.every(([x, y]) => (x === bounds.minX || x === bounds.maxX) && (y === bounds.minY || y === bounds.maxY));
}

/** Keep labels and legacy centred fixtures on the floor of a concave room. */
export function roomInteriorPoint(room: Room): Point2D {
  const inside = (point: Point2D) => isPointStrictlyInsideRoom(point, room) && room.polygon.every((a, i) => {
    const b = room.polygon[(i + 1) % room.polygon.length];
    const cross = (point[0] - a[0]) * (b[1] - a[1]) - (point[1] - a[1]) * (b[0] - a[0]);
    return Math.abs(cross) > 1e-6 || point[0] < Math.min(a[0], b[0]) || point[0] > Math.max(a[0], b[0]) || point[1] < Math.min(a[1], b[1]) || point[1] > Math.max(a[1], b[1]);
  });
  const bounds = getRoomBounds(room);
  const centre: Point2D = [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2];
  if (inside(centre)) return centre;
  const xs = [...new Set(room.polygon.map(p => p[0]))].sort((a, b) => a - b);
  const ys = [...new Set(room.polygon.map(p => p[1]))].sort((a, b) => a - b);
  let best: Point2D | null = null, bestSize = -Infinity;
  for (let x = 1; x < xs.length; x += 1) for (let y = 1; y < ys.length; y += 1) {
    const point: Point2D = [(xs[x - 1] + xs[x]) / 2, (ys[y - 1] + ys[y]) / 2];
    const size = Math.min(xs[x] - xs[x - 1], ys[y] - ys[y - 1]);
    if (size > bestSize && inside(point)) { best = point; bestSize = size; }
  }
  if (!best) {
    const contour = room.polygon.map(([x, y]) => new Vector2(x, y));
    for (const triangle of ShapeUtils.triangulateShape(contour, [])) {
      const [a, b, c] = triangle.map(index => room.polygon[index]);
      const point: Point2D = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
      const size = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
      if (size > bestSize && inside(point)) { best = point; bestSize = size; }
    }
  }
  if (!best) throw new RangeError(`Room "${room.id}" has no supported interior point.`);
  return best;
}
