import type { ValidatedPlayerSpawn } from '../geometry/playerSpawn';
import {
  PLAYER_BODY_CENTRE_HEIGHT,
  PLAYER_FALL_RECOVERY_WORLD_Y,
} from './playerConstants';

export interface PlayerFallRecoveryState {
  readonly angularVelocity: readonly [number, number, number];
  readonly headingRadians: number;
  readonly linearVelocity: readonly [number, number, number];
  readonly position: readonly [number, number, number];
}

/**
 * Recover only after the capsule falls five metres below floor level. This is
 * an out-of-bounds guard, not floor-gap detection or collision correction.
 */
export function resolvePlayerFallRecovery(
  currentWorldY: number,
  spawn: ValidatedPlayerSpawn,
  bodyCentreHeight = PLAYER_BODY_CENTRE_HEIGHT,
): PlayerFallRecoveryState | null {
  if (!Number.isFinite(currentWorldY)) {
    throw new TypeError('Player world Y must be finite.');
  }
  if (currentWorldY >= PLAYER_FALL_RECOVERY_WORLD_Y) {
    return null;
  }

  return {
    angularVelocity: [0, 0, 0],
    headingRadians: spawn.headingRadians,
    linearVelocity: [0, 0, 0],
    position: [
      spawn.worldFloorPosition[0],
      spawn.worldFloorPosition[1] + bodyCentreHeight,
      spawn.worldFloorPosition[2],
    ],
  };
}
