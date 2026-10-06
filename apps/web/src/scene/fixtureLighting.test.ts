import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial } from 'three';
import type { FloorPlan, Point2D } from '../domain/floorPlan';
import { parsePlanScapeProject, createCatalogPlanProject } from '../app/projectFile';
import benchmark from '../fixtures/room-realism-qa.planscape.json';
import { goldenApartment } from '../fixtures/goldenApartment';
import { addCeilingFixture, duplicateCeilingFixture, updateCeilingFixture } from '../interiors/ceilingEditing';
import { EMPTY_CEILING_STATE, validateCeilingState, type CeilingFeature, type CeilingState } from '../interiors/ceilingTypes';
import { applyPremiumLampEmission, DEFAULT_FIXTURE_LIGHT, fixtureLightColour, hasCeilingLamp, parseFixtureLight } from '../interiors/fixtureLightSettings';
import { buildPremiumCeiling, disposePremiumCeiling } from '../interiors/premiumCeilingGeometry';
import { applyScenePresentationSettings } from './scenePresentation';
import { createFixtureRoomLights } from './fixtureLighting';

const light = { enabled: true, brightnessPercent: 75, temperatureKelvin: 4000 };
const room = { id: 'living', name: 'Living', floorElevation: 600, ceilingHeight: 3000,
  polygon: [[0, 0], [6000, 0], [6000, 6000], [0, 6000]] as readonly Point2D[] };
const plan: FloorPlan = { version: '1.0', units: 'mm', building: { name: 'Synthetic lighting test', defaultCeilingHeight: 3200 },
  source: { kind: 'fixture', scaleStatus: 'confirmed' }, diagnostics: [], rooms: [room], walls: [], doors: [], windows: [], vents: [], wallOpenings: [] };
const fixture: CeilingFeature = { id: 'lamp-1', roomId: room.id, featureId: 'alabaster-linear', dropMm: 762,
  position: [2000, 3000], rotationDegrees: 90, light };
const render = (features: readonly CeilingFeature[], quality: 'editing' | 'presentation' = 'editing') =>
  createFixtureRoomLights(plan, { features }, { quality });

