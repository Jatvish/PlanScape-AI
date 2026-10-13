import type { FloorPlan, Point2D } from '../domain/floorPlan';
import { isPointStrictlyInsideRoom } from './playerSpawn';
import type { TraversalSupportSurface } from './traversalSupport';

export const CANDIDATE_FLOOR_SEAM_OFFSET_MM = -1;
export const CANDIDATE_FLOOR_SEAM_OVERHANG_MM = 0;
export const CANDIDATE_FLOOR_SEAM_END_OVERHANG_MM = 0;

interface CellRun {
  readonly endX: number;
  readonly startX: number;
  readonly y: number;
}

function uniqueSorted(values: readonly number[]): readonly number[] {
  return [...new Set(values)].sort((first, second) => first - second);
}

function cellCentre(xs: readonly number[], ys: readonly number[], x: number, y: number): Point2D {
  return [(xs[x] + xs[x + 1]) / 2, (ys[y] + ys[y + 1]) / 2];
}

/**
 * Creates conservative floor-only supports for empty rectangular cells enclosed
 * by candidate room footprints. Exterior-connected cells are never filled.
 * These are derived supports, not rooms or inferred architectural evidence.
 */
export function createCandidateInteriorFloorInfill(
  floorPlan: FloorPlan,
): readonly TraversalSupportSurface[] {
  // Rectangular grid cells are exact only for orthogonal boundaries. Curved
  // traced outlines use their actual polygon floor plus exact wall footprints.
  const boundaries = [...floorPlan.rooms.map(room => room.polygon), ...wallFootprints(floorPlan)];
  if (boundaries.some(p => p.some((a,i) => { const b=p[(i+1)%p.length];return a[0]!==b[0]&&a[1]!==b[1]; }))) return [];
  const xs = uniqueSorted(boundaries.flatMap(p => p.map(([x]) => x)));
  const ys = uniqueSorted(boundaries.flatMap(p => p.map(([, y]) => y)));
  if (xs.length < 2 || ys.length < 2) return [];

  const width = xs.length - 1;
  const height = ys.length - 1;
  const occupied = Array.from({ length: height }, () => Array<boolean>(width).fill(false));
  const exterior = Array.from({ length: height }, () => Array<boolean>(width).fill(false));

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const point = cellCentre(xs, ys, x, y);
      occupied[y][x] = boundaries.some((polygon) => isPointStrictlyInsideRoom(point, { polygon } as FloorPlan['rooms'][number]));
    }
  }

  const queue: Array<readonly [number, number]> = [];
  const markExterior = (x: number, y: number) => {
    if (!occupied[y][x] && !exterior[y][x]) {
      exterior[y][x] = true;
      queue.push([x, y]);
    }
  };
  for (let x = 0; x < width; x += 1) {
    markExterior(x, 0);
    markExterior(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    markExterior(0, y);
    markExterior(width - 1, y);
  }
  while (queue.length > 0) {
    const [x, y] = queue.shift()!;
    for (const [nextX, nextY] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
      if (nextX >= 0 && nextX < width && nextY >= 0 && nextY < height) markExterior(nextX, nextY);
    }
  }

  const runs: CellRun[] = [];
  for (let y = 0; y < height; y += 1) {
    let x = 0;
    while (x < width) {
      if (occupied[y][x] || exterior[y][x]) {
        x += 1;
        continue;
      }
      const startX = x;
      while (x < width && !occupied[y][x] && !exterior[y][x]) x += 1;
      runs.push({ startX, endX: x, y });
    }
  }

  const elevation = floorPlan.rooms[0]?.floorElevation ?? 0;
  return runs.map((run, index) => ({
    id: `candidate_interior_floor_infill_${String(index + 1).padStart(3, '0')}`,
    name: 'Unreviewed interior floor infill',
    kind: 'interstitial-floor-support' as const,
    purpose: 'Deterministically fills an enclosed gap between reviewed room footprints; it is not a room or extracted plan evidence.',
    spawnAllowed: false as const,
    floorElevation: elevation,
    ceilingHeight: undefined,
    polygon: [
      [xs[run.startX], ys[run.y]],
      [xs[run.endX], ys[run.y]],
      [xs[run.endX], ys[run.y + 1]],
      [xs[run.startX], ys[run.y + 1]],
    ],
  }));
}

/**
 * Covers room-to-wall alignment seams under each reviewed candidate wall. The
 * support ends at the actual wall faces and endpoints. Enclosed interior gaps
 * are filled separately, so exterior padding is never needed. It is lowered
 * by one millimetre to avoid coplanar z-fighting and is
 * shared by the visual and physics scenes, including beneath every aperture.
 */
export function createCandidateWallFloorSeamSupports(
  floorPlan: FloorPlan,
): readonly TraversalSupportSurface[] {
  const elevation = (floorPlan.rooms[0]?.floorElevation ?? 0) + CANDIDATE_FLOOR_SEAM_OFFSET_MM;

  return floorPlan.walls.map((wall, index) => {
    const deltaX = wall.end[0] - wall.start[0];
    const deltaY = wall.end[1] - wall.start[1];
    const length = Math.hypot(deltaX, deltaY);
    if (!Number.isFinite(length) || length <= 0) {
      throw new RangeError(`Candidate wall "${wall.id}" must have a finite non-zero length.`);
    }
    const halfThickness = wall.thickness / 2 + CANDIDATE_FLOOR_SEAM_OVERHANG_MM;
    const normalX = (-deltaY / length) * halfThickness;
    const normalY = (deltaX / length) * halfThickness;
    const directionX = (deltaX / length) * CANDIDATE_FLOOR_SEAM_END_OVERHANG_MM;
    const directionY = (deltaY / length) * CANDIDATE_FLOOR_SEAM_END_OVERHANG_MM;
    return {
      id: `candidate_floor_wall_seam_${String(index + 1).padStart(3, '0')}`,
      name: 'Candidate wall-floor seam support',
      kind: 'floor-wall-seam-connector' as const,
      purpose: `Covers the floor seam under reviewed wall ${wall.id}, including any structural aperture in that wall.`,
      spawnAllowed: false as const,
      floorElevation: elevation,
      ceilingHeight: undefined,
      polygon: [
        [wall.start[0] - directionX + normalX, wall.start[1] - directionY + normalY],
        [wall.end[0] + directionX + normalX, wall.end[1] + directionY + normalY],
        [wall.end[0] + directionX - normalX, wall.end[1] + directionY - normalY],
        [wall.start[0] - directionX - normalX, wall.start[1] - directionY - normalY],
      ],
    };
  });
}

function wallFootprints(plan: FloorPlan): readonly (readonly Point2D[])[] {
  return createCandidateWallFloorSeamSupports(plan).map(support => support.polygon);
}

export function createCandidateFloorSupports(
  floorPlan: FloorPlan,
): readonly TraversalSupportSurface[] {
  return [
    ...createCandidateInteriorFloorInfill(floorPlan),
    ...createCandidateWallFloorSeamSupports(floorPlan),
  ];
}
