import { useMemo } from 'react';
import { Object3D } from 'three';
import type { FixtureRoomLight } from './fixtureLighting';

function FixtureLight({ light }: { readonly light: FixtureRoomLight }) {
  const [x, y, z] = light.target;
  const target = useMemo(() => {
    const object = new Object3D(); object.position.set(x, y, z); return object;
  }, [x, y, z]);
  return <>
    <primitive object={target} />
    <spotLight name={`ceiling-illumination:${light.id}`} position={light.position} target={target}
      color={light.colour} intensity={light.intensity} distance={light.distance} decay={2}
      angle={1.2} penumbra={0.65} castShadow
      shadow-mapSize-width={light.shadowMapSize} shadow-mapSize-height={light.shadowMapSize}
      shadow-camera-near={0.02} shadow-camera-far={light.distance}
      shadow-bias={-0.0002} shadow-normalBias={0.008} shadow-radius={2} />
  </>;
}

export function FixtureLights({ lights }: { readonly lights: readonly FixtureRoomLight[] }) {
  return <group name="ceiling-illumination-layer">{lights.map(light => <FixtureLight key={light.id} light={light} />)}</group>;
}
