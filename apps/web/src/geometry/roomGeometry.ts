import { Path, Shape } from 'three';

import type { Point2D, Room } from '../domain/floorPlan';
import { mmToWorld } from './scale';

export type RoomSurface = 'floor' | 'ceiling';

const GEOMETRY_EPSILON = 1e-9;

function pointsEqual(first: Point2D, second: Point2D): boolean {
  return first[0] === second[0] && first[1] === second[1];
}

function crossProduct(a: Point2D, b: Point2D, c: Point2D): number {
  return (
    (b[0] - a[0]) * (c[1] - a[1]) -
    (b[1] - a[1]) * (c[0] - a[0])
  );
}

function isPointOnSegment(point: Point2D, start: Point2D, end: Point2D): boolean {
  return (
    Math.abs(crossProduct(start, end, point)) <= GEOMETRY_EPSILON &&
    point[0] >= Math.min(start[0], end[0]) - GEOMETRY_EPSILON &&
    point[0] <= Math.max(start[0], end[0]) + GEOMETRY_EPSILON &&
    point[1] >= Math.min(start[1], end[1]) - GEOMETRY_EPSILON &&
    point[1] <= Math.max(start[1], end[1]) + GEOMETRY_EPSILON
  );
}

function segmentsIntersect(
  firstStart: Point2D,
  firstEnd: Point2D,
  secondStart: Point2D,
  secondEnd: Point2D,
): boolean {
  const d1 = crossProduct(firstStart, firstEnd, secondStart);
  const d2 = crossProduct(firstStart, firstEnd, secondEnd);
  const d3 = crossProduct(secondStart, secondEnd, firstStart);
  const d4 = crossProduct(secondStart, secondEnd, firstEnd);

  if (
    ((d1 > GEOMETRY_EPSILON && d2 < -GEOMETRY_EPSILON) ||
      (d1 < -GEOMETRY_EPSILON && d2 > GEOMETRY_EPSILON)) &&
    ((d3 > GEOMETRY_EPSILON && d4 < -GEOMETRY_EPSILON) ||
      (d3 < -GEOMETRY_EPSILON && d4 > GEOMETRY_EPSILON))
  ) {
    return true;
  }

  return (
    isPointOnSegment(secondStart, firstStart, firstEnd) ||
    isPointOnSegment(secondEnd, firstStart, firstEnd) ||
    isPointOnSegment(firstStart, secondStart, secondEnd) ||
    isPointOnSegment(firstEnd, secondStart, secondEnd)
  );
}

export function assertSupportedRoomPolygon(room: Room): void {
  const { polygon } = room;

  if (polygon.length < 3) {
    throw new RangeError(`Room "${room.id}" polygon needs at least three points.`);
  }

  polygon.forEach(([x, y], index) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new TypeError(`Room "${room.id}" point ${index} must be finite.`);
    }
  });

  for (let index = 0; index < polygon.length; index += 1) {
    const nextIndex = (index + 1) % polygon.length;
    if (pointsEqual(polygon[index], polygon[nextIndex])) {
      throw new RangeError(`Room "${room.id}" has a zero-length polygon edge.`);
    }
  }

  for (let firstEdge = 0; firstEdge < polygon.length; firstEdge += 1) {
    const firstNext = (firstEdge + 1) % polygon.length;

    for (let secondEdge = firstEdge + 1; secondEdge < polygon.length; secondEdge += 1) {
      const secondNext = (secondEdge + 1) % polygon.length;
      const edgesAreAdjacent =
        firstEdge === secondEdge ||
        firstNext === secondEdge ||
        secondNext === firstEdge;

      if (edgesAreAdjacent) {
        continue;
      }

      if (
        segmentsIntersect(
          polygon[firstEdge],
          polygon[firstNext],
          polygon[secondEdge],
          polygon[secondNext],
        )
      ) {
        throw new RangeError(`Room "${room.id}" polygon must not self-intersect.`);
      }
    }
  }

  let signedDoubleArea = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const [x1, y1] = polygon[index];
    const [x2, y2] = polygon[(index + 1) % polygon.length];
    signedDoubleArea += x1 * y2 - x2 * y1;
  }

  if (Math.abs(signedDoubleArea) <= GEOMETRY_EPSILON) {
    throw new RangeError(`Room "${room.id}" polygon must enclose a non-zero area.`);
  }
}

export function resolveCeilingHeight(
  room: Room,
  defaultCeilingHeight: number,
): number {
  const ceilingHeight = room.ceilingHeight ?? defaultCeilingHeight;

  if (!Number.isFinite(ceilingHeight) || ceilingHeight <= 0) {
    throw new RangeError(`Room "${room.id}" ceiling height must be positive.`);
  }

  return ceilingHeight;
}

/**
 * ShapeGeometry triangulates simple concave polygons through Three.js/Earcut.
 * Shape Y is inverted for floors so an X rotation of -PI/2 maps plan y to +Z
 * with upward normals. Ceiling shapes use the opposite pairing for down normals.
 */
export function createRoomShape(room: Room, surface: RoomSurface): Shape {
  assertSupportedRoomPolygon(room);

  const shape = new Shape();
  const planYDirection = surface === 'floor' ? -1 : 1;

  room.polygon.forEach(([x, y], index) => {
    const shapeX = mmToWorld(x);
    const shapeY = mmToWorld(y) * planYDirection;

    if (index === 0) {
      shape.moveTo(shapeX, shapeY);
    } else {
      shape.lineTo(shapeX, shapeY);
    }
  });
  shape.closePath();

  return shape;
}

export function getRoomSurfacePositionY(
  room: Room,
  defaultCeilingHeight: number,
  surface: RoomSurface,
): number {
  if (surface === 'floor') {
    return mmToWorld(room.floorElevation);
  }

  return mmToWorld(
    room.floorElevation + resolveCeilingHeight(room, defaultCeilingHeight),
  );
}

export function getRoomSurfaceRotationX(surface: RoomSurface): number {
  return surface === 'floor' ? -Math.PI / 2 : Math.PI / 2;
}

export function finishedFloorShape(room: Room, holes: readonly (readonly Point2D[])[] = []) {
  const shape = createRoomShape(room, 'floor');
  for (const polygon of holes) {
    const path = new Path(); polygon.forEach(([x, y], i) => { if (!i) path.moveTo(x / 1000, -y / 1000); else path.lineTo(x / 1000, -y / 1000); }); path.closePath(); shape.holes.push(path);
  }
  return shape;
}
