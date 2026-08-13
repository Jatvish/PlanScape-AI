import { describe, expect, it } from 'vitest';

import {
  defaultOpeningVerticalExtent,
  openingFromWallSpan,
} from './graphicalOpeningPlacement';

describe('graphical balcony railing placement', () => {
  it('uses a positive curb below the default railing top', () => {
    expect(defaultOpeningVerticalExtent('balcony_railing')).toEqual({
      bottomMm: 150,
      topMm: 1100,
    });
  });

  it('creates a reviewed exposed edge from two points on one wall', () => {
    expect(openingFromWallSpan(
      'exterior-edge-001',
      { kind: 'balcony_railing', code: 'Master balcony', bottomMm: 150, topMm: 1100 },
      { distanceMm: 0, offsetMm: 100, point: [100, 0], wallId: 'wall-1' },
      { distanceMm: 0, offsetMm: 2100, point: [2100, 0], wallId: 'wall-1' },
    )).toEqual({
      accessOpeningId: null,
      classification: 'EXPOSED_EDGE',
      curbHeightMm: 150,
      id: 'exterior-edge-001',
      railingHeightMm: 1100,
      spaceName: 'Master balcony',
      wallId: 'wall-1',
    });
  });
});
