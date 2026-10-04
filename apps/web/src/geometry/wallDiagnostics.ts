import type { FloorPlan, Point2D, Wall } from '../domain/floorPlan';
import { segmentFloorPlanWalls } from './wallSegmentation';

export const GOLDEN_NEAR_WALL_TOLERANCE_MM = 200;
export const GOLDEN_JUNCTION_TOLERANCE_MM = 100;
export const GOLDEN_SUSPICIOUS_SHORT_WALL_MM = 300;
export const GOLDEN_SUBSTANTIAL_WALL_OVERLAP_MM = 500;
export const GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM = 40;
export const GOLDEN_TINY_SOLID_LENGTH_MM = 100;

const ANGLE_TOLERANCE_RADIANS = (1 * Math.PI) / 180;
const POSITION_EPSILON_MM = 1e-6;

export type WallPairClassification =
  | 'VALID_SEPARATE_WALLS'
  | 'DUPLICATE'
  | 'NEAR_DUPLICATE'
  | 'POSSIBLE_WALL_FACE_DOUBLE_ENCODING'
  | 'AMBIGUOUS';

export interface WallPairDiagnostic {
  readonly classification: WallPairClassification;
  readonly orientationDifferenceRadians: number;
  readonly overlapLength: number;
  readonly perpendicularSeparation: number;
  readonly wallIds: readonly [string, string];
  readonly wallThicknesses: readonly [number, number];
}

export interface ShortWallDiagnostic {
  readonly length: number;
  readonly wallId: string;
}

export interface WallJunctionDiagnostic {
  readonly classification: 'LAYERED_JUNCTION_CLUSTER' | 'AMBIGUOUS';
  readonly centre: Point2D;
  readonly endpointCount: number;
  readonly wallIds: readonly string[];
}

export interface WallDiagnosticReport {
  readonly junctions: readonly WallJunctionDiagnostic[];
  readonly pairs: readonly WallPairDiagnostic[];
  readonly shortWalls: readonly ShortWallDiagnostic[];
}

export type StructuralWallClassification =
  | 'VALID_ARCHITECTURAL_STRUCTURE'
  | 'DUPLICATE'
  | 'NEAR_DUPLICATE'
  | 'WALL_FACE_DOUBLE_ENCODING'
  | 'JUNCTION_FRAGMENT'
  | 'AMBIGUOUS';

export interface StructuralWallClusterDiagnostic {
  readonly classification: StructuralWallClassification;
  readonly endpointDistances: readonly number[];
  readonly longitudinalGap: number;
  readonly longitudinalOverlap: number;
  readonly orientationDifferenceRadians: number;
  readonly orientationsRadians: readonly [number, number];
  readonly perpendicularSeparation: number;
  readonly resultingWallSolidCount: number;
  readonly segmentLengths: readonly [number, number];
  readonly sourceConfidence: readonly [string, string];
  readonly wallIds: readonly [string, string];
  readonly wallThicknesses: readonly [number, number];
}

export interface WallEndpointGapDiagnostic {
  readonly classification: 'JUNCTION_FRAGMENT';
  readonly endpoint: Point2D;
  readonly gap: number;
  readonly sourceWallId: string;
  readonly targetWallId: string;
}

export interface TinyWallSolidDiagnostic {
  readonly length: number;
  readonly solidId: string;
  readonly wallId: string;
}

export interface StructuralWallAuditReport {
  readonly clusters: readonly StructuralWallClusterDiagnostic[];
  readonly endpointGaps: readonly WallEndpointGapDiagnostic[];
  readonly tinySolids: readonly TinyWallSolidDiagnostic[];
}

export interface StructuralWallAuditOptions {
  readonly sourceConfidenceByWallId?: Readonly<Record<string, string>>;
  readonly validArchitecturalPairKeys?: ReadonlySet<string>;
}

interface WallVector {
  readonly directionX: number;
  readonly directionY: number;
  readonly endProjection: number;
  readonly length: number;
  readonly orientation: number;
  readonly startProjection: number;
}

