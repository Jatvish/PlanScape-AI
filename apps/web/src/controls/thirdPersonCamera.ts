import type { useRapier } from '@react-three/rapier';
import { cameraBoomDistance } from './walkthroughSettings';

type Physics = ReturnType<typeof useRapier>;
type Vector = { x: number; y: number; z: number };
/** A sphere sweep protects the camera near plane, excluding only its own player. */
export function clearCameraDistance(world: Physics['world'], ball: InstanceType<Physics['rapier']['Ball']>,
  pivot: Vector, direction: Vector, desired: number, player: ReturnType<Physics['world']['createRigidBody']>): number {
  const hit = world.castShape(pivot, { x: 0, y: 0, z: 0, w: 1 }, direction, ball,
    0, desired, true, undefined, undefined, undefined, player);
  return cameraBoomDistance(desired, hit?.time_of_impact ?? null);
}
