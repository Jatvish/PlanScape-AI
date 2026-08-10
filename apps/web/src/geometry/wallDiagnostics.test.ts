import { describe, expect, it } from 'vitest';

import type { FloorPlan, Wall } from '../domain/floorPlan';
import {
  createStructuralWallAudit,
  createWallDiagnosticReport,
  GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM,
} from './wallDiagnostics';

function wall(
  id: string,
  start: Wall['start'],
  end: Wall['end'],
  thickness = 150,
): Wall {
  return { id, start, end, thickness, height: 3000 };
}

describe('wall diagnostics', () => {
  it('classifies duplicate, reversed, partial, layered, nearby, and separate walls', () => {
    const walls = [
      wall('base', [0, 0], [1000, 0]),
      wall('duplicate', [0, 0], [1000, 0]),
      wall('reversed', [1000, 0], [0, 0]),
      wall('partial', [250, 0], [750, 0]),
      wall('layered', [0, 50], [1000, 50]),
      wall('nearby', [0, 180], [1000, 180]),
      wall('separate', [0, 1000], [1000, 1000]),
    ];
    const report = createWallDiagnosticReport(walls);
    const classification = (firstId: string, secondId: string) =>
      report.pairs.find(
        ({ wallIds }) =>
          wallIds.includes(firstId) && wallIds.includes(secondId),
      )?.classification;

    expect(classification('base', 'duplicate')).toBe('DUPLICATE');
    expect(classification('base', 'reversed')).toBe('DUPLICATE');
    expect(classification('base', 'partial')).toBe('NEAR_DUPLICATE');
    expect(classification('base', 'layered')).toBe(
      'POSSIBLE_WALL_FACE_DOUBLE_ENCODING',
    );
    expect(classification('base', 'nearby')).toBe('AMBIGUOUS');
    expect(classification('base', 'separate')).toBe('VALID_SEPARATE_WALLS');
  });

  it('reports short slivers and deterministic junction clusters', () => {
    const walls = [
      wall('horizontal_left', [0, 0], [1000, 0]),
      wall('horizontal_right', [1000, 0], [2000, 0]),
      wall('vertical', [1000, 0], [1000, 1000]),
      wall('sliver', [3000, 0], [3200, 0]),
    ];
    const first = createWallDiagnosticReport(walls);
    const second = createWallDiagnosticReport(walls);

    expect(first).toEqual(second);
    expect(first.shortWalls).toEqual([{ length: 200, wallId: 'sliver' }]);
    expect(first.junctions).toEqual([
      {
        classification: 'AMBIGUOUS',
        centre: [1000, 0],
        endpointCount: 3,
        wallIds: ['horizontal_left', 'horizontal_right', 'vertical'],
      },
    ]);
  });

  it('reports detailed end-to-end continuation clusters at the 40 mm tolerance', () => {
    const walls = [
      wall('first', [0, 0], [1000, 0]),
      wall('second', [1000, 25], [2000, 25]),
    ];
    const floorPlan: FloorPlan = {
      version: '1.0',
      units: 'mm',
      building: { name: 'Diagnostic fixture', defaultCeilingHeight: 3000 },
      source: { kind: 'fixture', scaleStatus: 'confirmed' },
      walls,
      rooms: [],
      doors: [],
      wallOpenings: [],
      windows: [],
      vents: [],
      diagnostics: [],
    };
    const report = createStructuralWallAudit(floorPlan, {
      sourceConfidenceByWallId: { first: 'DERIVED', second: 'ESTIMATED' },
    });

    expect(GOLDEN_ENDPOINT_SNAP_TOLERANCE_MM).toBe(40);
    expect(report.clusters).toEqual([
      expect.objectContaining({
        classification: 'JUNCTION_FRAGMENT',
        endpointDistances: expect.arrayContaining([25]),
        longitudinalGap: 0,
        longitudinalOverlap: 0,
        orientationDifferenceRadians: 0,
        orientationsRadians: [0, 0],
        perpendicularSeparation: 25,
        resultingWallSolidCount: 2,
        segmentLengths: [1000, 1000],
        sourceConfidence: ['DERIVED', 'ESTIMATED'],
        wallIds: ['first', 'second'],
        wallThicknesses: [150, 150],
      }),
    ]);
  });
});
