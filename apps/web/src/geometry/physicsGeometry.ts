import { ShapeUtils, Vector2 } from 'three';

import type { Room } from '../domain/floorPlan';
import { assertSupportedRoomPolygon } from './roomGeometry';
import { mmToWorld } from './scale';
import type { DoorwayTransform } from './wallSegmentation';
import type { WallTransform } from './wallTransform';

export const DOOR_THRESHOLD_THICKNESS_MM = 40;

export interface FloorColliderMesh {
  readonly id: string;
  readonly indices: readonly number[];
  readonly vertices: readonly number[];
}

export interface DoorThresholdTransform extends WallTransform {
  readonly doorId: string;
  readonly id: string;
}

/** Create a deterministic, zero-thickness fixed trimesh for a room floor. */
export function createRoomFloorColliderMesh(room: Room): FloorColliderMesh {
  assertSupportedRoomPolygon(room);

  const contour = room.polygon.map(
    ([x, y]) => new Vector2(mmToWorld(x), mmToWorld(y)),
  );
  const floorY = mmToWorld(room.floorElevation);
  const vertices = contour.flatMap(({ x, y }) => [x, floorY, y]);
  const indices = ShapeUtils.triangulateShape(contour, []).flat();

  return {
    id: `${room.id}:floor`,
    indices,
    vertices,
  };
}

/** Headroom and camera obstruction use the same room polygon and physical ceiling. */
export function createRoomCeilingColliderMesh(room: Room, defaultHeightMm: number): FloorColliderMesh {
  const mesh = createRoomFloorColliderMesh(room);
  const height = mmToWorld(room.ceilingHeight ?? defaultHeightMm);
  return { ...mesh, id: `${room.id}:ceiling`, vertices: mesh.vertices.map((value, index) => index % 3 === 1 ? value + height : value) };
}

/**
 * Fill the narrow floor gap beneath a doorway while keeping its wall volume empty.
 * Phase 2 is single-storey, so wall bases and thresholds are fixed at elevation 0.
 */
export function createDoorThresholdTransforms(
  doorways: readonly DoorwayTransform[],
): readonly DoorThresholdTransform[] {
  const thickness = mmToWorld(DOOR_THRESHOLD_THICKNESS_MM);

  return doorways.map((doorway) => ({
    dimensions: [doorway.dimensions[0], thickness, doorway.dimensions[2]],
    doorId: doorway.doorId,
    id: `${doorway.doorId}:threshold`,
    position: [doorway.position[0], -thickness / 2, doorway.position[2]],
    rotationY: doorway.rotationY,
  }));
}
