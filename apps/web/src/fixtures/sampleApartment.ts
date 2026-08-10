import type { FloorPlan } from '../domain/floorPlan';
import type { PlayerSpawnCatalogEntry } from '../geometry/playerSpawnCatalog';

/**
 * Hand-authored, confirmed dimensions used only to exercise deterministic geometry.
 * The fixture is not an interpretation of a real blueprint.
 */
export const sampleApartment = {
  version: '1.0',
  units: 'mm',
  building: {
    name: 'Sample Courtyard Apartment',
    defaultCeilingHeight: 3000,
  },
  source: {
    kind: 'fixture',
    scaleStatus: 'confirmed',
    scaleEvidence: 'Hand-authored deterministic Phase 2 traversal fixture dimensions.',
  },
  walls: [
    {
      id: 'wall_external_north',
      start: [0, 0],
      end: [10000, 0],
      thickness: 250,
      height: 3000,
    },
    {
      id: 'wall_external_east',
      start: [10000, 0],
      end: [10000, 8000],
      thickness: 250,
      height: 3000,
    },
    {
      id: 'wall_external_south',
      start: [10000, 8000],
      end: [0, 8000],
      thickness: 250,
      height: 3000,
    },
    {
      id: 'wall_external_west',
      start: [0, 8000],
      end: [0, 0],
      thickness: 250,
      height: 3000,
    },
    {
      id: 'wall_internal_spine',
      start: [6000, 0],
      end: [6000, 8000],
      thickness: 150,
      height: 3000,
    },
    {
      id: 'wall_internal_west_partition',
      start: [0, 5000],
      end: [6000, 5000],
      thickness: 150,
      height: 3000,
    },
    {
      id: 'wall_internal_east_partition',
      start: [6000, 4000],
      end: [10000, 4000],
      thickness: 150,
      height: 3000,
    },
  ],
  rooms: [
    {
      id: 'room_living',
      name: 'Living Room',
      polygon: [
        [125, 125],
        [5925, 125],
        [5925, 4925],
        [125, 4925],
      ],
      floorElevation: 0,
    },
    {
      id: 'room_kitchen',
      name: 'Kitchen',
      polygon: [
        [125, 5075],
        [5925, 5075],
        [5925, 7875],
        [125, 7875],
      ],
      floorElevation: 0,
    },
    {
      id: 'room_bedroom',
      name: 'Bedroom',
      polygon: [
        [6075, 125],
        [9875, 125],
        [9875, 3925],
        [6075, 3925],
      ],
      floorElevation: 0,
      ceilingHeight: 3000,
    },
    {
      id: 'room_study',
      name: 'Study',
      polygon: [
        [6075, 4075],
        [9875, 4075],
        [9875, 7875],
        [6075, 7875],
      ],
      floorElevation: 0,
    },
  ],
    doors: [
    {
      id: 'door_living_to_kitchen',
      code: 'D1',
      wallId: 'wall_internal_west_partition',
      offset: 2550,
      width: 900,
      height: 2100,
      sillHeight: 0,
    },
    ],
    wallOpenings: [],
    windows: [],
    vents: [],
    diagnostics: [],
} as const satisfies FloorPlan;

/**
 * The point is 1425 mm from the nearest living-room boundary and faces +plan y,
 * directly toward the centered living-to-kitchen doorway.
 */
export const samplePlayerSpawn = {
  id: 'living',
  label: 'Living Room',
  roomId: 'room_living',
  point: [3000, 3500],
  headingRadians: Math.PI,
} as const satisfies PlayerSpawnCatalogEntry;

export const samplePlayerSpawns = [samplePlayerSpawn] as const;
