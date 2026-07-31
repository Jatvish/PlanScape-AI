import type { Wall } from '../domain/floorPlan';
import { mmToWorld } from './scale';

export interface WallTransform {
  /** BoxGeometry dimensions in local X, Y, Z order. */
  readonly dimensions: [length: number, height: number, thickness: number];
  /** World position of the wall box centre. */
  readonly position: [x: number, y: number, z: number];
  /** Rotation around world Y, with the unrotated box length on local X. */
  readonly rotationY: number;
}

/**
 * Plan x maps to world X, plan y maps to world Z, and elevation maps to world Y.
 * Three.js positive Y rotation turns local +X toward -Z, so plan angles are negated.
 */
export function getWallTransform(wall: Wall): WallTransform {
  const [startX, startY] = wall.start;
  const [endX, endY] = wall.end;
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const length = Math.hypot(deltaX, deltaY);

  if (length <= Number.EPSILON) {
    throw new RangeError(`Wall "${wall.id}" must have non-zero length.`);
  }

  if (wall.height <= 0 || wall.thickness <= 0) {
    throw new RangeError(`Wall "${wall.id}" dimensions must be positive.`);
  }

  return {
    dimensions: [
      mmToWorld(length),
      mmToWorld(wall.height),
      mmToWorld(wall.thickness),
    ],
    position: [
      mmToWorld((startX + endX) / 2),
      mmToWorld(wall.height) / 2,
      mmToWorld((startY + endY) / 2),
    ],
    rotationY: -Math.atan2(deltaY, deltaX),
  };
}
