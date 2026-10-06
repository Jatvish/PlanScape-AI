import { describe, expect, it } from 'vitest';
import type { Point2D, Room } from '../domain/floorPlan';
import fixture from '../fixtures/room-realism-qa.planscape.json';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';
import { goldenApartment } from '../fixtures/goldenApartment';
import { applyScenePresentationSettings } from '../scene/scenePresentation';
import { addCeilingFixture, addCeilingFixtureAtPoint, ceilingFixtureWarnings, duplicateCeilingFixture, getCeilingFeaturePlanPosition,
  resolveCeilingFixtureRoom, updateCeilingFixture, updateCeilingFixtureAtPoint } from './ceilingEditing';
import { isCeilingMountInsideRoom } from './ceilingFootprint';
import { getCeilingFeaturePositionY } from './ceilingPlacement';
import { EMPTY_CEILING_STATE, setCeilingFeatureForRoom, validateCeilingState, type CeilingFeature } from './ceilingTypes';

const room: Room = { id: 'living', name: 'Living', floorElevation: 600, ceilingHeight: 3000,
  polygon: [[0, 0], [6000, 0], [6000, 6000], [0, 6000]] };
const chandelier: CeilingFeature = { id: 'fixture-1', roomId: room.id, featureId: 'alabaster-linear',
  position: [2000, 3000], rotationDegrees: 90, dropMm: 762 };

