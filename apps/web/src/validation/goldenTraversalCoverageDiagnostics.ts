import type { FloorPlan, Room } from '../domain/floorPlan';
import type { EnvironmentGroundDescriptor } from '../geometry/environmentGround';
import { getRoomBounds, type PlanBounds } from '../geometry/planBounds';
import type { TraversalSupportSurface } from '../geometry/traversalSupport';
import {
  goldenOpeningInventory,
  type GoldenOpeningInventoryEntry,
  type GoldenWallOrientation,
} from '../fixtures/goldenTopology';

export type GoldenTraversalCoverageClassification =
  | 'CONTINUOUS'
  | 'EXTERIOR_TRANSITION'
  | 'FLOOR_COVERAGE_DEFECT'
  | 'INTENTIONAL_VOID'
  | 'UNSUPPORTED';

export type GoldenConnectivityKind =
  | 'EXTERNAL_ENVIRONMENT_CONNECTIVITY'
  | 'INTERNAL_APARTMENT_CONNECTIVITY';

export interface GoldenTraversalCoverageDiagnostic {
  readonly classification: GoldenTraversalCoverageClassification;
  readonly colliderSurfaceIds: readonly string[];
  readonly connectionKind: GoldenConnectivityKind;
  readonly corridorBounds: PlanBounds;
  readonly destinationSpaceId: string;
  readonly id: string;
  readonly openingId: string;
  readonly sourceSpaceId: string;
  readonly uncoveredExtentMm: number;
  readonly visualCoverageContinuous: boolean;
  readonly visualSurfaceIds: readonly string[];
}

interface Interval {
  readonly end: number;
  readonly start: number;
}

function bounds(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): PlanBounds {
  return { minX, maxX, minY, maxY, width: maxX - minX, depth: maxY - minY };
}

function mergeIntervals(intervals: readonly Interval[]): readonly Interval[] {
  const merged: Interval[] = [];
  for (const interval of [...intervals].sort(
    (first, second) => first.start - second.start || first.end - second.end,
  )) {
    const previous = merged.at(-1);
    if (previous && interval.start <= previous.end) {
      merged[merged.length - 1] = {
        start: previous.start,
        end: Math.max(previous.end, interval.end),
      };
    } else {
      merged.push(interval);
    }
  }
  return merged;
}

function uncoveredLength(target: Interval, coverage: readonly Interval[]): number {
  let covered = 0;
  for (const interval of mergeIntervals(
    coverage
      .map((candidate) => ({
        start: Math.max(target.start, candidate.start),
        end: Math.min(target.end, candidate.end),
      }))
      .filter((candidate) => candidate.end > candidate.start),
  )) {
    covered += interval.end - interval.start;
  }
  return Math.max(0, target.end - target.start - covered);
}

function getInternalGap(
  first: Room,
  second: Room,
  orientation: GoldenWallOrientation,
): { readonly corridor: PlanBounds; readonly normal: Interval } {
  const firstBounds = getRoomBounds(first);
  const secondBounds = getRoomBounds(second);
  if (orientation === 'vertical') {
    const left = firstBounds.minX <= secondBounds.minX ? firstBounds : secondBounds;
    const right = left === firstBounds ? secondBounds : firstBounds;
    const start = Math.min(left.maxX, right.minX);
    const end = Math.max(left.maxX, right.minX);
    return {
      corridor: bounds(
        start,
        end,
        Math.max(firstBounds.minY, secondBounds.minY),
        Math.min(firstBounds.maxY, secondBounds.maxY),
      ),
      normal: { start, end },
    };
  }

  const top = firstBounds.minY <= secondBounds.minY ? firstBounds : secondBounds;
  const bottom = top === firstBounds ? secondBounds : firstBounds;
  const start = Math.min(top.maxY, bottom.minY);
  const end = Math.max(top.maxY, bottom.minY);
  return {
    corridor: bounds(
      Math.max(firstBounds.minX, secondBounds.minX),
      Math.min(firstBounds.maxX, secondBounds.maxX),
      start,
      end,
    ),
    normal: { start, end },
  };
}

