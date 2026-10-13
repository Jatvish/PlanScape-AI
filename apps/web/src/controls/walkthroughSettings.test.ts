import { describe, expect, it } from 'vitest';
import { PLAYER_BODY_CENTRE_HEIGHT, PLAYER_CAPSULE_HALF_HEIGHT, PLAYER_EYE_HEIGHT } from './playerConstants';
import { avatarMotion, cameraBoomDistance, DEFAULT_WALKTHROUGH, parseWalkthroughSettings, playerDimensions, sampleAvatarTravel } from './walkthroughSettings';
import { parseScenePresentationSettings, applyScenePresentationSettings } from '../scene/scenePresentation';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';
import { sampleApartment, samplePlayerSpawn } from '../fixtures/sampleApartment';
import { validateSpatialSpawnCandidate } from '../geometry/spatialSpawn';
import { hasPlayerHeadroom } from '../geometry/playerSpawnCatalog';
import { resolvePlayerFallRecovery } from './playerFallRecovery';

describe('physical walkthrough settings', () => {
  it('retains the existing first-person dimensions by default', () => {
    const d = playerDimensions(DEFAULT_WALKTHROUGH.heightMm);
    expect(d.bodyCentreHeight).toBeCloseTo(PLAYER_BODY_CENTRE_HEIGHT);
    expect(d.capsuleHalfHeight).toBeCloseTo(PLAYER_CAPSULE_HALF_HEIGHT);
    expect(d.eyeHeight).toBeCloseTo(PLAYER_EYE_HEIGHT);
  });
  it.each([1200, 1778, 2200])('keeps capsule, feet, eye and camera consistent at %i mm', height => {
    const d = playerDimensions(height);
    expect(2 * (d.capsuleHalfHeight + d.radius)).toBeCloseTo(height / 1000);
    expect(d.bodyCentreHeight - height / 2000).toBeCloseTo(0.02);
    expect(d.eyeHeight).toBeLessThan(d.height);
    expect(d.cameraPivotHeight).toBeLessThan(d.height);
    const recovery = resolvePlayerFallRecovery(-10, { worldFloorPosition: [1, 2, 3], headingRadians: 0 }, d.bodyCentreHeight);
    expect(recovery?.position).toEqual([1, 2 + d.bodyCentreHeight, 3]);
  });
  it.each([1199, 2201, NaN, Infinity])('rejects invalid height %s', height => expect(() => playerDimensions(height)).toThrow(RangeError));
  it('strictly parses new settings and preserves absent legacy settings', () => {
    expect(parseScenePresentationSettings({})).not.toHaveProperty('walkthrough');
    expect(parseWalkthroughSettings({ view: 'thirdPerson', heightMm: 1600 })).toEqual({ view: 'thirdPerson', heightMm: 1600 });
    expect(() => parseWalkthroughSettings({ view: 'thirdPerson', heightMm: '1600' })).toThrow();
    expect(() => parseWalkthroughSettings({ view: 'orbit', heightMm: 1600 })).toThrow();
  });
  it('roundtrips the person without modifying plan measurements or existing project content', () => {
    const old = createCatalogPlanProject('golden');
    const project = { ...old, scenePresentation: { ...old.scenePresentation, walkthrough: { view: 'thirdPerson', heightMm: 2133.6 } } };
    const parsed = parsePlanScapeProject(project);
    expect(parsed).toEqual(project);
    expect(parsed.interiors).toEqual(old.interiors);
    expect(applyScenePresentationSettings(sampleApartment, { wallAndCeilingHeightMm: null, walkthrough: { view: 'thirdPerson', heightMm: 2200 } })).toBe(sampleApartment);
  });
  it('rejects a start with insufficient physical ceiling height', () => {
    const plan = { ...sampleApartment, rooms: sampleApartment.rooms.map(room => ({ ...room, ceilingHeight: 2100 })) };
    expect(hasPlayerHeadroom(plan, samplePlayerSpawn, 2200)).toBe(false);
    expect(validateSpatialSpawnCandidate(plan, samplePlayerSpawn.point, 'north', 350, 2200)).toMatchObject({ valid: false, code: 'LOW_HEADROOM' });
    expect(validateSpatialSpawnCandidate(plan, samplePlayerSpawn.point, 'north', 350, 1778).valid).toBe(true);
  });
  it('checks an overhead opening header separately from the room ceiling', () => {
    const plan = { ...sampleApartment,
      walls: [{ id: 'inside', start: [2000, 3500] as const, end: [4000, 3500] as const, thickness: 150, height: 3000 }],
      doors: [{ ...sampleApartment.doors[0], wallId: 'inside', offset: 250, width: 1500, height: 1500 }],
      windows: [], wallOpenings: [], vents: [],
    };
    expect(hasPlayerHeadroom(plan, samplePlayerSpawn, 1778)).toBe(false);
    expect(hasPlayerHeadroom(plan, samplePlayerSpawn, 1200)).toBe(true);
  });
  it('chooses animation from actual speed and stops walking on cursor release', () => {
    expect(avatarMotion(0, true)).toBe('Idle');
    expect(avatarMotion(2.4, true)).toBe('Walk');
    expect(avatarMotion(5, true)).toBe('Run');
    expect(avatarMotion(5, false)).toBe('Idle');
  });
  it('keeps walking stable when display frames are faster than physics ticks and stops against a wall', () => {
    let sample = { seconds: 0, distance: 0, speed: 0 };
    for (let i = 0; i < 72; i++) {
      sample = sampleAvatarTravel(sample, i % 2 === 0 ? 2.4 / 72 : 0, 1 / 144);
      if (i > 16) expect(avatarMotion(sample.speed, true)).toBe('Walk');
    }
    expect(sample.speed).toBeCloseTo(2.4, 0);
    for (let i = 0; i < 35; i++) sample = sampleAvatarTravel(sample, 0, 1 / 144);
    expect(avatarMotion(sample.speed, true)).toBe('Idle');
  });
  it('pulls the camera in before a wall without forcing it through an obstacle', () => {
    expect(cameraBoomDistance(3, null)).toBe(3);
    expect(cameraBoomDistance(3, 1)).toBe(0.96);
    expect(cameraBoomDistance(3, 0)).toBe(0);
  });
});
