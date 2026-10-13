import { describe, expect, it } from 'vitest';
import { goldenApartment } from '../fixtures/goldenApartment';
import { buildBuildingGeometry, buildingSpawn, surfaceWithHoles } from './buildingGeometry';
import { exampleBuilding, parseBuildingModel, parseStoreyPlan, stairFootprint, type BuildingModel } from './buildingModel';

describe('multi-storey document boundary', () => {
  it('round-trips the shared example, preserving source dimensions and scoped IDs', () => {
    const building = exampleBuilding(), frozen = JSON.stringify(building);
    expect(parseBuildingModel(JSON.parse(frozen))).toEqual(building);
    buildBuildingGeometry(building);
    expect(JSON.stringify(building)).toBe(frozen);
    expect(parseStoreyPlan(goldenApartment)).toBe(goldenApartment);
  });
  const changes: [string, (b: BuildingModel) => unknown][] = [
    ['unknown fields', b => ({ ...b, invented: true })],
    ['nonfinite elevation', b => ({ ...b, storeys: [{ ...b.storeys[0], elevationMm: NaN }] })],
    ['vertical overlap', b => ({ ...b, storeys: [b.storeys[0], { ...b.storeys[1], elevationMm: 2900 }] })],
    ['duplicate floors', b => ({ ...b, storeys: [b.storeys[0], b.storeys[0]] })],
    ['missing target', b => ({ ...b, stairs: [{ ...b.stairs[0], upperStoreyId: 'missing' }] })],
    ['reversed connection', b => ({ ...b, stairs: [{ ...b.stairs[0], lowerStoreyId: 'upper', upperStoreyId: 'ground' }] })],
    ['steep risers', b => ({ ...b, stairs: [{ ...b.stairs[0], risers: 10 }] })],
    ['short treads', b => ({ ...b, stairs: [{ ...b.stairs[0], runMm: 1500 }] })],
    ['fractional count', b => ({ ...b, stairs: [{ ...b.stairs[0], risers: 17.5 }] })],
    ['invalid direction', b => ({ ...b, stairs: [{ ...b.stairs[0], direction: 45 }] })],
    ['outside landing', b => ({ ...b, stairs: [{ ...b.stairs[0], origin: [2500, 500] }] })],
    ['overlapping stairwells', b => ({ ...b, stairs: [b.stairs[0], { ...b.stairs[0], id: 'copy' }] })],
    ['unknown source scale', b => ({ ...b, storeys: [{ ...b.storeys[0], plan: { ...b.storeys[0].plan, source: { kind: 'fixture', scaleStatus: 'unknown' } } }] })],
    ['split-level room', b => ({ ...b, stairs: [], storeys: [{ ...b.storeys[0], plan: { ...b.storeys[0].plan, rooms: [{ ...b.storeys[0].plan.rooms[0], floorElevation: 100 }] } }] })],
    ['extreme coordinate', b => ({ ...b, stairs: [{ ...b.stairs[0], origin: [1e30, 10] }] })],
  ];
  it.each(changes)('rejects %s without mutating the current building', (_, change) => {
    const building = exampleBuilding(), before = JSON.stringify(building);
    expect(() => parseBuildingModel(change(building))).toThrow(); expect(JSON.stringify(building)).toBe(before);
  });
  it('rejects an internal wall even if all landing corners fit in the room', () => {
    const b = exampleBuilding(), s = b.storeys[0];
    expect(() => parseBuildingModel({ ...b, storeys: [{ ...s, plan: { ...s.plan, walls: [...s.plan.walls, { id: 'partition', start: [2000, 4000], end: [3000, 4000], height: 3000, thickness: 150 }] } }, b.storeys[1]] })).toThrow(/wall/);
  });
  it('rejects another room covering the stairwell, which would leave an uncut floor', () => {
    const b = exampleBuilding(), s = b.storeys[1];
    expect(() => parseBuildingModel({ ...b, storeys: [b.storeys[0], { ...s, plan: { ...s.plan, rooms: [...s.plan.rooms, { ...s.plan.rooms[0], id: 'overlap' }] } }] })).toThrow(/another room/);
  });
  it('rejects a concave notch across the stair area, despite contained corners', () => {
    const b = exampleBuilding(), s = b.storeys[0];
    const polygon = [[0, 0], [8000, 0], [8000, 4000], [2200, 4000], [2200, 4500], [8000, 4500], [8000, 9000], [0, 9000]];
    expect(() => parseBuildingModel({ ...b, storeys: [{ ...s, plan: { ...s.plan, rooms: [{ ...s.plan.rooms[0], polygon }] } }, b.storeys[1]] })).toThrow(/footprint/);
  });
});

describe('deterministic building geometry', () => {
  it('cuts exactly one stair footprint out of the upper floor and lower ceiling', () => {
    const building = exampleBuilding(), geometry = buildBuildingGeometry(building);
    const area = (id: string) => {
      const s = geometry.surfaces.find(s => s.id === id)!; let total = 0;
      for (let i = 0; i < s.indices.length; i += 3) {
        const [a, b, c] = [s.indices[i], s.indices[i + 1], s.indices[i + 2]].map(n => [s.vertices[n * 3], s.vertices[n * 3 + 2]]);
        total += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
      } return total;
    };
    expect(area('upper/room/floor')).toBeCloseTo(72 - 1.2 * 4.8, 5);
    expect(area('ground/room/ceiling')).toBeCloseTo(72 - 1.2 * 4.8, 5);
    expect(area('ground/room/floor')).toBeCloseTo(72);
    expect(area('upper/room/ceiling')).toBeCloseTo(72);
    expect(buildBuildingGeometry(building)).toEqual(geometry);
    const steps = geometry.boxes.filter(b => b.kind === 'step');
    expect(steps).toHaveLength(18);
    expect(steps.at(-1)!.position[1] + steps.at(-1)!.dimensions[1] / 2).toBeCloseTo(3);
    expect(geometry.boxes.filter(b => b.storeyId === 'upper' && b.kind === 'wall').every(b => b.position[1] === 4.5)).toBe(true);
  });
  it('supports reversed polygon winding without changing opening area/indices count', () => {
    const b = exampleBuilding(), s = b.storeys[1], room = s.plan.rooms[0];
    const a = surfaceWithHoles(s, room, [stairFootprint(b.stairs[0])], false);
    const reverse = surfaceWithHoles(s, { ...room, polygon: [...room.polygon].reverse() }, [stairFootprint(b.stairs[0])], false);
    expect(reverse.indices.length).toBe(a.indices.length);
  });
  it('spawns on the selected floor, rejects voids/steps and wall edges', () => {
    const b = exampleBuilding();
    expect(buildingSpawn(b, 'upper', [5000, 5000]).worldFloorPosition).toEqual([5, 3, 5]);
    for (const id of ['ground', 'upper']) expect(() => buildingSpawn(b, id, [2500, 4000])).toThrow(/stairs/);
    expect(() => buildingSpawn(b, 'upper', [100, 5000])).toThrow(/clearance/);
  });
});
