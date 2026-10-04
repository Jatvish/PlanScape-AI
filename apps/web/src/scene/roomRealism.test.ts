import { describe, expect, it } from 'vitest';
import type { FloorPlan } from '../domain/floorPlan';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { createSkirtingRuns, createWindowDaylights, roomFaceIntervals } from './roomRealismGeometry';
import { DEFAULT_ROOM_LOOK, parseRoomLook } from './roomLook';
import { applyScenePresentationSettings, parseScenePresentationSettings } from './scenePresentation';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';
import { createProceduralWallMaps, wallSurfaceRecipe, wallSurfaceUV } from '../interiors/wallSurfaceRecipe';
import { WALL_FINISH_IDS } from '../interiors/wallFinishTypes';
import { createWallFinishPanels, createWallFinishSurfaceGeometry } from '../interiors/wallFinishGeometry';
import benchmark from '../fixtures/room-realism-qa.planscape.json';

const plan: FloorPlan = {
  version: '1.0', units: 'mm', building: { name: 'Room realism QA', defaultCeilingHeight: 3000 },
  source: { kind: 'fixture', scaleStatus: 'confirmed' }, diagnostics: [],
  rooms: [{ id: 'living', name: 'Living', polygon: [[0, 0], [4000, 0], [4000, 4000], [0, 4000]], floorElevation: 0 }],
  walls: [{ id: 'north', start: [0, 0], end: [4000, 0], thickness: 150, height: 3000 },
    { id: 'west', start: [0, 0], end: [0, 4000], thickness: 150, height: 3000 }],
  doors: [{ id: 'door', wallId: 'north', offset: 500, width: 900, height: 2100, sillHeight: 0 }],
  windows: [{ id: 'window', wallId: 'north', offset: 2000, width: 1200, height: 1200, sillHeight: 900 }],
  wallOpenings: [{ id: 'pass', wallId: 'west', offset: 2000, width: 1000, height: 2400, sillHeight: 0 }], vents: [],
};

describe('room realism presentation boundaries', () => {
  it('loads the furnished synthetic benchmark with valid room finishes and unchanged opening geometry', () => {
    const parsed = parsePlanScapeProject(benchmark);
    expect(parsed.interiors).toHaveLength(6);
    expect(parsed.scenePresentation.roomLook?.quality).toBe('presentation');
    if (!('promotion' in parsed)) throw new Error('Benchmark must contain its synthetic candidate.');
    expect(segmentFloorPlanWalls(parsed.promotion.candidate).openings).toHaveLength(3);
    expect(createSkirtingRuns(parsed.promotion.candidate, segmentFloorPlanWalls(parsed.promotion.candidate).solids).length).toBeGreaterThan(0);
  });
  it('round trips render settings without changing canonical plan or old defaults', () => {
    const look = { ...DEFAULT_ROOM_LOOK, quality: 'presentation' as const, exposure: 1.2, skirting: true };
    const settings = { wallAndCeilingHeightMm: null, roomLook: look };
    expect(parseScenePresentationSettings(settings)).toEqual(settings);
    const project = createCatalogPlanProject('golden', [], undefined, undefined, settings);
    expect(parsePlanScapeProject(JSON.parse(JSON.stringify(project))).scenePresentation).toEqual(settings);
    expect(applyScenePresentationSettings(plan, settings)).toBe(plan);
    expect(parseScenePresentationSettings(undefined)).toEqual({ wallAndCeilingHeightMm: null });
    expect(parseRoomLook(undefined)).toEqual(DEFAULT_ROOM_LOOK);
  });
  it.each([{ exposure: Infinity }, { exposure: 4 }, { quality: 'offline' }, { daylight: 'yes' },
    { skirting: 1 }, { sunAzimuthDegrees: -1 }, { sunElevationDegrees: 0 }])('rejects invalid presentation data %o', invalid => {
    expect(() => parseRoomLook(invalid)).toThrow();
  });
  it('clips trim to room-facing solids and never bridges a door or wall opening', () => {
    const before = JSON.stringify(plan);
    const solids = segmentFloorPlanWalls(plan).solids;
    const runs = createSkirtingRuns(plan, solids);
    expect(runs.length).toBe(6);
    expect(runs.every(run => run.dimensions[1] === 0.12 && run.dimensions[2] === 0.014)).toBe(true);
    for (const run of runs.filter(run => run.id.startsWith('north'))) {
      const left = (run.position[0] - run.dimensions[0] / 2) * 1000;
      const right = (run.position[0] + run.dimensions[0] / 2) * 1000;
      expect(right <= 500 + 1e-6 || left >= 1400 - 1e-6).toBe(true);
      expect(run.position[2]).toBeGreaterThan(0); // no trim on outside face
    }
    for (const run of runs.filter(run => run.id.startsWith('west'))) {
      const left = (run.position[2] - run.dimensions[0] / 2) * 1000;
      const right = (run.position[2] + run.dimensions[0] / 2) * 1000;
      expect(right <= 2000 + 1e-6 || left >= 3000 - 1e-6).toBe(true);
    }
    expect(JSON.stringify(plan)).toBe(before);
    expect(segmentFloorPlanWalls(plan).solids).toEqual(solids);
  });
  it('does not add interior trim to a low balcony curb', () => {
    const low = { ...plan, walls: [ { ...plan.walls[0], height: 150 } ], doors: [], windows: [], wallOpenings: [] };
    expect(createSkirtingRuns(low, segmentFloorPlanWalls(low).solids)).toEqual([]);
  });
  it('supports raised floors and clips diagonal faces to reviewed polygons', () => {
    const raised = { ...plan, rooms: [{ ...plan.rooms[0], floorElevation: 250 }], doors: [], wallOpenings: [] };
    expect(createSkirtingRuns(raised, segmentFloorPlanWalls(raised).solids).every(run => run.position[1] === 0.31)).toBe(true);
    const diagonal = { id: 'diagonal', start: [0, 0] as const, end: [4000, 4000] as const, height: 3000, thickness: 150 };
    expect(roomFaceIntervals(diagonal, plan.rooms[0], 82).length).toBe(1);
    const interval = roomFaceIntervals(diagonal, plan.rooms[0], 82)[0];
    expect(interval[0]).toBeGreaterThan(0);
    expect(interval[1]).toBeLessThan(Math.hypot(4000, 4000));
  });
  it('anchors daylight to validated windows, respects room focus and caps lights at two', () => {
    const lights = createWindowDaylights(plan, 'living');
    expect(lights.length).toBe(1);
    expect(lights[0].position).toEqual([2.6, 1.5, 0.083]);
    expect(lights[0].target).toEqual([2, 0.25, 2]);
    expect(createWindowDaylights(plan, 'missing')).toEqual([]);
    const several = { ...plan, windows: Array.from({ length: 5 }, (_, i) => ({ ...plan.windows[0], id: `w${i}` })) };
    expect(createWindowDaylights(several, null).map(light => light.id)).toEqual(['w0', 'w1']);
    expect(createWindowDaylights({ ...plan, windows: [] }, null)).toEqual([]);
  });
});

