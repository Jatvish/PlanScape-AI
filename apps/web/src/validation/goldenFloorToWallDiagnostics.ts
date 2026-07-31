import type { FloorPlan, Point2D, Room, Wall } from '../domain/floorPlan';
import {
  goldenApartmentEvidence,
  type GoldenApartmentEvidence,
} from '../fixtures/goldenApartment';
import { goldenTraversalSupports } from '../fixtures/goldenTraversalSupports';
import { getRoomBounds } from '../geometry/planBounds';
import type { TraversalSupportSurface } from '../geometry/traversalSupport';

export const GOLDEN_FLOOR_TO_WALL_FLUSH_TOLERANCE_MM = 5;
export const GOLDEN_FLOOR_TO_WALL_SEARCH_DISTANCE_MM = 250;

export type GoldenFloorToWallClassification =
  | 'AMBIGUOUS'
  | 'EXTERIOR_TRANSITION'
  | 'FLOOR_TO_WALL_SEAM_DEFECT'
  | 'FLUSH'
  | 'INTENTIONAL_SEPARATION';

export type FloorEdgeOrientation = 'horizontal' | 'vertical';

export interface LongitudinalInterval {
  readonly end: number;
  readonly start: number;
}

export interface GoldenFloorToWallDiagnostic {
  readonly candidateWallFaceCoordinates: readonly [number, number];
  readonly classification: GoldenFloorToWallClassification;
  readonly coveredBySurfaceIds: readonly string[];
  readonly floorEdgeCoordinate: number;
  readonly floorEdgeEnd: Point2D;
  readonly floorEdgeOrientation: FloorEdgeOrientation;
  readonly floorEdgeStart: Point2D;
  readonly id: string;
  readonly longitudinalOverlapLength: number;
  readonly preCorrectionSeparationMm: number;
  readonly remainingSeparationMm: number;
  readonly roomId: string;
  readonly roomPlacementConfidence: string;
  readonly selectedRoomFacingWallFace: number;
  readonly uncoveredLongitudinalIntervals: readonly LongitudinalInterval[];
  readonly wallCenterlineCoordinate: number;
  readonly wallId: string;
  readonly wallSourceConfidence: string;
  readonly wallThickness: number;
}

export interface GoldenFloorToWallAuditReport {
  readonly auditedRoomIds: readonly string[];
  readonly relationships: readonly GoldenFloorToWallDiagnostic[];
}

interface AxisAlignedEdge {
  readonly coordinate: number;
  readonly end: Point2D;
  readonly index: number;
  readonly inwardSign: -1 | 1;
  readonly longitudinalEnd: number;
  readonly longitudinalStart: number;
  readonly orientation: FloorEdgeOrientation;
  readonly start: Point2D;
}

function createAxisAlignedEdges(room: Room): readonly AxisAlignedEdge[] {
  const centreX = room.polygon.reduce((sum, [x]) => sum + x, 0) / room.polygon.length;
  const centreY = room.polygon.reduce((sum, [, y]) => sum + y, 0) / room.polygon.length;

  return room.polygon.map((start, index) => {
    const end = room.polygon[(index + 1) % room.polygon.length];
    if (start[1] === end[1]) {
      return {
        coordinate: start[1],
        end,
        index,
        inwardSign: (centreY > start[1] ? 1 : -1) as -1 | 1,
        longitudinalEnd: Math.max(start[0], end[0]),
        longitudinalStart: Math.min(start[0], end[0]),
        orientation: 'horizontal' as const,
        start,
      };
    }
    if (start[0] === end[0]) {
      return {
        coordinate: start[0],
        end,
        index,
        inwardSign: (centreX > start[0] ? 1 : -1) as -1 | 1,
        longitudinalEnd: Math.max(start[1], end[1]),
        longitudinalStart: Math.min(start[1], end[1]),
        orientation: 'vertical' as const,
        start,
      };
    }
    throw new RangeError(
      `Golden floor-to-wall audit supports axis-aligned edges; room "${room.id}" edge ${index} is diagonal.`,
    );
  });
}

