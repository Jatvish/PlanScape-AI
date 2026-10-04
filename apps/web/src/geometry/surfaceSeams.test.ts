import { describe, expect, it } from 'vitest';
import type { FloorPlan, Room, Wall } from '../domain/floorPlan';
import { goldenApartment } from '../fixtures/goldenApartment';
import { segmentFloorPlanWalls } from './wallSegmentation';
import { createWallJunctionCaps, fitRoomCeilingToWalls, SURFACE_SEAM_TOLERANCE_MM } from './surfaceSeams';
import { findOpeningCorridorObstructions } from './openingClearance';
import { applyScenePresentationSettings } from '../scene/scenePresentation';
import { createWallFinishPanels } from '../interiors/wallFinishGeometry';

const room: Room = { id: 'room', name: 'Room', polygon: [[0, 0], [4000, 0], [4000, 4000], [0, 4000]], floorElevation: 0 };
const walls: Wall[] = [
  { id: 'vertical', start: [4075, 0], end: [4075, 4000], thickness: 150, height: 3000 },
  { id: 'horizontal', start: [0, 4105], end: [4000, 4105], thickness: 150, height: 3000 },
];
const plan: FloorPlan = { version: '1.0', units: 'mm', source: { kind: 'fixture', scaleStatus: 'confirmed' },
  building: { name: '30 mm seam fixture', defaultCeilingHeight: 3000 }, rooms: [room], walls,
  doors: [], windows: [], vents: [], wallOpenings: [], diagnostics: [] };

describe('bounded structural junction seals', () => {
  it('fills the 30 mm orthogonal corner using a shared mesh/collider solid without mutating measurements', () => {
    const before = JSON.stringify(plan), result = segmentFloorPlanWalls(plan);
    const cap = result.solids.find(s => s.kind === 'junction');
    expect(cap).toMatchObject({ wallId: 'vertical', junctionTargetWallId: 'horizontal', junctionGapMm: 30,
      dimensions: [0.032, 3, 0.15], position: [4.075, 1.5, 4.016] });
    expect(JSON.stringify(plan)).toBe(before);
    expect(result).toEqual(segmentFloorPlanWalls(plan));
    expect(result.solids.filter(s => s.kind !== 'junction')).toHaveLength(2);
  });
  it('handles reversed endpoint direction and does not depend on wall ordering', () => {
    const reversed = { ...plan, walls: [...walls].reverse().map(w => ({ ...w, start: w.end, end: w.start })) };
    const cap = segmentFloorPlanWalls(reversed).solids.find(s => s.kind === 'junction');
    expect(cap?.position).toEqual([4.075, 1.5, 4.016]);
    const a = segmentFloorPlanWalls(plan).solids.filter(s => s.kind === 'junction');
    const b = segmentFloorPlanWalls({ ...plan, walls: [...walls].reverse() }).solids.filter(s => s.kind === 'junction');
    expect(a).toEqual(b);
  });
  it('leaves larger gaps and diagonal/parallel relationships unfilled', () => {
    const distant = { ...walls[1], start: [0, 4200] as const, end: [4000, 4200] as const };
    expect(segmentFloorPlanWalls({ ...plan, walls: [walls[0], distant] }).solids.filter(s => s.kind === 'junction')).toEqual([]);
    expect(segmentFloorPlanWalls({ ...plan, walls: [walls[0], { ...walls[1], end: [4000, 4125] }] }).solids.filter(s => s.kind === 'junction')).toEqual([]);
  });
  it('never bridges a target door, window, vent or pass-through', () => {
    const target = { ...walls[1], end: [4500, 4105] as const };
    for (const field of ['doors', 'windows', 'vents', 'wallOpenings'] as const) {
      const opening = { id: 'opening', wallId: target.id, offset: 3900, width: 400, height: 2100, sillHeight: 0 };
      const result = segmentFloorPlanWalls({ ...plan, walls: [walls[0], target], [field]: [opening] });
      const caps = result.solids.filter(s => s.kind === 'junction');
      expect(caps.every(s => s.position[1] - s.dimensions[1] / 2 >= 2.1 - 1e-6)).toBe(true);
      expect(result.openings).toHaveLength(1);
      expect(findOpeningCorridorObstructions(result.openings[0], caps)).toEqual([]);
      expect(createWallJunctionCaps(plan.walls, result.solids.filter(s => s.kind !== 'junction'), result.openings)
        .every(s => findOpeningCorridorObstructions(result.openings[0], [s]).length === 0)).toBe(true);
    }
  });
  it('does not raise a low target or bridge an aperture at the source endpoint', () => {
    const low = segmentFloorPlanWalls({ ...plan, walls: [walls[0], { ...walls[1], height: 150 }] });
    expect(low.solids.filter(s => s.kind === 'junction').every(s => s.dimensions[1] === 0.15)).toBe(true);
    const door = segmentFloorPlanWalls({ ...plan, doors: [{ id: 'd', wallId: 'vertical', offset: 3200, width: 800, height: 2100, sillHeight: 0 }] });
    expect(door.solids.filter(s => s.kind === 'junction').every(s => s.position[1] - s.dimensions[1] / 2 >= 2.1 - 1e-6)).toBe(true);
  });
  it('repairs the saved Golden Drawing corner while preserving every accepted aperture', () => {
    const before = JSON.stringify(goldenApartment);
    const presented = applyScenePresentationSettings(goldenApartment, { wallAndCeilingHeightMm: 3657.6 });
    const layout = segmentFloorPlanWalls(presented), caps = layout.solids.filter(s => s.kind === 'junction');
    expect(caps).toHaveLength(6);
    expect(caps.find(s => s.wallId === 'wall_v_13775_0_5490')).toMatchObject({ junctionGapMm: 30, dimensions: [0.032, 3.6576, 0.25] });
    expect(caps.every(s => s.junctionGapMm! <= SURFACE_SEAM_TOLERANCE_MM)).toBe(true);
    for (const opening of layout.openings) expect(findOpeningCorridorObstructions(opening, caps)).toEqual([]);
    expect(JSON.stringify(goldenApartment)).toBe(before);
  });
});

