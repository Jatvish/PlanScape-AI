import {
  CuboidCollider,
  RigidBody,
  TrimeshCollider,
} from '@react-three/rapier';

import type {
  DoorThresholdTransform,
  FloorColliderMesh,
} from '../geometry/physicsGeometry';
import type { WallSolid } from '../geometry/wallSegmentation';
import type { EnvironmentGroundTransform } from '../geometry/environmentGround';
import type { SafetyBarrierTransform } from '../geometry/exteriorSafety';

interface BuildingCollidersProps {
  readonly environmentGround: EnvironmentGroundTransform | null;
  readonly floors: readonly FloorColliderMesh[];
  readonly safetyBarriers: readonly SafetyBarrierTransform[];
  readonly thresholds: readonly DoorThresholdTransform[];
  readonly wallSolids: readonly WallSolid[];
}

function halfExtents(
  dimensions: readonly [number, number, number],
): [number, number, number] {
  return [dimensions[0] / 2, dimensions[1] / 2, dimensions[2] / 2];
}

export function BuildingColliders({
  environmentGround,
  floors,
  safetyBarriers,
  thresholds,
  wallSolids,
}: BuildingCollidersProps) {
  return (
    <RigidBody colliders={false} type="fixed">
      {wallSolids.map((solid) => (
        <CuboidCollider
          args={halfExtents(solid.dimensions)}
          friction={0}
          key={solid.id}
          name={`${solid.id}:collider`}
          position={solid.position}
          restitution={0}
          rotation={[0, solid.rotationY, 0]}
        />
      ))}

      {floors.map((floor) => (
        <TrimeshCollider
          args={[floor.vertices, floor.indices]}
          friction={0.9}
          key={floor.id}
          name={`${floor.id}:collider`}
          restitution={0}
        />
      ))}

      {thresholds.map((threshold) => (
        <CuboidCollider
          args={halfExtents(threshold.dimensions)}
          friction={0.9}
          key={threshold.id}
          name={`${threshold.id}:collider`}
          position={threshold.position}
          restitution={0}
          rotation={[0, threshold.rotationY, 0]}
        />
      ))}

      {safetyBarriers.map((barrier) => (
        <CuboidCollider
          args={halfExtents(barrier.dimensions)}
          friction={0}
          key={barrier.id}
          name={`${barrier.id}:collider`}
          position={barrier.position}
          restitution={0}
          rotation={[0, barrier.rotationY, 0]}
        />
      ))}

      {environmentGround && (
        <CuboidCollider
          args={halfExtents(environmentGround.dimensions)}
          friction={0.9}
          name={`${environmentGround.id}:collider`}
          position={environmentGround.position}
          restitution={0}
          rotation={[0, environmentGround.rotationY, 0]}
        />
      )}
    </RigidBody>
  );
}
