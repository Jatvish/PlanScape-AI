import { describe, expect, it } from 'vitest';

import type { FloorPlan, Wall } from '../domain/floorPlan';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import {
  createWallFinishPanels,
  getWallSolidSurfaceTransform,
  getWallSurfaceTransform,
  worldPointToWallSurfaceCoordinates,
} from './wallFinishGeometry';
import { EMPTY_WALL_FINISH_STATE, fillWallPartition } from './wallFinishTypes';

const wall: Wall = {
  id: 'wall-test', start: [1000, 2000], end: [5000, 2000], thickness: 200, height: 3000,
};
const plan: FloorPlan = {
  version: '1.0', units: 'mm',
  building: { name: 'Finish test', defaultCeilingHeight: 3000 },
  source: { kind: 'fixture', scaleStatus: 'confirmed' },
  walls: [wall], rooms: [], wallOpenings: [], windows: [], vents: [], diagnostics: [],
  doors: [{ id: 'door', wallId: wall.id, offset: 1500, width: 900, height: 2100, sillHeight: 0 }],
};

describe('wall finish geometry', () => {
  it('maps wall-relative coordinates using plan x/z and elevation y', () => {
    expect(worldPointToWallSurfaceCoordinates(wall, [3, 1.25, 2])).toEqual({ uMm: 2000, vMm: 1250 });
    expect(getWallSurfaceTransform(wall, 'left')).toMatchObject({
      dimensions: [4, 3],
      position: [3, 1.5, 2.1],
      rotationY: -0,
    });
  });

  it('clips finish panels to segmented solids so doors remain open', () => {
    const state = fillWallPartition(EMPTY_WALL_FINISH_STATE, wall, 'left', 100, 100, 'warm_ivory_paint');
    const layout = segmentFloorPlanWalls(plan);
    const panels = createWallFinishPanels(plan.walls, layout.solids, state);
    expect(panels).toHaveLength(3);
    expect(panels.map(({ dimensions }) => dimensions)).toEqual(expect.arrayContaining([
      [1.5, 3, 0.004],
      [0.9, 0.9, 0.004],
      [1.6, 3, 0.004],
    ]));
  });

  it('derives interaction targets from real visible wall solids instead of opening-spanning planes', () => {
    const layout = segmentFloorPlanWalls(plan);
    const leftSolid = layout.solids[0];
    const surface = getWallSolidSurfaceTransform(wall, leftSolid, 'left', 4);
    expect(surface.dimensions).toEqual([leftSolid.dimensions[0], leftSolid.dimensions[1]]);
    expect(surface.uStartMm).toBeCloseTo(0);
    expect(surface.uEndMm).toBeCloseTo(1500);
    expect(surface.vStartMm).toBeCloseTo(0);
    expect(surface.vEndMm).toBeCloseTo(3000);
  });

  it('is deterministic across repeated panel generation', () => {
    const state = fillWallPartition(EMPTY_WALL_FINISH_STATE, wall, 'right', 100, 100, 'oak_panels');
    const layout = segmentFloorPlanWalls(plan);
    expect(createWallFinishPanels(plan.walls, layout.solids, state)).toEqual(
      createWallFinishPanels(plan.walls, layout.solids, state),
    );
  });
});
