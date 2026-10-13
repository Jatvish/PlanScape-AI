import { describe, expect, it } from 'vitest';
import type { Point2D } from '../domain/floorPlan';
import { isPointStrictlyInsideRoom } from '../geometry/playerSpawn';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import {
  alignedStorey,
  exampleBuilding,
  parseBuildingModel,
  rectangularStorey,
  stairFootprint,
  type BuildingModel,
  type StraightStair,
} from './buildingModel';

function turningBuilding(layout: 'L' | 'U' = 'L', turn: 'left' | 'right' = 'right', direction: StraightStair['direction'] = 0): BuildingModel {
  const stair: StraightStair = {
    id: 'turning', name: 'Turning stairs', lowerStoreyId: 'ground', upperStoreyId: 'upper',
    origin: [6000, 6000], direction, widthMm: 1200, runMm: 2400, risers: 18,
    layout, turn, firstFlightRisers: 9, secondRunMm: 2400, landingDepthMm: 1200,
    ...(layout === 'U' ? { flightGapMm: 150 } : {}),
  };
  return { format: 'PlanScapeBuilding', version: '1.0', units: 'mm', name: 'Turning concept',
    storeys: [rectangularStorey('ground', 'Ground', 0, 12000, 12000, 3000), rectangularStorey('upper', 'Upper', 3000, 12000, 12000, 3000)],
    stairs: [stair] };
}

function area(polygon: readonly Point2D[]): number {
  return Math.abs(polygon.reduce((sum, [x, y], i) => {
    const next = polygon[(i + 1) % polygon.length]; return sum + x * next[1] - next[0] * y;
  }, 0)) / 2;
}

describe('floor alignment document boundary', () => {
  it.each([
    [0, [9200, -800]], [90, [1200, 7200]], [180, [-6800, -800]], [270, [1200, -8800]],
  ] as const)('preserves source measurements and opening locations after %i° alignment', (rotationDegrees, expectedCorner) => {
    const original = exampleBuilding().storeys[0];
    const plan = { ...original.plan,
      doors: [{ id: 'door', wallId: 'wall-0', offset: 1234, width: 900, height: 2100, sillHeight: 0 }],
      wallOpenings: [{ id: 'passage', wallId: 'wall-1', offset: 1567, width: 1000, height: 2000, sillHeight: 0 }],
      windows: [{ id: 'window', wallId: 'wall-2', offset: 2100, width: 1200, height: 1200, sillHeight: 900 }],
      vents: [{ id: 'vent', wallId: 'wall-3', offset: 1700, width: 600, height: 450, sillHeight: 1800 }],
    };
    const storey = { ...original, plan, alignment: { offsetMm: [1200, -800] as const, rotationDegrees } };
    const before = JSON.stringify(storey), aligned = alignedStorey(storey);
    expect(JSON.stringify(storey)).toBe(before);
    expect(aligned.plan.rooms[0].polygon[0]).toEqual([1200, -800]);
    expect(aligned.plan.rooms[0].polygon[1]).toEqual(expectedCorner);
    expect(area(aligned.plan.rooms[0].polygon)).toBe(72_000_000);
    for (const [index, wall] of aligned.plan.walls.entries()) {
      const source = plan.walls[index];
      expect(Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])).toBe(Math.hypot(source.end[0] - source.start[0], source.end[1] - source.start[1]));
      expect(wall.height).toBe(source.height); expect(wall.thickness).toBe(source.thickness);
    }
    for (const key of ['doors', 'wallOpenings', 'windows', 'vents'] as const) expect(aligned.plan[key]).toEqual(plan[key]);
    expect(aligned.plan.source).toEqual(plan.source);
    const originalOpenings = segmentFloorPlanWalls(plan).openings;
    const movedOpenings = segmentFloorPlanWalls(aligned.plan).openings;
    for (const [index, opening] of movedOpenings.entries()) {
      const source = originalOpenings[index], [x, y] = [source.position[0], source.position[2]];
      const rotated: Point2D = rotationDegrees === 0 ? [x, y] : rotationDegrees === 90 ? [-y, x] : rotationDegrees === 180 ? [-x, -y] : [y, -x];
      expect(opening.position[0]).toBeCloseTo(rotated[0] + 1.2);
      expect(opening.position[2]).toBeCloseTo(rotated[1] - 0.8);
      expect(opening.position[1]).toBe(source.position[1]);
      expect(opening.dimensions).toEqual(source.dimensions);
    }
  });

  it('round-trips an aligned building and validates stairs against the placed floor', () => {
    const source = exampleBuilding(), upper = source.storeys[1];
    const aligned = { ...source, storeys: [source.storeys[0], { ...upper, alignment: { offsetMm: [9000, 0], rotationDegrees: 90 } }] };
    const accepted = parseBuildingModel(JSON.parse(JSON.stringify(aligned)));
    expect(accepted).toEqual(aligned); expect(accepted.storeys[1].plan).toEqual(upper.plan);
    expect(() => parseBuildingModel({ ...aligned, storeys: [source.storeys[0], { ...upper, alignment: { offsetMm: [0, 0], rotationDegrees: 90 } }] })).toThrow(/footprint/);
    expect(JSON.stringify(source)).toBe(JSON.stringify(exampleBuilding()));
  });

  it('detects a wall that intersects stairs only after floor alignment', () => {
    const building = turningBuilding(), upper = building.storeys[1];
    const wall = { id: 'aligned-partition', start: [8500, 4000], end: [8500, 5000], height: 3000, thickness: 150 };
    const imported = { ...upper, plan: { ...upper.plan, walls: [...upper.plan.walls, wall] } };
    expect(() => parseBuildingModel({ ...building, storeys: [building.storeys[0], imported] })).not.toThrow();
    expect(() => parseBuildingModel({ ...building, storeys: [building.storeys[0], { ...imported, alignment: { offsetMm: [12000, 0], rotationDegrees: 90 } }] })).toThrow(/wall/);
  });

  it.each([
    { offsetMm: [0, 0], rotationDegrees: 45 },
    { offsetMm: [0, 0], rotationDegrees: '90' },
    { offsetMm: [0, 0] },
    { offsetMm: [NaN, 0], rotationDegrees: 0 },
    { offsetMm: [100001, 0], rotationDegrees: 0 },
    { offsetMm: [0, 0, 0], rotationDegrees: 0 },
    { offsetMm: [0, 0], rotationDegrees: 0, scale: 2 },
  ])('rejects an invalid transform %j', alignment => {
    const building = exampleBuilding();
    expect(() => parseBuildingModel({ ...building, stairs: [], storeys: [{ ...building.storeys[0], alignment }] })).toThrow();
  });
});

