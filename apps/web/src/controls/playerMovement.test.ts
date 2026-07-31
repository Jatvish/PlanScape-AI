import { describe, expect, it } from 'vitest';

import {
  PLAYER_MOVEMENT_SPEED,
  PLAYER_SPRINT_SPEED,
} from './playerConstants';
import {
  resolvePlayerMovement,
  type PlayerMovementInput,
} from './playerMovement';

const idleInput: PlayerMovementInput = {
  backward: false,
  forward: false,
  left: false,
  right: false,
  sprint: false,
};

describe('resolvePlayerMovement', () => {
  it('preserves the 2.4 m/s normal movement speed', () => {
    expect(PLAYER_MOVEMENT_SPEED).toBe(2.4);
    expect(resolvePlayerMovement({ ...idleInput, forward: true }).speed).toBe(
      2.4,
    );
  });

  it('selects the 5.0 m/s sprint speed for Left Shift plus movement', () => {
    expect(PLAYER_SPRINT_SPEED).toBe(5);
    expect(
      resolvePlayerMovement({ ...idleInput, forward: true, sprint: true }).speed,
    ).toBe(5);
  });

  it('does not introduce movement when sprint is held without a direction', () => {
    expect(resolvePlayerMovement({ ...idleInput, sprint: true })).toEqual({
      forwardAxis: 0,
      rightAxis: 0,
      speed: 0,
    });
  });

  it('normalizes diagonal movement while retaining sprint speed', () => {
    const movement = resolvePlayerMovement({
      ...idleInput,
      forward: true,
      right: true,
      sprint: true,
    });

    expect(Math.hypot(movement.forwardAxis, movement.rightAxis)).toBeCloseTo(1);
    expect(movement.forwardAxis).toBeCloseTo(Math.SQRT1_2);
    expect(movement.rightAxis).toBeCloseTo(Math.SQRT1_2);
    expect(movement.speed).toBe(5);
  });
});