function getWallVector(wall: Wall): WallVector {
  const deltaX = wall.end[0] - wall.start[0];
  const deltaY = wall.end[1] - wall.start[1];
  const length = Math.hypot(deltaX, deltaY);

  if (!Number.isFinite(length) || length <= 0) {
    throw new RangeError(`Wall "${wall.id}" must have finite non-zero length.`);
  }

  let directionX = deltaX / length;
  let directionY = deltaY / length;
  if (
    directionX < -POSITION_EPSILON_MM ||
    (Math.abs(directionX) <= POSITION_EPSILON_MM && directionY < 0)
  ) {
    directionX *= -1;
    directionY *= -1;
  }

  const orientation = Math.atan2(directionY, directionX);
  const project = ([x, y]: Point2D): number => x * directionX + y * directionY;
  const firstProjection = project(wall.start);
  const secondProjection = project(wall.end);

  return {
    directionX,
    directionY,
    endProjection: Math.max(firstProjection, secondProjection),
    length,
    orientation,
    startProjection: Math.min(firstProjection, secondProjection),
  };
}

function getOrientationDifference(first: number, second: number): number {
  const rawDifference = Math.abs(first - second) % Math.PI;
  return Math.min(rawDifference, Math.PI - rawDifference);
}

function pointsEqual(first: Point2D, second: Point2D): boolean {
  return (
    Math.abs(first[0] - second[0]) <= POSITION_EPSILON_MM &&
    Math.abs(first[1] - second[1]) <= POSITION_EPSILON_MM
  );
}

function wallEndpointsMatch(first: Wall, second: Wall): boolean {
  return (
    (pointsEqual(first.start, second.start) && pointsEqual(first.end, second.end)) ||
    (pointsEqual(first.start, second.end) && pointsEqual(first.end, second.start))
  );
}

function classifyParallelPair(
  first: Wall,
  second: Wall,
  firstVector: WallVector,
  secondVector: WallVector,
): WallPairDiagnostic | null {
  const orientationDifferenceRadians = getOrientationDifference(
    firstVector.orientation,
    secondVector.orientation,
  );
  if (orientationDifferenceRadians > ANGLE_TOLERANCE_RADIANS) {
    return null;
  }

  const perpendicularSeparation = Math.abs(
    (second.start[0] - first.start[0]) * -firstVector.directionY +
      (second.start[1] - first.start[1]) * firstVector.directionX,
  );
  const secondStartProjection =
    second.start[0] * firstVector.directionX +
    second.start[1] * firstVector.directionY;
  const secondEndProjection =
    second.end[0] * firstVector.directionX +
    second.end[1] * firstVector.directionY;
  const secondMinimumProjection = Math.min(
    secondStartProjection,
    secondEndProjection,
  );
  const secondMaximumProjection = Math.max(
    secondStartProjection,
    secondEndProjection,
  );
  const overlapLength = Math.max(
    0,
    Math.min(firstVector.endProjection, secondMaximumProjection) -
      Math.max(firstVector.startProjection, secondMinimumProjection),
  );
  if (overlapLength <= POSITION_EPSILON_MM) {
    return null;
  }

  let classification: WallPairClassification;
  if (
    perpendicularSeparation <= POSITION_EPSILON_MM &&
    wallEndpointsMatch(first, second)
  ) {
    classification = 'DUPLICATE';
  } else if (perpendicularSeparation <= POSITION_EPSILON_MM) {
    classification = 'NEAR_DUPLICATE';
  } else if (
    overlapLength >= GOLDEN_SUBSTANTIAL_WALL_OVERLAP_MM &&
    perpendicularSeparation < (first.thickness + second.thickness) / 2
  ) {
    classification = 'POSSIBLE_WALL_FACE_DOUBLE_ENCODING';
  } else if (
    overlapLength >= GOLDEN_SUBSTANTIAL_WALL_OVERLAP_MM &&
    perpendicularSeparation <= GOLDEN_NEAR_WALL_TOLERANCE_MM
  ) {
    classification = 'AMBIGUOUS';
  } else {
    classification = 'VALID_SEPARATE_WALLS';
  }

  return {
    classification,
    orientationDifferenceRadians,
    overlapLength,
    perpendicularSeparation,
    wallIds: [first.id, second.id],
    wallThicknesses: [first.thickness, second.thickness],
  };
}

function endpointDistance(first: Point2D, second: Point2D): number {
  return Math.hypot(first[0] - second[0], first[1] - second[1]);
}

