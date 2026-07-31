import { describe, expect, it } from 'vitest';

import {
  createGoldenApartmentFixture,
  goldenApartment,
} from '../fixtures/goldenApartment';
import { goldenTraversalSupports } from '../fixtures/goldenTraversalSupports';
import { createGoldenUncoveredRegionAudit } from './goldenUncoveredRegionDiagnostics';

describe('Golden uncovered-region diagnostics', () => {
  it('enumerates every remaining connected region deterministically', () => {
    const first = createGoldenUncoveredRegionAudit(
      createGoldenApartmentFixture(),
      goldenTraversalSupports,
    );
    const second = createGoldenUncoveredRegionAudit(
      createGoldenApartmentFixture(),
      goldenTraversalSupports,
    );

    expect(first).toEqual(second);
    expect(
      first.regions.map(
        ({ areaMm2, bounds, classification, enclosure }) => ({
          areaMm2,
          bounds,
          classification,
          enclosure,
        }),
      ),
    ).toEqual([
      {
        areaMm2: 7_487_800,
        bounds: {
          minX: -1680,
          maxX: 0,
          minY: 0,
          maxY: 5210,
          width: 1680,
          depth: 5210,
        },
        classification: 'DOCUMENTED_EXTERIOR_VOID',
        enclosure: 'EXTERIOR',
      },
      {
        areaMm2: 22_500,
        bounds: {
          minX: -150,
          maxX: 0,
          minY: 5310,
          maxY: 5460,
          width: 150,
          depth: 150,
        },
        classification: 'DOCUMENTED_SHAFT',
        enclosure: 'ENCLOSED',
      },
      {
        areaMm2: 22_500,
        bounds: {
          minX: 13600,
          maxX: 13750,
          minY: 5490,
          maxY: 5700,
          width: 150,
          depth: 210,
        },
        classification: 'DOCUMENTED_EXTERIOR_VOID',
        enclosure: 'EXTERIOR',
      },
      {
        areaMm2: 22_500,
        bounds: {
          minX: 13600,
          maxX: 13750,
          minY: 7830,
          maxY: 7980,
          width: 150,
          depth: 150,
        },
        classification: 'DOCUMENTED_EXTERIOR_VOID',
        enclosure: 'EXTERIOR',
      },
      {
        areaMm2: 22_500,
        bounds: {
          minX: -150,
          maxX: 0,
          minY: 8810,
          maxY: 8960,
          width: 150,
          depth: 150,
        },
        classification: 'DOCUMENTED_SHAFT',
        enclosure: 'ENCLOSED',
      },
      {
        areaMm2: 15_000,
        bounds: {
          minX: 13650,
          maxX: 13750,
          minY: 9050,
          maxY: 9200,
          width: 100,
          depth: 150,
        },
        classification: 'DOCUMENTED_EXTERIOR_VOID',
        enclosure: 'EXTERIOR',
      },
      {
        areaMm2: 13_819_000,
        bounds: {
          minX: -1680,
          maxX: 0,
          minY: 9060,
          maxY: 18610,
          width: 1680,
          depth: 9550,
        },
        classification: 'DOCUMENTED_EXTERIOR_VOID',
        enclosure: 'EXTERIOR',
      },
      {
        areaMm2: 15_000,
        bounds: {
          minX: 13650,
          maxX: 13750,
          minY: 16890,
          maxY: 17040,
          width: 100,
          depth: 150,
        },
        classification: 'DOCUMENTED_EXTERIOR_VOID',
        enclosure: 'EXTERIOR',
      },
      {
        areaMm2: 24_000,
        bounds: {
          minX: 13650,
          maxX: 13750,
          minY: 18370,
          maxY: 18610,
          width: 100,
          depth: 240,
        },
        classification: 'DOCUMENTED_EXTERIOR_VOID',
        enclosure: 'EXTERIOR',
      },
    ]);
  });

  it('identifies both pre-correction interstitial defects numerically', () => {
    const acceptedSupports = goldenTraversalSupports.filter(
      ({ kind }) => kind !== 'interstitial-floor-support',
    );
    const defects = createGoldenUncoveredRegionAudit(
      goldenApartment,
      acceptedSupports,
    ).regions.filter(({ classification }) =>
      classification.startsWith('MISSING_'),
    );

    expect(defects).toMatchObject([
      {
        areaMm2: 4_500,
        bounds: {
          minX: 11220,
          maxX: 11370,
          minY: 5670,
          maxY: 5700,
        },
        classification: 'MISSING_INTERSTITIAL_FLOOR',
        nearestRoomIds: [
          'room_maid',
          'room_passage_powder',
          'room_drawing',
        ],
      },
      {
        areaMm2: 22_500,
        bounds: {
          minX: 2740,
          maxX: 2890,
          minY: 10490,
          maxY: 10640,
        },
        classification: 'MISSING_INTERSTITIAL_FLOOR',
        nearestRoomIds: [
          'room_dress_bed_2',
          'room_master_dress',
          'room_master_toilet',
          'room_toilet_2',
        ],
      },
    ]);
  });

  it('leaves documented shafts and exterior voids but no unexplained floor defect', () => {
    const regions = createGoldenUncoveredRegionAudit(
      goldenApartment,
      goldenTraversalSupports,
    ).regions;
    expect(
      regions.filter(({ classification }) => classification === 'DOCUMENTED_SHAFT'),
    ).toHaveLength(2);
    expect(
      regions.filter(
        ({ classification }) => classification === 'DOCUMENTED_EXTERIOR_VOID',
      ),
    ).toHaveLength(7);
    expect(
      regions.filter(({ classification }) =>
        [
          'AMBIGUOUS',
          'MISSING_CIRCULATION_FLOOR',
          'MISSING_INTERSTITIAL_FLOOR',
        ].includes(classification),
      ),
    ).toEqual([]);
  });
});
