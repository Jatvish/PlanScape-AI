import { useEffect, useMemo } from 'react';
import type { DoorDesignId } from './doorDesignTypes';
import { getDoorDesign } from './doorDesignTypes';
import { createDoorLeafDetails, createDoorDetailMesh } from './doorLeafGeometry';
import { WallSurfaceMaterial } from './WallSurfaceMaterial';

interface Props {
  readonly dimensions: readonly [number, number, number];
  readonly designId?: DoorDesignId;
  readonly mainDoor?: boolean;
  readonly shadowsEnabled: boolean;
}

/** Exact same decorative leaf in the catalogue and apartment. */
export function DoorLeafModel({ dimensions, designId, mainDoor = false, shadowsEnabled }: Props) {
  const [width, height, depth] = dimensions;
  const geometries = useMemo(() => {
    const details = createDoorLeafDetails([width, height, depth], designId ?? null);
    return (['leaf', 'hardware', 'recess'] as const).map(kind => ({ kind, geometry: createDoorDetailMesh(details, kind, width, height) }));
  }, [width, height, depth, designId]);
  useEffect(() => () => geometries.forEach(part => part.geometry?.dispose()), [geometries]);
  const color = designId ? getDoorDesign(designId).color : mainDoor ? '#5b3021' : '#9b6842';
  const wood = designId === 'oak-slat' || designId === 'walnut-panel';
  const material = (width: number, height: number) => wood
    ? <WallSurfaceMaterial finishId={designId === 'oak-slat' ? 'oak_panels' : 'fluted_walnut'} sourceColorTint={designId === 'oak-slat' ? '#d0ad83' : '#8f674d'} width={width} height={height} uStartMm={0} vStartMm={0} />
    : <meshPhysicalMaterial color={color} roughness={designId === 'ivory-lacquer' ? 0.24 : 0.58} clearcoat={designId === 'ivory-lacquer' ? 0.3 : 0.08} />;
  return <group name="door-leaf-model">
    <mesh castShadow={shadowsEnabled} receiveShadow={shadowsEnabled}>
      <boxGeometry args={[...dimensions]} />{material(dimensions[0], dimensions[1])}
    </mesh>
    {geometries.map(part => part.geometry && <mesh key={part.kind} name={`door-details:${part.kind}`} geometry={part.geometry} castShadow={shadowsEnabled} receiveShadow={shadowsEnabled}>
      {part.kind === 'leaf' || (part.kind === 'recess' && wood) ? material(width, height) : <meshPhysicalMaterial
        color={part.kind === 'hardware' ? '#969e9e' : designId === 'charcoal-modern' ? '#171c1b' : color}
        metalness={part.kind === 'hardware' ? 0.85 : 0} roughness={part.kind === 'hardware' ? 0.25 : 0.7} />}
    </mesh>)}
  </group>;
}
