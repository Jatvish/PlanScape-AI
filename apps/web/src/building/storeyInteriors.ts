import type { Point2D, Room } from '../domain/floorPlan';
import { isPointStrictlyInsideRoom } from '../geometry/playerSpawn';
import { isRectangularRoom } from '../geometry/roomInteriorPoint';
import { getCeilingFeaturePlanPosition } from '../interiors/ceilingEditing';
import { getCeilingFeatureDesign, validateCeilingState, type CeilingState } from '../interiors/ceilingTypes';
import { parseFurnitureItems, getInteriorDesign, getFurnitureCatalogEntry, type FurnitureItem } from '../interiors/interiorTypes';
import { parseFloorFinishState, type FloorFinishState } from '../interiors/floorFinishTypes';
import { parseWallFinishState, validateWallFinishStateForWalls, type WallFinishState } from '../interiors/wallFinishTypes';
import { polygonsTouch, segmentsCross, type BuildingModel, type Storey } from './buildingModel';
import { stairClearanceAreas, stairFootprint } from './buildingLayout';

/** Decoration uses source-plan coordinates; it never becomes structural evidence. */
export interface StoreyInteriors {
  readonly furnitureItems: readonly FurnitureItem[];
  readonly wallFinishes: WallFinishState;
  readonly floorFinishes: FloorFinishState;
  readonly ceilings: CeilingState;
}
export const EMPTY_STOREY_INTERIORS: StoreyInteriors = { furnitureItems: [], wallFinishes: { regions: [], dividers: [] }, floorFinishes: { assignments: [] }, ceilings: { features: [] } };

export function storeyLocalPoint(storey: Storey, point: Point2D): Point2D {
  const [x, y] = [point[0] - (storey.alignment?.offsetMm[0] ?? 0), point[1] - (storey.alignment?.offsetMm[1] ?? 0)];
  switch (storey.alignment?.rotationDegrees ?? 0) {
    case 90: return [y, -x]; case 180: return [-x, -y]; case 270: return [-y, x]; default: return [x, y];
  }
}
export function storeyStairAreas(building: BuildingModel, storey: Storey, clearance = true): readonly (readonly Point2D[])[] {
  return building.stairs.filter(s => s.lowerStoreyId === storey.id || s.upperStoreyId === storey.id)
    .flatMap(s => clearance ? stairClearanceAreas(s) : [stairFootprint(s)]).map(p => p.map(q => storeyLocalPoint(storey, q)));
}
export function storeyFloorHoles(building: BuildingModel, storey: Storey): ReadonlyMap<string, readonly (readonly Point2D[])[]> {
  const holes = building.stairs.filter(s => s.upperStoreyId === storey.id).map(s => stairFootprint(s).map(p => storeyLocalPoint(storey, p)));
  return new Map(storey.plan.rooms.map(r => [r.id, holes.filter(p => isPointStrictlyInsideRoom(p[0], r))]));
}
export function furnitureFootprint(item: FurnitureItem): readonly Point2D[] {
  const sideways = item.rotationDegrees === 90 || item.rotationDegrees === 270;
  const x = (sideways ? item.bounds.depth : item.bounds.width) / 2, y = (sideways ? item.bounds.width : item.bounds.depth) / 2;
  return [[-x, -y], [x, -y], [x, y], [-x, y]].map(([a, b]) => [item.position[0] + a, item.position[1] + b] as Point2D);
}
function contained(polygon: readonly Point2D[], room: Room): boolean {
  return polygon.every(p => isPointStrictlyInsideRoom(p, room)) && !polygon.some((p, i) => room.polygon.some((q, j) => segmentsCross(p, polygon[(i + 1) % polygon.length], q, room.polygon[(j + 1) % room.polygon.length])));
}
function requireValue(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(message); }
function object(value: unknown): Record<string, unknown> { requireValue(value && typeof value === 'object' && !Array.isArray(value), 'Invalid floor interiors.'); return value as Record<string, unknown>; }
function fields(value: unknown, allowed: readonly string[]) { const raw = object(value); requireValue(Object.keys(raw).every(k => allowed.includes(k)), 'Unknown interior field.'); return raw; }
function list(value: unknown): readonly unknown[] { requireValue(Array.isArray(value) && value.length <= 500, 'Interior collections must contain at most 500 entries.'); return value; }