describe('saved fixture illumination', () => {
  it.each([null, {}, { ...light, enabled: 'yes' }, { ...light, brightnessPercent: -1 }, { ...light, brightnessPercent: 201 },
    { ...light, brightnessPercent: NaN }, { ...light, temperatureKelvin: Infinity }, { ...light, temperatureKelvin: 1999 },
    { ...light, temperatureKelvin: 6501 }])('rejects malformed or unbounded settings %j', value => {
    expect(() => parseFixtureLight(value)).toThrow();
    expect(() => validateCeilingState({ features: [{ ...fixture, light: value }] }, [room])).toThrow();
  });

  it('retains legacy centred and independent settings, copying light metadata at the boundary', () => {
    const centred = { ...fixture, id: 'ceiling-living-chandelier', position: undefined };
    const state = { features: [centred, fixture] };
    const parsed = validateCeilingState(JSON.parse(JSON.stringify(state)), [room]);
    expect(parsed.features).toEqual(state.features);
    expect(parsed.features[0].light).not.toBe(light);
    const old = { ...fixture, light: undefined };
    expect(validateCeilingState({ features: [old] }, [room]).features[0].light).toBeUndefined();
    expect(render([old])).toEqual([]);
  });

  it('new lamps switch on, unlit fans stay unlit, and duplication preserves settings including legacy off', () => {
    const added = addCeilingFixture(EMPTY_CEILING_STATE, room, 'four-blade-fan', 380, [3000, 3000]);
    expect(added.features[0].light).toEqual({ ...DEFAULT_FIXTURE_LIGHT, enabled: true });
    expect(addCeilingFixture(EMPTY_CEILING_STATE, room, 'three-blade-fan', 380, [3000, 3000]).features[0].light).toBeUndefined();
    const duplicate = duplicateCeilingFixture({ features: [fixture] }, fixture, room).features.find(item => item.id !== fixture.id)!;
    expect(duplicate.light).toEqual(light); expect(duplicate.light).not.toBe(light);
    expect(duplicate.position).toEqual([2250, 3250]); expect(duplicate.rotationDegrees).toBe(90);
    const old = { ...fixture, light: undefined };
    const oldCopy = duplicateCeilingFixture({ features: [old] }, old, room).features.find(item => item.id !== old.id)!;
    expect(render([oldCopy])).toEqual([]);
    const updated = updateCeilingFixture({ features: [fixture] }, { ...fixture, light: { ...light, enabled: false } }, room);
    expect(render(updated.features)).toEqual([]); expect(fixture.light?.enabled).toBe(true);
  });

  it('rejects fabricated lamps on unlit fans or decorative false ceilings', () => {
    for (const featureId of ['three-blade-fan', 'palm-leaf-fan', 'atelier-cove'] as const) {
      expect(hasCeilingLamp(featureId)).toBe(false);
      expect(() => validateCeilingState({ features: [{ ...fixture, featureId, position: undefined }] }, [room])).toThrow(/lamp/);
      expect(render([{ ...fixture, featureId }])).toEqual([]);
    }
  });

  it('round trips candidate and Golden illumination without changing architecture, furniture or presentation', () => {
    const candidate = { ...benchmark, ceilings: { features: [{ ...fixture, roomId: benchmark.promotion.candidate.rooms[0].id }] } };
    const parsed = parsePlanScapeProject(JSON.parse(JSON.stringify(candidate)));
    expect(parsed.ceilings).toEqual(candidate.ceilings);
    expect(parsed.interiors).toEqual(benchmark.interiors); expect(parsed.scenePresentation).toEqual(benchmark.scenePresentation);
    expect('promotion' in parsed && parsed.promotion).toEqual(benchmark.promotion);
    expect(() => parsePlanScapeProject({ ...candidate, ceilings: { features: [{ ...candidate.ceilings.features[0], light: { ...light, enabled: 1 } }] } })).toThrow();
    const goldenRoom = goldenApartment.rooms.find(item => item.id === 'room_drawing')!;
    const before = JSON.stringify(goldenApartment);
    const ceilings = addCeilingFixture(EMPTY_CEILING_STATE, goldenRoom, 'beaumont-crystal', 900, goldenRoom.polygon.reduce<[number, number]>(
      (sum, point) => [sum[0] + point[0] / 4, sum[1] + point[1] / 4], [0, 0]));
    const golden = createCatalogPlanProject('golden', [], undefined, undefined, undefined, undefined, ceilings);
    expect(parsePlanScapeProject(JSON.parse(JSON.stringify(golden))).ceilings).toEqual(ceilings);
    expect(JSON.stringify(goldenApartment)).toBe(before);
  });
});

