import { describe, expect, it } from 'vitest';
import type { FloorPlan } from '../domain/floorPlan';
import { goldenApartment } from '../fixtures/goldenApartment';
import { createCatalogPlanProject, createPlanScapeProject, parsePlanScapeProject } from '../app/projectFile';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { applyScenePresentationSettings } from '../scene/scenePresentation';
import { EMPTY_DOOR_OPENING_EDITS, applyDoorOpeningEdits, parseDoorOpeningEdits, resetDoorOpening, resizeDoorOpening } from './doorOpeningEdits';
import { formatInteriorMeasurement, parseInteriorMeasurement } from './interiorMeasurements';

const plan: FloorPlan = {
  version: '1.0', units: 'mm', building: { name: 'Door sizing fixture', defaultCeilingHeight: 3000 }, source: { kind: 'fixture', scaleStatus: 'confirmed' },
  walls: [{ id: 'wall', start: [0, 0], end: [5000, 0], thickness: 150, height: 3000 }],
  rooms: [{ id: 'room', name: 'Room', polygon: [[0, 0], [5000, 0], [5000, 5000], [0, 5000]], floorElevation: 0 }],
  doors: [{ id: 'a', wallId: 'wall', offset: 500, width: 900, height: 2100, sillHeight: 0 }, { id: 'b', wallId: 'wall', offset: 3000, width: 700, height: 2100, sillHeight: 0 }],
  windows: [{ id: 'window', wallId: 'wall', offset: 4000, width: 500, height: 1000, sillHeight: 900 }], wallOpenings: [], vents: [], diagnostics: [],
};

