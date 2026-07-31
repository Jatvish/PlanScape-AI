import type {
  EnvironmentGroundDescriptor,
  EnvironmentGroundTransform,
} from '../geometry/environmentGround';

interface EnvironmentGroundMeshProps {
  readonly descriptor: EnvironmentGroundDescriptor;
  readonly shadowsEnabled: boolean;
  readonly transform: EnvironmentGroundTransform;
}

export function EnvironmentGroundMesh({
  descriptor,
  shadowsEnabled,
  transform,
}: EnvironmentGroundMeshProps) {
  return (
    <group name={descriptor.id} userData={{ classification: descriptor.classification }}>
      <mesh
        name={`${transform.id}:visual`}
        position={transform.position}
        receiveShadow={shadowsEnabled}
        rotation={[0, transform.rotationY, 0]}
      >
        <boxGeometry args={transform.dimensions} />
        <meshStandardMaterial color="#526c45" roughness={1} />
      </mesh>
    </group>
  );
}
