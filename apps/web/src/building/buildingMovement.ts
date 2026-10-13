import type { RapierContext } from '@react-three/rapier';

/** Same capsule/real step collision setup in the viewer and headless physics tests. */
export function createBuildingCharacterController(world: RapierContext['world']) {
  const control = world.createCharacterController(0.01);
  control.enableAutostep(0.22, 0.15, false);
  control.enableSnapToGround(0.25);
  control.setSlideEnabled(true);
  return control;
}
