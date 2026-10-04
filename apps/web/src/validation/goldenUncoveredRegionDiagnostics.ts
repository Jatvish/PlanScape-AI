import type { FloorPlan, Point2D, Room, Wall } from '../domain/floorPlan';
import { getRoomInventoryBounds, type PlanBounds } from '../geometry/planBounds';
import { isPointStrictlyInsideRoom } from '../geometry/playerSpawn';
import { createDoorThresholdTransforms } from '../geometry/physicsGeometry';
import { worldToMm } from '../geometry/scale';
import type { TraversalSupportSurface } from '../geometry/traversalSupport';
import {
  segmentFloorPlanWalls,
  type WallSolid,
} from '../geometry/wallSegmentation';
import { getWallTransform, type WallTransform } from '../geometry/wallTransform';

export type GoldenUncoveredRegionClassification =
  | 'AMBIGUOUS'
  | 'DOCUMENTED_EXTERIOR_VOID'
  | 'DOCUMENTED_SHAFT'
  | 'INTENTIONAL_ARCHITECTURAL_VOID'
  | 'MISSING_CIRCULATION_FLOOR'
  | 'MISSING_INTERSTITIAL_FLOOR'
  | 'OPEN_TO_SKY_OR_UNMODELED';

export type GoldenUncoveredRegionEnclosure =
  | 'ENCLOSED'
  | 'EXTERIOR'
  | 'PARTIALLY_ENCLOSED';

export interface GoldenUncoveredRegionDiagnostic {
  readonly areaM2: number;
  readonly areaMm2: number;
  readonly bounds: PlanBounds;
  readonly classification: GoldenUncoveredRegionClassification;
  readonly enclosure: GoldenUncoveredRegionEnclosure;
  readonly id: string;
  readonly nearestRoomIds: readonly string[];
  readonly nearestWallIds: readonly string[];
  readonly sourcePlanInterpretation: string;
}

export interface GoldenUncoveredRegionAudit {
  readonly auditBounds: PlanBounds;
  readonly regions: readonly GoldenUncoveredRegionDiagnostic[];
}

interface AxisAlignedRectangle {
  readonly bounds: PlanBounds;
  readonly id: string;
}

interface GridCell {
  readonly bounds: PlanBounds;
  readonly xIndex: number;
  readonly yIndex: number;
}

interface RegionSeed {
  readonly areaMm2: number;
  readonly bounds: PlanBounds;
  readonly cells: readonly GridCell[];
  readonly enclosure: GoldenUncoveredRegionEnclosure;
}

const COORDINATE_PRECISION = 1_000_000;
const NEARBY_DISTANCE_MM = 250;

function normalizedCoordinate(value: number): number {
  return Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

function createBounds(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): PlanBounds {
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    depth: maxY - minY,
  };
}

function transformBounds(transform: WallTransform): PlanBounds {
  const localHalfX = worldToMm(transform.dimensions[0]) / 2;
  const localHalfY = worldToMm(transform.dimensions[2]) / 2;
  const cosine = Math.abs(Math.cos(transform.rotationY));
  const sine = Math.abs(Math.sin(transform.rotationY));
  const halfX = cosine * localHalfX + sine * localHalfY;
  const halfY = sine * localHalfX + cosine * localHalfY;
  const centreX = worldToMm(transform.position[0]);
  const centreY = worldToMm(transform.position[2]);

  return createBounds(
    normalizedCoordinate(centreX - halfX),
    normalizedCoordinate(centreX + halfX),
    normalizedCoordinate(centreY - halfY),
    normalizedCoordinate(centreY + halfY),
  );
}

function assertAxisAlignedPolygon(surface: Room): void {
  surface.polygon.forEach((point, index) => {
    const next = surface.polygon[(index + 1) % surface.polygon.length];
    if (point[0] !== next[0] && point[1] !== next[1]) {
      throw new RangeError(
        `Golden uncovered-region audit requires axis-aligned surface "${surface.id}".`,
      );
    }
  });
}

function isInsideBounds(point: Point2D, bounds: PlanBounds): boolean {
  return (
    point[0] > bounds.minX &&
    point[0] < bounds.maxX &&
    point[1] > bounds.minY &&
    point[1] < bounds.maxY
  );
}

function intersectsAuditBounds(
  bounds: PlanBounds,
  auditBounds: PlanBounds,
): boolean {
  return (
    bounds.maxX > auditBounds.minX &&
    bounds.minX < auditBounds.maxX &&
    bounds.maxY > auditBounds.minY &&
    bounds.minY < auditBounds.maxY
  );
}

function uniqueSorted(values: readonly number[]): readonly number[] {
  return [...new Set(values.map(normalizedCoordinate))].sort(
    (first, second) => first - second,
  );
}

function rectangleDistance(
  first: PlanBounds,
  second: PlanBounds,
): number {
  const deltaX = Math.max(
    second.minX - first.maxX,
    first.minX - second.maxX,
    0,
  );
  const deltaY = Math.max(
    second.minY - first.maxY,
    first.minY - second.maxY,
    0,
  );
  return Math.hypot(deltaX, deltaY);
}

