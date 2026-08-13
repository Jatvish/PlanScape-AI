import { describe, expect, it } from 'vitest';

import {
  PLAYER_CAPSULE_HALF_HEIGHT,
  PLAYER_CAPSULE_RADIUS,
  PLAYER_EYE_HEIGHT,
  PLAYER_STANDING_HEIGHT,
} from './playerConstants';

describe('first-person player scale', () => {
  it('uses a 5 foot 10 inch physical capsule with a realistic eye level', () => {
    expect(PLAYER_STANDING_HEIGHT).toBeCloseTo(1.778);
    expect(PLAYER_CAPSULE_HALF_HEIGHT * 2 + PLAYER_CAPSULE_RADIUS * 2).toBeCloseTo(
      PLAYER_STANDING_HEIGHT,
    );
    expect(PLAYER_EYE_HEIGHT).toBeCloseTo(1.67);
    expect(PLAYER_EYE_HEIGHT).toBeLessThan(PLAYER_STANDING_HEIGHT);
  });
});
