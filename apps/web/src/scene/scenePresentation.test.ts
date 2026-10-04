import { describe, expect, it } from 'vitest';

import type { FloorPlan } from '../domain/floorPlan';
import {
  applyScenePresentationSettings,
  DEFAULT_SCENE_PRESENTATION,
  parseScenePresentationSettings,
} from './scenePresentation';

const plan: FloorPlan = {
  version: '1.0', units: 'mm',
  building: { name: 'Display test', defaultCeilingHeight: 3000 },
  source: { kind: 'fixture', scaleStatus: 'confirmed' },
  rooms: [
    { id: 'a', name: 'A', polygon: [[0, 0], [1000, 0], [1000, 1000]], floorElevation: 0 },
    { id: 'b', name: 'B', polygon: [[1000, 0], [2000, 0], [2000, 1000]], floorElevation: 250, ceilingHeight: 2700 },
  ],
  walls: [{ id: 'wall', start: [0, 0], end: [1000, 0], thickness: 150, height: 3000 }],
  doors: [], wallOpenings: [], windows: [], vents: [], diagnostics: [],
};

describe('scene presentation settings', () => {
  it('persists material lighting independently of the optional height override', () => {
    expect(parseScenePresentationSettings({ materialLighting: false })).toEqual({ wallAndCeilingHeightMm: null, materialLighting: false });
    expect(parseScenePresentationSettings({ materialLighting: true, wallAndCeilingHeightMm: 3600 })).toEqual({ wallAndCeilingHeightMm: 3600, materialLighting: true });
    expect(() => parseScenePresentationSettings({ materialLighting: 'true' })).toThrow(/boolean/);
  });
  it('uses the canonical plan unchanged when no display override is selected', () => {
    expect(applyScenePresentationSettings(plan, DEFAULT_SCENE_PRESENTATION)).toBe(plan);
  });

  it('applies a display-only wall and ceiling height uniformly', () => {
    const presented = applyScenePresentationSettings(plan, { wallAndCeilingHeightMm: 3657.6 });
    expect(presented.building.defaultCeilingHeight).toBe(3657.6);
    expect(presented.walls.map((wall) => wall.height)).toEqual([3657.6]);
    expect(presented.rooms.map((room) => room.ceilingHeight)).toEqual([3657.6, 3657.6]);
    expect(plan.rooms[1].ceilingHeight).toBe(2700);
  });

  it('accepts old projects with no presentation settings and rejects unsafe heights', () => {
    expect(parseScenePresentationSettings(undefined)).toEqual(DEFAULT_SCENE_PRESENTATION);
    expect(() => parseScenePresentationSettings({ wallAndCeilingHeightMm: Infinity })).toThrow(/height/i);
    expect(() => parseScenePresentationSettings({ wallAndCeilingHeightMm: 1200 })).toThrow(/height/i);
  });
});
