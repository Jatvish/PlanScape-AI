import { describe, expect, it } from 'vitest';

import { PLAYER_MINIMUM_SPAWN_CLEARANCE_MM } from '../controls/playerConstants';
import {
  goldenApartment,
  goldenApartmentEvidence,
} from '../fixtures/goldenApartment';
import { goldenTraversalSupports } from '../fixtures/goldenTraversalSupports';
import { createGoldenPlanTopologyReport } from '../validation/goldenPlanValidation';
import { createGoldenUncoveredRegionAudit } from '../validation/goldenUncoveredRegionDiagnostics';
import {
  createEnvironmentGroundDescriptor,
  createEnvironmentGroundTransform,
  environmentGroundContainsPoint,
  ENVIRONMENT_GROUND_CLASSIFICATION,
  GOLDEN_ENVIRONMENT_GROUND_ELEVATION_MM,
  GOLDEN_ENVIRONMENT_GROUND_MARGIN_MM,
} from './environmentGround';
import { createDoorThresholdTransforms } from './physicsGeometry';
import { validateSpatialSpawnCandidate } from './spatialSpawn';
import { segmentFloorPlanWalls } from './wallSegmentation';

describe('non-authoritative environment ground', () => {
  it('creates one deterministic continuous descriptor and shared transform', () => {
    const first = createEnvironmentGroundDescriptor(goldenApartment);
    const second = createEnvironmentGroundDescriptor(goldenApartment);
    expect(first).toEqual(second);
    expect(first.classification).toBe(ENVIRONMENT_GROUND_CLASSIFICATION);
    expect(first.marginMm).toBe(GOLDEN_ENVIRONMENT_GROUND_MARGIN_MM);
    expect(first.spawnAllowed).toBe(false);
    expect('tiles' in first).toBe(false);

    const firstTransform = createEnvironmentGroundTransform(first);
    const secondTransform = createEnvironmentGroundTransform(second);
    expect(firstTransform).toEqual(secondTransform);
    expect(firstTransform).toEqual({
      id: 'non_authoritative_environment_ground',
      dimensions: [35.68, 0.1, 38.86],
      position: [6.035, -0.055, 9.305],
      rotationY: 0,
    });
  });

  it('covers complete Golden plan bounds with the margin on all four sides', () => {
    const descriptor = createEnvironmentGroundDescriptor(goldenApartment);
    expect(descriptor.architecturalBounds).toEqual({
      minX: -1805,
      maxX: 13875,
      minY: -125,
      maxY: 18735,
      width: 15680,
      depth: 18860,
    });
    expect(descriptor.bounds).toEqual({
      minX: -11805,
      maxX: 23875,
      minY: -10125,
      maxY: 28735,
      width: 35680,
      depth: 38860,
    });
    expect(descriptor.architecturalBounds.minX - descriptor.bounds.minX).toBe(
      GOLDEN_ENVIRONMENT_GROUND_MARGIN_MM,
    );
    expect(descriptor.bounds.maxX - descriptor.architecturalBounds.maxX).toBe(
      GOLDEN_ENVIRONMENT_GROUND_MARGIN_MM,
    );
    expect(descriptor.architecturalBounds.minY - descriptor.bounds.minY).toBe(
      GOLDEN_ENVIRONMENT_GROUND_MARGIN_MM,
    );
    expect(descriptor.bounds.maxY - descriptor.architecturalBounds.maxY).toBe(
      GOLDEN_ENVIRONMENT_GROUND_MARGIN_MM,
    );
  });

  it('covers irregular facade recesses, balconies, and both exterior entrances', () => {
    const descriptor = createEnvironmentGroundDescriptor(goldenApartment);
    const representativePoints = [
      [-1000, 2500],
      [-1000, 9500],
      [-75, 5385],
      [-75, 8885],
      [13675, 5550],
      [13675, 7900],
      [13675, 9125],
      [13675, 16950],
      [-1750, 7000],
      [2000, 18500],
      [14000, 4700],
      [14000, 6100],
    ] as const;

    for (const point of representativePoints) {
      expect(environmentGroundContainsPoint(descriptor, point), String(point)).toBe(
        true,
      );
    }
    expect(
      environmentGroundContainsPoint(descriptor, [descriptor.bounds.maxX + 1, 0]),
    ).toBe(false);
    expect(environmentGroundContainsPoint(descriptor, [Number.NaN, 0])).toBe(
      false,
    );
  });

  it('uses one 5 mm lowered top surface that overlaps both exterior thresholds', () => {
    const descriptor = createEnvironmentGroundDescriptor(goldenApartment);
    const transform = createEnvironmentGroundTransform(descriptor);
    const groundTopWorldY = transform.position[1] + transform.dimensions[1] / 2;
    expect(descriptor.elevationMm).toBe(GOLDEN_ENVIRONMENT_GROUND_ELEVATION_MM);
    expect(groundTopWorldY).toBeCloseTo(-0.005, 12);

    const thresholds = createDoorThresholdTransforms(
      segmentFloorPlanWalls(goldenApartment).doorways,
    );
    for (const doorId of [
      'door_main_entry_external',
      'door_maid_service_entry_external',
    ]) {
      const threshold = thresholds.find((candidate) => candidate.doorId === doorId)!;
      const thresholdBottom = threshold.position[1] - threshold.dimensions[1] / 2;
      const thresholdTop = threshold.position[1] + threshold.dimensions[1] / 2;
      expect(groundTopWorldY).toBeGreaterThan(thresholdBottom);
      expect(groundTopWorldY).toBeLessThanOrEqual(thresholdTop);
    }
  });

  it('does not enter room inventory, evidence, or architectural void diagnostics', () => {
    const descriptor = createEnvironmentGroundDescriptor(goldenApartment);
    expect(
      goldenApartment.rooms.some((room) => room.id === descriptor.id),
    ).toBe(false);
    expect(
      createGoldenPlanTopologyReport(
        goldenApartment,
        goldenApartmentEvidence,
      ),
    ).toMatchObject({
      exactEvidenceEntries: 39,
      derivedEvidenceEntries: 20,
      estimatedEvidenceEntries: 189,
    });

    const architecturalRegions = createGoldenUncoveredRegionAudit(
      goldenApartment,
      goldenTraversalSupports,
    ).regions;
    expect(architecturalRegions).toHaveLength(9);
    expect(
      architecturalRegions.filter(
        ({ classification }) => classification === 'DOCUMENTED_SHAFT',
      ),
    ).toHaveLength(2);
    expect(
      architecturalRegions.filter(
        ({ classification }) => classification === 'DOCUMENTED_EXTERIOR_VOID',
      ),
    ).toHaveLength(7);
  });

  it('remains walkable only after entry and cannot be a Golden spatial start', () => {
    const descriptor = createEnvironmentGroundDescriptor(goldenApartment);
    const exteriorPoint = [14000, 4700] as const;
    expect(environmentGroundContainsPoint(descriptor, exteriorPoint)).toBe(true);
    expect(
      validateSpatialSpawnCandidate(
        goldenApartment,
        exteriorPoint,
        'north',
        PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
      ),
    ).toMatchObject({ valid: false, code: 'NOT_ON_WALKABLE_FLOOR' });
  });
});
