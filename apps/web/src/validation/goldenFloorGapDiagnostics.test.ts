import { describe, expect, it } from 'vitest';

import { goldenApartment } from '../fixtures/goldenApartment';
import { goldenTraversalSupports } from '../fixtures/goldenTraversalSupports';
import { createGoldenFloorGapDiagnostics } from './goldenFloorGapDiagnostics';

describe('Golden floor-gap diagnostics', () => {
  it('identifies the original Toilet 3 / Bed 3 threshold shortfall', () => {
    const supportsWithoutConnector = goldenTraversalSupports.filter(
      (support) => support.kind !== 'floor-seam-connector',
    );
    const report = createGoldenFloorGapDiagnostics(
      goldenApartment,
      supportsWithoutConnector,
    );
    expect(
      report.find(
        ({ id }) => id === 'floor_gap_door_toilet_3_to_bed_3',
      ),
    ).toEqual({
      approximateGapBounds: {
        minX: 5945,
        maxX: 6145,
        minY: 900,
        maxY: 1700,
        width: 200,
        depth: 800,
      },
      classification: 'SUSPECTED_FLOOR_SEAM',
      id: 'floor_gap_door_toilet_3_to_bed_3',
      involvedSpaceIds: ['room_bed_3', 'room_toilet_3'],
      nearestBoundaries: [
        {
          spaceId: 'room_toilet_3',
          start: [5945, 900],
          end: [5945, 1700],
        },
        {
          spaceId: 'room_bed_3',
          start: [6145, 900],
          end: [6145, 1700],
        },
      ],
      separationMm: 200,
      uncoveredAfterThresholdMm: 50,
      withinSeamTolerance: true,
    });
  });

  it('reports no suspected seam after applying the explicit connector', () => {
    const first = createGoldenFloorGapDiagnostics(goldenApartment);
    const second = createGoldenFloorGapDiagnostics(goldenApartment);
    expect(first).toEqual(second);
    expect(
      first.filter(
        ({ classification }) => classification === 'SUSPECTED_FLOOR_SEAM',
      ),
    ).toEqual([]);
    expect(
      first.find(
        ({ id }) => id === 'floor_gap_door_toilet_3_to_bed_3',
      )?.classification,
    ).toBe('INTENTIONAL_SEPARATION');
    expect(
      first
        .filter(({ id }) => id !== 'floor_gap_door_toilet_3_to_bed_3')
        .every(({ uncoveredAfterThresholdMm }) =>
          uncoveredAfterThresholdMm === 0,
        ),
    ).toBe(true);
  });
});
