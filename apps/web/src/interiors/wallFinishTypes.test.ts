import { describe, expect, it } from 'vitest';

import type { Wall } from '../domain/floorPlan';
import {
  EMPTY_WALL_FINISH_STATE,
  WALL_FINISH_DESIGNS,
  WALL_FINISH_IDS,
  addWallDivider,
  addWallFinishArea,
  fillWallPartition,
  fillVisibleWallBay,
  moveWallDivider,
  parseWallFinishState,
  undoLastWallFinishAction,
  validateWallFinishStateForWalls,
} from './wallFinishTypes';

const wall: Wall = {
  id: 'wall-test',
  start: [0, 0],
  end: [6000, 0],
  thickness: 150,
  height: 3000,
};

describe('wall finish editing domain', () => {
  it('provides a unique expanded wall finish catalogue', () => {
    expect(WALL_FINISH_IDS).toHaveLength(36);
    expect(new Set(WALL_FINISH_IDS).size).toBe(WALL_FINISH_IDS.length);
    expect(WALL_FINISH_DESIGNS.map(({ id }) => id)).toEqual([...WALL_FINISH_IDS]);
    expect(WALL_FINISH_DESIGNS.filter(({ relief }) => relief).map(({ id }) => id)).toEqual(expect.arrayContaining([
      'ribbed_oak_relief',
      'carved_walnut_arches',
      'chevron_oak_inlay',
      'coffered_ash_panels',
      'scalloped_teak_panels',
      'live_edge_walnut_cladding',
      'woven_cane_panels',
      'charred_timber_relief',
    ]));
  });

  it('fills a complete wall when no dividers exist', () => {
    const state = fillWallPartition(EMPTY_WALL_FINISH_STATE, wall, 'left', 2400, 1200, 'warm_ivory_paint');
    expect(state.regions[0]).toMatchObject({
      wallId: wall.id,
      side: 'left',
      uStartMm: 0,
      uEndMm: 6000,
      vStartMm: 0,
      vEndMm: 3000,
    });
  });

  it('uses vertical and horizontal dividers as deterministic bucket boundaries', () => {
    let state = addWallDivider(EMPTY_WALL_FINISH_STATE, wall, 'left', 'vertical', 2000);
    state = addWallDivider(state, wall, 'left', 'vertical', 4000);
    state = addWallDivider(state, wall, 'left', 'horizontal', 1200);
    state = fillWallPartition(state, wall, 'left', 3100, 2000, 'geometric_wallpaper');
    expect(state.regions[0]).toMatchObject({
      uStartMm: 2000,
      uEndMm: 4000,
      vStartMm: 1200,
      vEndMm: 3000,
    });
  });

  it('restricts bucket fill to the clicked visible wall bay', () => {
    let state = addWallDivider(EMPTY_WALL_FINISH_STATE, wall, 'left', 'vertical', 3000);
    state = fillVisibleWallBay(
      state,
      wall,
      'left',
      2500,
      1200,
      'black_marble',
      { uStartMm: 2000, uEndMm: 4000 },
    );
    expect(state.regions[0]).toMatchObject({
      wallId: wall.id,
      side: 'left',
      finishId: 'black_marble',
      uStartMm: 2000,
      uEndMm: 3000,
      vStartMm: 0,
      vEndMm: 3000,
    });
  });

  it('creates clamped areas and rejects accidental point-size selections', () => {
    const state = addWallFinishArea(
      EMPTY_WALL_FINISH_STATE,
      wall,
      'right',
      [-100, 400],
      [1800, 2200],
      'travertine_slab',
    );
    expect(state.regions[0]).toMatchObject({ uStartMm: 0, uEndMm: 1800, vStartMm: 400, vEndMm: 2200 });
    expect(() => addWallFinishArea(state, wall, 'right', [100, 100], [105, 105], 'travertine_slab')).toThrow(/25 mm/);
  });

  it('moves dividers within wall bounds and undoes actions in global order', () => {
    let state = addWallDivider(EMPTY_WALL_FINISH_STATE, wall, 'left', 'vertical', 2000);
    const dividerId = state.dividers[0].id;
    state = fillWallPartition(state, wall, 'left', 1000, 1000, 'soft_sage_paint');
    expect(state.regions[0].uEndMm).toBe(2000);
    state = moveWallDivider(state, wall, dividerId, 7000);
    expect(state.dividers[0].offsetMm).toBe(5975);
    expect(state.regions[0].uEndMm).toBe(5975);
    expect(undoLastWallFinishAction(state).regions).toEqual([]);
  });

  it('round-trips strict saved wall finish state and rejects unknown finishes', () => {
    const state = fillWallPartition(EMPTY_WALL_FINISH_STATE, wall, 'left', 10, 10, 'fluted_walnut');
    expect(parseWallFinishState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(() => parseWallFinishState({ ...state, regions: [{ ...state.regions[0], finishId: 'invented' }] })).toThrow(/unsupported/);
    expect(validateWallFinishStateForWalls(state, [wall])).toEqual(state);
    expect(() => validateWallFinishStateForWalls(state, [])).toThrow(/unknown wall/);
  });
});
