import { describe, expect, it } from 'vitest';

import type { Wall } from '../domain/floorPlan';
import { getWallTransform } from './wallTransform';

const baseWall = {
  id: 'wall_test',
  thickness: 200,
  height: 3000,
} as const;

function wallWithEndpoints(start: Wall['start'], end: Wall['end']): Wall {
  return { ...baseWall, start, end };
}

describe('getWallTransform', () => {
  it('places a horizontal wall along world X', () => {
    const transform = getWallTransform(
      wallWithEndpoints([1000, 2000], [5000, 2000]),
    );

    expect(transform.dimensions).toEqual([4, 3, 0.2]);
    expect(transform.position).toEqual([3, 1.5, 2]);
    expect(transform.rotationY).toBeCloseTo(0);
  });

  it('places a vertical plan wall along world Z', () => {
    const transform = getWallTransform(
      wallWithEndpoints([1000, 1000], [1000, 5000]),
    );

    expect(transform.dimensions).toEqual([4, 3, 0.2]);
    expect(transform.position).toEqual([1, 1.5, 3]);
    expect(transform.rotationY).toBeCloseTo(-Math.PI / 2);
  });

  it('uses Euclidean length and angle for a diagonal wall', () => {
    const transform = getWallTransform(
      wallWithEndpoints([0, 0], [3000, 4000]),
    );

    expect(transform.dimensions).toEqual([5, 3, 0.2]);
    expect(transform.position).toEqual([1.5, 1.5, 2]);
    expect(transform.rotationY).toBeCloseTo(-Math.atan2(4, 3));
  });

  it('rejects a zero-length wall', () => {
    expect(() =>
      getWallTransform(wallWithEndpoints([1000, 1000], [1000, 1000])),
    ).toThrow(/non-zero length/);
  });
});
