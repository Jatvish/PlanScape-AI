import { describe, expect, it } from 'vitest';

import { PLAYER_MINIMUM_SPAWN_CLEARANCE_MM } from '../controls/playerConstants';
import type { FloorPlan } from '../domain/floorPlan';
import { goldenApartment } from '../fixtures/goldenApartment';
import {
  resolveCardinalHeading,
  validateSpatialSpawnCandidate,
  worldClickToPlanPoint,
} from './spatialSpawn';

const collisionPlan: FloorPlan = {
  version: '1.0',
  units: 'mm',
  building: { name: 'Spatial spawn fixture', defaultCeilingHeight: 3000 },
  source: { kind: 'fixture', scaleStatus: 'confirmed' },
  walls: [
    {
      id: 'wall_internal',
      start: [3000, 1000],
      end: [3000, 5000],
      thickness: 150,
      height: 3000,
    },
  ],
  rooms: [
    {
      id: 'room_test',
      name: 'Test Room',
      polygon: [
        [0, 0],
        [6000, 0],
        [6000, 6000],
        [0, 6000],
      ],
      floorElevation: 0,
    },
  ],
  doors: [],
  wallOpenings: [],
  windows: [],
  vents: [],
  diagnostics: [],
};

describe('spatial first-person spawn selection', () => {
  it('maps world X/Z clicks to canonical plan x/y millimetres', () => {
    expect(worldClickToPlanPoint([1.25, 9, 9.5])).toEqual([1250, 9500]);
    expect(() => worldClickToPlanPoint([Number.NaN, 0, 0])).toThrow(TypeError);
  });

  it('maps cardinal headings deterministically to existing camera yaw', () => {
    expect(resolveCardinalHeading('north')).toBe(0);
    expect(resolveCardinalHeading('east')).toBe(-Math.PI / 2);
    expect(resolveCardinalHeading('south')).toBe(Math.PI);
    expect(resolveCardinalHeading('west')).toBe(Math.PI / 2);
  });

  it('accepts a clear Golden floor point deterministically', () => {
    const first = validateSpatialSpawnCandidate(
      goldenApartment,
      [7000, 7000],
      'south',
      PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
    );
    const second = validateSpatialSpawnCandidate(
      goldenApartment,
      [7000, 7000],
      'south',
      PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
    );
    expect(first).toEqual(second);
    expect(first).toEqual({
      valid: true,
      message: 'Selected Living.',
      spawn: {
        roomId: 'room_living',
        point: [7000, 7000],
        headingRadians: Math.PI,
      },
    });
  });

  it('rejects finite floor voids, room-edge points, and environment ground', () => {
    expect(
      validateSpatialSpawnCandidate(
        goldenApartment,
        [6000, 3000],
        'north',
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      ),
    ).toMatchObject({ valid: false, code: 'NOT_ON_WALKABLE_FLOOR' });
    expect(
      validateSpatialSpawnCandidate(
        goldenApartment,
        [7000, 10400],
        'north',
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      ),
    ).toMatchObject({ valid: false, code: 'TOO_CLOSE_TO_WALL' });
    expect(
      validateSpatialSpawnCandidate(
        goldenApartment,
        [18000, 4700],
        'north',
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      ),
    ).toMatchObject({ valid: false, code: 'NOT_ON_WALKABLE_FLOOR' });
  });

  it('rejects non-finite candidates, wall solids, and doorway thresholds', () => {
    expect(
      validateSpatialSpawnCandidate(
        collisionPlan,
        [Number.NaN, 3000],
        'north',
        350,
      ),
    ).toMatchObject({ valid: false, code: 'NON_FINITE' });
    expect(
      validateSpatialSpawnCandidate(
        collisionPlan,
        [3000, 3000],
        'north',
        350,
      ),
    ).toMatchObject({ valid: false, code: 'WALL_SOLID' });

    const doorwayPlan: FloorPlan = {
      ...collisionPlan,
      doors: [
        {
          id: 'door_internal',
          wallId: 'wall_internal',
          offset: 1500,
          width: 1000,
          height: 2100,
          sillHeight: 0,
        },
      ],
    };
    expect(
      validateSpatialSpawnCandidate(
        doorwayPlan,
        [3000, 3000],
        'north',
        350,
      ),
    ).toMatchObject({ valid: false, code: 'DOORWAY_THRESHOLD' });
  });
});
