import type { FloorPlan, Point2D } from '../domain/floorPlan';
import example from './fixtures/two-floor.building.json';
import { validateStoreyInteriors, type StoreyInteriors } from './storeyInteriors';
import { assertSupportedRoomPolygon } from '../geometry/roomGeometry';
import { isPointStrictlyInsideRoom } from '../geometry/playerSpawn';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { alignedStorey, stairClearanceAreas, stairFootprint } from './buildingLayout';
export { alignedStorey, stairClearanceAreas, stairFootprint, stairLayout, stairPoint } from './buildingLayout';

/** Each accepted plan remains in its own local XY system, in canonical mm. */
export interface Storey {
  readonly id: string;
  readonly name: string;
  readonly elevationMm: number;
  readonly plan: FloorPlan;
  readonly interiors?: StoreyInteriors;
  readonly alignment?: { readonly offsetMm: Point2D; readonly rotationDegrees: 0 | 90 | 180 | 270 };
}
export interface StraightStair {
  readonly id: string;
  readonly name: string;
  readonly lowerStoreyId: string;
  readonly upperStoreyId: string;
  /** Centre of the bottom riser. Direction 0 climbs along plan +Y. */
  readonly origin: Point2D;
  readonly direction: 0 | 90 | 180 | 270;
  readonly widthMm: number;
  readonly runMm: number;
  readonly risers: number;
  readonly layout?: 'straight' | 'L' | 'U';
  readonly turn?: 'left' | 'right';
  readonly firstFlightRisers?: number;
  readonly landingDepthMm?: number;
  readonly secondRunMm?: number;
  readonly flightGapMm?: number;
}
export interface BuildingModel {
  readonly format: 'PlanScapeBuilding';
  readonly version: '1.0';
  readonly units: 'mm';
  readonly name: string;
  readonly storeys: readonly Storey[];
  readonly stairs: readonly StraightStair[];
}

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function requireValue(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(message); }
function text(v: unknown): v is string { return typeof v === 'string' && v.trim().length > 0 && v.length <= 200; }
function finite(v: unknown): v is number { return typeof v === 'number' && Number.isFinite(v); }
function point(v: unknown): v is Point2D { return Array.isArray(v) && v.length === 2 && v.every(n => finite(n) && Math.abs(n) <= 100000); }
function keys(v: Record<string, unknown>, allowed: string[]) {
  requireValue(Object.keys(v).every(k => allowed.includes(k)), 'Unrecognised building field.');
}
function unique(ids: readonly string[], label: string) { requireValue(new Set(ids).size === ids.length, `${label} IDs must be unique.`); }

