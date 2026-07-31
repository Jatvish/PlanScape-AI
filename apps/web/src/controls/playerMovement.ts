import {
  PLAYER_MOVEMENT_SPEED,
  PLAYER_SPRINT_SPEED,
} from './playerConstants';

export interface PlayerMovementInput {
  backward: boolean;
  forward: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
}

export interface ResolvedPlayerMovement {
  readonly forwardAxis: number;
  readonly rightAxis: number;
  readonly speed: number;
}

/** Resolve keys into normalized local axes and a world-units-per-second speed. */
export function resolvePlayerMovement(
  input: Readonly<PlayerMovementInput>,
): ResolvedPlayerMovement {
  let forwardAxis = Number(input.forward) - Number(input.backward);
  let rightAxis = Number(input.right) - Number(input.left);
  const magnitude = Math.hypot(forwardAxis, rightAxis);

  if (magnitude > 1) {
    forwardAxis /= magnitude;
    rightAxis /= magnitude;
  }

  return {
    forwardAxis,
    rightAxis,
    speed:
      magnitude > 0
        ? input.sprint
          ? PLAYER_SPRINT_SPEED
          : PLAYER_MOVEMENT_SPEED
        : 0,
  };
}
