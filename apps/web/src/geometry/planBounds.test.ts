import { describe, expect, it } from 'vitest';

import { sampleApartment } from '../fixtures/sampleApartment';
import { getFloorPlanBounds, getRoomBounds } from './planBounds';

describe('plan bounds', () => {
  it('derives deterministic plan bounds in canonical millimetres', () => {
    expect(getFloorPlanBounds(sampleApartment)).toEqual({
      minX: 0,
      maxX: 10000,
      minY: 0,
      maxY: 8000,
      width: 10000,
      depth: 8000,
    });
  });

  it('derives rectangular room extents without world conversion', () => {
    expect(getRoomBounds(sampleApartment.rooms[0])).toMatchObject({
      width: 5800,
      depth: 4800,
    });
  });

  it('includes explicit traversal support points only when requested', () => {
    expect(getFloorPlanBounds(sampleApartment, [[12000, 9000]])).toEqual({
      minX: 0,
      maxX: 12000,
      minY: 0,
      maxY: 9000,
      width: 12000,
      depth: 9000,
    });
    expect(getFloorPlanBounds(sampleApartment).maxX).toBe(10000);
  });
});