/** A stricter boundary for imported floor plans; old project parsing is untouched. */
export function parseStoreyPlan(value: unknown): FloorPlan {
  requireValue(record(value) && value.version === '1.0' && value.units === 'mm', 'Import a normalized FloorPlan 1.0 in millimetres.');
  requireValue(record(value.building) && text(value.building.name) && finite(value.building.defaultCeilingHeight) && value.building.defaultCeilingHeight >= 2100 && value.building.defaultCeilingHeight <= 10000, 'Floor ceiling height must be 2100–10,000 mm.');
  requireValue(record(value.source) && ['fixture', 'image', 'pdf'].includes(String(value.source.kind)) && ['confirmed', 'calibrated', 'estimated'].includes(String(value.source.scaleStatus)), 'Confirm or calibrate the plan scale before adding a floor.');
  for (const key of ['walls', 'rooms', 'doors', 'wallOpenings', 'windows', 'vents', 'diagnostics']) requireValue(Array.isArray(value[key]), `Floor plan ${key} must be an array.`);
  const plan = value as unknown as FloorPlan;
  requireValue(plan.rooms.length > 0 && plan.rooms.length <= 500 && plan.walls.length <= 2000, 'A floor needs 1–500 rooms and at most 2000 walls.');
  plan.rooms.forEach(room => {
    requireValue(record(room) && text(room.id) && text(room.name) && Array.isArray(room.polygon) && room.polygon.length <= 256 && room.polygon.every(point), 'Invalid room polygon or identity.');
    requireValue(room.floorElevation === 0, 'Split-level room floors are not supported in this first building version; each room floor must be at local elevation 0.');
    requireValue(room.ceilingHeight === undefined || (finite(room.ceilingHeight) && room.ceilingHeight >= 2100 && room.ceilingHeight <= 10000), 'Room ceiling height must be 2100–10,000 mm.');
    assertSupportedRoomPolygon(room);
  });
  plan.walls.forEach(wall => requireValue(record(wall) && text(wall.id) && point(wall.start) && point(wall.end) && finite(wall.height) && wall.height > 0 && wall.height <= 10000 && finite(wall.thickness) && wall.thickness > 0 && wall.thickness <= 3000, 'Invalid wall dimensions.'));
  const openings = [...plan.doors, ...plan.wallOpenings, ...plan.windows, ...plan.vents];
  openings.forEach(o => requireValue(record(o) && text(o.id) && text(o.wallId) && [o.offset, o.width, o.height, o.sillHeight].every(finite), 'Invalid opening.'));
  unique(plan.rooms.map(r => r.id), 'Room'); unique(plan.walls.map(w => w.id), 'Wall'); unique(openings.map(o => o.id), 'Opening');
  segmentFloorPlanWalls(plan);
  return plan;
}

// Exact segment intersections prevent a concave notch or an internal wall being missed by corner-only tests.
export function segmentsCross(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const cross = (p: Point2D, q: Point2D, r: Point2D) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0 &&
    Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0])) <= Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0])) &&
    Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1])) <= Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1]));
}
export function polygonsTouch(a: readonly Point2D[], b: readonly Point2D[]): boolean {
  return a.some((p, i) => b.some((q, j) => segmentsCross(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length]))) ||
    isPointStrictlyInsideRoom(a[0], { polygon: b } as never) || isPointStrictlyInsideRoom(b[0], { polygon: a } as never);
}
export function stairRoom(storey: Storey, stair: StraightStair) {
  return storey.plan.rooms.find(room => stairClearanceAreas(stair).every(area => area.every(p => isPointStrictlyInsideRoom(p, room)) &&
    !area.some((p, i) => room.polygon.some((q, j) => segmentsCross(p, area[(i + 1) % area.length], q, room.polygon[(j + 1) % room.polygon.length])))));
}