function nearestEntityIds(
  cells: readonly GridCell[],
  entities: readonly AxisAlignedRectangle[],
): readonly string[] {
  const distances = entities
    .map((entity) => ({
      id: entity.id,
      distance: Math.min(
        ...cells.map((cell) => rectangleDistance(cell.bounds, entity.bounds)),
      ),
    }))
    .sort(
      (first, second) =>
        first.distance - second.distance || first.id.localeCompare(second.id),
    );
  const nearby = distances.filter(
    ({ distance }) => distance <= NEARBY_DISTANCE_MM,
  );
  return (nearby.length > 0 ? nearby : distances.slice(0, 3)).map(
    ({ id }) => id,
  );
}

function createRegionSeeds(
  xCoordinates: readonly number[],
  yCoordinates: readonly number[],
  floors: readonly Room[],
  occupiedRectangles: readonly AxisAlignedRectangle[],
): readonly RegionSeed[] {
  const uncoveredCells = new Map<string, GridCell>();
  for (let xIndex = 0; xIndex < xCoordinates.length - 1; xIndex += 1) {
    for (let yIndex = 0; yIndex < yCoordinates.length - 1; yIndex += 1) {
      const bounds = createBounds(
        xCoordinates[xIndex],
        xCoordinates[xIndex + 1],
        yCoordinates[yIndex],
        yCoordinates[yIndex + 1],
      );
      if (bounds.width <= 0 || bounds.depth <= 0) {
        continue;
      }
      const midpoint: Point2D = [
        (bounds.minX + bounds.maxX) / 2,
        (bounds.minY + bounds.maxY) / 2,
      ];
      const floorCovered = floors.some((floor) =>
        isPointStrictlyInsideRoom(midpoint, floor),
      );
      const structurallyOccupied = occupiedRectangles.some(({ bounds }) =>
        isInsideBounds(midpoint, bounds),
      );
      if (!floorCovered && !structurallyOccupied) {
        uncoveredCells.set(`${xIndex}:${yIndex}`, {
          bounds,
          xIndex,
          yIndex,
        });
      }
    }
  }

  const seeds: RegionSeed[] = [];
  while (uncoveredCells.size > 0) {
    const firstKey = [...uncoveredCells.keys()].sort()[0];
    const queue = [firstKey];
    const cells: GridCell[] = [];
    while (queue.length > 0) {
      const key = queue.shift()!;
      const cell = uncoveredCells.get(key);
      if (!cell) {
        continue;
      }
      uncoveredCells.delete(key);
      cells.push(cell);
      for (const neighbourKey of [
        `${cell.xIndex - 1}:${cell.yIndex}`,
        `${cell.xIndex + 1}:${cell.yIndex}`,
        `${cell.xIndex}:${cell.yIndex - 1}`,
        `${cell.xIndex}:${cell.yIndex + 1}`,
      ]) {
        if (uncoveredCells.has(neighbourKey)) {
          queue.push(neighbourKey);
        }
      }
    }

    const minX = Math.min(...cells.map(({ bounds }) => bounds.minX));
    const maxX = Math.max(...cells.map(({ bounds }) => bounds.maxX));
    const minY = Math.min(...cells.map(({ bounds }) => bounds.minY));
    const maxY = Math.max(...cells.map(({ bounds }) => bounds.maxY));
    const touchesAuditBoundary = cells.some(
      ({ xIndex, yIndex }) =>
        xIndex === 0 ||
        yIndex === 0 ||
        xIndex === xCoordinates.length - 2 ||
        yIndex === yCoordinates.length - 2,
    );
    seeds.push({
      areaMm2: cells.reduce(
        (area, { bounds }) => area + bounds.width * bounds.depth,
        0,
      ),
      bounds: createBounds(minX, maxX, minY, maxY),
      cells,
      enclosure: touchesAuditBoundary ? 'EXTERIOR' : 'ENCLOSED',
    });
  }

  return seeds.sort(
    (first, second) =>
      first.bounds.minY - second.bounds.minY ||
      first.bounds.minX - second.bounds.minX ||
      first.areaMm2 - second.areaMm2,
  );
}

