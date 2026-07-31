import type { FloorPlan, Point2D, Room } from '../domain/floorPlan';

const POINT_EPSILON_MM = 1e-9;

export interface GoldenTraversalWaypoint {
  readonly id: string;
  readonly point: Point2D;
  readonly purpose: string;
}

export interface GoldenFloorCoverageEntry {
  readonly coveringRoomIds: readonly string[];
  readonly waypointId: string;
}

export const goldenTraversalWaypoints: readonly GoldenTraversalWaypoint[] = [
  {
    id: 'waypoint_drawing_foyer',
    point: [11800, 4500],
    purpose: 'Drawing/Foyer spawn circulation',
  },
  {
    id: 'waypoint_living',
    point: [7000, 7000],
    purpose: 'Central Living circulation',
  },
  {
    id: 'waypoint_bed_1_approach',
    point: [3500, 3900],
    purpose: 'Bed Room 1 and Toilet 1 approach passage',
  },
  {
    id: 'waypoint_bed_2_approach',
    point: [3500, 5200],
    purpose: 'Bed Room 2 approach passage',
  },
  {
    id: 'waypoint_dining',
    point: [7500, 12000],
    purpose: 'Dining circulation',
  },
  {
    id: 'waypoint_master_bed_approach',
    point: [5200, 13500],
    purpose: 'Master Bedroom side of the Dining D1',
  },
  {
    id: 'waypoint_kitchen_approach',
    point: [9800, 14500],
    purpose: 'Kitchen side of the Dining connection',
  },
  {
    id: 'waypoint_study_service',
    point: [10000, 10000],
    purpose: 'Study/service-side circulation',
  },
  {
    id: 'waypoint_powder_approach',
    point: [10300, 6000],
    purpose: 'Powder Room approach passage',
  },
];

function pointOnSegment(
  point: Point2D,
  start: Point2D,
  end: Point2D,
): boolean {
  const cross =
    (point[0] - start[0]) * (end[1] - start[1]) -
    (point[1] - start[1]) * (end[0] - start[0]);
  if (Math.abs(cross) > POINT_EPSILON_MM) {
    return false;
  }

  return (
    point[0] >= Math.min(start[0], end[0]) - POINT_EPSILON_MM &&
    point[0] <= Math.max(start[0], end[0]) + POINT_EPSILON_MM &&
    point[1] >= Math.min(start[1], end[1]) - POINT_EPSILON_MM &&
    point[1] <= Math.max(start[1], end[1]) + POINT_EPSILON_MM
  );
}

/** Boundary-inclusive deterministic point-in-polygon test for walkable floor. */
export function roomPolygonCoversPoint(room: Room, point: Point2D): boolean {
  let inside = false;

  for (let index = 0; index < room.polygon.length; index += 1) {
    const start = room.polygon[index];
    const end = room.polygon[(index + 1) % room.polygon.length];
    if (pointOnSegment(point, start, end)) {
      return true;
    }

    const crossesRay =
      start[1] > point[1] !== end[1] > point[1] &&
      point[0] <
        ((end[0] - start[0]) * (point[1] - start[1])) /
          (end[1] - start[1]) +
          start[0];
    if (crossesRay) {
      inside = !inside;
    }
  }

  return inside;
}

export function createGoldenFloorCoverageReport(
  floorPlan: FloorPlan,
  waypoints: readonly GoldenTraversalWaypoint[] = goldenTraversalWaypoints,
): readonly GoldenFloorCoverageEntry[] {
  return [...waypoints]
    .sort((first, second) => first.id.localeCompare(second.id))
    .map((waypoint) => ({
      waypointId: waypoint.id,
      coveringRoomIds: floorPlan.rooms
        .filter((room) => roomPolygonCoversPoint(room, waypoint.point))
        .map((room) => room.id)
        .sort(),
    }));
}