export function parseBuildingModel(value: unknown): BuildingModel {
  requireValue(record(value), 'Invalid building file.');
  keys(value, ['format', 'version', 'units', 'name', 'storeys', 'stairs']);
  requireValue(value.format === 'PlanScapeBuilding' && value.version === '1.0' && value.units === 'mm' && text(value.name), 'Not a supported PlanScape building.');
  requireValue(Array.isArray(value.storeys) && value.storeys.length >= 1 && value.storeys.length <= 12 && Array.isArray(value.stairs) && value.stairs.length <= 36, 'A building needs 1–12 floors and at most 36 stairs.');
  value.storeys.forEach((s: unknown) => {
    requireValue(record(s), 'Invalid floor.'); keys(s, ['id', 'name', 'elevationMm', 'plan', 'alignment', 'interiors']);
    requireValue(text(s.id) && text(s.name) && finite(s.elevationMm) && Math.abs(s.elevationMm) <= 100000, 'Enter a floor name and a finite elevation within ±100,000 mm.');
    parseStoreyPlan(s.plan);
    if (s.alignment !== undefined) {
      requireValue(record(s.alignment), 'Invalid floor alignment.'); keys(s.alignment, ['offsetMm', 'rotationDegrees']);
      requireValue(point(s.alignment.offsetMm) && [0, 90, 180, 270].includes(s.alignment.rotationDegrees as number), 'Floor alignment needs finite X/Y offsets within ±100,000 mm and a quarter-turn rotation.');
    }
    const aligned = alignedStorey(s as unknown as Storey);
    requireValue([...aligned.plan.rooms.flatMap(r => r.polygon), ...aligned.plan.walls.flatMap(w => [w.start, w.end])].every(point), 'Aligned floor coordinates must remain within ±100,000 mm.');
  });
  const building = value as unknown as BuildingModel;
  unique(building.storeys.map(s => s.id), 'Floor');
  const levels = [...building.storeys].sort((a, b) => a.elevationMm - b.elevationMm);
  levels.forEach((s, i) => {
    if (!i) return;
    const below = levels[i - 1];
    const height = Math.max(below.plan.building.defaultCeilingHeight, ...below.plan.walls.map(w => w.height), ...below.plan.rooms.map(r => r.ceilingHeight ?? below.plan.building.defaultCeilingHeight));
    requireValue(s.elevationMm - below.elevationMm >= height, `“${s.name}” intersects the floor below. Its elevation must be at least ${below.elevationMm + height} mm.`);
  });
  building.stairs.forEach(stair => {
    requireValue(record(stair), 'Invalid stair.'); keys(stair, ['id', 'name', 'lowerStoreyId', 'upperStoreyId', 'origin', 'direction', 'widthMm', 'runMm', 'risers', 'layout', 'turn', 'firstFlightRisers', 'landingDepthMm', 'secondRunMm', 'flightGapMm']);
    requireValue(text(stair.id) && text(stair.name) && point(stair.origin) && [0, 90, 180, 270].includes(stair.direction), 'Invalid stair identity, position or direction.');
    requireValue(finite(stair.widthMm) && stair.widthMm >= 900 && stair.widthMm <= 3000 && finite(stair.runMm) && stair.runMm > 0 && Number.isInteger(stair.risers) && stair.risers >= 2 && stair.risers <= 40, 'Stairs need a 900–3000 mm width and 2–40 risers.');
    requireValue(stair.layout === undefined || ['straight', 'L', 'U'].includes(stair.layout), 'Choose straight, L or U stairs.');
    const turning = stair.layout === 'L' || stair.layout === 'U';
    if (turning) {
      requireValue(stair.turn === 'left' || stair.turn === 'right', 'Choose the stair turn.');
      requireValue(Number.isInteger(stair.firstFlightRisers) && stair.firstFlightRisers! >= 2 && stair.risers - stair.firstFlightRisers! >= 2, 'Each stair flight needs at least two risers.');
      requireValue(finite(stair.landingDepthMm) && stair.landingDepthMm >= Math.max(900, stair.widthMm) && finite(stair.secondRunMm) && stair.secondRunMm > 0, 'Enter a landing depth at least the stair width and a positive second flight run.');
      requireValue(stair.layout === 'U' ? finite(stair.flightGapMm) && stair.flightGapMm >= 150 && stair.flightGapMm <= 3000 : stair.flightGapMm === undefined, 'U stairs need a 150–3000 mm flight gap; L stairs do not use a flight gap.');
    } else requireValue(['turn', 'firstFlightRisers', 'landingDepthMm', 'secondRunMm', 'flightGapMm'].every(k => !(k in stair)), 'Straight stairs cannot include turning-flight fields.');
    const index = levels.findIndex(s => s.id === stair.lowerStoreyId);
    const lower = levels[index], upper = levels[index + 1];
    requireValue(lower && upper && upper.id === stair.upperStoreyId, 'Stairs must connect adjacent floors, from lower to upper.');
    const rise = (upper.elevationMm - lower.elevationMm) / stair.risers;
    requireValue(rise >= 100 && rise <= 200 && (turning ? stair.runMm / stair.firstFlightRisers! >= 250 && stair.secondRunMm! / (stair.risers - stair.firstFlightRisers!) >= 250 : stair.runMm / stair.risers >= 250), 'Use 100–200 mm per riser and at least 250 mm per tread. These are supported geometry limits, not a building-code certificate.');
    requireValue(stairFootprint(stair, 900).every(point), 'Stair coordinates must remain within ±100,000 mm.');
    for (const storey of [alignedStorey(lower), alignedStorey(upper)]) {
      const room = stairRoom(storey, stair);
      requireValue(room, `“${stair.name}” needs its full footprint and 900 mm clear landings inside one room on “${storey.name}”.`);
      const areas = stairClearanceAreas(stair);
      requireValue(!storey.plan.rooms.some(other => other.id !== room.id && areas.some(area => polygonsTouch(area, other.polygon))), `“${stair.name}” overlaps another room on “${storey.name}”. Resolve overlapping room footprints first.`);
      requireValue(!storey.plan.walls.some(w => {
        const dx = w.end[0] - w.start[0], dy = w.end[1] - w.start[1], len = Math.hypot(dx, dy);
        const nx = -dy / len * w.thickness / 2, ny = dx / len * w.thickness / 2;
        return areas.some(area => polygonsTouch(area, [[w.start[0] + nx, w.start[1] + ny], [w.end[0] + nx, w.end[1] + ny], [w.end[0] - nx, w.end[1] - ny], [w.start[0] - nx, w.start[1] - ny]]));
      }), `“${stair.name}” or its landings intersect a wall on “${storey.name}”.`);
    }
  });
  unique(building.stairs.map(s => s.id), 'Stair');
  building.stairs.forEach((a, i) => building.stairs.slice(i + 1).forEach(b => {
    if ([a.lowerStoreyId, a.upperStoreyId].some(id => [b.lowerStoreyId, b.upperStoreyId].includes(id))) requireValue(!stairClearanceAreas(a).some(area => stairClearanceAreas(b).some(other => polygonsTouch(area, other))), 'Stairwells, guards and landings on a shared floor must not overlap.');
  }));
  building.storeys.forEach(s => validateStoreyInteriors(building, s));
  return building;
}