describe('physically scaled wall surfaces', () => {
  it('faces both wall sides outward with consistent wall-local UVs for shadow bias', () => {
    for (const side of ['left', 'right'] as const) {
      const geometry = createWallFinishSurfaceGeometry(4, 3, side);
      const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'), normal = geometry.getAttribute('normal');
      for (let i = 0; i < position.count; i += 1) {
        expect(normal.getZ(i)).toBeCloseTo(side === 'left' ? 1 : -1);
        expect(uv.getX(i)).toBeCloseTo((position.getX(i) + 2) / 4);
        expect(uv.getY(i)).toBeCloseTo((position.getY(i) + 1.5) / 3);
      }
      geometry.dispose();
    }
  });
  it('uses catalogue-bounded PBR recipes and immutable deterministic maps', () => {
    for (const id of WALL_FINISH_IDS) {
      const recipe = wallSurfaceRecipe(id);
      expect(recipe.sizeMm.every(size => size > 0)).toBe(true);
      expect(recipe.roughness).toBeGreaterThan(0);
      expect(recipe.normalStrength).toBeLessThan(0.5);
    }
    const first = createProceduralWallMaps('warm_ivory_paint', 32);
    expect(first).toEqual(createProceduralWallMaps('warm_ivory_paint', 32));
    expect(first.color.length).toBe(32 * 32 * 4);
    expect(new Set(first.normal.filter((_, i) => i % 4 === 0)).size).toBeGreaterThan(1);
    expect(first.normal.filter((_, i) => i % 4 === 2).every(value => value > 240)).toBe(true);
  });
  it('keeps normal/colour/roughness patterns continuous across adjacent clipped panels', () => {
    const size = [1800, 1800] as const;
    const a = wallSurfaceUV(2, 3, 0, 0, size), b = wallSurfaceUV(2, 3, 2000, 0, size);
    expect(a.offset[0] + a.repeat[0]).toBe(b.offset[0]);
    const state = { dividers: [], regions: [{ id: 'finish', finishId: 'travertine_slab' as const,
      wallId: 'north', side: 'left' as const, uStartMm: 0, uEndMm: 4000, vStartMm: 0, vEndMm: 3000 }] };
    const panels = createWallFinishPanels(plan.walls, segmentFloorPlanWalls(plan).solids, state);
    const windowSill = panels.find(panel => panel.uStartMm === 2000 && panel.vStartMm === 0);
    const windowHeader = panels.find(panel => panel.uStartMm === 2000 && panel.vStartMm === 2100);
    expect(windowSill?.dimensions[1]).toBe(0.9);
    expect(windowHeader?.dimensions[1]).toBe(0.9);
    expect(panels.every(panel => panel.dimensions.every(size => size > 0))).toBe(true);
  });
});
