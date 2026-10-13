import type { Point2D, Wall } from '../domain/floorPlan';
import type {
  ReviewedExteriorEdgeAddition,
  ReviewedOpeningAddition,
} from './reconstructionTypes';

export type ReviewedOpeningKind = ReviewedOpeningAddition['kind'];
export type BlueprintStructuralKind = ReviewedOpeningKind | 'balcony_railing';

export interface OpeningVerticalExtent {
  readonly bottomMm: number;
  readonly topMm: number;
}

export interface OpeningPlacementRequest extends OpeningVerticalExtent {
  readonly reviewPlacement?: boolean;
  readonly referenceWidthMm?: number;
  readonly reviewedOpeningId?: string;
  readonly sourceOpeningCandidateId?: string;
  readonly code: string | null;
  readonly kind: BlueprintStructuralKind;
}

export interface WallSnap {
  readonly distanceMm: number;
  readonly offsetMm: number;
  readonly point: Point2D;
  readonly wallId: string;
}

/** Preserve the selected jamb span's centre. Bounds validation rejects invalid widths without clamping. */
export function openingWithReferenceWidth(opening: ReviewedOpeningAddition, widthMm: number): ReviewedOpeningAddition {
  return { ...opening, widthMm, offsetMm: opening.offsetMm + (opening.widthMm - widthMm) / 2 };
}

const DEFAULT_VERTICAL_EXTENTS: Readonly<
  Record<ReviewedOpeningKind, OpeningVerticalExtent>
> = {
  door: { bottomMm: 0, topMm: 2100 },
  sliding_door: { bottomMm: 0, topMm: 2100 },
  wall_opening: { bottomMm: 0, topMm: 2100 },
  window: { bottomMm: 900, topMm: 2100 },
  vent: { bottomMm: 2100, topMm: 2600 },
};

export function defaultOpeningVerticalExtent(
  kind: BlueprintStructuralKind,
): OpeningVerticalExtent {
  if (kind === 'balcony_railing') return { bottomMm: 150, topMm: 1100 };
  return DEFAULT_VERTICAL_EXTENTS[kind];
}

function projectPointToWall(point: Point2D, wall: Wall): WallSnap | null {
  const deltaX = wall.end[0] - wall.start[0];
  const deltaY = wall.end[1] - wall.start[1];
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  if (!Number.isFinite(lengthSquared) || lengthSquared <= 0) return null;
  const rawT =
    ((point[0] - wall.start[0]) * deltaX +
      (point[1] - wall.start[1]) * deltaY) /
    lengthSquared;
  const t = Math.max(0, Math.min(1, rawT));
  const projected: Point2D = [
    wall.start[0] + deltaX * t,
    wall.start[1] + deltaY * t,
  ];
  const length = Math.sqrt(lengthSquared);
  return {
    distanceMm: Math.hypot(point[0] - projected[0], point[1] - projected[1]),
    offsetMm: length * t,
    point: projected,
    wallId: wall.id,
  };
}

export function snapPointToWalls(
  point: Point2D,
  walls: readonly Wall[],
  toleranceMm: number,
): WallSnap | null {
  if (
    !Number.isFinite(point[0]) ||
    !Number.isFinite(point[1]) ||
    !Number.isFinite(toleranceMm) ||
    toleranceMm <= 0
  ) {
    return null;
  }
  const candidates = walls
    .map((wall) => projectPointToWall(point, wall))
    .filter((snap): snap is WallSnap => snap !== null)
    .sort(
      (left, right) =>
        left.distanceMm - right.distanceMm ||
        left.wallId.localeCompare(right.wallId),
    );
  return candidates[0] && candidates[0].distanceMm <= toleranceMm
    ? candidates[0]
    : null;
}

export function snapPointToWall(
  point: Point2D,
  wall: Wall,
  toleranceMm: number,
): WallSnap | null {
  const snap = projectPointToWall(point, wall);
  return snap && snap.distanceMm <= toleranceMm ? snap : null;
}

export function openingFromWallSpan(
  id: string,
  request: OpeningPlacementRequest,
  first: WallSnap,
  second: WallSnap,
  minimumWidthMm = 100,
): ReviewedOpeningAddition | ReviewedExteriorEdgeAddition | null {
  if (
    first.wallId !== second.wallId ||
    !Number.isFinite(request.bottomMm) ||
    !Number.isFinite(request.topMm) ||
    request.bottomMm < 0 ||
    request.topMm <= request.bottomMm
  ) {
    return null;
  }
  const offsetMm = Math.min(first.offsetMm, second.offsetMm);
  const widthMm = Math.abs(second.offsetMm - first.offsetMm);
  if (!Number.isFinite(widthMm) || widthMm < minimumWidthMm) return null;
  if (request.kind === 'balcony_railing') {
    return { id, wallId: first.wallId, spaceName: request.code ?? 'Balcony railing', classification: 'EXPOSED_EDGE', accessOpeningId: null, curbHeightMm: Math.max(150, request.bottomMm), railingHeightMm: request.topMm };
  }
  return {
    id: request.reviewedOpeningId ?? id,
    ...(request.sourceOpeningCandidateId
      ? { sourceOpeningCandidateId: request.sourceOpeningCandidateId }
      : {}),
    kind: request.kind,
    code: request.code,
    wallId: first.wallId,
    offsetMm,
    widthMm,
    heightMm: request.topMm - request.bottomMm,
    sillHeightMm: request.bottomMm,
  };
}

export function pointAtWallOffset(wall: Wall, offsetMm: number): Point2D | null {
  const deltaX = wall.end[0] - wall.start[0];
  const deltaY = wall.end[1] - wall.start[1];
  const length = Math.hypot(deltaX, deltaY);
  if (
    !Number.isFinite(length) ||
    length <= 0 ||
    !Number.isFinite(offsetMm) ||
    offsetMm < 0 ||
    offsetMm > length
  ) {
    return null;
  }
  const t = offsetMm / length;
  return [wall.start[0] + deltaX * t, wall.start[1] + deltaY * t];
}