export function createWallPairKey(firstId: string, secondId: string): string {
  return [firstId, secondId].sort().join('|');
}

function getEndpointDistances(first: Wall, second: Wall): readonly number[] {
  return [
    endpointDistance(first.start, second.start),
    endpointDistance(first.start, second.end),
    endpointDistance(first.end, second.start),
    endpointDistance(first.end, second.end),
  ].sort((firstDistance, secondDistance) => firstDistance - secondDistance);
}

function getSecondProjections(
  second: Wall,
  firstVector: WallVector,
): readonly [number, number] {
  const start =
    second.start[0] * firstVector.directionX +
    second.start[1] * firstVector.directionY;
  const end =
    second.end[0] * firstVector.directionX +
    second.end[1] * firstVector.directionY;
  return [Math.min(start, end), Math.max(start, end)];
}

function endpointWallBoxGap(
  point: Point2D,
  sourceThickness: number,
  wall: Wall,
): number {
  const vector = getWallVector(wall);
  const projection =
    point[0] * vector.directionX + point[1] * vector.directionY;
  const normalDistance = Math.abs(
    (point[0] - wall.start[0]) * -vector.directionY +
      (point[1] - wall.start[1]) * vector.directionX,
  );
  const longitudinalDistance =
    projection < vector.startProjection
      ? vector.startProjection - projection
      : projection > vector.endProjection
        ? projection - vector.endProjection
        : 0;
  const outsideLongitudinalDistance = Math.max(
    0,
    longitudinalDistance - (sourceThickness + wall.thickness) / 2,
  );
  const outsideNormalDistance = Math.max(
    0,
    normalDistance - (sourceThickness + wall.thickness) / 2,
  );
  return Math.hypot(outsideLongitudinalDistance, outsideNormalDistance);
}

function createJunctionDiagnostics(
  walls: readonly Wall[],
  pairDiagnostics: readonly WallPairDiagnostic[],
): readonly WallJunctionDiagnostic[] {
  const endpoints = walls.flatMap((wall) => [
    { point: wall.start, wallId: wall.id },
    { point: wall.end, wallId: wall.id },
  ]);
  const clusters: Array<Array<(typeof endpoints)[number]>> = [];

  for (const endpoint of endpoints) {
    const cluster = clusters.find((candidate) =>
      candidate.some(
        (member) =>
          endpointDistance(member.point, endpoint.point) <=
          GOLDEN_JUNCTION_TOLERANCE_MM,
      ),
    );
    if (cluster) {
      cluster.push(endpoint);
    } else {
      clusters.push([endpoint]);
    }
  }

  const layeredWallPairs = new Set(
    pairDiagnostics
      .filter(
        (diagnostic) =>
          diagnostic.classification ===
          'POSSIBLE_WALL_FACE_DOUBLE_ENCODING',
      )
      .map((diagnostic) => diagnostic.wallIds.join('|')),
  );

  return clusters
    .filter((cluster) => new Set(cluster.map(({ wallId }) => wallId)).size >= 3)
    .map((cluster) => {
      const wallIds = [...new Set(cluster.map(({ wallId }) => wallId))].sort();
      const hasLayeredPair = wallIds.some((firstId, firstIndex) =>
        wallIds.slice(firstIndex + 1).some(
          (secondId) =>
            layeredWallPairs.has(`${firstId}|${secondId}`) ||
            layeredWallPairs.has(`${secondId}|${firstId}`),
        ),
      );
      const centre = cluster.reduce<[number, number]>(
        (sum, endpoint) => [
          sum[0] + endpoint.point[0] / cluster.length,
          sum[1] + endpoint.point[1] / cluster.length,
        ],
        [0, 0],
      );

      return {
        classification: hasLayeredPair
          ? ('LAYERED_JUNCTION_CLUSTER' as const)
          : ('AMBIGUOUS' as const),
        centre,
        endpointCount: cluster.length,
        wallIds,
      };
    })
    .sort(
      (first, second) =>
        first.centre[0] - second.centre[0] ||
        first.centre[1] - second.centre[1] ||
        first.wallIds.join('|').localeCompare(second.wallIds.join('|')),
    );
}

