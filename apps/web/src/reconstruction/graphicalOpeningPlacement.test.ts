import { describe, expect, it } from 'vitest';

import type { Wall } from '../domain/floorPlan';
import {
  defaultOpeningVerticalExtent,
  openingFromWallSpan,
  pointAtWallOffset,
  snapPointToWall,
  snapPointToWalls,
} from './graphicalOpeningPlacement';

const walls: readonly Wall[] = [
  { id: 'wall-b', start: [0, 1000], end: [4000, 1000], thickness: 150, height: 3000 },
  { id: 'wall-a', start: [0, 0], end: [4000, 0], thickness: 150, height: 3000 },
];

describe('graphical structural opening placement', () => {
  it('snaps deterministically to the nearest generated wall', () => {
    expect(snapPointToWalls([1250, 40], walls, 100)).toMatchObject({
      wallId: 'wall-a',
      offsetMm: 1250,
      point: [1250, 0],
    });
    expect(snapPointToWalls([1250, 500], walls, 100)).toBeNull();
  });

  it('restricts the second point to the initially selected wall', () => {
    expect(snapPointToWall([2250, 30], walls[1], 100)).toMatchObject({
      wallId: 'wall-a',
      offsetMm: 2250,
    });
    expect(snapPointToWall([2250, 1000], walls[1], 100)).toBeNull();
  });

  it('creates canonical wall-relative geometry from either click direction', () => {
    const first = snapPointToWall([2200, 0], walls[1], 100);
    const second = snapPointToWall([1000, 0], walls[1], 100);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(
      openingFromWallSpan(
        'manual-opening-001',
        { kind: 'window', code: 'W1', bottomMm: 900, topMm: 2100 },
        first!,
        second!,
      ),
    ).toEqual({
      id: 'manual-opening-001',
      kind: 'window',
      code: 'W1',
      wallId: 'wall-a',
      offsetMm: 1000,
      widthMm: 1200,
      heightMm: 1200,
      sillHeightMm: 900,
    });
  });

  it('rejects spans across walls and spans too narrow to be structural', () => {
    const wallA = snapPointToWall([1000, 0], walls[1], 100)!;
    const wallB = snapPointToWall([1300, 1000], walls[0], 100)!;
    expect(
      openingFromWallSpan(
        'opening',
        { kind: 'door', code: null, bottomMm: 0, topMm: 2100 },
        wallA,
        wallB,
      ),
    ).toBeNull();
    expect(
      openingFromWallSpan(
        'opening',
        { kind: 'door', code: null, bottomMm: 0, topMm: 2100 },
        wallA,
        { ...wallA, offsetMm: wallA.offsetMm + 50 },
      ),
    ).toBeNull();
  });

  it('provides explicit editable vertical defaults and wall points', () => {
    expect(defaultOpeningVerticalExtent('door')).toEqual({ bottomMm: 0, topMm: 2100 });
    expect(defaultOpeningVerticalExtent('window')).toEqual({ bottomMm: 900, topMm: 2100 });
    expect(pointAtWallOffset(walls[1], 1250)).toEqual([1250, 0]);
  });
});
