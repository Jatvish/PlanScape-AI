import { describe, expect, it } from 'vitest';

import { goldenApartment } from '../fixtures/goldenApartment';
import { goldenTraversalSupports } from '../fixtures/goldenTraversalSupports';
import { createEnvironmentGroundDescriptor } from '../geometry/environmentGround';
import { goldenOpeningInventory } from '../fixtures/goldenTopology';
import { createGoldenTraversalCoverageAudit } from './goldenTraversalCoverageDiagnostics';

describe('complete Golden traversal-floor coverage audit', () => {
  it('audits every implemented adjacency deterministically', () => {
    const environment = createEnvironmentGroundDescriptor(goldenApartment);
    const first = createGoldenTraversalCoverageAudit(
      goldenApartment,
      goldenTraversalSupports,
      environment,
    );
    const second = createGoldenTraversalCoverageAudit(
      goldenApartment,
      goldenTraversalSupports,
      environment,
    );
    const implemented = goldenOpeningInventory.filter(
      ({ status }) => status === 'IMPLEMENTED',
    );

    expect(first).toEqual(second);
    expect(first).toHaveLength(implemented.length);
    expect(first.map(({ openingId }) => openingId).sort()).toEqual(
      implemented.map(({ id }) => id).sort(),
    );
  });

  it('has continuous visual and collider support for every internal connection', () => {
    const report = createGoldenTraversalCoverageAudit(
      goldenApartment,
      goldenTraversalSupports,
      createEnvironmentGroundDescriptor(goldenApartment),
    );
    const internal = report.filter(
      ({ connectionKind }) =>
        connectionKind === 'INTERNAL_APARTMENT_CONNECTIVITY',
    );

    expect(internal).toHaveLength(24);
    expect(internal.every(({ classification }) =>
      classification === 'CONTINUOUS',
    )).toBe(true);
    expect(internal.every(({ uncoveredExtentMm }) => uncoveredExtentMm === 0)).toBe(
      true,
    );
    expect(internal.every(({ visualCoverageContinuous }) =>
      visualCoverageContinuous,
    )).toBe(true);
    expect(internal.every(({ visualSurfaceIds, colliderSurfaceIds }) =>
      JSON.stringify(visualSurfaceIds) === JSON.stringify(colliderSurfaceIds),
    )).toBe(true);
  });

  it('proves both external doors meet the environment ground', () => {
    const report = createGoldenTraversalCoverageAudit(
      goldenApartment,
      goldenTraversalSupports,
      createEnvironmentGroundDescriptor(goldenApartment),
    );
    const external = report.filter(
      ({ connectionKind }) =>
        connectionKind === 'EXTERNAL_ENVIRONMENT_CONNECTIVITY',
    );

    expect(external.map(({ openingId }) => openingId)).toEqual([
      'door_maid_service_entry_external',
      'door_main_entry_external',
    ]);
    expect(external.every(({ classification }) =>
      classification === 'EXTERIOR_TRANSITION',
    )).toBe(true);
    expect(external.every(({ uncoveredExtentMm }) => uncoveredExtentMm === 0)).toBe(
      true,
    );
    expect(
      report.find(({ openingId }) => openingId === 'door_maid_to_toilet')
        ?.classification,
    ).toBe('CONTINUOUS');
  });
});