/**
 * Pure audit for suspicious structural-wall relationships. It reports nearby
 * parallel walls but deliberately does not merge them: PDF topology determines
 * whether a pair is a shared partition, a legitimate corridor, or ambiguous.
 */
export function createWallDiagnosticReport(
  walls: readonly Wall[],
): WallDiagnosticReport {
  const pairDiagnostics: WallPairDiagnostic[] = [];
  const vectors = new Map(walls.map((wall) => [wall.id, getWallVector(wall)]));
  const sortedWalls = [...walls].sort((first, second) =>
    first.id.localeCompare(second.id),
  );

  for (let firstIndex = 0; firstIndex < sortedWalls.length; firstIndex += 1) {
    const first = sortedWalls[firstIndex];
    for (
      let secondIndex = firstIndex + 1;
      secondIndex < sortedWalls.length;
      secondIndex += 1
    ) {
      const second = sortedWalls[secondIndex];
      const diagnostic = classifyParallelPair(
        first,
        second,
        vectors.get(first.id)!,
        vectors.get(second.id)!,
      );
      if (diagnostic) {
        pairDiagnostics.push(diagnostic);
      }
    }
  }

  const shortWalls = sortedWalls
    .map((wall) => ({ length: vectors.get(wall.id)!.length, wallId: wall.id }))
    .filter(({ length }) => length < GOLDEN_SUSPICIOUS_SHORT_WALL_MM);

  return {
    junctions: createJunctionDiagnostics(sortedWalls, pairDiagnostics),
    pairs: pairDiagnostics,
    shortWalls,
  };
}

/**
 * Audit canonical wall continuations and their segmented output. In addition to
 * overlapping pairs, this catches end-to-end fragments on slightly different
 * centerlines—the defect class that appears as layered strips in first person.
 */
