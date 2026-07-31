import type { WallSolid } from '../geometry/wallSegmentation';

interface WallMeshProps {
  readonly shadowsEnabled: boolean;
  readonly solid: WallSolid;
}

export function WallMesh({ shadowsEnabled, solid }: WallMeshProps) {
  return (
    <mesh
      castShadow={shadowsEnabled}
      receiveShadow={shadowsEnabled}
      name={solid.id}
      position={solid.position}
      rotation={[0, solid.rotationY, 0]}
    >
      <boxGeometry args={solid.dimensions} />
      <meshStandardMaterial color="#d7d2c7" roughness={0.82} />
    </mesh>
  );
}
