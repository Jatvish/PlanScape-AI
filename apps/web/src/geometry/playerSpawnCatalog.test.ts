import { describe, expect, it } from 'vitest';

import { PLAYER_MINIMUM_SPAWN_CLEARANCE_MM } from '../controls/playerConstants';
import type { FloorPlan } from '../domain/floorPlan';
import {
  goldenApartment,
  goldenPlayerSpawns,
} from '../fixtures/goldenApartment';
import {
  PLAN_CATALOG,
  resolvePlanSpawn,
} from '../fixtures/planCatalog';
import {
  sampleApartment,
  samplePlayerSpawns,
} from '../fixtures/sampleApartment';
import {
  resolvePlayerSpawn,
  validatePlayerSpawnCatalog,
} from './playerSpawnCatalog';

describe('player spawn catalogs', () => {
  it('validates every Golden and SAMPLE entry at the geometry boundary', () => {
    const golden = validatePlayerSpawnCatalog(
      goldenApartment,
      goldenPlayerSpawns,
      PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
    );
    const sample = validatePlayerSpawnCatalog(
      sampleApartment,
      samplePlayerSpawns,
      PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
    );

    expect(golden.map(({ entry }) => entry.id)).toEqual([
      'drawing_foyer',
      'living',
      'dining',
      'master_bedroom',
      'bedroom_1',
      'bedroom_2',
      'bedroom_3',
      'kitchen',
      'study',
      'maid_room',
    ]);
    expect(sample.map(({ entry }) => entry.id)).toEqual(['living']);
    expect(
      golden.every(
        ({ entry }) =>
          entry.label.trim().length > 0 &&
          entry.point.every(Number.isFinite) &&
          Number.isFinite(entry.headingRadians),
      ),
    ).toBe(true);
  });

  it('is deterministic and rejects duplicate IDs or empty labels', () => {
    const first = validatePlayerSpawnCatalog(
      goldenApartment,
      goldenPlayerSpawns,
      PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
    );
    const second = validatePlayerSpawnCatalog(
      goldenApartment,
      goldenPlayerSpawns,
      PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
    );
    expect(first).toEqual(second);

    expect(() =>
      validatePlayerSpawnCatalog(
        sampleApartment,
        [samplePlayerSpawns[0], { ...samplePlayerSpawns[0] }],
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      ),
    ).toThrow(/must be unique/);
    expect(() =>
      validatePlayerSpawnCatalog(
        sampleApartment,
        [{ ...samplePlayerSpawns[0], id: 'blank', label: '   ' }],
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      ),
    ).toThrow(/must not be empty/);
  });

  it('rejects a spawn overlapping a wall solid or doorway threshold', () => {
    const basePlan: FloorPlan = {
      version: '1.0',
      units: 'mm',
      building: { name: 'Spawn collision fixture', defaultCeilingHeight: 3000 },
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
    const spawn = {
      id: 'collision',
      label: 'Collision',
      roomId: 'room_test',
      point: [3000, 3000],
      headingRadians: 0,
    } as const;

    expect(() =>
      validatePlayerSpawnCatalog(basePlan, [spawn], 350),
    ).toThrow(/wall solid/);

    const doorwayPlan: FloorPlan = {
      ...basePlan,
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
    expect(() =>
      validatePlayerSpawnCatalog(doorwayPlan, [spawn], 350),
    ).toThrow(/doorway threshold/);
  });

  it('resolves selected and fallback entries deterministically', () => {
    expect(resolvePlayerSpawn(goldenPlayerSpawns, 'study').id).toBe('study');
    expect(resolvePlayerSpawn(goldenPlayerSpawns, 'missing').id).toBe(
      'drawing_foyer',
    );
    expect(() => resolvePlayerSpawn([])).toThrow(/empty/);
  });

  it('resets plan selection to each plan catalog default safely', () => {
    expect(resolvePlanSpawn('golden', 'kitchen').id).toBe('kitchen');
    expect(resolvePlanSpawn('sample', 'kitchen')).toBe(
      PLAN_CATALOG.sample.playerSpawns[0],
    );
    expect(resolvePlanSpawn('golden', 'living').id).toBe('living');
    expect(resolvePlanSpawn('golden', 'not-on-plan').id).toBe('drawing_foyer');
  });
});
