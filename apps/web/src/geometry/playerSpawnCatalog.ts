import type { FloorPlan } from '../domain/floorPlan';
import {
  createDoorThresholdTransforms,
  createRoomFloorColliderMesh,
} from './physicsGeometry';
import {
  validatePlayerSpawn,
  type PlayerSpawn,
  type ValidatedPlayerSpawn,
} from './playerSpawn';
import { mmToWorld } from './scale';
import { segmentFloorPlanWalls } from './wallSegmentation';
import type { WallTransform } from './wallTransform';

export interface PlayerSpawnCatalogEntry extends PlayerSpawn {
  readonly id: string;
  readonly label: string;
}

export interface ValidatedPlayerSpawnCatalogEntry {
  readonly entry: PlayerSpawnCatalogEntry;
  readonly worldFloorPosition: readonly [number, number, number];
}

export type PlayerSpawnGeometryConflict =
  | 'DOORWAY_THRESHOLD'
  | 'WALL_SOLID';

function pointIntersectsTransformFootprint(
  pointX: number,
  pointZ: number,
  transform: WallTransform,
  padding = 0,
): boolean {
  const deltaX = pointX - transform.position[0];
  const deltaZ = pointZ - transform.position[2];
  const cosine = Math.cos(transform.rotationY);
  const sine = Math.sin(transform.rotationY);
  const localX = cosine * deltaX - sine * deltaZ;
  const localZ = sine * deltaX + cosine * deltaZ;

  return (
    Math.abs(localX) <= transform.dimensions[0] / 2 + padding &&
    Math.abs(localZ) <= transform.dimensions[2] / 2 + padding
  );
}

export function findPlayerSpawnGeometryConflict(
  floorPlan: FloorPlan,
  spawn: PlayerSpawn,
  minimumWallClearance: number,
): PlayerSpawnGeometryConflict | null {
  const wallLayout = segmentFloorPlanWalls(floorPlan);
  const floorLevelWallSolids = wallLayout.solids.filter(
    (solid) => solid.kind !== 'header',
  );
  const thresholds = createDoorThresholdTransforms(wallLayout.doorways);
  const pointX = mmToWorld(spawn.point[0]);
  const pointZ = mmToWorld(spawn.point[1]);
  const wallClearance = mmToWorld(minimumWallClearance);

  if (
    floorLevelWallSolids.some((solid) =>
      pointIntersectsTransformFootprint(
        pointX,
        pointZ,
        solid,
        wallClearance,
      ),
    )
  ) {
    return 'WALL_SOLID';
  }
  if (
    thresholds.some((threshold) =>
      pointIntersectsTransformFootprint(pointX, pointZ, threshold),
    )
  ) {
    return 'DOORWAY_THRESHOLD';
  }

  return null;
}

export function validatePlayerSpawnAgainstSceneGeometry(
  floorPlan: FloorPlan,
  spawn: PlayerSpawn,
  minimumWallClearance: number,
): ValidatedPlayerSpawn {
  const validated = validatePlayerSpawn(
    floorPlan,
    spawn,
    minimumWallClearance,
  );
  const room = floorPlan.rooms.find((candidate) => candidate.id === spawn.roomId)!;
  const floorCollider = createRoomFloorColliderMesh(room);
  if (floorCollider.indices.length < 3 || floorCollider.vertices.length < 9) {
    throw new RangeError(
      `Player spawn references room "${room.id}" without a valid floor collider.`,
    );
  }

  const conflict = findPlayerSpawnGeometryConflict(
    floorPlan,
    spawn,
    minimumWallClearance,
  );
  if (conflict === 'WALL_SOLID') {
    throw new RangeError('Player spawn overlaps a deterministic wall solid.');
  }
  if (conflict === 'DOORWAY_THRESHOLD') {
    throw new RangeError('Player spawn overlaps a doorway threshold.');
  }

  return validated;
}

/**
 * Validate a complete catalog at the deterministic geometry boundary. Room
 * containment/clearance is delegated to the existing validator; this layer
 * additionally excludes wall-solid and doorway-threshold footprints and
 * confirms that the referenced room produces a non-empty floor collider.
 */
export function validatePlayerSpawnCatalog(
  floorPlan: FloorPlan,
  entries: readonly PlayerSpawnCatalogEntry[],
  minimumWallClearance: number,
): readonly ValidatedPlayerSpawnCatalogEntry[] {
  if (entries.length === 0) {
    throw new RangeError('Player spawn catalog must contain at least one entry.');
  }

  const ids = new Set<string>();
  return entries.map((entry) => {
    if (ids.has(entry.id)) {
      throw new RangeError(`Player spawn ID "${entry.id}" must be unique.`);
    }
    ids.add(entry.id);

    if (entry.label.trim().length === 0) {
      throw new RangeError(`Player spawn "${entry.id}" label must not be empty.`);
    }

    const validated = validatePlayerSpawnAgainstSceneGeometry(
      floorPlan,
      entry,
      minimumWallClearance,
    );

    return {
      entry,
      worldFloorPosition: validated.worldFloorPosition,
    };
  });
}

/** Resolve by ID, with the first catalog entry as the stable safe default. */
export function resolvePlayerSpawn(
  entries: readonly PlayerSpawnCatalogEntry[],
  requestedId?: string,
): PlayerSpawnCatalogEntry {
  const fallback = entries[0];
  if (!fallback) {
    throw new RangeError('Cannot resolve an empty player spawn catalog.');
  }
  return entries.find((entry) => entry.id === requestedId) ?? fallback;
}
