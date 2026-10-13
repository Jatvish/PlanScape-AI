import type { AvatarMotion } from './walkthroughSettings';

type HorizontalVelocity = { readonly x: number; readonly z: number };

/** A short, bounded acceleration ramp, using the post-collision velocity.
 * Release/blur bypasses this ramp in the player so editing always stops travel. */
export function approachWalkingVelocity(current: HorizontalVelocity, target: HorizontalVelocity, seconds: number): HorizontalVelocity {
  const dx = target.x - current.x, dz = target.z - current.z;
  const difference = Math.hypot(dx, dz);
  const braking = Math.hypot(target.x, target.z) < Math.hypot(current.x, current.z);
  const step = (braking ? 24 : 16) * Math.max(0, Math.min(seconds, 0.05));
  if (difference <= step || difference === 0) return target;
  return { x: current.x + dx * step / difference, z: current.z + dz * step / difference };
}

export function smoothHeading(current: number, target: number, seconds: number): number {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + difference * -Math.expm1(-14 * Math.max(0, seconds));
}

/** Pull in immediately for safety; extend gently after the obstruction clears. */
export function smoothCameraBoom(current: number | null, clearDistance: number, seconds: number): number {
  if (current === null || clearDistance <= current) return clearDistance;
  return current + (clearDistance - current) * -Math.expm1(-8 * Math.max(0, seconds));
}

const smoothStep = (low: number, high: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** Continuous, normalized locomotion avoids clip thrashing near speed thresholds. */
export function locomotionWeights(speed: number, active: boolean): Record<AvatarMotion, number> {
  const moving = active ? smoothStep(0.025, 0.3, speed) : 0;
  const running = smoothStep(2.8, 4.4, speed);
  return { Idle: 1 - moving, Walk: moving * (1 - running), Run: moving * running };
}