export function rectangularStorey(id: string, name: string, elevationMm: number, widthMm: number, depthMm: number, heightMm: number): Storey {
  requireValue([widthMm, depthMm, heightMm].every(finite) && widthMm >= 2000 && depthMm >= 2000 && widthMm <= 100000 && depthMm <= 100000, 'Enter room width/depth between 2000 and 100,000 mm.');
  const polygon: readonly Point2D[] = [[0, 0], [widthMm, 0], [widthMm, depthMm], [0, depthMm]];
  return { id, name, elevationMm, plan: { version: '1.0', units: 'mm', building: { name, defaultCeilingHeight: heightMm }, source: { kind: 'fixture', scaleStatus: 'estimated', scaleEvidence: 'User-authored concept dimensions; not measured from a source drawing.' }, rooms: [{ id: 'room', name, polygon, floorElevation: 0, ceilingHeight: heightMm }], walls: polygon.map((p, i) => ({ id: `wall-${i}`, start: p, end: polygon[(i + 1) % 4], thickness: 150, height: heightMm })), doors: [], wallOpenings: [], windows: [], vents: [], diagnostics: [] } };
}
export function exampleBuilding(layout: 'straight' | 'L' | 'U' = 'straight'): BuildingModel {
  if (layout === 'straight') return parseBuildingModel(structuredClone(example));
  const base = structuredClone(example);
  return parseBuildingModel({ ...base, name: `Two-floor ${layout}-stair concept · example dimensions`, stairs: base.stairs.map(stair => ({ ...stair, name: `${layout}-shaped stairs`, layout, runMm: 2400, firstFlightRisers: 9, landingDepthMm: 1200, secondRunMm: 2400, turn: 'right', ...(layout === 'U' ? { flightGapMm: 300 } : {}) })) });
}
