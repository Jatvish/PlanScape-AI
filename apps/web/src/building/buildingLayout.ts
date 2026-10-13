import type { Point2D } from '../domain/floorPlan';
import type { Storey, StraightStair } from './buildingModel';

/** Derive building coordinates without altering the accepted local plan or its evidence. */
export function alignedStorey(storey: Storey): Storey {
  if (!storey.alignment) return storey;
  const { offsetMm: [x, y], rotationDegrees } = storey.alignment;
  const transform = ([px, py]: Point2D): Point2D => {
    const rotated: Point2D = rotationDegrees === 90 ? [-py, px] : rotationDegrees === 180 ? [-px, -py] : rotationDegrees === 270 ? [py, -px] : [px, py];
    return [rotated[0] + x, rotated[1] + y];
  };
  return { ...storey, alignment: undefined, plan: { ...storey.plan,
    rooms: storey.plan.rooms.map(r => ({ ...r, polygon: r.polygon.map(transform) })),
    walls: storey.plan.walls.map(w => ({ ...w, start: transform(w.start), end: transform(w.end) })),
  } };
}

type Direction = StraightStair['direction'];
type Frame = Pick<StraightStair, 'origin' | 'direction'>;
export interface StairFlight extends Frame { readonly widthMm: number; readonly runMm: number; readonly risers: number; readonly riserStart: number }
export function stairPoint(stair: Frame, across: number, along: number): Point2D {
  const directions: Record<Direction, Point2D> = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] };
  const [dx, dy] = directions[stair.direction];
  return [stair.origin[0] + dy * across + dx * along, stair.origin[1] - dx * across + dy * along];
}
type Rect = readonly [number, number, number, number]; // min across, min along, max across, max along
const corners = ([x0, y0, x1, y1]: Rect): readonly Point2D[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Exact orthogonal union; retaining the notch between U flights is essential for the floor cutout. */
function unionOutline(rectangles: readonly Rect[]): readonly Point2D[] {
  const xs = [...new Set(rectangles.flatMap(r => [r[0], r[2]]))].sort((a, b) => a - b);
  const ys = [...new Set(rectangles.flatMap(r => [r[1], r[3]]))].sort((a, b) => a - b);
  const filled = (i: number, j: number) => i >= 0 && j >= 0 && i < xs.length - 1 && j < ys.length - 1 && rectangles.some(r => (xs[i] + xs[i + 1]) / 2 > r[0] && (xs[i] + xs[i + 1]) / 2 < r[2] && (ys[j] + ys[j + 1]) / 2 > r[1] && (ys[j] + ys[j + 1]) / 2 < r[3]);
  const edges = new Map<string, Point2D>();
  const key = (p: Point2D) => `${p[0]},${p[1]}`;
  const edge = (a: Point2D, b: Point2D) => edges.set(key(a), b);
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) if (filled(i, j)) {
    const [a, b, c, d] = corners([xs[i], ys[j], xs[i + 1], ys[j + 1]]);
    if (!filled(i, j - 1)) edge(a, b);
    if (!filled(i + 1, j)) edge(b, c);
    if (!filled(i, j + 1)) edge(c, d);
    if (!filled(i - 1, j)) edge(d, a);
  }
  const start = [...edges.keys()].sort()[0];
  let current = start;
  const result: Point2D[] = [];
  do {
    result.push(current.split(',').map(Number) as unknown as Point2D);
    const next = edges.get(current);
    if (!next || result.length > edges.size) throw new Error('Invalid stair layout boundary.');
    current = key(next);
  } while (current !== start);
  return result.filter((p, i) => {
    const a = result[(i + result.length - 1) % result.length], b = result[(i + 1) % result.length];
    return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
  });
}
function localLayout(stair: StraightStair) {
  const w = stair.widthMm, r = stair.runMm, h = w / 2;
  const turning = stair.layout === 'L' || stair.layout === 'U';
  const first: StairFlight = { origin: stair.origin, direction: stair.direction, widthMm: w, runMm: r, risers: turning ? stair.firstFlightRisers! : stair.risers, riserStart: 0 };
  if (!turning) return { flights: [first], rectangles: [[-h, 0, h, r] as Rect], landingRect: null, secondFrame: null };
  const sign = stair.turn === 'right' ? 1 : -1, depth = stair.landingDepthMm!, r2 = stair.secondRunMm!;
  const isU = stair.layout === 'U', gap = stair.flightGapMm ?? 0;
  const mirror = ([x0, y0, x1, y1]: Rect): Rect => sign === 1 ? [x0, y0, x1, y1] : [-x1, y0, -x0, y1];
  const landingRect = mirror([-h, r, isU ? 1.5 * w + gap : h, r + depth]);
  const secondFrame: Frame = { origin: stairPoint(stair, sign * (isU ? w + gap : h), isU ? r : r + depth - h), direction: ((stair.direction + (isU ? 180 : sign * 90) + 360) % 360) as Direction };
  const second: StairFlight = { ...secondFrame, widthMm: w, runMm: r2, risers: stair.risers - first.risers, riserStart: first.risers };
  const secondRect = mirror(isU ? [h + gap, r - r2, 1.5 * w + gap, r] : [h, r + depth - w, h + r2, r + depth]);
  return { flights: [first, second], rectangles: [[-h, 0, h, r] as Rect, landingRect, secondRect], landingRect, secondFrame };
}
export function stairClearanceAreas(stair: StraightStair, padding = 75, externalLanding = 900): readonly (readonly Point2D[])[] {
  const layout = localLayout(stair);
  const areas = layout.flights.map((flight, i) => corners([-flight.widthMm / 2 - padding, i === 0 ? -externalLanding : 0, flight.widthMm / 2 + padding, flight.runMm + (i === layout.flights.length - 1 ? externalLanding : 0)]).map(([x, y]) => stairPoint(flight, x, y)));
  if (layout.landingRect) { const [a, b, c, d] = layout.landingRect; areas.push(corners([a - padding, b - padding, c + padding, d + padding]).map(([x, y]) => stairPoint(stair, x, y))); }
  return areas;
}
export function stairFootprint(stair: StraightStair, externalLanding = 0): readonly Point2D[] {
  const { rectangles } = localLayout(stair);
  if (!externalLanding) return unionOutline(rectangles).map(([x, y]) => stairPoint(stair, x, y));
  // Cardinal transforms keep each clearance rectangle orthogonal in the first flight's frame.
  const areas = stairClearanceAreas(stair, 0, externalLanding);
  const inverse = (p: Point2D): Point2D => {
    const delta: Point2D = [p[0] - stair.origin[0], p[1] - stair.origin[1]];
    const across = stairPoint({ origin: [0, 0], direction: stair.direction }, 1, 0), along = stairPoint({ origin: [0, 0], direction: stair.direction }, 0, 1);
    return [delta[0] * across[0] + delta[1] * across[1], delta[0] * along[0] + delta[1] * along[1]];
  };
  return unionOutline(areas.map(area => { const p = area.map(inverse); return [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))] as Rect; })).map(([x, y]) => stairPoint(stair, x, y));
}
export function stairLayout(stair: StraightStair) {
  const { flights, landingRect } = localLayout(stair);
  const last = flights[flights.length - 1];
  return { flights, landing: landingRect ? {
    polygon: corners(landingRect).map(([x, y]) => stairPoint(stair, x, y)),
    centre: stairPoint(stair, (landingRect[0] + landingRect[2]) / 2, (landingRect[1] + landingRect[3]) / 2),
    widthMm: landingRect[2] - landingRect[0], depthMm: landingRect[3] - landingRect[1], direction: stair.direction, riserIndex: flights[0].risers,
  } : null, outline: stairFootprint(stair), clearanceAreas: stairClearanceAreas(stair), upperExit: [stairPoint(last, -last.widthMm / 2, last.runMm), stairPoint(last, last.widthMm / 2, last.runMm)] as const };
}
