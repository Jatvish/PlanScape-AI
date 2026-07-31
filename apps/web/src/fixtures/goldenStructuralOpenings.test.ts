import { describe, expect, it } from 'vitest';

import { PLAYER_MINIMUM_SPAWN_CLEARANCE_MM } from '../controls/playerConstants';
import { createEnvironmentGroundDescriptor } from '../geometry/environmentGround';
import { validatePlayerSpawnCatalog } from '../geometry/playerSpawnCatalog';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { createGoldenFloorGapDiagnostics } from '../validation/goldenFloorGapDiagnostics';
import { createGoldenFloorToWallAudit } from '../validation/goldenFloorToWallDiagnostics';
import { createGoldenUncoveredRegionAudit } from '../validation/goldenUncoveredRegionDiagnostics';
import {
  goldenApartment,
  goldenApartmentEvidence,
  goldenPlayerSpawns,
} from './goldenApartment';
import {
  goldenVentInventory,
  goldenWindowInventory,
  goldenWindowVentInventory,
} from './goldenStructuralOpenings';
import { goldenOpeningInventory } from './goldenTopology';
import { goldenTraversalSupports } from './goldenTraversalSupports';

describe('Golden Phase 3A structural openings', () => {
  it('records the complete PDF window and vent inventory with explicit statuses', () => {
    expect(goldenWindowInventory).toHaveLength(9);
    expect(goldenVentInventory).toHaveLength(6);
    expect(
      goldenWindowInventory.filter(({ status }) => status === 'IMPLEMENTED'),
    ).toHaveLength(8);
    expect(
      goldenVentInventory.filter(({ status }) => status === 'IMPLEMENTED'),
    ).toHaveLength(5);
    expect(
      goldenWindowInventory.filter(({ status }) => status === 'UNSUPPORTED')
        .map(({ architecturalCode }) => architecturalCode),
    ).toEqual(['W7']);
    expect(
      goldenVentInventory.filter(({ status }) => status === 'AMBIGUOUS')
        .map(({ architecturalCode }) => architecturalCode),
    ).toEqual(['EXHAUST ABOVE']);
  });

  it('keeps every implemented inventory entry in the normalized fixture exactly once', () => {
    const implementedWindows = goldenWindowInventory
      .filter(({ status }) => status === 'IMPLEMENTED')
      .map(({ id }) => id)
      .sort();
    const implementedVents = goldenVentInventory
      .filter(({ status }) => status === 'IMPLEMENTED')
      .map(({ id }) => id)
      .sort();

    expect(goldenApartment.windows.map(({ id }) => id).sort()).toEqual(
      implementedWindows,
    );
    expect(goldenApartment.vents.map(({ id }) => id).sort()).toEqual(
      implementedVents,
    );
  });

  it('uses globally unique IDs and existing canonical parent walls', () => {
    const openings = [
      ...goldenApartment.doors,
      ...goldenApartment.windows,
      ...goldenApartment.vents,
    ];
    const identifiers = openings.map(({ id }) => id);
    const wallIds = new Set(goldenApartment.walls.map(({ id }) => id));

    expect(new Set(identifiers).size).toBe(identifiers.length);
    expect(openings.every(({ wallId }) => wallIds.has(wallId))).toBe(true);
    expect(goldenApartment.windows.every(({ sillHeight }) => sillHeight > 0)).toBe(
      true,
    );
    expect(goldenApartment.vents.every(({ sillHeight }) => sillHeight > 0)).toBe(
      true,
    );
  });

  it('generates deterministic finite positive solids and all opening transforms', () => {
    const first = segmentFloorPlanWalls(goldenApartment);
    const second = segmentFloorPlanWalls(goldenApartment);
    expect(first).toEqual(second);
    expect(first.doorways).toHaveLength(25);
    expect(first.openings).toHaveLength(38);
    expect(first.openings.filter(({ kind }) => kind === 'window')).toHaveLength(8);
    expect(first.openings.filter(({ kind }) => kind === 'vent')).toHaveLength(5);
    expect(
      first.solids.every(
        ({ dimensions, position, rotationY }) =>
          dimensions.every((value) => Number.isFinite(value) && value > 0) &&
          position.every(Number.isFinite) &&
          Number.isFinite(rotationY),
      ),
    ).toBe(true);
  });

  it('keeps the accepted structural and traversal baseline counts unchanged', () => {
    expect(goldenApartment.rooms).toHaveLength(27);
    expect(goldenApartment.walls).toHaveLength(54);
    expect(goldenApartment.doors).toHaveLength(25);
    expect(goldenTraversalSupports).toHaveLength(7);
    expect(
      goldenOpeningInventory.filter(({ status }) => status === 'IMPLEMENTED'),
    ).toHaveLength(26);
  });

  it('retains the accepted environment, floor diagnostics, and spawn catalog', () => {
    expect(createEnvironmentGroundDescriptor(goldenApartment)).toMatchObject({
      bounds: {
        minX: -11805,
        maxX: 23875,
        minY: -10125,
        maxY: 28735,
      },
      elevationMm: -5,
      marginMm: 10000,
      spawnAllowed: false,
    });
    expect(
      createGoldenFloorGapDiagnostics(goldenApartment).filter(
        ({ classification }) => classification === 'SUSPECTED_FLOOR_SEAM',
      ),
    ).toEqual([]);
    expect(
      createGoldenFloorToWallAudit(goldenApartment).relationships.filter(
        ({ classification }) => classification === 'FLOOR_TO_WALL_SEAM_DEFECT',
      ),
    ).toEqual([]);
    expect(
      createGoldenUncoveredRegionAudit(
        goldenApartment,
        goldenTraversalSupports,
      ).regions.filter(({ classification }) =>
        classification.startsWith('MISSING_') || classification === 'AMBIGUOUS',
      ),
    ).toEqual([]);
    expect(
      validatePlayerSpawnCatalog(
        goldenApartment,
        goldenPlayerSpawns,
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      ),
    ).toHaveLength(10);
  });

  it('maintains complete evidence for every implemented door, window, and vent', () => {
    const expectedIds = [
      ...goldenApartment.doors,
      ...goldenApartment.windows,
      ...goldenApartment.vents,
    ].map(({ id }) => id).sort();
    const evidenceIds = goldenApartmentEvidence.structuralOpenings
      .map(({ id }) => id)
      .sort();

    expect(evidenceIds).toEqual(expectedIds);
    expect(goldenApartmentEvidence.structuralOpenings.every((opening) =>
      opening.parentWallId.length > 0 &&
      opening.width > 0 &&
      opening.height > 0 &&
      opening.sillHeight >= 0,
    )).toBe(true);
    expect(goldenWindowVentInventory.every(({ existenceConfidence }) =>
      existenceConfidence === 'EXACT',
    )).toBe(true);
  });
});
