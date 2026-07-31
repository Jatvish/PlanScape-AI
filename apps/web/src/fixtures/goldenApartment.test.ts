import { describe, expect, it } from 'vitest';

import { PLAYER_MINIMUM_SPAWN_CLEARANCE_MM } from '../controls/playerConstants';
import { getRoomBounds } from '../geometry/planBounds';
import { validatePlayerSpawn } from '../geometry/playerSpawn';
import { assertSupportedRoomPolygon } from '../geometry/roomGeometry';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { getWallTransform } from '../geometry/wallTransform';
import {
  createGoldenPlanTopologyReport,
  validateGoldenPlan,
} from '../validation/goldenPlanValidation';
import {
  createGoldenApartmentFixture,
  goldenApartment,
  goldenApartmentEvidence,
  goldenPlayerSpawn,
  goldenPlayerSpawns,
} from './goldenApartment';
import { validatePlayerSpawnCatalog } from '../geometry/playerSpawnCatalog';

function expectUnique(values: readonly string[]): void {
  expect(new Set(values).size).toBe(values.length);
}

describe('golden apartment fixture', () => {
  it('has unique room, wall, door, window, and vent identifiers', () => {
    expectUnique(goldenApartment.rooms.map((room) => room.id));
    expectUnique(goldenApartment.walls.map((wall) => wall.id));
    expectUnique(goldenApartment.doors.map((door) => door.id));
    expectUnique(goldenApartment.windows.map((window) => window.id));
    expectUnique(goldenApartment.vents.map((vent) => vent.id));
  });

  it('preserves every exact PDF room dimension in polygon bounds', () => {
    for (const evidence of goldenApartmentEvidence.rooms) {
      const room = goldenApartment.rooms.find(
        (candidate) => candidate.id === evidence.roomId,
      );
      expect(room, evidence.roomId).toBeDefined();
      expect(getRoomBounds(room!)).toMatchObject({
        width: evidence.width,
        depth: evidence.depth,
      });
      expect(() => assertSupportedRoomPolygon(room!)).not.toThrow();
    }
  });

  it('contains only finite, positive, non-zero wall geometry', () => {
    for (const wall of goldenApartment.walls) {
      expect(Number.isFinite(wall.thickness)).toBe(true);
      expect(Number.isFinite(wall.height)).toBe(true);
      expect(wall.thickness).toBeGreaterThan(0);
      expect(wall.height).toBeGreaterThan(0);
      expect(() => getWallTransform(wall)).not.toThrow();
    }
  });

  it('resolves every implemented opening against its parent wall', () => {
    const wallIds = new Set(goldenApartment.walls.map((wall) => wall.id));
    for (const door of goldenApartment.doors) {
      expect(wallIds.has(door.wallId), door.id).toBe(true);
    }
    expect(() => segmentFloorPlanWalls(goldenApartment)).not.toThrow();
  });

  it('generates only finite, positive wall solids', () => {
    const layout = segmentFloorPlanWalls(goldenApartment);
    for (const solid of layout.solids) {
      expect(solid.dimensions.every((value) => Number.isFinite(value))).toBe(true);
      expect(solid.dimensions.every((value) => value > 0)).toBe(true);
      expect(solid.position.every((value) => Number.isFinite(value))).toBe(true);
      expect(Number.isFinite(solid.rotationY)).toBe(true);
    }
  });

  it('validates the configured first-person spawn', () => {
    expect(
      validatePlayerSpawn(
        goldenApartment,
        goldenPlayerSpawn,
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      ),
    ).toEqual({
      headingRadians: Math.PI / 2,
      worldFloorPosition: [11.8, 0, 4.5],
    });
  });

  it('validates every deterministic Golden first-person spawn', () => {
    expect(
      validatePlayerSpawnCatalog(
        goldenApartment,
        goldenPlayerSpawns,
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      ),
    ).toHaveLength(10);
  });

  it('produces deterministic fixture and segmentation output', () => {
    expect(createGoldenApartmentFixture()).toEqual(
      createGoldenApartmentFixture(),
    );
    expect(segmentFloorPlanWalls(goldenApartment)).toEqual(
      segmentFloorPlanWalls(goldenApartment),
    );
  });

  it('passes the dedicated validation layer and reports confidence counts', () => {
    expect(() =>
      validateGoldenPlan(
        goldenApartment,
        goldenPlayerSpawn,
        goldenApartmentEvidence,
      ),
    ).not.toThrow();

    const report = createGoldenPlanTopologyReport(
      goldenApartment,
      goldenApartmentEvidence,
    );
    expect(report).toMatchObject({
      rooms: 27,
      walls: 54,
      doors: 25,
      windows: 8,
      vents: 5,
      implementedOpenings: 26,
      implementedWindows: 8,
      implementedVents: 5,
      ambiguousOpenings: 1,
      unsupportedOpenings: 0,
      unreachableSpaces: 3,
      exactEvidenceEntries: 39,
      derivedEvidenceEntries: 20,
      estimatedEvidenceEntries: 189,
      estimatedFloorSupportEvidenceEntries: 2,
    });
    expect(report.exactEvidenceEntries).toBeGreaterThan(0);
    expect(report.derivedEvidenceEntries).toBeGreaterThan(0);
    expect(report.estimatedEvidenceEntries).toBeGreaterThan(0);
  });
});
