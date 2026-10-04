import { describe, expect, it } from 'vitest';
import type { Room } from '../domain/floorPlan';
import fixture from '../fixtures/room-realism-qa.planscape.json';
import { parsePlanScapeProject } from '../app/projectFile';
import { getRoomSurfacePositionY } from '../geometry/roomGeometry';
import { applyScenePresentationSettings } from '../scene/scenePresentation';
import { getCeilingFeaturePositionY } from './ceilingPlacement';
import { EMPTY_CEILING_STATE, setCeilingFeatureForRoom, validateCeilingState } from './ceilingTypes';
import { buildPremiumCeiling, DETAILED_FANS, disposePremiumCeiling } from './premiumCeilingGeometry';

describe('ceiling fan placement', () => {
  it.each(DETAILED_FANS)('%s mounts at the actual ceiling with room elevation, height overrides and different drops', (id) => {
    const room: Room = { id: 'living', name: 'Living', floorElevation: 600,
      polygon: [[0, 0], [6000, 0], [6000, 6000], [0, 6000]] };
    for (const height of [undefined, 3000, 3657.6]) {
      const raised = { ...room, ...(height === undefined ? {} : { ceilingHeight: height }) };
      for (const dropMm of [0, 240, 450, 762]) {
        const positionY = getCeilingFeaturePositionY(raised, 3200, id, dropMm);
        expect(positionY).toBe(getRoomSurfacePositionY(raised, 3200, 'ceiling'));
        expect(positionY).toBeCloseTo((600 + (height ?? 3200)) / 1000);
        const model = buildPremiumCeiling(id, 6, 6, dropMm / 1000);
        expect(positionY + model.userData.mountingPlaneY).toBe(positionY);
        expect(positionY - model.userData.physicalDrop).toBeCloseTo(positionY - Math.max(dropMm, 240) / 1000);
        disposePremiumCeiling(model);
      }
    }
    expect(room.floorElevation).toBe(600);
    expect(room.ceilingHeight).toBeUndefined();
  });

  it('retains the legacy ceiling origin while accounting for floor elevation', () => {
    const room: Room = { id: 'room', name: 'Room', polygon: [[0, 0], [3000, 0], [3000, 3000]], floorElevation: 600 };
    expect(getCeilingFeaturePositionY(room, 3000, 'classic-chandelier', 850)).toBeCloseTo(2.75);
  });

  it.each(DETAILED_FANS)('%s survives the full project envelope with edited height and imperial-derived drop', (id) => {
    const ceilings = setCeilingFeatureForRoom(EMPTY_CEILING_STATE, 'room_living', id, 762);
    const project = parsePlanScapeProject(JSON.parse(JSON.stringify({ ...fixture, ceilings,
      scenePresentation: { ...fixture.scenePresentation, wallAndCeilingHeightMm: 3000 } })));
    if (!('promotion' in project)) throw new Error('Expected synthetic candidate project.');
    const source = project.promotion.candidate;
    const effective = applyScenePresentationSettings(source, project.scenePresentation);
    expect(validateCeilingState(project.ceilings, source.rooms)).toEqual(ceilings);
    expect(project.interiors).toEqual(fixture.interiors);
    expect(source).toEqual(fixture.promotion.candidate);
    expect(getCeilingFeaturePositionY(effective.rooms[0], effective.building.defaultCeilingHeight, id, 762)).toBe(3);
  });
});