describe('turning stairs document boundary', () => {
  it('keeps legacy straight documents unchanged when reopened', () => {
    const legacy = exampleBuilding();
    expect(parseBuildingModel(JSON.parse(JSON.stringify(legacy)))).toEqual(legacy);
    expect(stairFootprint(legacy.stairs[0])).toHaveLength(4);
  });

  it('rejects turning fields on straight stairs and a return-flight gap on L stairs', () => {
    const legacy = exampleBuilding();
    for (const change of [{ turn: 'right' }, { firstFlightRisers: 9 }, { secondRunMm: 2400 }, { landingDepthMm: 1200 }, { flightGapMm: 150 }]) {
      expect(() => parseBuildingModel({ ...legacy, stairs: [{ ...legacy.stairs[0], ...change }] })).toThrow();
    }
    const lShape = turningBuilding();
    expect(() => parseBuildingModel({ ...lShape, stairs: [{ ...lShape.stairs[0], flightGapMm: 150 }] })).toThrow();
  });

  const orientations = (['L', 'U'] as const).flatMap(layout => (['left', 'right'] as const).flatMap(turn => ([0, 90, 180, 270] as const).map(direction => ({ layout, turn, direction }))));
  it.each(orientations)('round-trips $layout/$turn/$direction with a correctly sized union outline', ({ layout, turn, direction }) => {
    const building = turningBuilding(layout, turn, direction), before = JSON.stringify(building);
    expect(parseBuildingModel(JSON.parse(before))).toEqual(building);
    const footprint = stairFootprint(building.stairs[0]);
    expect(area(footprint)).toBe(layout === 'L' ? 7_200_000 : 8_820_000);
    expect(new Set(footprint.map(p => p.join(','))).size).toBe(footprint.length);
    expect(footprint.every(p => isPointStrictlyInsideRoom(p, building.storeys[0].plan.rooms[0]))).toBe(true);
    expect(JSON.stringify(building)).toBe(before);
  });

  it('keeps the gap between U flights open while joining them at the landing', () => {
    const building = turningBuilding('U'), room = { ...building.storeys[0].plan.rooms[0], polygon: stairFootprint(building.stairs[0]) };
    expect(isPointStrictlyInsideRoom([6000, 7200], room)).toBe(true);
    expect(isPointStrictlyInsideRoom([7350, 7200], room)).toBe(true);
    expect(isPointStrictlyInsideRoom([6675, 9000], room)).toBe(true);
    expect(isPointStrictlyInsideRoom([6675, 7200], room)).toBe(false);
  });

  const invalid: [string, Record<string, unknown>][] = [
    ['missing turn', { turn: undefined }], ['invalid turn', { turn: 'clockwise' }],
    ['unknown layout', { layout: 'spiral' }], ['missing flight split', { firstFlightRisers: undefined }],
    ['fractional flight split', { firstFlightRisers: 8.5 }], ['one lower riser', { firstFlightRisers: 1 }],
    ['one upper riser', { firstFlightRisers: 17 }], ['missing second run', { secondRunMm: undefined }],
    ['negative second run', { secondRunMm: -100 }], ['short second treads', { secondRunMm: 2200 }],
    ['short first treads', { runMm: 2200 }], ['missing landing', { landingDepthMm: undefined }],
    ['narrow landing', { landingDepthMm: 1199 }], ['nonfinite landing', { landingDepthMm: Infinity }],
    ['missing return-flight gap', { layout: 'U', flightGapMm: undefined }],
    ['narrow return-flight gap', { layout: 'U', flightGapMm: 149 }],
    ['extreme return-flight gap', { layout: 'U', flightGapMm: 3001 }],
  ];
  it.each(invalid)('rejects %s without changing the document', (_, change) => {
    const building = turningBuilding(), before = JSON.stringify(building);
    expect(() => parseBuildingModel({ ...building, stairs: [{ ...building.stairs[0], ...change }] })).toThrow();
    expect(JSON.stringify(building)).toBe(before);
  });

  it('checks both flights and the landing for internal wall conflicts', () => {
    const building = turningBuilding(), upper = building.storeys[1];
    const wall = { id: 'partition', start: [7000, 8500], end: [8000, 8500], height: 3000, thickness: 150 };
    expect(() => parseBuildingModel({ ...building, storeys: [building.storeys[0], { ...upper, plan: { ...upper.plan, walls: [...upper.plan.walls, wall] } }] })).toThrow(/wall/);
  });

  it('rejects a notch across a flight even when outline corners lie within the room', () => {
    const building = turningBuilding(), lower = building.storeys[0];
    const polygon: readonly Point2D[] = [[0, 0], [12000, 0], [12000, 7200], [5700, 7200], [5700, 7600], [12000, 7600], [12000, 12000], [0, 12000]];
    expect(stairFootprint(building.stairs[0]).every(p => isPointStrictlyInsideRoom(p, { ...lower.plan.rooms[0], polygon }))).toBe(true);
    expect(() => parseBuildingModel({ ...building, storeys: [{ ...lower, plan: { ...lower.plan, rooms: [{ ...lower.plan.rooms[0], polygon }] } }, building.storeys[1]] })).toThrow(/footprint/);
  });

  it('rejects overlapping room slabs and stairs connecting nonadjacent floors', () => {
    const building = turningBuilding(), upper = building.storeys[1];
    expect(() => parseBuildingModel({ ...building, storeys: [building.storeys[0], { ...upper, plan: { ...upper.plan, rooms: [...upper.plan.rooms, { ...upper.plan.rooms[0], id: 'overlap' }] } }] })).toThrow(/another room/);
    expect(() => parseBuildingModel({ ...building, storeys: [...building.storeys, { ...upper, id: 'top', elevationMm: 6000 }], stairs: [{ ...building.stairs[0], upperStoreyId: 'top' }] })).toThrow(/adjacent/);
  });

  it('reserves side guard clearance between separate stairs on a shared floor', () => {
    const building = turningBuilding(), straight = { ...exampleBuilding().stairs[0], origin: [4000, 2000] as const };
    const nearby = { ...straight, id: 'nearby', origin: [5275, 2000] as const };
    // Their raw 1200 mm footprints have a 75 mm gap, but the protective sides would intersect.
    expect(() => parseBuildingModel({ ...building, stairs: [straight, nearby] })).toThrow(/overlap/);
    expect(() => parseBuildingModel({ ...building, stairs: [straight, { ...nearby, origin: [5351, 2000] }] })).not.toThrow();
  });
});
