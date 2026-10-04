import type { WallSolid } from '../geometry/wallSegmentation';
import { WallSurfaceMaterial } from '../interiors/WallSurfaceMaterial';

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
      <WallSurfaceMaterial finishId="warm_ivory_paint" width={solid.dimensions[0]} height={solid.dimensions[1]}
        uStartMm={0} vStartMm={0} />
    </mesh>
  );
}