describe('individually positioned ceiling fixtures', () => {
  it('adds multiple fans and chandeliers without replacing existing fixtures or the fitted ceiling', () => {
    const before = setCeilingFeatureForRoom(EMPTY_CEILING_STATE, room.id, 'atelier-cove', 180);
    const snapshot = structuredClone(before);
    let state = addCeilingFixture(before, room, 'alabaster-linear', 750, [2000, 3000]);
    state = addCeilingFixture(state, room, 'camellia-petal', 650, [4000, 3000]);
    state = addCeilingFixture(state, room, 'three-blade-fan', 360, [3000, 4500]);
    state = addCeilingFixture(state, room, 'three-blade-fan', 450, [3000, 1500]);
    expect(state.features).toHaveLength(5);
    expect(new Set(state.features.map(feature => feature.id)).size).toBe(5);
    expect(state.features).toContainEqual(before.features[0]);
    expect(before).toEqual(snapshot);
    const replacedCeiling = addCeilingFixture(state, room, 'oval-cove', 200, [3000, 3000]);
    expect(replacedCeiling.features).toHaveLength(5);
    expect(replacedCeiling.features.filter(feature => feature.position)).toEqual(state.features.filter(feature => feature.position));
  });

  it('updates only the selected fixture and copies the supplied mounting point', () => {
    const state = { features: [chandelier, { ...chandelier, id: 'fixture-2', position: [4000, 3000] as Point2D }] };
    const position: [number, number] = [2600, 3500];
    const updated = updateCeilingFixture(state, { ...chandelier, position, dropMm: 900, rotationDegrees: 270 }, room);
    position[0] = -1;
    expect(updated.features[0]).toMatchObject({ position: [2600, 3500], dropMm: 900, rotationDegrees: 270 });
    expect(updated.features[1]).toBe(state.features[1]);
    expect(state.features[0]).toEqual(chandelier);
    expect(() => updateCeilingFixture(state, { ...chandelier, id: 'missing' }, room)).toThrow(/no longer exists/);
  });

  it('duplicates independently with preserved rotation/drop and a bounded fallback near a wall', () => {
    const nearWall = { ...chandelier, position: [5900, 5900] as Point2D };
    const state = duplicateCeilingFixture({ features: [nearWall] }, nearWall, room);
    expect(state.features).toHaveLength(2);
    const copy = state.features.find(feature => feature.id !== nearWall.id)!;
    expect(copy).toMatchObject({ position: [5900, 5900], dropMm: 762, rotationDegrees: 90 });
    const offset = duplicateCeilingFixture({ features: [chandelier] }, chandelier, room).features.find(feature => feature.id !== chandelier.id)!;
    expect(offset.position).toEqual([2250, 3250]);
    // Deleting either independent ID leaves the other fixture intact.
    expect(state.features.filter(feature => feature.id !== copy.id)).toEqual([nearWall]);
  });

  it.each<Point2D>([[0, 3000], [6000, 3000], [3000, 0], [3000, 6000], [-1, 3000], [NaN, 3000], [Infinity, 1]])(
    'rejects wall, outside and non-finite mounting points %j', (...point) => {
      expect(isCeilingMountInsideRoom(point, room)).toBe(false);
      expect(() => addCeilingFixture(EMPTY_CEILING_STATE, room, 'beaumont-crystal', 900, point)).toThrow(/inside/);
    },
  );

  it('uses the reviewed footprint rather than the bounding rectangle in a concave room', () => {
    const concave = { ...room, polygon: [[0, 0], [6000, 0], [6000, 2000], [2000, 2000], [2000, 6000], [0, 6000]] as readonly Point2D[] };
    expect(isCeilingMountInsideRoom([1000, 5000], concave)).toBe(true);
    expect(isCeilingMountInsideRoom([5000, 5000], concave)).toBe(false);
    expect(isCeilingMountInsideRoom([2000, 4000], concave)).toBe(false);
  });

  it('retains old centred projects, then gives a moved legacy fixture an explicit position', () => {
    const legacy = setCeilingFeatureForRoom(EMPTY_CEILING_STATE, room.id, 'classic-chandelier', 850);
    expect(validateCeilingState(JSON.parse(JSON.stringify(legacy)), [room])).toEqual(legacy);
    expect(getCeilingFeaturePlanPosition(legacy.features[0], room)).toEqual([3000, 3000]);
    const moved = updateCeilingFixture(legacy, { ...legacy.features[0], position: [2000, 3000] }, room);
    const multiple = addCeilingFixture(moved, room, 'classic-chandelier', 850, [4000, 3000]);
    expect(validateCeilingState(JSON.parse(JSON.stringify(multiple)), [room])).toEqual(multiple);
    expect(legacy.features[0].position).toBeUndefined();
  });

  it('validates saved positions, rotations, IDs and room boundaries without collapsing independent fixtures', () => {
    const valid = { ...chandelier, id: 'independent-2', position: [4000, 3000] as Point2D };
    const input = { features: [chandelier, valid, valid, { ...chandelier, id: 'bad-rotation', rotationDegrees: 45 },
      { ...chandelier, id: 'bad-point', position: [0, 3000] }, { ...chandelier, id: 'bad-drop', dropMm: -1 },
      { ...chandelier, id: 'bad-room', roomId: 'unknown' }, { ...chandelier, id: 'bad-ceiling', featureId: 'atelier-cove' }] };
    const parsed = validateCeilingState(input, [room]);
    expect(parsed.features).toEqual([chandelier, valid]);
    expect(parsed.features[0].position).not.toBe(chandelier.position);
  });

  it('rejects invalid updates and independent false-ceiling movement', () => {
    const state = { features: [chandelier] };
    for (const patch of [{ dropMm: Infinity }, { roomId: 'other' }, { featureId: 'atelier-cove' as const }, { rotationDegrees: 45 }]) {
      expect(() => updateCeilingFixture(state, { ...chandelier, ...patch } as CeilingFeature, room)).toThrow();
    }
  });

  it('keeps mounting elevation independent of horizontal movement, rotation and physical drop', () => {
    const moved = updateCeilingFixture({ features: [chandelier] }, { ...chandelier, position: [4500, 2000], rotationDegrees: 270, dropMm: 1000 }, room).features[0];
    expect(getCeilingFeaturePlanPosition(moved, room)).toEqual([4500, 2000]);
    expect(getCeilingFeaturePositionY(room, 3200, moved.featureId, moved.dropMm)).toBe(3.6);
    expect(room.floorElevation).toBe(600); expect(room.ceilingHeight).toBe(3000);
  });

  it('round-trips independent fixture placement and furniture edits without changing candidate architecture', () => {
    const source = parsePlanScapeProject(fixture);
    if (!('promotion' in source)) throw new Error('Expected candidate.');
    const sourceRoom = source.promotion.candidate.rooms[0];
    let ceilings = addCeilingFixture(EMPTY_CEILING_STATE, sourceRoom, 'alabaster-linear', 762, [2700, 3300]);
    ceilings = addCeilingFixture(ceilings, sourceRoom, 'camellia-petal', 650, [4500, 2200]);
    ceilings = updateCeilingFixture(ceilings, { ...ceilings.features[0], rotationDegrees: 90 }, sourceRoom);
    const interiors = fixture.interiors.map((item, index) => index === 2 ? { ...item, position: [2739, 2421], elevation: 75 } : item);
    const parsed = parsePlanScapeProject(JSON.parse(JSON.stringify({ ...fixture, ceilings, interiors,
      scenePresentation: { ...fixture.scenePresentation, wallAndCeilingHeightMm: 3000 } })));
    if (!('promotion' in parsed)) throw new Error('Expected candidate.');
    expect(parsed.ceilings).toEqual(ceilings); expect(parsed.interiors).toEqual(interiors);
    expect(parsed.promotion).toEqual(fixture.promotion);
    const effective = applyScenePresentationSettings(parsed.promotion.candidate, parsed.scenePresentation);
    expect(getCeilingFeaturePositionY(effective.rooms[0], effective.building.defaultCeilingHeight, 'alabaster-linear', 762)).toBe(3);
  });

  it('round-trips individually positioned Golden fixtures without copying the architectural fixture', () => {
    const goldenRoom = goldenApartment.rooms.find(item => item.id === 'room_drawing')!;
    const position = goldenRoom.polygon.reduce<[number, number]>((sum, point) => [sum[0] + point[0] / goldenRoom.polygon.length, sum[1] + point[1] / goldenRoom.polygon.length], [0, 0]);
    const ceilings = addCeilingFixture(EMPTY_CEILING_STATE, goldenRoom, 'beaumont-crystal', 900, position);
    const project = createCatalogPlanProject('golden', [], undefined, undefined, undefined, undefined, ceilings);
    expect(parsePlanScapeProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
    expect('promotion' in project).toBe(false);
  });

  it('advises on mesh envelopes, head clearance and a fitted false ceiling without rewriting the plan', () => {
    const low = { ...chandelier, position: [100, 3000] as Point2D, dropMm: 1100 };
    const state = setCeilingFeatureForRoom({ features: [low, { ...chandelier, id: 'fan', featureId: 'three-blade-fan', position: [300, 3000] }] }, room.id, 'atelier-cove', 180);
    const warnings = ceilingFixtureWarnings(low, state, room, 3000).join(' ');
    expect(warnings).toMatch(/wall/); expect(warnings).toMatch(/2100/);
    expect(warnings).toMatch(/false ceiling/); expect(warnings).toMatch(/overlap/);
    expect(low.position).toEqual([100, 3000]);
  });
});

describe('main-scene placement and automatic fixture rooms', () => {
  const second: Room = { id: 'study', name: 'Study', floorElevation: 950, ceilingHeight: 3400,
    polygon: [[7000, 0], [11000, 0], [11000, 4000], [7000, 4000]] };
  const rooms = [room, second];
  const configured: CeilingFeature = { ...chandelier, light: { enabled: true, brightnessPercent: 140, temperatureKelvin: 4300 } };

  it('places a fixture anywhere inside a room and assigns its room without a target-room selection', () => {
    const state = addCeilingFixtureAtPoint({ features: [configured] }, rooms, 'fandelier', 450, [8500, 2500]);
    const added = state.features.find(feature => feature.id !== configured.id)!;
    expect(added.roomId).toBe(second.id); expect(added.position).toEqual([8500, 2500]);
    expect(added.light?.enabled).toBe(true); expect(state.features).toContainEqual(configured);
    expect(resolveCeilingFixtureRoom([...rooms].reverse(), [8500, 2500])).toBe(second);
  });

  it('moves across rooms with the same ID, rotation, drop and light settings, preserving other objects', () => {
    const original = { features: [configured, { ...chandelier, id: 'unrelated' }] };
    const before = structuredClone(original);
    const moved = updateCeilingFixtureAtPoint(original, { ...configured, position: [8500, 2500] }, rooms);
    const feature = moved.features.find(item => item.id === configured.id)!;
    expect(feature).toEqual({ ...configured, roomId: second.id, position: [8500, 2500] });
    expect(moved.features[1]).toBe(original.features[1]); expect(original).toEqual(before);
    expect(getCeilingFeaturePositionY(second, 3000, feature.featureId, feature.dropMm)).toBe(4.35);
    expect(validateCeilingState(JSON.parse(JSON.stringify(moved)), rooms)).toEqual({ features: [...moved.features].sort((a, b) => a.id.localeCompare(b.id)) });
  });

  it('uses the shared position update for numeric edits and legacy-centred fixtures, then can move back', () => {
    const centred = { ...configured, position: undefined };
    const state = { features: [centred] };
    const edited = updateCeilingFixtureAtPoint(state, { ...centred, dropMm: 1000 }, rooms);
    expect(edited.features[0]).toMatchObject({ roomId: room.id, position: [3000, 3000], dropMm: 1000 });
    const otherRoom = updateCeilingFixtureAtPoint(edited, { ...edited.features[0], position: [8000, 2000] }, rooms);
    const returned = updateCeilingFixtureAtPoint(otherRoom, { ...otherRoom.features[0], position: [4000, 4000] }, rooms);
    expect(returned.features[0]).toMatchObject({ id: configured.id, roomId: room.id, position: [4000, 4000], light: configured.light });
  });

  it.each<Point2D>([[6500, 3000], [6000, 3000], [7000, 3000], [11000, 3000], [NaN, 3000], [8500, Infinity]])(
    'rejects walls, gaps, outside and non-finite points without changing the last valid position %j', (...position) => {
      const state = { features: [configured] }; const before = structuredClone(state);
      expect(() => updateCeilingFixtureAtPoint(state, { ...configured, position }, rooms)).toThrow(/inside/);
      expect(() => addCeilingFixtureAtPoint(state, rooms, 'fandelier', 450, position)).toThrow(/inside/);
      expect(state).toEqual(before);
    });

  it('does not silently choose between overlapping rooms, but preserves an existing valid room assignment', () => {
    const overlapping = { ...room, id: 'overlapping' };
    expect(() => resolveCeilingFixtureRoom([room, overlapping], [2000, 3000])).toThrow(/overlap/);
    expect(resolveCeilingFixtureRoom([overlapping, room], [2000, 3000], room.id)).toBe(room);
    const updated = updateCeilingFixtureAtPoint({ features: [configured] }, configured, [overlapping, room]);
    expect(updated.features[0].roomId).toBe(room.id);
  });

  it('continues fitting false ceilings to explicit rooms and rejects missing fixtures/rooms', () => {
    expect(() => addCeilingFixtureAtPoint({ features: [] }, rooms, 'atelier-cove', 180, [2000, 3000])).toThrow(/fit/);
    expect(() => updateCeilingFixtureAtPoint({ features: [] }, configured, rooms)).toThrow(/no longer exists/);
    expect(() => updateCeilingFixtureAtPoint({ features: [configured] }, { ...configured, roomId: 'missing' }, rooms)).toThrow(/room/);
  });
});