describe('explicit project door opening edits', () => {
  it('resizes the normalized aperture consumed by rendering and physics, preserving source and start', () => {
    const before = JSON.stringify(plan);
    const state = resizeDoorOpening(plan, EMPTY_DOOR_OPENING_EDITS, 'a', 1100, 2300);
    const effective = applyDoorOpeningEdits(plan, state), layout = segmentFloorPlanWalls(effective);
    expect(effective.doors[0]).toMatchObject({ offset: 500, width: 1100, height: 2300, sillHeight: 0 });
    expect(layout.doorways.find(d => d.doorId === 'a')!.dimensions).toEqual([1.1, 2.3, 0.15]);
    expect(layout.solids.find(s => s.sourceOpeningId === 'a' && s.kind === 'header')!.dimensions[1]).toBeCloseTo(0.7);
    expect(effective.windows).toBe(plan.windows); expect(effective.rooms).toBe(plan.rooms);
    expect(JSON.stringify(plan)).toBe(before);
  });
  it('rejects out-of-wall sizes and overlaps with doors and windows without clamping', () => {
    expect(() => resizeDoorOpening(plan, EMPTY_DOOR_OPENING_EDITS, 'a', 4800, 2200)).toThrow(/bounds/);
    expect(() => resizeDoorOpening(plan, EMPTY_DOOR_OPENING_EDITS, 'a', 2600, 2200)).toThrow(/overlap/);
    expect(() => resizeDoorOpening(plan, EMPTY_DOOR_OPENING_EDITS, 'b', 1100, 2200)).toThrow(/overlap/);
    expect(() => resizeDoorOpening(plan, EMPTY_DOOR_OPENING_EDITS, 'a', 900, 3001)).toThrow(/height/);
  });
  it('allows touching intervals and preserves deterministic assignment order', () => {
    const first = resizeDoorOpening(plan, EMPTY_DOOR_OPENING_EDITS, 'b', 1000, 2000);
    const next = resizeDoorOpening(plan, first, 'a', 2500, 2200);
    expect(next.assignments.map(a => a.doorId)).toEqual(['a', 'b']);
    expect(applyDoorOpeningEdits(plan, next)).toEqual(applyDoorOpeningEdits(plan, { assignments: [...next.assignments].reverse() }));
  });
  it('restores only the selected source size and never edits source geometry', () => {
    const state = resizeDoorOpening(plan, resizeDoorOpening(plan, EMPTY_DOOR_OPENING_EDITS, 'b', 800, 2100), 'a', 1000, 2300);
    const reset = resetDoorOpening(plan, state, 'a');
    expect(reset.assignments.map(a => a.doorId)).toEqual(['b']);
    expect(applyDoorOpeningEdits(plan, reset).doors[0]).toBe(plan.doors[0]);
    expect(state.assignments).toHaveLength(2);
    expect(applyDoorOpeningEdits(plan, EMPTY_DOOR_OPENING_EDITS)).toBe(plan);
  });
  it('validates positive finite mm and rejects malformed, duplicate or stale saved edits', () => {
    for (const value of [0, -1, Infinity, NaN, '900', null]) expect(() => parseDoorOpeningEdits({ assignments: [{ doorId: 'a', widthMm: value, heightMm: 2100 }] })).toThrow();
    for (const value of [null, [], {}, { assignments: [null] }, { assignments: [{ doorId: '', widthMm: 900, heightMm: 2100 }] }]) expect(() => parseDoorOpeningEdits(value)).toThrow();
    const edit = { doorId: 'a', widthMm: 900, heightMm: 2100 };
    expect(() => parseDoorOpeningEdits({ assignments: [edit, edit] })).toThrow(/unique/);
    expect(() => resizeDoorOpening(plan, EMPTY_DOOR_OPENING_EDITS, 'missing', 900, 2100)).toThrow(/unknown door/);
    expect(parseDoorOpeningEdits(undefined)).toEqual(EMPTY_DOOR_OPENING_EDITS);
  });
  it('supports exact imperial conversion and validates against the displayed height', () => {
    const width = parseInteriorMeasurement('3\'6"', 'ft_in')!, height = parseInteriorMeasurement('8\'0"', 'ft_in')!;
    expect(width).toBe(1066.8); expect(height).toBe(2438.4);
    expect(formatInteriorMeasurement(width, 'ft_in')).toBe('3\u20326\u2033');
    const tall = applyScenePresentationSettings(plan, { wallAndCeilingHeightMm: 3657.6 });
    const edits = resizeDoorOpening(tall, EMPTY_DOOR_OPENING_EDITS, 'a', 1000, 3400);
    expect(applyDoorOpeningEdits(tall, edits).doors[0].height).toBe(3400);
    expect(() => applyDoorOpeningEdits(plan, edits)).toThrow(/height/);
  });
  it('round-trips Golden sizes and defaults old files to no source edits', () => {
    const before = JSON.stringify(goldenApartment), door = goldenApartment.doors.find(d => d.code === 'MDG')!;
    const edits = resizeDoorOpening(goldenApartment, EMPTY_DOOR_OPENING_EDITS, door.id, 950, 2350);
    const project = createCatalogPlanProject('golden', [], undefined, undefined, undefined, undefined, undefined, undefined, undefined, edits);
    expect(parsePlanScapeProject(JSON.parse(JSON.stringify(project))).doorOpeningEdits).toEqual(edits);
    const legacy = { ...project, doorOpeningEdits: undefined };
    expect(parsePlanScapeProject(legacy).doorOpeningEdits).toEqual(EMPTY_DOOR_OPENING_EDITS);
    expect(JSON.stringify(goldenApartment)).toBe(before);
    expect(() => parsePlanScapeProject({ ...project, doorOpeningEdits: { assignments: [{ doorId: door.id, widthMm: 99999, heightMm: 2100 }] } })).toThrow(/bounds/);
  });
  it('keeps candidate promotion and original upload review separate from sizing decisions', () => {
    const promotion = { candidate: plan, manifest: { version: '1.0' as const, candidateId: 'sizing', proposalId: 'p', reviewId: 'r', promotedAt: '2026-10-04T00:00:00Z', confidence: 0.5, excludedEntityIds: [], acceptedAssumptionIds: [], sourceEvidenceFilename: 'fixture' } };
    const edits = resizeDoorOpening(plan, EMPTY_DOOR_OPENING_EDITS, 'a', 1000, 2200);
    const parsed = parsePlanScapeProject(JSON.parse(JSON.stringify(createPlanScapeProject(promotion, [], undefined, undefined, undefined, undefined, undefined, undefined, null, edits))));
    expect(parsed.doorOpeningEdits).toEqual(edits);
    expect('promotion' in parsed && parsed.promotion.candidate).toEqual(plan);
  });
});