describe('bounded room lights and visible diffuser response', () => {
  it('anchors sources to the actual mounting point, raised floor, edited ceiling height and physical drop', () => {
    const source = render([fixture])[0];
    expect(source.position[0]).toBe(2); expect(source.position[2]).toBe(3);
    expect(source.position[1]).toBeCloseTo(3.6 - 0.762 - 0.03);
    expect(source.target).toEqual([2, 0.7, 3]); expect(source.intensity).toBe(30);
    const taller = applyScenePresentationSettings({ ...plan, rooms: [{ ...room, ceilingHeight: undefined }] }, { wallAndCeilingHeightMm: 4000 });
    expect(createFixtureRoomLights(taller, { features: [fixture] }, { quality: 'editing' })[0].position[1]).toBeCloseTo(4.6 - 0.762 - 0.03);
    expect(render([{ ...fixture, dropMm: 0 }])[0].position[1]).toBeCloseTo(3.6 - 0.55 - 0.03);
    expect(render([{ ...fixture, featureId: 'fandelier', dropMm: 0 }])[0].position[1]).toBeCloseTo(3.6 - 0.24 - 0.03);
    expect(render([{ ...fixture, featureId: 'pendant-cluster' }])[0].position[1]).toBeCloseTo(3.6 - 0.762 - 0.695 - 0.03);
    expect(render([{ ...fixture, position: undefined }])[0].position[0]).toBe(3);
  });

  it('omits off, zero brightness, unknown room, outside-room and below-floor lamps', () => {
    const invalid = [{ ...fixture, id: 'off', light: { ...light, enabled: false } }, { ...fixture, id: 'zero', light: { ...light, brightnessPercent: 0 } },
      { ...fixture, id: 'missing', roomId: 'missing' }, { ...fixture, id: 'outside', position: [6500, 3000] as Point2D },
      { ...fixture, id: 'low', dropMm: 4000 }];
    expect(render(invalid)).toEqual([]);
    expect(render([fixture])).toHaveLength(1);
  });

  it('caps deterministic light/shadow cost and prioritizes focused and walkthrough rooms', () => {
    const nextRoom = { ...room, id: 'next', polygon: room.polygon.map(([x, y]) => [x + 7000, y] as Point2D) };
    const twoRooms = { ...plan, rooms: [room, nextRoom] };
    const state: CeilingState = { features: Array.from({ length: 6 }, (_, i) => ({ ...fixture, id: `lamp-${i}`,
      roomId: i < 3 ? room.id : nextRoom.id, position: [i < 3 ? 3000 : 10000, 3000] })) };
    const before = JSON.stringify(state);
    const editing = createFixtureRoomLights(twoRooms, state, { quality: 'editing' });
    expect(editing.map(item => item.id)).toEqual(['lamp-0', 'lamp-1']); expect(editing.every(item => item.shadowMapSize === 512)).toBe(true);
    const presentation = createFixtureRoomLights(twoRooms, state, { quality: 'presentation', viewerPoint: [10000, 3000] });
    expect(presentation.map(item => item.id)).toEqual(['lamp-3', 'lamp-4', 'lamp-5', 'lamp-0']);
    expect(presentation.every(item => item.shadowMapSize === 1024 && item.distance <= 14)).toBe(true);
    expect(createFixtureRoomLights(twoRooms, state, { quality: 'editing', focusedRoomId: 'next' }).every(item => item.roomId === 'next')).toBe(true);
    expect(createFixtureRoomLights(twoRooms, state, { quality: 'editing', selectedId: 'lamp-5' })[0].id).toBe('lamp-5');
    expect(createFixtureRoomLights(twoRooms, { features: [...state.features].reverse() }, { quality: 'editing' })).toEqual(editing);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('brightness and temperature affect both illumination and instance-owned diffusers without changing geometry', () => {
    const first = buildPremiumCeiling('fandelier', 3, 3, 0.45); const second = buildPremiumCeiling('fandelier', 3, 3, 0.45);
    const diffuser = (model: typeof first) => (model.userData.ownedMaterials as MeshStandardMaterial[]).find(material => material.name === 'warm opal diffuser')!;
    const children = first.children; const originalSecond = diffuser(second).emissiveIntensity;
    try {
      applyPremiumLampEmission(first, { ...light, enabled: false }); expect(diffuser(first).emissiveIntensity).toBe(0);
      applyPremiumLampEmission(first, { ...light, brightnessPercent: 200, temperatureKelvin: 6500 });
      expect(diffuser(first).emissiveIntensity).toBe(3.4); expect(diffuser(first).emissive.getHexString()).toBe(fixtureLightColour(6500).slice(1));
      expect(diffuser(second).emissiveIntensity).toBe(originalSecond); expect(first.children).toBe(children);
      expect(render([{ ...fixture, light: { ...light, brightnessPercent: 200, temperatureKelvin: 6500 } }])[0]).toMatchObject({ intensity: 80, colour: fixtureLightColour(6500) });
      expect(fixtureLightColour(2000)).not.toBe(fixtureLightColour(6500));
    } finally { disposePremiumCeiling(first); disposePremiumCeiling(second); }
  });
});