describe('ceiling-to-wall fit, not room-dimension editing', () => {
  it('fits the 30 mm edge plus a 2 mm overlap and keeps unsupported open edges unchanged', () => {
    const fitted = fitRoomCeilingToWalls(room, walls, 3000);
    expect(fitted.polygon).toEqual([[0, 0], [4002, 0], [4002, 4032], [0, 4032]]);
    expect(room.polygon).toEqual([[0, 0], [4000, 0], [4000, 4000], [0, 4000]]);
    expect(fitRoomCeilingToWalls(room, [], 3000)).toBe(room);
  });
  it('requires full edge coverage and compatible height; does not extrapolate past 40 mm', () => {
    const partial = { ...walls[1], end: [2000, 4105] as const };
    for (const target of [partial, { ...walls[1], height: 150 }, { ...walls[1], start: [0, 4200] as const, end: [4000, 4200] as const }]) {
      expect(fitRoomCeilingToWalls(room, [target], 3000)).toBe(room);
    }
    expect(fitRoomCeilingToWalls({ ...room, floorElevation: 200 }, [walls[1]], 3000).polygon).toEqual(room.polygon);
  });
  it('accepts continuous collinear spans but rejects gaps in edge coverage and irregular polygons', () => {
    const a = { ...walls[1], end: [2000, 4105] as const }, b = { ...walls[1], id: 'b', start: [2000, 4105] as const };
    expect(fitRoomCeilingToWalls(room, [b, a], 3000).polygon[2][1]).toBe(4032);
    expect(fitRoomCeilingToWalls(room, [a, { ...b, start: [2020, 4105] }], 3000)).toBe(room);
    const triangle = { ...room, polygon: room.polygon.slice(0, 3) };
    expect(fitRoomCeilingToWalls(triangle, walls, 3000)).toBe(triangle);
  });
  it('fits Drawing / Foyer ceilings at the saved 12-foot height without changing furniture or floor extents', () => {
    const plan = applyScenePresentationSettings(goldenApartment, { wallAndCeilingHeightMm: 3657.6 });
    const drawing = plan.rooms.find(r => r.id === 'room_drawing')!;
    const fitted = fitRoomCeilingToWalls(drawing, plan.walls, plan.building.defaultCeilingHeight);
    expect(fitted.polygon).toEqual([[9688, -2], [13652, -2], [13652, 5522], [9688, 5522]]);
    expect(drawing.polygon[2]).toEqual([13650, 5490]);
    expect(fitted.ceilingHeight).toBe(3657.6);
  });
  it('extends an endpoint finish over its derived cap while keeping an intentional paint partition unchanged', () => {
    const result = segmentFloorPlanWalls(plan);
    const region = { id: 'paint', finishId: 'soft_sage_paint' as const, wallId: 'vertical', side: 'left' as const,
      uStartMm: 0, uEndMm: 4000, vStartMm: 0, vEndMm: 3000 };
    expect(createWallFinishPanels(walls, result.solids, { dividers: [], regions: [region] }).some(p => p.id.includes('junction:'))).toBe(true);
    expect(createWallFinishPanels(walls, result.solids, { dividers: [], regions: [{ ...region, uEndMm: 2000 }] }).some(p => p.id.includes('junction:'))).toBe(false);
  });
});
