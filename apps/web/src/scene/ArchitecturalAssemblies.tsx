import type { ArchitecturalAssemblyBox } from '../geometry/architecturalAssemblies';
import type { SafetyVisualBox } from '../geometry/exteriorSafety';
import { DoubleSide } from 'three';
import { DoorLeafModel } from '../interiors/DoorLeafModel';
import { getDoorDesign, type DoorDesignId } from '../interiors/doorDesignTypes';

interface ArchitecturalAssembliesProps {
  readonly doorDesigns?: ReadonlyMap<string, DoorDesignId>;
  readonly openingBoxes: readonly ArchitecturalAssemblyBox[];
  readonly safetyBoxes: readonly SafetyVisualBox[];
  readonly shadowsEnabled: boolean;
}

type RenderableBox = ArchitecturalAssemblyBox | SafetyVisualBox;

function AssemblyBox({
  box,
  designId,
  shadowsEnabled,
}: {
  readonly box: RenderableBox;
  readonly designId?: DoorDesignId;
  readonly shadowsEnabled: boolean;
}) {
  const materialKind = 'materialKind' in box ? box.materialKind : 'safety';
  if ('assemblyKind' in box && box.assemblyKind === 'doorLeaf') return <group position={box.position} rotation={[0, box.rotationY, 0]} name={box.id}>
    <DoorLeafModel dimensions={box.dimensions} designId={designId} mainDoor={materialKind === 'mainDoor'} shadowsEnabled={shadowsEnabled} />
  </group>;
  const transparent = materialKind === 'glass';
  const color =
    materialKind === 'glass'
      ? '#9ed7e5'
      : materialKind === 'door'
      ? designId ? getDoorDesign(designId).color : '#9b6842'
        : materialKind === 'mainDoor'
          ? designId ? getDoorDesign(designId).color : '#5b3021'
          : materialKind === 'grille'
            ? '#65727a'
            : '#283238';

  return (
    <mesh
      castShadow={shadowsEnabled && !transparent}
      name={box.id}
      position={box.position}
      receiveShadow={shadowsEnabled && !transparent}
      rotation={[0, box.rotationY, 0]}
    >
      <boxGeometry args={box.dimensions} />
      <meshStandardMaterial
        color={color}
        depthWrite={!transparent}
        metalness={materialKind === 'frame' || materialKind === 'grille' || materialKind === 'safety' ? 0.45 : 0.05}
        opacity={transparent ? 0.32 : 1}
        roughness={transparent ? 0.18 : 0.62}
        side={transparent ? DoubleSide : undefined}
        transparent={transparent}
      />
    </mesh>
  );
}

export function ArchitecturalAssemblies({
  doorDesigns = new Map(),
  openingBoxes,
  safetyBoxes,
  shadowsEnabled,
}: ArchitecturalAssembliesProps) {
  return (
    <group name="architectural-assemblies">
      {openingBoxes.map((box) => (
        <AssemblyBox box={box} designId={doorDesigns.get(box.sourceOpeningId)} key={box.id} shadowsEnabled={shadowsEnabled} />
      ))}
      {safetyBoxes.map((box) => (
        <AssemblyBox box={box} key={box.id} shadowsEnabled={shadowsEnabled} />
      ))}
    </group>
  );
}
