import type { Point2D } from '../domain/floorPlan';
import { assertSupportedRoomPolygon } from '../geometry/roomGeometry';
import type { ReviewedRoomAddition } from './reconstructionTypes';
import type { PlanRectangle, SpatialPoint } from './spatialReview';

export function roomOutlineError(points: readonly Point2D[]): string | null {
  if (points.length < 3 || points.length > 64) return 'Use 3–64 corners, without repeating the first corner.';
  if (points.some(p => p.some(v => !Number.isFinite(v) || v < 0))) return 'Corner coordinates must be finite, non-negative millimetres.';
  if (new Set(points.map(p => p.join(','))).size !== points.length) return 'Corners must be distinct. The outline closes automatically.';
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i], b = points[(i + 1) % points.length], previous = points[(i + points.length - 1) % points.length];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 50) return 'Each edge must be at least 50 mm long.';
    if (Math.abs((a[0]-previous[0])*(b[1]-a[1])-(a[1]-previous[1])*(b[0]-a[0]))<1e-6) return 'Use one corner per turn; remove consecutive corners on a straight edge.';
  }
  try {
    assertSupportedRoomPolygon({ id: 'reviewed-outline', name: 'Reviewed outline', floorElevation: 0, polygon: points });
    return null;
  } catch {
    return 'The outline must enclose an area and must not cross or touch itself.';
  }
}

/** A user-traced curve becomes deterministic polygon chords, never AI geometry. */
export function sampleRoomCurve(start: Point2D, control: Point2D, end: Point2D): readonly Point2D[] {
  const deviation=Math.hypot(control[0]-(start[0]+end[0])/2,control[1]-(start[1]+end[1])/2);
  if (deviation<1e-6) return [end];
  const steps=Math.min(16,Math.max(2,Math.ceil(Math.sqrt(deviation/20))));
  return Array.from({length:steps},(_,i)=>{const t=(i+1)/steps,s=1-t;return [Math.round((s*s*start[0]+2*s*t*control[0]+t*t*end[0])*1000)/1000,Math.round((s*s*start[1]+2*s*t*control[1]+t*t*end[1])*1000)/1000] as Point2D;});
}

export function outlineBounds(points: readonly Point2D[]): PlanRectangle {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const xMm = Math.min(...xs), yMm = Math.min(...ys);
  return { xMm, yMm, widthMm: Math.max(...xs) - xMm, depthMm: Math.max(...ys) - yMm };
}

/** Snap a drawn edge to the closest horizontal/vertical direction and nearby corners. */
export function snapOutlineCorner(point: SpatialPoint, points: readonly Point2D[], toleranceMm: number): Point2D {
  let x = Math.round(point.x * 1000) / 1000, y = Math.round(point.y * 1000) / 1000;
  const last = points.at(-1);
  if (last) {
    if (Math.abs(x - last[0]) < Math.abs(y - last[1])) {
      x = last[0];
      const near = points.find(p => Math.abs(p[1] - y) <= toleranceMm);
      if (near) y = near[1];
    } else {
      y = last[1];
      const near = points.find(p => Math.abs(p[0] - x) <= toleranceMm);
      if (near) x = near[0];
    }
  }
  return [x, y];
}

export function fitRoomOutline(room: ReviewedRoomAddition, bounds: PlanRectangle): ReviewedRoomAddition {
  if (!room.polygonMm) return { ...room, ...bounds };
  const polygonMm: Point2D[] = room.polygonMm.map(([x, y]) => [
    bounds.xMm + (x - room.xMm) * bounds.widthMm / room.widthMm,
    bounds.yMm + (y - room.yMm) * bounds.depthMm / room.depthMm,
  ]);
  const error = roomOutlineError(polygonMm);
  if (error) throw new RangeError(error);
  return { ...room, ...bounds, polygonMm };
}

/** Moving a corner also moves the adjoining parallel edge, retaining right angles. */
export function moveOutlineCorner(points: readonly Point2D[], index: number, axis: 0 | 1, value: number): readonly Point2D[] {
  const old = points[index][axis];
  return points.map((p, i) => {
    const adjoining = i === index || i === (index + 1) % points.length || i === (index + points.length - 1) % points.length;
    return adjoining && p[axis] === old ? axis === 0 ? [value, p[1]] : [p[0], value] : p;
  });
}

export function isValidSavedRoomOutline(value: unknown, proposalRoomIds: ReadonlySet<string>): boolean {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  if (item.polygonMm === undefined || item.polygonMm === null) return item.sourceRoomCandidateId == null;
  if (!Array.isArray(item.polygonMm) || !item.polygonMm.every(p => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number'))) return false;
  const points = item.polygonMm as Point2D[];
  if (roomOutlineError(points)) return false;
  const bounds = outlineBounds(points);
  if (Object.entries(bounds).some(([key, v]) => typeof item[key] !== 'number' || Math.abs(v - (item[key] as number)) > 1e-6)) return false;
  return item.sourceRoomCandidateId == null || (typeof item.sourceRoomCandidateId === 'string' && proposalRoomIds.has(item.sourceRoomCandidateId));
}