function getWallOrientation(wall: Wall): FloorEdgeOrientation | null {
  if (wall.start[1] === wall.end[1]) {
    return 'horizontal';
  }
  if (wall.start[0] === wall.end[0]) {
    return 'vertical';
  }
  return null;
}

function getWallCoordinate(wall: Wall, orientation: FloorEdgeOrientation): number {
  return orientation === 'horizontal' ? wall.start[1] : wall.start[0];
}

function getWallLongitudinalInterval(
  wall: Wall,
  orientation: FloorEdgeOrientation,
): LongitudinalInterval {
  const values = orientation === 'horizontal'
    ? [wall.start[0], wall.end[0]]
    : [wall.start[1], wall.end[1]];
  return { start: Math.min(...values), end: Math.max(...values) };
}

function subtractIntervals(
  source: LongitudinalInterval,
  covered: readonly LongitudinalInterval[],
): readonly LongitudinalInterval[] {
  const merged: LongitudinalInterval[] = [];
  for (const interval of [...covered]
    .filter((candidate) => candidate.end > source.start && candidate.start < source.end)
    .map((candidate) => ({
      start: Math.max(source.start, candidate.start),
      end: Math.min(source.end, candidate.end),
    }))
    .sort((first, second) => first.start - second.start || first.end - second.end)) {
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

  const uncovered: LongitudinalInterval[] = [];
  let cursor = source.start;
  for (const interval of merged) {
    if (interval.start > cursor) {
      uncovered.push({ start: cursor, end: interval.start });
    }
    cursor = Math.max(cursor, interval.end);
  }
  if (cursor < source.end) {
    uncovered.push({ start: cursor, end: source.end });
  }
  return uncovered;
}

function openingIntervalsForWall(
  floorPlan: FloorPlan,
  wall: Wall,
  wallInterval: LongitudinalInterval,
): readonly LongitudinalInterval[] {
  return floorPlan.doors
    .filter((door) => door.wallId === wall.id)
    .map((door) => ({
      start: wallInterval.start + door.offset,
      end: wallInterval.start + door.offset + door.width,
    }));
}

function coveringSurfaceIntervals(
  surfaces: readonly Room[],
  auditedRoomId: string,
  orientation: FloorEdgeOrientation,
  normalStart: number,
  normalEnd: number,
  longitudinal: LongitudinalInterval,
): { readonly ids: readonly string[]; readonly intervals: readonly LongitudinalInterval[] } {
  const ids: string[] = [];
  const intervals: LongitudinalInterval[] = [];

  for (const surface of surfaces) {
    if (surface.id === auditedRoomId) {
      continue;
    }
    const bounds = getRoomBounds(surface);
    const coversNormal = orientation === 'horizontal'
      ? bounds.minY <= normalStart && bounds.maxY >= normalEnd
      : bounds.minX <= normalStart && bounds.maxX >= normalEnd;
    if (!coversNormal) {
      continue;
    }

    const surfaceStart = orientation === 'horizontal' ? bounds.minX : bounds.minY;
    const surfaceEnd = orientation === 'horizontal' ? bounds.maxX : bounds.maxY;
    const overlap = {
      start: Math.max(longitudinal.start, surfaceStart),
      end: Math.min(longitudinal.end, surfaceEnd),
    };
    if (overlap.end > overlap.start) {
      ids.push(surface.id);
      intervals.push(overlap);
    }
  }

  return { ids: [...new Set(ids)].sort(), intervals };
}

/**
 * Audits every axis-aligned Golden room edge against nearby parallel canonical
 * walls. A 5 mm tolerance is intentionally much smaller than the 25-30 mm
 * visible reconstruction defects and is independent of the opening-gap audit.
 */
export function createGoldenFloorToWallAudit(
  floorPlan: FloorPlan,
  supports: readonly TraversalSupportSurface[] = goldenTraversalSupports,
  evidence: GoldenApartmentEvidence = goldenApartmentEvidence,
): GoldenFloorToWallAuditReport {
  const relationships: GoldenFloorToWallDiagnostic[] = [];
  const surfaces: readonly Room[] = [...floorPlan.rooms, ...supports];
  const roomConfidence = new Map(
    evidence.rooms.map((room) => [room.roomId, room.placementConfidence]),
  );
  for (const circulation of evidence.circulationSpaces) {
    roomConfidence.set(circulation.roomId, circulation.confidence);
  }
  const wallConfidence = new Map(
    evidence.walls.map((wall) => [wall.wallId, wall.confidence]),
  );

  for (const room of [...floorPlan.rooms].sort((a, b) => a.id.localeCompare(b.id))) {
    for (const edge of createAxisAlignedEdges(room)) {
      for (const wall of floorPlan.walls) {
        if (getWallOrientation(wall) !== edge.orientation) {
          continue;
        }
        const wallCoordinate = getWallCoordinate(wall, edge.orientation);
        if (
          Math.abs(wallCoordinate - edge.coordinate) >
          GOLDEN_FLOOR_TO_WALL_SEARCH_DISTANCE_MM
        ) {
          continue;
        }
        const wallInterval = getWallLongitudinalInterval(wall, edge.orientation);
        const overlap: LongitudinalInterval = {
          start: Math.max(edge.longitudinalStart, wallInterval.start),
          end: Math.min(edge.longitudinalEnd, wallInterval.end),
        };
        if (overlap.end <= overlap.start) {
          continue;
        }

        const solidIntervals = subtractIntervals(
          overlap,
          openingIntervalsForWall(floorPlan, wall, wallInterval),
        );
        const outwardSign = -edge.inwardSign;
        const centreOutwardDistance =
          (wallCoordinate - edge.coordinate) * outwardSign;
        const selectedFace = wallCoordinate - outwardSign * wall.thickness / 2;
        const preCorrectionSeparationMm = Math.max(
          0,
          centreOutwardDistance - wall.thickness / 2,
        );
        const faceCoordinates = [
          wallCoordinate - wall.thickness / 2,
          wallCoordinate + wall.thickness / 2,
        ] as const;

        for (const solidInterval of solidIntervals) {
          const normalStart = Math.min(edge.coordinate, selectedFace);
          const normalEnd = Math.max(edge.coordinate, selectedFace);
          const coverage = preCorrectionSeparationMm > 0
            ? coveringSurfaceIntervals(
                surfaces,
                room.id,
                edge.orientation,
                normalStart,
                normalEnd,
                solidInterval,
              )
            : { ids: [] as string[], intervals: [] as LongitudinalInterval[] };
          const uncovered = preCorrectionSeparationMm >
              GOLDEN_FLOOR_TO_WALL_FLUSH_TOLERANCE_MM
            ? subtractIntervals(solidInterval, coverage.intervals)
            : [];
          const classification: GoldenFloorToWallClassification =
            uncovered.length > 0 ? 'FLOOR_TO_WALL_SEAM_DEFECT' : 'FLUSH';

          relationships.push({
            candidateWallFaceCoordinates: faceCoordinates,
            classification,
            coveredBySurfaceIds: coverage.ids,
            floorEdgeCoordinate: edge.coordinate,
            floorEdgeEnd: edge.end,
            floorEdgeOrientation: edge.orientation,
            floorEdgeStart: edge.start,
            id: `${room.id}:edge:${edge.index}:${wall.id}:${solidInterval.start}:${solidInterval.end}`,
            longitudinalOverlapLength: solidInterval.end - solidInterval.start,
            preCorrectionSeparationMm,
            remainingSeparationMm:
              classification === 'FLOOR_TO_WALL_SEAM_DEFECT'
                ? preCorrectionSeparationMm
                : 0,
            roomId: room.id,
            roomPlacementConfidence: roomConfidence.get(room.id) ?? 'UNKNOWN',
            selectedRoomFacingWallFace: selectedFace,
            uncoveredLongitudinalIntervals: uncovered,
            wallCenterlineCoordinate: wallCoordinate,
            wallId: wall.id,
            wallSourceConfidence: wallConfidence.get(wall.id) ?? 'UNKNOWN',
            wallThickness: wall.thickness,
          });
        }
      }
    }
  }

  return {
    auditedRoomIds: floorPlan.rooms.map((room) => room.id).sort(),
    relationships: relationships.sort((first, second) =>
      first.id.localeCompare(second.id),
    ),
  };
}
