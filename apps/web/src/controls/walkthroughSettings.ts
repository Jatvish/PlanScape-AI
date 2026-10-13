import { PLAYER_BODY_GROUND_CLEARANCE, PLAYER_CAPSULE_RADIUS, PLAYER_EYE_HEIGHT, PLAYER_STANDING_HEIGHT } from './playerConstants';

export type WalkthroughView = 'firstPerson' | 'thirdPerson';
export interface WalkthroughSettings {
  readonly view: WalkthroughView;
  readonly heightMm: number;
}
export const DEFAULT_WALKTHROUGH: WalkthroughSettings = { view: 'firstPerson', heightMm: 1778 };
export const MIN_PERSON_HEIGHT_MM = 1200;
export const MAX_PERSON_HEIGHT_MM = 2200;

export function playerDimensions(heightMm: number) {
  if (!Number.isFinite(heightMm) || heightMm < MIN_PERSON_HEIGHT_MM || heightMm > MAX_PERSON_HEIGHT_MM) {
    throw new RangeError(`Person height must be between ${MIN_PERSON_HEIGHT_MM} and ${MAX_PERSON_HEIGHT_MM} mm.`);
  }
  const height = heightMm / 1000;
  return {
    height,
    radius: PLAYER_CAPSULE_RADIUS,
    capsuleHalfHeight: (height - 2 * PLAYER_CAPSULE_RADIUS) / 2,
    bodyCentreHeight: height / 2 + PLAYER_BODY_GROUND_CLEARANCE,
    eyeHeight: height * PLAYER_EYE_HEIGHT / PLAYER_STANDING_HEIGHT,
    cameraPivotHeight: height * 0.65,
    followDistance: height * 1.65,
  };
}

export function parseWalkthroughSettings(value: unknown): WalkthroughSettings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError('Walkthrough settings must be an object.');
  const record = value as Record<string, unknown>;
  if (record.view !== 'firstPerson' && record.view !== 'thirdPerson') throw new TypeError('Unknown walkthrough view.');
  if (typeof record.heightMm !== 'number') throw new TypeError('Person height must be a number.');
  playerDimensions(record.heightMm);
  return { view: record.view, heightMm: Math.round(record.heightMm * 1000) / 1000 };
}

/** Leave a small gap before the swept camera sphere reaches architecture. */
export function cameraBoomDistance(desired: number, hitDistance: number | null): number {
  return hitDistance === null ? desired : Math.max(0, Math.min(desired, hitDistance - 0.04));
}

export type AvatarMotion = 'Idle' | 'Walk' | 'Run';
export function avatarMotion(speed: number, active: boolean): AvatarMotion {
  return !active || speed < 0.08 ? 'Idle' : speed > 3.2 ? 'Run' : 'Walk';
}

export interface AvatarTravelSample { readonly seconds: number; readonly distance: number; readonly speed: number }
/** Physics ticks and display frames can differ. Measure a short travel window
 * so an unchanged interpolated position at 144 Hz never flips walk/idle each frame. */
export function sampleAvatarTravel(previous: AvatarTravelSample, distance: number, delta: number): AvatarTravelSample {
  const seconds = previous.seconds + Math.max(0, delta);
  const travelled = previous.distance + Math.max(0, distance);
  return seconds >= 0.1 ? { seconds: 0, distance: 0, speed: Math.min(5, travelled / seconds) }
    : { seconds, distance: travelled, speed: previous.speed };
}
