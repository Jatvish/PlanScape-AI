import type { DoorThresholdTransform } from '../geometry/physicsGeometry';

interface DoorThresholdMeshProps {
  readonly shadowsEnabled: boolean;
  readonly threshold: DoorThresholdTransform;
}

export function DoorThresholdMesh({
  shadowsEnabled,
  threshold,
}: DoorThresholdMeshProps) {
  return (
    <mesh
      name={threshold.id}
      position={threshold.position}
      receiveShadow={shadowsEnabled}
      rotation={[0, threshold.rotationY, 0]}
    >
      <boxGeometry args={threshold.dimensions} />
      <meshStandardMaterial color="#c8b79c" roughness={0.9} />
    </mesh>
  );
}