function getExternalGap(
  room: Room,
  opening: GoldenOpeningInventoryEntry,
  environment: EnvironmentGroundDescriptor,
): { readonly corridor: PlanBounds; readonly normal: Interval } {
  const roomBounds = getRoomBounds(room);
  const geometry = opening.geometry!;
  if (geometry.orientation === 'vertical') {
    const environmentEdge = geometry.wallCoordinate >= (roomBounds.minX + roomBounds.maxX) / 2
      ? environment.architecturalInventoryBounds.maxX
      : environment.architecturalInventoryBounds.minX;
    const roomEdge = geometry.wallCoordinate >= (roomBounds.minX + roomBounds.maxX) / 2
      ? roomBounds.maxX
      : roomBounds.minX;
    return {
      corridor: bounds(
        Math.min(roomEdge, environmentEdge),
        Math.max(roomEdge, environmentEdge),
        geometry.openingStart,
        geometry.openingStart + geometry.width,
      ),
      normal: {
        start: Math.min(roomEdge, environmentEdge),
        end: Math.max(roomEdge, environmentEdge),
      },
    };
  }

  const environmentEdge = geometry.wallCoordinate >= (roomBounds.minY + roomBounds.maxY) / 2
    ? environment.architecturalInventoryBounds.maxY
    : environment.architecturalInventoryBounds.minY;
  const roomEdge = geometry.wallCoordinate >= (roomBounds.minY + roomBounds.maxY) / 2
    ? roomBounds.maxY
    : roomBounds.minY;
  return {
    corridor: bounds(
      geometry.openingStart,
      geometry.openingStart + geometry.width,
      Math.min(roomEdge, environmentEdge),
      Math.max(roomEdge, environmentEdge),
    ),
    normal: {
      start: Math.min(roomEdge, environmentEdge),
      end: Math.max(roomEdge, environmentEdge),
    },
  };
}

function surfaceIntervalAcrossCorridor(
  surface: Room,
  orientation: GoldenWallOrientation,
  openingStart: number,
  openingEnd: number,
): Interval | null {
  const surfaceBounds = getRoomBounds(surface);
  const coversOpening = orientation === 'vertical'
    ? surfaceBounds.minY <= openingStart && surfaceBounds.maxY >= openingEnd
    : surfaceBounds.minX <= openingStart && surfaceBounds.maxX >= openingEnd;
  if (!coversOpening) {
    return null;
  }
  return orientation === 'vertical'
    ? { start: surfaceBounds.minX, end: surfaceBounds.maxX }
    : { start: surfaceBounds.minY, end: surfaceBounds.maxY };
}

