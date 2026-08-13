import { describe, expect, it } from 'vitest';

import type { Room } from '../domain/floorPlan';
import { getRoomFocusBounds, isRoomFocusedPlacementAllowed } from './roomFocus';

const room: Room = {
  id: 'living',
  name: 'Living',
  floorElevation: 0,
  polygon: [[1000, 2000], [5000, 2000], [5000, 5000], [1000, 5000]],
};

describe('room-focused interior editing', () => {
  it('derives a deterministic camera target from the room polygon', () => {
    expect(getRoomFocusBounds(room)).toEqual({
      minX: 1000, maxX: 5000, minY: 2000, maxY: 5000,
      width: 4000, depth: 3000, centreX: 3000, centreY: 3500,
    });
  });

  it('allows unrestricted placement without focus and constrains focused placement', () => {
    expect(isRoomFocusedPlacementAllowed([9000, 9000], null)).toBe(true);
    expect(isRoomFocusedPlacementAllowed([3000, 3500], room)).toBe(true);
    expect(isRoomFocusedPlacementAllowed([9000, 9000], room)).toBe(false);
  });
});
