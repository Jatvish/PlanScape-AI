import type { FloorPlan, Point2D, Room } from '../domain/floorPlan';

export interface PlanBounds {
  readonly depth: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly minX: number;
  readonly minY: number;
  readonly width: number;
}

function boundsFromPoints(points: readonly Point2D[]): PlanBounds {
  if (points.length === 0) {
    throw new RangeError('Plan bounds require at least one point.');
  }

  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new TypeError('Plan bound coordinates must be finite.');
    }
  }

  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    depth: maxY - minY,
  };
}

export function getFloorPlanBounds(
  floorPlan: FloorPlan,
  additionalPoints: readonly Point2D[] = [],
): PlanBounds {
  return boundsFromPoints([
    ...floorPlan.rooms.flatMap((room) => room.polygon),
    ...floorPlan.walls.flatMap((wall) => [wall.start, wall.end]),
    ...additionalPoints,
  ]);
}

export function getRoomInventoryBounds(floorPlan: FloorPlan): PlanBounds {
  return boundsFromPoints(floorPlan.rooms.flatMap((room) => room.polygon));
}

export function getRoomBounds(room: Room): PlanBounds {
  return boundsFromPoints(room.polygon);
}