/** Audits every implemented Golden internal and explicit external connection. */
export function createGoldenTraversalCoverageAudit(
  floorPlan: FloorPlan,
  supports: readonly TraversalSupportSurface[],
  environment: EnvironmentGroundDescriptor | null,
): readonly GoldenTraversalCoverageDiagnostic[] {
  const results: GoldenTraversalCoverageDiagnostic[] = [];

  for (const opening of goldenOpeningInventory.filter(
    (candidate) => candidate.status === 'IMPLEMENTED',
  )) {
    const sourceRoom = floorPlan.rooms.find((room) => room.id === opening.sourceSpaceId);
    const destinationRoom = floorPlan.rooms.find(
      (room) => room.id === opening.destinationSpaceId,
    );
    const internal = sourceRoom !== undefined && destinationRoom !== undefined;
    const externalRoom = sourceRoom ?? destinationRoom;

    if (opening.representation === 'OPEN_BOUNDARY' && internal) {
      const first = getRoomBounds(sourceRoom);
      const second = getRoomBounds(destinationRoom);
      const horizontalTouch = first.maxY === second.minY || second.maxY === first.minY;
      const corridor = horizontalTouch
        ? bounds(
            Math.max(first.minX, second.minX),
            Math.min(first.maxX, second.maxX),
            Math.max(first.minY, second.minY),
            Math.max(first.minY, second.minY),
          )
        : bounds(
            Math.max(first.minX, second.minX),
            Math.max(first.minX, second.minX),
            Math.max(first.minY, second.minY),
            Math.min(first.maxY, second.maxY),
          );
      results.push({
        classification: 'CONTINUOUS',
        colliderSurfaceIds: [sourceRoom.id, destinationRoom.id].sort(),
        connectionKind: 'INTERNAL_APARTMENT_CONNECTIVITY',
        corridorBounds: corridor,
        destinationSpaceId: opening.destinationSpaceId,
        id: `traversal_coverage_${opening.id}`,
        openingId: opening.id,
        sourceSpaceId: opening.sourceSpaceId,
        uncoveredExtentMm: 0,
        visualCoverageContinuous: true,
        visualSurfaceIds: [sourceRoom.id, destinationRoom.id].sort(),
      });
      continue;
    }

    if (!opening.geometry || !externalRoom || (!internal && !environment)) {
      results.push({
        classification: 'UNSUPPORTED',
        colliderSurfaceIds: [],
        connectionKind: internal
          ? 'INTERNAL_APARTMENT_CONNECTIVITY'
          : 'EXTERNAL_ENVIRONMENT_CONNECTIVITY',
        corridorBounds: bounds(0, 0, 0, 0),
        destinationSpaceId: opening.destinationSpaceId,
        id: `traversal_coverage_${opening.id}`,
        openingId: opening.id,
        sourceSpaceId: opening.sourceSpaceId,
        uncoveredExtentMm: Number.POSITIVE_INFINITY,
        visualCoverageContinuous: false,
        visualSurfaceIds: [],
      });
      continue;
    }

    const geometry = opening.geometry;
    const gap = internal
      ? getInternalGap(sourceRoom, destinationRoom, geometry.orientation)
      : getExternalGap(externalRoom, opening, environment!);
    const openingStart = geometry.openingStart;
    const openingEnd = openingStart + geometry.width;
    const surfaceIds: string[] = [externalRoom.id];
    if (internal) {
      surfaceIds.push(sourceRoom.id, destinationRoom.id);
    } else {
      surfaceIds.push(environment!.id);
    }
    const coverage: Interval[] = [];

    const door = floorPlan.doors.find((candidate) => candidate.id === opening.id);
    const wall = door
      ? floorPlan.walls.find((candidate) => candidate.id === door.wallId)
      : undefined;
    const thresholdReplaced = supports.some(
      (support) => support.replacesDoorThresholdId === opening.id,
    );
    if (wall && !thresholdReplaced) {
      coverage.push({
        start: geometry.wallCoordinate - wall.thickness / 2,
        end: geometry.wallCoordinate + wall.thickness / 2,
      });
      surfaceIds.push(`${opening.id}:threshold`);
    }

    for (const support of supports) {
      const interval = surfaceIntervalAcrossCorridor(
        support,
        geometry.orientation,
        openingStart,
        openingEnd,
      );
      if (interval) {
        coverage.push(interval);
        surfaceIds.push(support.id);
      }
    }

    if (!internal) {
      const environmentSurface: Room = {
        floorElevation: environment!.elevationMm,
        id: environment!.id,
        name: environment!.id,
        polygon: [
          [environment!.bounds.minX, environment!.bounds.minY],
          [environment!.bounds.maxX, environment!.bounds.minY],
          [environment!.bounds.maxX, environment!.bounds.maxY],
          [environment!.bounds.minX, environment!.bounds.maxY],
        ],
      };
      const interval = surfaceIntervalAcrossCorridor(
        environmentSurface,
        geometry.orientation,
        openingStart,
        openingEnd,
      );
      if (interval) {
        coverage.push(interval);
        surfaceIds.push(environment!.id);
      }
    }

    const uncoveredExtentMm = uncoveredLength(gap.normal, coverage);
    const continuous = uncoveredExtentMm === 0;
    const uniqueSurfaceIds = [...new Set(surfaceIds)].sort();
    results.push({
      classification: continuous
        ? internal
          ? 'CONTINUOUS'
          : 'EXTERIOR_TRANSITION'
        : 'FLOOR_COVERAGE_DEFECT',
      colliderSurfaceIds: uniqueSurfaceIds,
      connectionKind: internal
        ? 'INTERNAL_APARTMENT_CONNECTIVITY'
        : 'EXTERNAL_ENVIRONMENT_CONNECTIVITY',
      corridorBounds: gap.corridor,
      destinationSpaceId: opening.destinationSpaceId,
      id: `traversal_coverage_${opening.id}`,
      openingId: opening.id,
      sourceSpaceId: opening.sourceSpaceId,
      uncoveredExtentMm,
      visualCoverageContinuous: continuous,
      visualSurfaceIds: uniqueSurfaceIds,
    });
  }

  return results.sort((first, second) => first.id.localeCompare(second.id));
}
