import { describe, expect, it } from 'vitest';
import type { Point2D } from '../domain/floorPlan';
import { ShapeGeometry } from 'three';
import { exampleBuilding, parseBuildingModel, rectangularStorey, type BuildingModel } from './buildingModel';
import { createFurnitureItem } from '../interiors/interiorTypes';
import { addCeilingFixture } from '../interiors/ceilingEditing';
import { assignFloorFinish, defaultFlooringConfig } from '../interiors/floorFinishTypes';
import { finishedFloorShape } from '../geometry/roomGeometry';
import { EMPTY_STOREY_INTERIORS, buildingStructureKey, storeyFloorHoles, storeyLocalPoint, type StoreyInteriors } from './storeyInteriors';
import { buildBuildingGeometry } from './buildingGeometry';

function furnished(building = exampleBuilding(), point: Point2D = [6000, 4000]): BuildingModel {
  const furnitureItems = [createFurnitureItem('single_bed', point, [])];
  return { ...building, storeys: building.storeys.map(s => ({ ...s, interiors: { ...structuredClone(EMPTY_STOREY_INTERIORS), furnitureItems } })) };
}
function replace(state: Partial<StoreyInteriors>, building = furnished()): BuildingModel {
  return { ...building, storeys: building.storeys.map((s, i) => i ? s : { ...s, interiors: { ...s.interiors!, ...state } }) };
}
describe('per-floor interiors', () => {
  it('keeps structural rendering stable during edits and invalidates it for changed floor geometry', () => {
    const before = exampleBuilding(), decorated = furnished(before);
    expect(buildingStructureKey(decorated)).toBe(buildingStructureKey(before));
    expect(buildingStructureKey({ ...decorated, storeys: decorated.storeys.map(s => ({ ...s, elevationMm: s.elevationMm + 10 })) })).not.toBe(buildingStructureKey(before));
  });
  it('saves distinct local decorations and permits the same IDs on different floors', () => {
    const input = furnished(); const original = JSON.stringify(input);
    const parsed = parseBuildingModel(JSON.parse(original));
    expect(parsed.storeys[0].interiors?.furnitureItems[0].id).toBe(parsed.storeys[1].interiors?.furnitureItems[0].id);
    expect(JSON.stringify(input)).toBe(original);
    expect(buildBuildingGeometry(parsed)).toEqual(buildBuildingGeometry(exampleBuilding()));
  });
  it('retains legacy building documents with no decorations', () => expect(parseBuildingModel(exampleBuilding()).storeys[0].interiors).toBeUndefined());
  it.each([null, {}, { ...EMPTY_STOREY_INTERIORS, extra: true }])('rejects malformed metadata without migration loss: %j', value => {
    const data = exampleBuilding(); expect(() => parseBuildingModel({ ...data, storeys: data.storeys.map(s => ({ ...s, interiors: value })) })).toThrow();
  });
  it.each([[2500, 4200], [2500, 1000], [2500, 7300], [200, 4000]])('rejects stairs, landings and wall overlap at %j', (x, y) => expect(() => parseBuildingModel(furnished(exampleBuilding(), [x, y]))).toThrow());
  it('uses the whole rotated furniture footprint and height', () => {
    const item = furnished().storeys[0].interiors!.furnitureItems[0];
    expect(() => parseBuildingModel(replace({ furnitureItems: [{ ...item, position: [7400, 4000], rotationDegrees: 90 }] }))).toThrow();
    expect(() => parseBuildingModel(replace({ furnitureItems: [{ ...item, elevation: 2500 }] }))).toThrow();
  });
  it('rejects concave notches that corners alone miss', () => {
    const s = rectangularStorey('floor', 'Floor', 0, 8000, 9000, 3000);
    const room = { ...s.plan.rooms[0], polygon: [[0, 0], [8000, 0], [8000, 9000], [6000, 9000], [6000, 3000], [5500, 3000], [5500, 9000], [0, 9000]] as const };
    const b: BuildingModel = { format: 'PlanScapeBuilding', version: '1.0', units: 'mm', name: 'Notch', storeys: [{ ...s, plan: { ...s.plan, walls: [], rooms: [room] } }], stairs: [] };
    expect(() => parseBuildingModel(furnished(b, [5750, 4500]))).toThrow();
  });
  it('stores flooring, paint, fixture positions and lamp settings without changing plans', () => {
    const b = furnished(), s = b.storeys[0];
    const ceilings = addCeilingFixture(s.interiors!.ceilings, s.plan.rooms[0], 'ring-chandelier', 600, [6000, 6500]);
    const next = replace({ ceilings, floorFinishes: assignFloorFinish(EMPTY_STOREY_INTERIORS.floorFinishes, 'room', 'default', defaultFlooringConfig('default')) });
    expect(parseBuildingModel(next).storeys[0].plan).toEqual(exampleBuilding().storeys[0].plan);
    expect(parseBuildingModel(JSON.parse(JSON.stringify(next))).storeys[0].interiors?.ceilings).toEqual(ceilings);
  });
  it('rejects a ceiling over the stairs and fitted panels in a stair room', () => {
    const s = furnished().storeys[0];
    for (const id of ['ring-chandelier', 'floating-island'] as const) {
      const ceilings = addCeilingFixture(s.interiors!.ceilings, s.plan.rooms[0], id, 200, [2500, 4200]);
      expect(() => parseBuildingModel(replace({ ceilings }))).toThrow();
    }
  });
  it('rejects missing room references, duplicate assignments and silently migrated fixtures', () => {
    expect(() => parseBuildingModel(replace({ floorFinishes: { assignments: [{ roomId: 'absent', finishId: 'default' }] } }))).toThrow();
    expect(() => parseBuildingModel(replace({ floorFinishes: { assignments: [{ roomId: 'room', finishId: 'default' }, { roomId: 'room', finishId: 'default' }] } }))).toThrow();
    expect(() => parseBuildingModel(replace({ ceilings: { features: [{ id: 'old', roomId: 'room', featureId: 'ring-chandelier', dropMm: 200 }] } }))).toThrow();
  });
  it.each([0, 90, 180, 270] as const)('inverts floor alignment %i without changing source coordinates', rotationDegrees => {
    const s = { ...exampleBuilding().storeys[0], alignment: { offsetMm: [8000, 9000] as const, rotationDegrees } };
    const p = [6000, 4000] as const;
    const rotated = { 0: p, 90: [-4000, 6000], 180: [-6000, -4000], 270: [4000, -6000] }[rotationDegrees];
    expect(storeyLocalPoint(s, [rotated[0] + 8000, rotated[1] + 9000])).toEqual(p);
  });
  it.each(['straight', 'L', 'U'] as const)('floor finishes retain exact %s stair holes', layout => {
    const b = exampleBuilding(layout), s = b.storeys[1], room = s.plan.rooms[0];
    const holes = storeyFloorHoles(b, s).get(room.id)!;
    const geometry = new ShapeGeometry(finishedFloorShape(room, holes));
    const position = geometry.getAttribute('position'), indices = geometry.index!;
    let area = 0;
    for (let i = 0; i < indices.count; i += 3) {
      const [a, c, d] = [indices.getX(i), indices.getX(i + 1), indices.getX(i + 2)];
      area += Math.abs((position.getX(c) - position.getX(a)) * (position.getY(d) - position.getY(a)) - (position.getY(c) - position.getY(a)) * (position.getX(d) - position.getX(a))) / 2;
    }
    const holeArea = Math.abs(holes[0].reduce((sum, p, i, points) => { const q = points[(i + 1) % points.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2e6;
    expect(area).toBeCloseTo(72 - holeArea, 5); geometry.dispose();
  });
});
