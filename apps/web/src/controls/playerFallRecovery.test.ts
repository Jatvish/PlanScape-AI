import { describe, expect, it } from 'vitest';

import { resolvePlayerFallRecovery } from './playerFallRecovery';
import {
  PLAYER_BODY_CENTRE_HEIGHT,
  PLAYER_FALL_RECOVERY_WORLD_Y,
} from './playerConstants';

const spawn = {
  headingRadians: Math.PI / 2,
  worldFloorPosition: [7, 0, 7] as [number, number, number],
};

describe('player fall recovery', () => {
  it('does not reset at or above the documented threshold', () => {
    expect(resolvePlayerFallRecovery(0, spawn)).toBeNull();
    expect(
      resolvePlayerFallRecovery(PLAYER_FALL_RECOVERY_WORLD_Y, spawn),
    ).toBeNull();
  });

  it('restores the selected spawn, heading, and zero velocities below threshold', () => {
    expect(
      resolvePlayerFallRecovery(PLAYER_FALL_RECOVERY_WORLD_Y - 0.01, spawn),
    ).toEqual({
      position: [7, PLAYER_BODY_CENTRE_HEIGHT, 7],
      linearVelocity: [0, 0, 0],
      angularVelocity: [0, 0, 0],
      headingRadians: Math.PI / 2,
    });
  });

  it('rejects a non-finite physics position', () => {
    expect(() => resolvePlayerFallRecovery(Number.NaN, spawn)).toThrow(
      TypeError,
    );
  });
});
