import { useMemo } from 'react';
import { DoubleSide } from 'three';

import { createRoomShape } from '../geometry/roomGeometry';
import { mmToWorld } from '../geometry/scale';
import type { TraversalSupportSurface } from '../geometry/traversalSupport';

interface TraversalSupportMeshProps {
  readonly shadowsEnabled: boolean;
  readonly support: TraversalSupportSurface;
}

export function TraversalSupportMesh({
  shadowsEnabled,
  support,
}: TraversalSupportMeshProps) {
  const shape = useMemo(() => createRoomShape(support, 'floor'), [support]);

  return (
    <mesh
      name={`${support.id}_floor`}
      position={[0, mmToWorld(support.floorElevation), 0]}
      receiveShadow={shadowsEnabled}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      <shapeGeometry args={[shape]} />
      <meshStandardMaterial
        color="#c8b79c"
        roughness={0.92}
        side={DoubleSide}
      />
    </mesh>
  );
}
