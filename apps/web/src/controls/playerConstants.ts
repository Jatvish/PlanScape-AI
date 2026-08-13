export const PLAYER_CAPSULE_RADIUS = 0.3;
export const PLAYER_STANDING_HEIGHT = 1.778;
export const PLAYER_CAPSULE_HALF_HEIGHT =
  (PLAYER_STANDING_HEIGHT - PLAYER_CAPSULE_RADIUS * 2) / 2;
export const PLAYER_BODY_GROUND_CLEARANCE = 0.02;
export const PLAYER_EYE_HEIGHT = 1.67;
export const PLAYER_MOVEMENT_SPEED = 2.4;
export const PLAYER_SPRINT_SPEED = 5;
export const PLAYER_MINIMUM_SPAWN_CLEARANCE_MM = 350;
export const PLAYER_BODY_CENTRE_HEIGHT =
  PLAYER_CAPSULE_HALF_HEIGHT +
  PLAYER_CAPSULE_RADIUS +
  PLAYER_BODY_GROUND_CLEARANCE;
export const PLAYER_FALL_RECOVERY_WORLD_Y = -5;

export interface PlayerWorldPosition {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