export function createStructuralWallAudit(
  floorPlan: FloorPlan,
  options: StructuralWallAuditOptions = {},
): StructuralWallAuditReport {
  const sortedWalls = [...floorPlan.walls].sort((first, second) =>
    first.id.localeCompare(second.id),
  );
  const vectors = new Map(sortedWalls.map((wall) => [wall.id, getWallVector(wall)]));
  const wallLayout = segmentFloorPlanWalls(floorPlan);
  const solidCountByWallId = new Map<string, number>();
  for (const solid of wallLayout.solids) {
    solidCountByWallId.set(
      solid.wallId,
      (solidCountByWallId.get(solid.wallId) ?? 0) + 1,
    );
  }

  const clusters: StructuralWallClusterDiagnostic[] = [];
  for (let firstIndex = 0; firstIndex < sortedWalls.length; firstIndex += 1) {
    const first = sortedWalls[firstIndex];
    const firstVector = vectors.get(first.id)!;

    for (
      let secondIndex = firstIndex + 1;
      secondIndex < sortedWalls.length;
      secondIndex += 1
    ) {
      const second = sortedWalls[secondIndex];
      const secondVector = vectors.get(second.id)!;
      const orientationDifferenceRadians = getOrientationDifference(
        firstVector.orientation,
        secondVector.orientation,
      );
      if (orientationDifferenceRadians > ANGLE_TOLERANCE_RADIANS) {
        continue;
      }

      const perpendicularSeparation = Math.abs(
        (second.start[0] - first.start[0]) * -firstVector.directionY +
          (second.start[1] - first.start[1]) * firstVector.directionX,
      );
      const [secondStartProjection, secondEndProjection] = getSecondProjections(
        second,
        firstVector,
      );
      const longitudinalOverlap = Math.max(
        0,
        Math.min(firstVector.endProjection, secondEndProjection) -
          Math.max(firstVector.startProjection, secondStartProjection),
      );
      const longitudinalGap =
        longitudinalOverlap > POSITION_EPSILON_MM
          ? 0
          : Math.max(
              0,
              Math.max(firstVector.startProjection, secondStartProjection) -
                Math.min(firstVector.endProjection, secondEndProjection),
            );
      const pairKey = createWallPairKey(first.id, second.id);
      const isDocumentedValid =
        options.validArchitecturalPairKeys?.has(pairKey) ?? false;
      let classification: StructuralWallClassification | null = null;

      if (
        perpendicularSeparation <= POSITION_EPSILON_MM &&
        wallEndpointsMatch(first, second)
      ) {
        classification = 'DUPLICATE';
      } else if (
        perpendicularSeparation <= POSITION_EPSILON_MM &&
        longitudinalOverlap > POSITION_EPSILON_MM
      ) {
        classification = 'NEAR_DUPLICATE';
      } else if (
        longitudinalOverlap >= GOLDEN_SUBSTANTIAL_WALL_OVERLAP_MM &&
        perpendicularSeparation < (first.thickness + second.thickness) / 2
      ) {
        classification = 'WALL_FACE_DOUBLE_ENCODING';
      } else if (
        longitudinalGap <= POSITION_EPSILON_MM &&
        perpendicularSeparation <= POSITION_EPSILON_MM
      ) {
        classification = 'VALID_ARCHITECTURAL_STRUCTURE';
      } else if (
        longitudinalGap <= GOLDEN_JUNCTION_TOLERANCE_MM &&
        perpendicularSeparation <= GOLDEN_JUNCTION_TOLERANCE_MM
      ) {
        classification = isDocumentedValid
          ? 'VALID_ARCHITECTURAL_STRUCTURE'
          : perpendicularSeparation <= GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM
            ? 'JUNCTION_FRAGMENT'
            : 'AMBIGUOUS';
      } else if (isDocumentedValid) {
        classification = 'VALID_ARCHITECTURAL_STRUCTURE';
      }

      if (!classification) {
        continue;
      }

      clusters.push({
        classification,
        endpointDistances: getEndpointDistances(first, second),
        longitudinalGap,
        longitudinalOverlap,
        orientationDifferenceRadians,
        orientationsRadians: [firstVector.orientation, secondVector.orientation],
        perpendicularSeparation,
        resultingWallSolidCount:
          (solidCountByWallId.get(first.id) ?? 0) +
          (solidCountByWallId.get(second.id) ?? 0),
        segmentLengths: [firstVector.length, secondVector.length],
        sourceConfidence: [
          options.sourceConfidenceByWallId?.[first.id] ?? 'UNKNOWN',
          options.sourceConfidenceByWallId?.[second.id] ?? 'UNKNOWN',
        ],
        wallIds: [first.id, second.id],
        wallThicknesses: [first.thickness, second.thickness],
      });
    }
  }

  const endpointGaps: WallEndpointGapDiagnostic[] = [];
  for (const source of sortedWalls) {
    for (const endpoint of [source.start, source.end] as const) {
      for (const target of sortedWalls) {
        if (source.id === target.id) {
          continue;
        }
        const sourceVector = vectors.get(source.id)!;
        const targetVector = vectors.get(target.id)!;
        if (
          Math.abs(
            getOrientationDifference(
              sourceVector.orientation,
              targetVector.orientation,
            ) -
              Math.PI / 2,
          ) > ANGLE_TOLERANCE_RADIANS
        ) {
          continue;
        }

        const gap = endpointWallBoxGap(endpoint, source.thickness, target);
        if (
          gap > POSITION_EPSILON_MM &&
          gap <= GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM
        ) {
          endpointGaps.push({
            classification: 'JUNCTION_FRAGMENT',
            endpoint,
            gap,
            sourceWallId: source.id,
            targetWallId: target.id,
          });
        }
      }
    }
  }

  const tinySolids = wallLayout.solids
    .filter(solid => solid.kind !== 'junction') // explicit tolerance caps, not accidental canonical slivers
    .map((solid) => ({
      length: solid.dimensions[0] * 1000,
      solidId: solid.id,
      wallId: solid.wallId,
    }))
    .filter(({ length }) => length < GOLDEN_TINY_SOLID_LENGTH_MM)
    .sort(
      (first, second) =>
        first.length - second.length || first.solidId.localeCompare(second.solidId),
    );

  return {
    clusters: clusters.sort((first, second) =>
      first.wallIds.join('|').localeCompare(second.wallIds.join('|')),
    ),
    endpointGaps: endpointGaps.sort(
      (first, second) =>
        first.sourceWallId.localeCompare(second.sourceWallId) ||
        first.targetWallId.localeCompare(second.targetWallId) ||
        first.endpoint[0] - second.endpoint[0] ||
        first.endpoint[1] - second.endpoint[1],
    ),
    tinySolids,
  };
}
