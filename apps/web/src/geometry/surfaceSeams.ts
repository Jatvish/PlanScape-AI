import type { Room, Wall } from '../domain/floorPlan';
import type { StructuralOpeningTransform, WallSolid } from './wallSegmentation';

/** Rendering/construction tolerance, not a new measured blueprint dimension. */
export const SURFACE_SEAM_TOLERANCE_MM = 40;
export const SURFACE_SEAM_OVERLAP_MM = 2;
const EPS = 1e-6;

function axis(wall: Wall): 0 | 1 | null {
  if (Math.abs(wall.end[1] - wall.start[1]) < EPS) return 0;
  if (Math.abs(wall.end[0] - wall.start[0]) < EPS) return 1;
  return null;
}

interface Bounds { readonly min: readonly number[]; readonly max: readonly number[] }
function boxBounds(solid: WallSolid | StructuralOpeningTransform): Bounds {
  const [length, height, thickness] = solid.dimensions.map(value => value * 1000);
  const x = Math.abs(Math.cos(solid.rotationY)) * length / 2 + Math.abs(Math.sin(solid.rotationY)) * thickness / 2;
  const z = Math.abs(Math.sin(solid.rotationY)) * length / 2 + Math.abs(Math.cos(solid.rotationY)) * thickness / 2;
  const p = solid.position.map(value => value * 1000);
  return { min: [p[0] - x, p[1] - height / 2, p[2] - z], max: [p[0] + x, p[1] + height / 2, p[2] + z] };
}
function overlaps(a: Bounds, b: Bounds) {
  return a.min.every((value, i) => Math.min(a.max[i], b.max[i]) - Math.max(value, b.min[i]) > EPS);
}

/** Fill only short orthogonal end-to-solid gaps; use these SAME boxes for physics. */
export function createWallJunctionCaps(walls: readonly Wall[], solids: readonly WallSolid[], openings: readonly StructuralOpeningTransform[]): readonly WallSolid[] {
  const caps: WallSolid[] = [];
  const sorted = [...walls].sort((a, b) => a.id.localeCompare(b.id));
  const apertureBounds = openings.map(boxBounds);
  for (const source of sorted) {
    const along = axis(source);
    if (along === null) continue;
    const across = 1 - along, worldAlong = along === 0 ? 0 : 2, worldAcross = across === 0 ? 0 : 2;
    for (const endpoint of ['start', 'end'] as const) {
      const point = source[endpoint];
      const direction = Math.sign(point[along] - source[endpoint === 'start' ? 'end' : 'start'][along]);
      for (const solid of solids.filter(s => s.wallId === source.id)) {
        const sourceBounds = boxBounds(solid);
        const endFace = direction > 0 ? sourceBounds.max[worldAlong] : sourceBounds.min[worldAlong];
        if (Math.abs(endFace - point[along]) > EPS) continue;
        for (const target of sorted) {
          if (target.id === source.id || axis(target) !== across) continue;
          for (const targetSolid of solids.filter(s => s.wallId === target.id)) {
            const targetBounds = boxBounds(targetSolid);
            if (Math.min(sourceBounds.max[worldAcross], targetBounds.max[worldAcross]) <
              Math.max(sourceBounds.min[worldAcross], targetBounds.min[worldAcross]) - EPS) continue;
            const face = direction > 0 ? targetBounds.min[worldAlong] : targetBounds.max[worldAlong];
            const gap = (face - point[along]) * direction;
            if (gap <= EPS || gap > SURFACE_SEAM_TOLERANCE_MM) continue;
            const bottom = Math.max(sourceBounds.min[1], targetBounds.min[1]);
            const top = Math.min(sourceBounds.max[1], targetBounds.max[1]);
            if (top - bottom < 1) continue;
            const length = gap + SURFACE_SEAM_OVERLAP_MM;
            const centre = point[along] + direction * length / 2;
            const cap: WallSolid = { id: `junction:${source.id}:${endpoint}:${solid.id}:${targetSolid.id}`,
              kind: 'junction', wallId: source.id, junctionTargetWallId: target.id, junctionGapMm: gap,
              dimensions: [length / 1000, (top - bottom) / 1000, source.thickness / 1000],
              position: [along === 0 ? centre / 1000 : point[0] / 1000, (bottom + top) / 2000,
                along === 1 ? centre / 1000 : point[1] / 1000], rotationY: solid.rotationY };
            const bounds = boxBounds(cap);
            if (apertureBounds.some(aperture => overlaps(bounds, aperture))) continue;
            if (caps.some(existing => existing.position.every((v, i) => Math.abs(v - cap.position[i]) < EPS) &&
              existing.dimensions.every((v, i) => Math.abs(v - cap.dimensions[i]) < EPS) && existing.rotationY === cap.rotationY)) continue;
            caps.push(cap);
          }
        }
      }
    }
  }
  return caps;
}

/** Fit rectangular decorative ceiling edges to nearby continuous wall faces. */
export function fitRoomCeilingToWalls(room: Room, walls: readonly Wall[], defaultHeight: number): Room {
  if (room.polygon.length !== 4) return room;
  const xs = [...new Set(room.polygon.map(p => p[0]))], ys = [...new Set(room.polygon.map(p => p[1]))];
  if (xs.length !== 2 || ys.length !== 2) return room;
  const min = [Math.min(...xs), Math.min(...ys)], max = [Math.max(...xs), Math.max(...ys)];
  const fittedMin = [...min], fittedMax = [...max];
  const height = room.floorElevation + (room.ceilingHeight ?? defaultHeight);
  for (const along of [0, 1] as const) {
    const across = 1 - along;
    for (const sign of [-1, 1]) {
      const edge = sign < 0 ? min[across] : max[across];
      const candidates = walls.filter(w => axis(w) === along && w.height >= height - EPS).map(w => {
        const face = w.start[across] - sign * w.thickness / 2;
        return { face, gap: (face - edge) * sign, start: Math.min(w.start[along], w.end[along]), end: Math.max(w.start[along], w.end[along]) };
      }).filter(w => w.gap >= -EPS && w.gap <= SURFACE_SEAM_TOLERANCE_MM).sort((a, b) => a.gap - b.gap || a.start - b.start);
      for (const candidate of candidates) {
        const spans = candidates.filter(w => Math.abs(w.face - candidate.face) < EPS).sort((a, b) => a.start - b.start);
        let covered = min[along];
        for (const span of spans) {
          if (span.start > covered + EPS) break;
          covered = Math.max(covered, span.end);
        }
        if (covered < max[along] - EPS) continue;
        if (sign < 0) fittedMin[across] = candidate.face - SURFACE_SEAM_OVERLAP_MM;
        else fittedMax[across] = candidate.face + SURFACE_SEAM_OVERLAP_MM;
        break;
      }
    }
  }
  if (fittedMin.every((v, i) => v === min[i]) && fittedMax.every((v, i) => v === max[i])) return room;
  return { ...room, polygon: room.polygon.map(([x, y]) => [x === min[0] ? fittedMin[0] : fittedMax[0], y === min[1] ? fittedMin[1] : fittedMax[1]]) };
}
