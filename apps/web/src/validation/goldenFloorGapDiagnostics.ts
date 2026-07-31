import type { FloorPlan, Point2D } from '../domain/floorPlan';
import {
  GOLDEN_FLOOR_SEAM_TOLERANCE_MM,
  goldenTraversalSupports,
} from '../fixtures/goldenTraversalSupports';
import { goldenOpeningInventory } from '../fixtures/goldenTopology';
import { getRoomBounds, type PlanBounds } from '../geometry/planBounds';
import type { TraversalSupportSurface } from '../geometry/traversalSupport';

export type GoldenFloorGapClassification =
  | 'EXTERIOR'
  | 'INTENTIONAL_SEPARATION'
  | 'SHAFT'
  | 'SUSPECTED_FLOOR_SEAM'
  | 'VALID_VOID';

export interface GoldenFloorBoundaryDiagnostic {
  readonly end: Point2D;
  readonly spaceId: string;
  readonly start: Point2D;
}

export interface GoldenFloorGapDiagnostic {
  readonly approximateGapBounds: PlanBounds;
  readonly classification: GoldenFloorGapClassification;
  readonly id: string;
  readonly involvedSpaceIds: readonly [string, string];
  readonly nearestBoundaries: readonly [
    GoldenFloorBoundaryDiagnostic,
    GoldenFloorBoundaryDiagnostic,
  ];
  readonly separationMm: number;
  readonly uncoveredAfterThresholdMm: number;
  readonly withinSeamTolerance: boolean;
}

function boundsForRectangle(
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

function supportsCoverBounds(
  supports: readonly TraversalSupportSurface[],
  bounds: PlanBounds,
): boolean {
  const intervals = supports
    .map(getRoomBounds)
    .filter(
      (supportBounds) =>
        supportBounds.minY <= bounds.minY &&
        supportBounds.maxY >= bounds.maxY &&
        supportBounds.maxX > bounds.minX &&
        supportBounds.minX < bounds.maxX,
    )
    .map((supportBounds) => ({
      start: Math.max(bounds.minX, supportBounds.minX),
      end: Math.min(bounds.maxX, supportBounds.maxX),
    }))
    .sort((first, second) => first.start - second.start || first.end - second.end);

  let coveredUntil = bounds.minX;
  for (const interval of intervals) {
    if (interval.start > coveredUntil) {
      return false;
    }
    coveredUntil = Math.max(coveredUntil, interval.end);
  }
  return coveredUntil >= bounds.maxX;
}

/**
 * Audit positive room-to-room separations at implemented internal openings.
 * A canonical threshold normally covers the wall band. Any remaining strip is
 * suspicious; <= 50 mm is explicitly treated as reconstruction-scale seam
 * noise. An audited support polygon can close the exact gap deterministically.
 */
export function createGoldenFloorGapDiagnostics(
  floorPlan: FloorPlan,
  supports: readonly TraversalSupportSurface[] = goldenTraversalSupports,
): readonly GoldenFloorGapDiagnostic[] {
  const results: GoldenFloorGapDiagnostic[] = [];

  for (const opening of goldenOpeningInventory) {
    if (
      opening.status !== 'IMPLEMENTED' ||
      opening.representation !== 'SCHEMA_DOOR' ||
      !opening.geometry
    ) {
      continue;
    }

    const firstRoom = floorPlan.rooms.find(
      (room) => room.id === opening.sourceSpaceId,
    );
    const secondRoom = floorPlan.rooms.find(
      (room) => room.id === opening.destinationSpaceId,
    );
    const door = floorPlan.doors.find((candidate) => candidate.id === opening.id);
    const wall = door
      ? floorPlan.walls.find((candidate) => candidate.id === door.wallId)
      : undefined;
    if (!firstRoom || !secondRoom || !wall) {
      continue;
    }

    const first = getRoomBounds(firstRoom);
    const second = getRoomBounds(secondRoom);
    const openingStart = opening.geometry.openingStart;
    const openingEnd = openingStart + opening.geometry.width;

    let separationMm: number;
    let gapBounds: PlanBounds;
    let nearestBoundaries: GoldenFloorGapDiagnostic['nearestBoundaries'];

    if (opening.geometry.orientation === 'vertical') {
      const left = first.maxX <= second.minX
        ? { bounds: first, room: firstRoom }
        : { bounds: second, room: secondRoom };
      const right = left.room.id === firstRoom.id
        ? { bounds: second, room: secondRoom }
        : { bounds: first, room: firstRoom };
      separationMm = Math.max(0, right.bounds.minX - left.bounds.maxX);
      if (separationMm <= 0) {
        continue;
      }
      gapBounds = boundsForRectangle(
        left.bounds.maxX,
        right.bounds.minX,
        openingStart,
        openingEnd,
      );
      nearestBoundaries = [
        {
          spaceId: left.room.id,
          start: [left.bounds.maxX, openingStart],
          end: [left.bounds.maxX, openingEnd],
        },
        {
          spaceId: right.room.id,
          start: [right.bounds.minX, openingStart],
          end: [right.bounds.minX, openingEnd],
        },
      ];
    } else {
      const top = first.maxY <= second.minY
        ? { bounds: first, room: firstRoom }
        : { bounds: second, room: secondRoom };
      const bottom = top.room.id === firstRoom.id
        ? { bounds: second, room: secondRoom }
        : { bounds: first, room: firstRoom };
      separationMm = Math.max(0, bottom.bounds.minY - top.bounds.maxY);
      if (separationMm <= 0) {
        continue;
      }
      gapBounds = boundsForRectangle(
        openingStart,
        openingEnd,
        top.bounds.maxY,
        bottom.bounds.minY,
      );
      nearestBoundaries = [
        {
          spaceId: top.room.id,
          start: [openingStart, top.bounds.maxY],
          end: [openingEnd, top.bounds.maxY],
        },
        {
          spaceId: bottom.room.id,
          start: [openingStart, bottom.bounds.minY],
          end: [openingEnd, bottom.bounds.minY],
        },
      ];
    }

    const uncoveredAfterThresholdMm = Math.max(
      0,
      separationMm - wall.thickness,
    );
    const coveredBySupport = supportsCoverBounds(supports, gapBounds);

    results.push({
      approximateGapBounds: gapBounds,
      classification:
        uncoveredAfterThresholdMm > 0 && !coveredBySupport
          ? 'SUSPECTED_FLOOR_SEAM'
          : 'INTENTIONAL_SEPARATION',
      id: `floor_gap_${opening.id}`,
      involvedSpaceIds: [firstRoom.id, secondRoom.id],
      nearestBoundaries,
      separationMm,
      uncoveredAfterThresholdMm,
      withinSeamTolerance:
        uncoveredAfterThresholdMm > 0 &&
        uncoveredAfterThresholdMm <= GOLDEN_FLOOR_SEAM_TOLERANCE_MM,
    });
  }

  return results.sort((first, second) => first.id.localeCompare(second.id));
}
