import { describe, expect, it } from 'vitest';

import type { Room } from '../domain/floorPlan';
import { assertSupportedRoomPolygon, resolveCeilingHeight } from './roomGeometry';

const room: Room = {
  id: 'room_test',
  name: 'Test Room',
  polygon: [
    [0, 0],
    [4000, 0],
    [4000, 3000],
    [0, 3000],
  ],
  floorElevation: 0,
};

describe('room geometry inputs', () => {
  it('falls back to the building ceiling height', () => {
    expect(resolveCeilingHeight(room, 2800)).toBe(2800);
    expect(resolveCeilingHeight({ ...room, ceilingHeight: 3200 }, 2800)).toBe(
      3200,
    );
  });

  it('accepts a simple polygon', () => {
    expect(() => assertSupportedRoomPolygon(room)).not.toThrow();
  });

  it('rejects polygons with too few points', () => {
    expect(() =>
      assertSupportedRoomPolygon({ ...room, polygon: [[0, 0], [1000, 0]] }),
    ).toThrow(/at least three/);
  });

  it('rejects self-intersecting polygons', () => {
    expect(() =>
      assertSupportedRoomPolygon({
        ...room,
        polygon: [
          [0, 0],
          [3000, 3000],
          [0, 3000],
          [3000, 0],
        ],
      }),
    ).toThrow(/self-intersect/);
  });
});
