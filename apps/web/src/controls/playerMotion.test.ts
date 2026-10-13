import { describe, expect, it } from 'vitest';
import { approachWalkingVelocity, locomotionWeights, smoothCameraBoom, smoothHeading } from './playerMotion';

describe('responsive walking motion', () => {
  it('ramps up promptly, brakes promptly and never overshoots or adds diagonal speed', () => {
    let velocity = { x: 0, z: 0 };
    const target = { x: 2.4 / Math.SQRT2, z: -2.4 / Math.SQRT2 };
    for (let tick = 0; tick < 12; tick++) {
      velocity = approachWalkingVelocity(velocity, target, 1 / 60);
      expect(Math.hypot(velocity.x, velocity.z)).toBeLessThanOrEqual(2.4 + 1e-10);
      if (tick === 0) expect(Math.hypot(velocity.x, velocity.z)).toBeCloseTo(16 / 60);
    }
    expect(velocity).toEqual(target);
    for (let tick = 0; tick < 6; tick++) velocity = approachWalkingVelocity(velocity, { x: 0, z: 0 }, 1 / 60);
    expect(velocity).toEqual({ x: 0, z: 0 });
  });
  it('starts from actual blocked velocity without banking motion behind a wall', () => {
    const first = approachWalkingVelocity({ x: 0, z: 0 }, { x: 0, z: 5 }, 1 / 60);
    const stillBlocked = approachWalkingVelocity({ x: 0, z: 0 }, { x: 0, z: 5 }, 1 / 60);
    expect(stillBlocked).toEqual(first);
    expect(stillBlocked.z).toBeLessThan(0.3);
    expect(approachWalkingVelocity({ x: 0, z: 0 }, { x: 0, z: 5 }, 5).z).toBe(0.8);
  });
  it('turns smoothly over the angle seam without spinning the long way around', () => {
    const result = smoothHeading(Math.PI - 0.02, -Math.PI + 0.02, 1 / 60);
    expect(result).toBeGreaterThan(Math.PI - 0.02);
    expect(result).toBeLessThan(Math.PI + 0.02);
    expect(smoothHeading(0, Math.PI / 2, 1 / 60)).toBeGreaterThan(0);
    expect(smoothHeading(0, Math.PI / 2, 1 / 60)).toBeLessThan(Math.PI / 2);
  });
  it('produces the same turn and outward boom damping at different render rates', () => {
    const sample = (fps: number) => {
      let heading = 0, boom = 0.8;
      for (let i = 0; i < fps / 2; i++) {
        heading = smoothHeading(heading, 1, 1 / fps);
        boom = smoothCameraBoom(boom, 3, 1 / fps);
      }
      return { heading, boom };
    };
    expect(sample(30).heading).toBeCloseTo(sample(144).heading, 10);
    expect(sample(30).boom).toBeCloseTo(sample(144).boom, 10);
  });
  it('never smooths the camera through a new obstruction', () => {
    expect(smoothCameraBoom(3, 0.7, 1 / 144)).toBe(0.7);
    expect(smoothCameraBoom(null, 0.7, 1 / 144)).toBe(0.7);
    expect(smoothCameraBoom(0.7, 3, 1 / 144)).toBeGreaterThan(0.7);
    expect(smoothCameraBoom(0.7, 3, 1 / 144)).toBeLessThan(0.9);
    expect(smoothCameraBoom(0.7, 0, 1 / 144)).toBe(0);
  });
  it('blends idle/walk/run continuously and stops locomotion after release', () => {
    for (const speed of [0, 0.05, 0.1, 0.3, 2.4, 3.2, 3.21, 4.4, 5]) {
      const result = locomotionWeights(speed, true);
      expect(result.Idle + result.Walk + result.Run).toBeCloseTo(1, 12);
      expect(Object.values(result).every(weight => weight >= 0 && weight <= 1)).toBe(true);
      expect(locomotionWeights(speed, false)).toEqual({ Idle: 1, Walk: 0, Run: 0 });
    }
    expect(locomotionWeights(3.2, true).Run).toBeCloseTo(locomotionWeights(3.21, true).Run, 1);
  });
});