/** Existing forgiving apartment migrations must not silently discard building-file edits. */
export function parseStoreyInteriors(value: unknown, storey: Storey): StoreyInteriors {
  const raw = object(value);
  requireValue(Object.keys(raw).length === 4 && ['furnitureItems', 'wallFinishes', 'floorFinishes', 'ceilings'].every(k => k in raw), 'Floor interiors need furnitureItems, wallFinishes, floorFinishes and ceilings.');
  list(raw.furnitureItems).forEach(v => { const item = fields(v, ['id', 'kind', 'designId', 'bounds', 'elevation', 'position', 'rotationDegrees', 'playerCollision', 'screenSizeInches']);
    requireValue(typeof item.elevation === 'number' && Number.isFinite(item.elevation) && item.elevation >= 0 && item.playerCollision === false, 'Furniture needs a non-negative elevation and playerCollision=false.');
    const bounds = fields(item.bounds, ['width', 'height', 'depth']); requireValue(Object.values(bounds).every(n => typeof n === 'number' && n > 0 && n <= 100000), 'Invalid furniture bounds.');
    requireValue(typeof item.designId === 'string' && getInteriorDesign(item.designId as FurnitureItem['designId']).id === item.designId, 'Unknown furniture finish.'); requireValue(typeof item.kind === 'string' && getFurnitureCatalogEntry(item.kind as FurnitureItem['kind']).kind === item.kind, 'Unknown furniture kind.'); });
  const furnitureItems = parseFurnitureItems(raw.furnitureItems);
  const floorRows = list(fields(raw.floorFinishes, ['assignments']).assignments);
  floorRows.forEach(v => { const a = fields(v, ['roomId', 'finishId', 'config']); if (a.config !== undefined) fields(a.config, ['widthMm', 'lengthMm', 'units', 'rotation', 'groutMm', 'groutColor', 'layout', 'finish']); });
  requireValue(new Set(floorRows.map(v => object(v).roomId)).size === floorRows.length && floorRows.every(v => storey.plan.rooms.some(r => r.id === object(v).roomId)), 'Floor finishes must reference unique rooms on this floor.');
  const floorFinishes = parseFloorFinishState(raw.floorFinishes);
  const wallRaw = fields(raw.wallFinishes, ['regions', 'dividers']);
  list(wallRaw.regions).forEach(v => fields(v, ['id', 'wallId', 'side', 'finishId', 'uStartMm', 'uEndMm', 'vStartMm', 'vEndMm']));
  list(wallRaw.dividers).forEach(v => fields(v, ['id', 'wallId', 'side', 'orientation', 'offsetMm']));
  const wallFinishes = parseWallFinishState(raw.wallFinishes); validateWallFinishStateForWalls(wallFinishes, storey.plan.walls);
  const features = list(fields(raw.ceilings, ['features']).features);
  features.forEach(v => { const f = fields(v, ['id', 'roomId', 'featureId', 'dropMm', 'position', 'rotationDegrees', 'light']); if (f.light !== undefined) fields(f.light, ['enabled', 'brightnessPercent', 'temperatureKelvin']); });
  const ceilings = validateCeilingState(raw.ceilings, storey.plan.rooms);
  requireValue(features.length === ceilings.features.length && features.every(v => ceilings.features.some(f => object(v).id === f.id)), 'Invalid or duplicate ceiling fixture, room or mounting point.');
  return { furnitureItems, wallFinishes, floorFinishes, ceilings };
}

export function validateStoreyInteriors(building: BuildingModel, storey: Storey): void {
  if (storey.interiors === undefined) return;
  const state = parseStoreyInteriors(storey.interiors, storey);
  const routes = storeyStairAreas(building, storey);
  for (const item of state.furnitureItems) {
    const footprint = furnitureFootprint(item);
    const room = storey.plan.rooms.find(r => contained(footprint, r));
    requireValue(room, 'Keep the whole furniture footprint inside a room.');
    requireValue(item.elevation + item.bounds.height <= (room.ceilingHeight ?? storey.plan.building.defaultCeilingHeight), 'Furniture must fit below this room’s ceiling.');
    requireValue(!routes.some(p => polygonsTouch(p, footprint)), 'Keep furniture clear of the stairs and their entry and exit landings.');
    requireValue(!storey.plan.walls.some(w => polygonsTouch(footprint, wallFootprint(w.start, w.end, w.thickness))), 'Keep furniture clear of structural walls.');
  }
  for (const feature of state.ceilings.features) {
    const room = storey.plan.rooms.find(r => r.id === feature.roomId)!;
    const position = getCeilingFeaturePlanPosition(feature, room);
    requireValue(feature.dropMm < (room.ceilingHeight ?? storey.plan.building.defaultCeilingHeight), 'A ceiling fixture must stay above the floor.');
    requireValue(getCeilingFeatureDesign(feature.featureId).family !== 'false_ceiling' || isRectangularRoom(room), 'Fitted false ceilings need a rectangular room.');
    requireValue(getCeilingFeatureDesign(feature.featureId).family === 'false_ceiling' || feature.position, 'Point fixtures need an explicit mounting point.');
    // Room-wide panels could cover a structural opening; point fixtures remain freely positionable elsewhere.
    requireValue(getCeilingFeatureDesign(feature.featureId).family !== 'false_ceiling' || !routes.some(p => polygonsTouch(p, room.polygon)), 'Room-wide false ceilings are unavailable in rooms with stairs. Choose a fan or chandelier away from the stair route.');
    const exclusion: readonly Point2D[] = [[position[0] - 650, position[1] - 650], [position[0] + 650, position[1] - 650], [position[0] + 650, position[1] + 650], [position[0] - 650, position[1] + 650]];
    requireValue(!routes.some(p => polygonsTouch(p, exclusion)), 'Keep ceiling fixtures at least 650 mm from the stair route and landings.');
  }
}
function wallFootprint(a: Point2D, b: Point2D, thickness: number): readonly Point2D[] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const x = -(b[1] - a[1]) / length * thickness / 2, y = (b[0] - a[0]) / length * thickness / 2;
  return [[a[0] + x, a[1] + y], [b[0] + x, b[1] + y], [b[0] - x, b[1] - y], [a[0] - x, a[1] - y]];
}

/** Decoration changes reuse the accepted structural meshes and capsule colliders. */
export function buildingStructureKey(building: BuildingModel): string {
  return JSON.stringify({ ...building, storeys: building.storeys.map(s => ({ ...s, interiors: undefined })) });
}