function defaultClassification(seed: RegionSeed): {
  readonly classification: GoldenUncoveredRegionClassification;
  readonly sourcePlanInterpretation: string;
} {
  const matchesBounds = (
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
  ): boolean =>
    seed.bounds.minX === minX &&
    seed.bounds.maxX === maxX &&
    seed.bounds.minY === minY &&
    seed.bounds.maxY === maxY;

  if (matchesBounds(11220, 11370, 5670, 5700)) {
    return {
      classification: 'MISSING_INTERSTITIAL_FLOOR',
      sourcePlanInterpretation:
        'Unintended slab strip at the internal Powder-approach / Drawing-service-wall / Maid-room junction.',
    };
  }
  if (matchesBounds(2740, 2890, 10490, 10640)) {
    return {
      classification: 'MISSING_INTERSTITIAL_FLOOR',
      sourcePlanInterpretation:
        'Unintended slab cell beneath the source-supported Toilet 2 / Dress 2 / Master Toilet / Master Dress partition cross-junction.',
    };
  }
  if (matchesBounds(-150, 0, 5310, 5460)) {
    return {
      classification: 'DOCUMENTED_SHAFT',
      sourcePlanInterpretation:
        'Source-visible west-facade wet-stack/ventilation recess between Toilet 1 and the west balcony; intentionally left open.',
    };
  }
  if (matchesBounds(-150, 0, 8810, 8960)) {
    return {
      classification: 'DOCUMENTED_SHAFT',
      sourcePlanInterpretation:
        'Source-visible west-facade wet-stack/ventilation recess between the west balcony and Toilet 2; intentionally left open.',
    };
  }

  return seed.enclosure === 'EXTERIOR'
    ? {
        classification: 'DOCUMENTED_EXTERIOR_VOID',
        sourcePlanInterpretation:
          'Source plan shows exterior, common-building, or facade-recess space outside the irregular apartment; no architectural floor is inferred.',
      }
    : {
        classification: 'AMBIGUOUS',
        sourcePlanInterpretation:
          'Enclosed uncovered geometry requiring comparison with the authoritative plan.',
      };
}

/**
 * Enumerates exact connected uncovered cells over the axis-aligned Golden
 * reconstruction. Floors, support polygons, doorway thresholds, and floor-level
 * wall solids share one breakpoint grid, so the result is deterministic and
 * independent from React rendering.
 */
export function createGoldenUncoveredRegionAudit(
  floorPlan: FloorPlan,
  supports: readonly TraversalSupportSurface[],
): GoldenUncoveredRegionAudit {
  const auditBounds = getRoomInventoryBounds(floorPlan);
  const floors: readonly Room[] = [...floorPlan.rooms, ...supports];
  floors.forEach(assertAxisAlignedPolygon);

  const layout = segmentFloorPlanWalls(floorPlan);
  const floorLevelWallSolids = layout.solids.filter(
    // This audit measures canonical source/slab omissions. A derived vertical
    // junction seal is not new floor evidence and must not hide a missing slab.
    (solid): solid is WallSolid => solid.kind !== 'header' && solid.kind !== 'junction',
  );
  const thresholds = createDoorThresholdTransforms(layout.doorways).filter(
    (threshold) =>
      !supports.some(
        (support) => support.replacesDoorThresholdId === threshold.doorId,
      ),
  );
  const wallRectangles = floorLevelWallSolids.map((solid) => ({
    id: solid.id,
    bounds: transformBounds(solid),
  }));
  const thresholdRectangles = thresholds.map((threshold) => ({
    id: threshold.id,
    bounds: transformBounds(threshold),
  }));
  const occupiedRectangles = [...wallRectangles, ...thresholdRectangles].filter(
    ({ bounds }) => intersectsAuditBounds(bounds, auditBounds),
  );
  const roomRectangles = floorPlan.rooms.map((room) => ({
    id: room.id,
    bounds: createBounds(
      Math.min(...room.polygon.map(([x]) => x)),
      Math.max(...room.polygon.map(([x]) => x)),
      Math.min(...room.polygon.map(([, y]) => y)),
      Math.max(...room.polygon.map(([, y]) => y)),
    ),
  }));
  const canonicalWallRectangles = floorPlan.walls.map((wall: Wall) => ({
    id: wall.id,
    bounds: transformBounds(getWallTransform(wall)),
  }));
  const xCoordinates = uniqueSorted([
    auditBounds.minX,
    auditBounds.maxX,
    ...floors.flatMap((floor) => floor.polygon.map(([x]) => x)),
    ...occupiedRectangles.flatMap(({ bounds }) => [bounds.minX, bounds.maxX]),
  ]).filter((coordinate) =>
    coordinate >= auditBounds.minX && coordinate <= auditBounds.maxX,
  );
  const yCoordinates = uniqueSorted([
    auditBounds.minY,
    auditBounds.maxY,
    ...floors.flatMap((floor) => floor.polygon.map(([, y]) => y)),
    ...occupiedRectangles.flatMap(({ bounds }) => [bounds.minY, bounds.maxY]),
  ]).filter((coordinate) =>
    coordinate >= auditBounds.minY && coordinate <= auditBounds.maxY,
  );

  const regions = createRegionSeeds(
    xCoordinates,
    yCoordinates,
    floors,
    occupiedRectangles,
  ).map((seed, index) => {
    const interpretation = defaultClassification(seed);
    return {
      areaM2: seed.areaMm2 / 1_000_000,
      areaMm2: seed.areaMm2,
      bounds: seed.bounds,
      classification: interpretation.classification,
      enclosure: seed.enclosure,
      id: `golden_uncovered_region_${String(index + 1).padStart(2, '0')}`,
      nearestRoomIds: nearestEntityIds(seed.cells, roomRectangles),
      nearestWallIds: nearestEntityIds(seed.cells, canonicalWallRectangles),
      sourcePlanInterpretation: interpretation.sourcePlanInterpretation,
    } satisfies GoldenUncoveredRegionDiagnostic;
  });

  return { auditBounds, regions };
}
