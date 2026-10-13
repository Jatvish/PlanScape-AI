import { Edges, RoundedBox } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, Group, Mesh, MeshStandardMaterial, Plane, Vector2, Vector3 } from 'three';

import type { Room } from '../domain/floorPlan';
import type { PlanBounds } from '../geometry/planBounds';
import { createRoomShape } from '../geometry/roomGeometry';
import { mmToWorld, worldToMm } from '../geometry/scale';
import { getFurnitureCatalogEntry, getInteriorDesign, type FurnitureItem, type FurnitureKind, type InteriorDesignId } from './interiorTypes';
import { isRoomFocusedPlacementAllowed } from './roomFocus';
import { getDetailedAsset } from './detailedAssets';
import { DetailedFurnitureModel } from './DetailedFurnitureModel';

interface FurnitureLayerProps {
  readonly editable: boolean;
  readonly focusedRoom: Room | null;
  readonly items: readonly FurnitureItem[];
  readonly onAdd: (kind: FurnitureKind, designId: InteriorDesignId, position: readonly [number, number]) => void;
  readonly onDragEnd: () => void;
  readonly onDragStart: (id: string) => void;
  readonly onMove: (id: string, position: readonly [number, number]) => void;
  readonly onSelect: (id: string) => void;
  readonly pendingKind: FurnitureKind | null;
  readonly pendingDesignId: InteriorDesignId | null;
  readonly planBounds: PlanBounds;
  readonly selectedId: string | null;
  readonly shadowsEnabled: boolean;
}

interface PartProps {
  readonly colour: string;
  readonly finishRole?: 'accent' | 'body' | 'pillow';
  readonly position: readonly [number, number, number];
  readonly rotation?: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  readonly shadowsEnabled: boolean;
}

function stopFurnitureInteraction(event: ThreeEvent<PointerEvent>): void {
  event.stopPropagation();
  // OrbitControls listens directly on the canvas. R3F propagation alone does
  // not prevent that listener from rotating the overview while an item moves.
  event.nativeEvent.preventDefault();
  event.nativeEvent.stopImmediatePropagation();
}

function Part({ colour, finishRole = 'body', position, rotation, scale, shadowsEnabled }: PartProps) {
  return (
    <mesh
      castShadow={shadowsEnabled}
      position={position}
      receiveShadow={shadowsEnabled}
      rotation={rotation}
      scale={scale}
      userData={{ finishRole }}
    >
      <boxGeometry />
      <meshStandardMaterial color={colour} roughness={0.72} />
    </mesh>
  );
}

function RoundedPart({ colour, finishRole = 'body', position, rotation, scale, shadowsEnabled }: PartProps) {
  return (
    <RoundedBox
      args={[1, 1, 1]}
      castShadow={shadowsEnabled}
      position={position}
      radius={0.12}
      receiveShadow={shadowsEnabled}
      rotation={rotation}
      scale={scale}
      smoothness={4}
      userData={{ finishRole }}
    >
      <meshStandardMaterial color={colour} roughness={0.78} />
    </RoundedBox>
  );
}

function CylinderPart({ colour, position, rotation, scale, shadowsEnabled }: PartProps) {
  return (
    <mesh castShadow={shadowsEnabled} position={position} receiveShadow={shadowsEnabled} rotation={rotation} scale={scale}>
      <cylinderGeometry args={[0.5, 0.5, 1, 32]} />
      <meshStandardMaterial color={colour} metalness={0.25} roughness={0.45} />
    </mesh>
  );
}

function SpherePart({ colour, position, scale, shadowsEnabled }: PartProps) {
  return (
    <mesh castShadow={shadowsEnabled} position={position} receiveShadow={shadowsEnabled} scale={scale}>
      <sphereGeometry args={[0.5, 24, 16]} />
      <meshStandardMaterial color={colour} metalness={0.12} roughness={0.52} />
    </mesh>
  );
}

function GlassPart({ position, rotation, scale, shadowsEnabled }: Omit<PartProps, 'colour'>) {
  return (
    <mesh castShadow={shadowsEnabled} position={position} receiveShadow={shadowsEnabled} rotation={rotation} scale={scale}>
      <boxGeometry />
      <meshPhysicalMaterial color="#b9d5d7" metalness={0.08} opacity={0.34} roughness={0.12} transparent transmission={0.32} />
    </mesh>
  );
}

function FourLegs({ colour, shadowsEnabled }: Pick<PartProps, 'colour' | 'shadowsEnabled'>) {
  return (
    <>
      {([-0.38, 0.38] as const).flatMap((x) =>
        ([-0.36, 0.36] as const).map((z) => (
          <Part
            colour={colour}
            key={`${x}:${z}`}
            position={[x, 0.24, z]}
            scale={[0.08, 0.48, 0.08]}
            shadowsEnabled={shadowsEnabled}
          />
        )),
      )}
    </>
  );
}

function Bed({ double, shadowsEnabled }: { readonly double: boolean; readonly shadowsEnabled: boolean }) {
  return (
    <>
      <Part colour="#7f5b42" position={[0, 0.12, 0]} scale={[0.96, 0.24, 0.96]} shadowsEnabled={shadowsEnabled} />
      <Part colour={double ? '#d8c6ad' : '#b9cfda'} position={[0, 0.42, 0.02]} scale={[0.92, 0.36, 0.88]} shadowsEnabled={shadowsEnabled} />
      <Part colour="#76513a" position={[0, 0.58, 0.46]} scale={[1, 0.84, 0.08]} shadowsEnabled={shadowsEnabled} />
      <Part colour="#edf1ea" finishRole="accent" position={double ? [-0.24, 0.66, 0.29] : [0, 0.66, 0.29]} scale={[double ? 0.38 : 0.62, 0.12, 0.22]} shadowsEnabled={shadowsEnabled} />
      {double && <Part colour="#edf1ea" finishRole="accent" position={[0.24, 0.66, 0.29]} scale={[0.38, 0.12, 0.22]} shadowsEnabled={shadowsEnabled} />}
    </>
  );
}

function TableShape({ low = false, shadowsEnabled }: { readonly low?: boolean; readonly shadowsEnabled: boolean }) {
  const legHeight = low ? 0.42 : 0.72;
  const topY = low ? 0.62 : 0.86;
  return (
    <>
      {([-0.38, 0.38] as const).flatMap((x) =>
        ([-0.36, 0.36] as const).map((z) => (
          <Part
            colour="#76513a"
            key={`${x}:${z}`}
            position={[x, legHeight / 2, z]}
            scale={[0.08, legHeight, 0.08]}
            shadowsEnabled={shadowsEnabled}
          />
        )),
      )}
      <Part colour="#a77a55" position={[0, topY, 0]} scale={[1, 0.18, 1]} shadowsEnabled={shadowsEnabled} />
    </>
  );
}

function StorageShape({ open = false, tall = false, shadowsEnabled }: { readonly open?: boolean; readonly tall?: boolean; readonly shadowsEnabled: boolean }) {
  return (
    <>
      <Part colour="#806247" position={[0, 0.5, 0.04]} scale={[1, 1, 0.92]} shadowsEnabled={shadowsEnabled} />
      {open ? (
        [-0.32, 0, 0.32].map((y) => (
          <Part colour="#b08b63" key={y} position={[0, y + 0.48, -0.45]} scale={[0.9, 0.045, 0.06]} shadowsEnabled={shadowsEnabled} />
        ))
      ) : (
        <>
          <Part colour={tall ? '#a47b56' : '#84978a'} position={[-0.25, 0.51, -0.47]} scale={[0.48, 0.92, 0.04]} shadowsEnabled={shadowsEnabled} />
          <Part colour={tall ? '#a47b56' : '#84978a'} position={[0.25, 0.51, -0.47]} scale={[0.48, 0.92, 0.04]} shadowsEnabled={shadowsEnabled} />
        </>
      )}
    </>
  );
}

export function FurnitureShape({ kind, shadowsEnabled, designId = 'walnut-ribbed' }: { readonly kind: FurnitureKind; readonly shadowsEnabled: boolean; readonly designId?: InteriorDesignId }) {
  const group = useRef<Group>(null);
  const design = getInteriorDesign(designId);
  useEffect(() => {
    if (
      getFurnitureCatalogEntry(kind).finishMode === 'fixed' ||
      ['television', 'wall_tv', 'curved_tv', 'console_tv', 'cinema_tv'].includes(kind)
    ) return;
    group.current?.traverse((child) => {
      if (!(child instanceof Mesh) || Array.isArray(child.material)) return;
      const material = child.material as MeshStandardMaterial;
      material.color.set(child.userData.finishRole === 'accent' ? design.secondary : design.primary);
      if(getFurnitureCatalogEntry(kind).family==='Beds'){
        const pillow=child.userData.finishRole==='pillow' || child.position.y>=.5&&child.scale.y<=.2&&child.scale.z<=.3;
        const bedding=child.position.y>=.3&&child.scale.x>.8&&child.scale.z>.75&&child.scale.y<=.36;
        if(pillow)material.color.set(design.primary).lerp(new Color('#fff'),.16);
        else if(bedding)material.color.multiplyScalar(.86);
      }
    });
  }, [design, kind]);
  const shape = (() => {
  const asset = getDetailedAsset(kind);
  if (asset) return <DetailedFurnitureModel asset={asset} shadowsEnabled={shadowsEnabled} />;
  switch (kind) {
    case 'single_bed':
      return <Bed double={false} shadowsEnabled={shadowsEnabled} />;
    case 'double_bed':
      return <Bed double shadowsEnabled={shadowsEnabled} />;
    case 'platform_bed':
      return (
        <>
          <Part colour="#4c372b" position={[0, 0.16, 0]} scale={[1, 0.3, 1]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#d4c4ab" position={[0, 0.5, 0]} scale={[0.92, 0.34, 0.9]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#ece7df" finishRole="accent" position={[-0.23, 0.7, 0.31]} scale={[0.38, 0.12, 0.22]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#ece7df" finishRole="accent" position={[0.23, 0.7, 0.31]} scale={[0.38, 0.12, 0.22]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'bunk_bed':
      return (
        <>
          <Part colour="#76513a" position={[0, 0.25, 0]} scale={[0.92, 0.12, 0.9]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b9cfda" position={[0, 0.34, 0]} scale={[0.86, 0.14, 0.82]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#76513a" position={[0, 0.75, 0]} scale={[0.92, 0.12, 0.9]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#d8c6ad" position={[0, 0.84, 0]} scale={[0.86, 0.14, 0.82]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#ece7df" finishRole="pillow" position={[0, 0.44, 0.29]} scale={[0.56, 0.10, 0.22]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#ece7df" finishRole="pillow" position={[0, 0.94, 0.29]} scale={[0.56, 0.10, 0.22]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#61432f" position={[-0.44, 0.5, 0.42]} scale={[0.07, 1, 0.07]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#61432f" position={[0.44, 0.5, 0.42]} scale={[0.07, 1, 0.07]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'canopy_bed':
      return (
        <>
          <Part colour="#6a4937" position={[0, 0.16, 0]} scale={[1, 0.28, 1]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#e5d8c4" position={[0, 0.48, 0]} scale={[0.9, 0.34, 0.88]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#ece7df" finishRole="pillow" position={[-0.23, 0.70, 0.29]} scale={[0.38, 0.10, 0.22]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#ece7df" finishRole="pillow" position={[0.23, 0.70, 0.29]} scale={[0.38, 0.10, 0.22]} shadowsEnabled={shadowsEnabled} />
          {([-0.46, 0.46] as const).flatMap((x) => ([-0.44, 0.44] as const).map((z) => <Part colour="#6a4937" key={`${x}:${z}`} position={[x, 1.1, z]} scale={[0.06, 2.2, 0.06]} shadowsEnabled={shadowsEnabled} />))}
          <Part colour="#6a4937" position={[0, 2.15, 0]} scale={[1, 0.06, 0.94]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'upholstered_bed':
      return (
        <>
          <RoundedPart colour="#4b4039" position={[0, 0.16, 0]} scale={[1, 0.3, 1]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#d9d1c4" position={[0, 0.48, -0.03]} scale={[0.94, 0.34, 0.9]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#9b8b7c" position={[0, 0.78, 0.45]} scale={[1, 0.9, 0.12]} shadowsEnabled={shadowsEnabled} />
          {([-0.35, -0.12, 0.12, 0.35] as const).map((x) => <Part colour="#76675d" key={x} position={[x, 0.79, 0.38]} scale={[0.025, 0.72, 0.025]} shadowsEnabled={shadowsEnabled} />)}
          <RoundedPart colour="#f1ede5" position={[-0.24, 0.7, 0.28]} scale={[0.38, 0.13, 0.22]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#f1ede5" position={[0.24, 0.7, 0.28]} scale={[0.38, 0.13, 0.22]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'floating_luxury_bed':
      return (
        <>
          <RoundedPart colour="#574a40" position={[0, 0.22, 0]} scale={[1, 0.22, 1]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#e3ddd2" position={[0, 0.47, -0.02]} scale={[0.9, 0.32, 0.88]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#72675e" position={[0, 0.66, 0.46]} scale={[1, 0.55, 0.09]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#d8b96d" position={[0, 0.08, 0]} scale={[0.72, 0.035, 0.72]} shadowsEnabled={false} />
          <RoundedPart colour="#f4f0e9" position={[-0.23, 0.65, 0.28]} scale={[0.36, 0.12, 0.2]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#f4f0e9" position={[0.23, 0.65, 0.28]} scale={[0.36, 0.12, 0.2]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'sleigh_bed':
      return (
        <>
          <RoundedPart colour="#5f3d2d" position={[0, 0.2, 0]} scale={[0.96, 0.3, 0.98]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#d8c7ad" position={[0, 0.48, 0]} scale={[0.88, 0.34, 0.86]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#6f4935" position={[0, 0.7, 0.45]} rotation={[-0.18, 0, 0]} scale={[1, 0.82, 0.14]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#6f4935" position={[0, 0.4, -0.46]} rotation={[0.18, 0, 0]} scale={[1, 0.48, 0.14]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#eee4d6" position={[-0.23, 0.68, 0.28]} scale={[0.36, 0.12, 0.2]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#eee4d6" position={[0.23, 0.68, 0.28]} scale={[0.36, 0.12, 0.2]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'winged_tufted_bed':
      return (
        <>
          <RoundedPart colour="#6b6159" position={[0, 0.18, 0]} scale={[0.96, 0.3, 0.98]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#ded7cc" position={[0, 0.48, -0.02]} scale={[0.9, 0.32, 0.88]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#83766b" position={[0, 0.82, 0.45]} scale={[0.94, 0.98, 0.12]} shadowsEnabled={shadowsEnabled} />
          {([-0.35, -0.17, 0, 0.17, 0.35] as const).map((x) => <SpherePart colour="#554b44" key={x} position={[x, 0.86, 0.38]} scale={[0.035, 0.035, 0.025]} shadowsEnabled={false} />)}
          <RoundedPart colour="#6d625a" position={[-0.52, 0.82, 0.37]} rotation={[0, -0.28, 0]} scale={[0.14, 0.92, 0.24]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#6d625a" position={[0.52, 0.82, 0.37]} rotation={[0, 0.28, 0]} scale={[0.14, 0.92, 0.24]} shadowsEnabled={shadowsEnabled} />
          {([-0.23, 0.23] as const).map((x) => <RoundedPart colour="#f4f0e8" key={x} position={[x, 0.69, 0.27]} scale={[0.36, 0.13, 0.22]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'rattan_bed':
      return (
        <>
          <RoundedPart colour="#765338" position={[0, 0.17, 0]} scale={[0.98, 0.28, 0.98]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#e7ddcc" position={[0, 0.45, 0]} scale={[0.9, 0.3, 0.88]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#8e6746" position={[0, 0.74, 0.45]} scale={[1, 0.75, 0.1]} shadowsEnabled={shadowsEnabled} />
          {([-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4] as const).map((x) => <Part colour="#c49a67" key={x} position={[x, 0.75, 0.385]} rotation={[0, 0, x * 0.45]} scale={[0.025, 0.62, 0.018]} shadowsEnabled={false} />)}
          {([-0.23, 0.23] as const).map((x) => <RoundedPart colour="#f3ecdf" key={x} position={[x, 0.65, 0.27]} scale={[0.36, 0.12, 0.22]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'japanese_luxury_bed':
      return (
        <>
          <RoundedPart colour="#8a6748" position={[0, 0.12, 0]} scale={[1, 0.2, 1]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#6f5038" position={[-0.51, 0.1, 0]} scale={[0.1, 0.16, 1.08]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#6f5038" position={[0.51, 0.1, 0]} scale={[0.1, 0.16, 1.08]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#d9d0c2" position={[0, 0.33, -0.02]} scale={[0.88, 0.26, 0.86]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#77563d" position={[0, 0.42, 0.48]} rotation={[-0.12, 0, 0]} scale={[1.08, 0.42, 0.07]} shadowsEnabled={shadowsEnabled} />
          {([-0.23, 0.23] as const).map((x) => <RoundedPart colour="#ede7dc" key={x} position={[x, 0.52, 0.27]} scale={[0.36, 0.11, 0.2]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'storage_lift_bed':
      return (
        <>
          <RoundedPart colour="#4e514f" position={[0, 0.26, 0]} scale={[1, 0.44, 1]} shadowsEnabled={shadowsEnabled} />
          {([-0.25, 0.25] as const).map((x) => <Part colour="#b8965e" key={x} position={[x, 0.25, -0.505]} scale={[0.04, 0.16, 0.02]} shadowsEnabled={false} />)}
          <RoundedPart colour="#d5d0c8" position={[0, 0.55, -0.02]} scale={[0.9, 0.24, 0.88]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#656763" position={[0, 0.74, 0.46]} scale={[1, 0.7, 0.1]} shadowsEnabled={shadowsEnabled} />
          {([-0.23, 0.23] as const).map((x) => <RoundedPart colour="#eeeae3" key={x} position={[x, 0.7, 0.27]} scale={[0.36, 0.12, 0.2]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'four_poster_luxury_bed':
      return (
        <>
          <RoundedPart colour="#4a3d34" position={[0, 0.16, 0]} scale={[0.96, 0.28, 0.96]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#d7cfc1" position={[0, 0.46, 0]} scale={[0.88, 0.3, 0.86]} shadowsEnabled={shadowsEnabled} />
          {([-0.47, 0.47] as const).flatMap((x) => ([-0.45, 0.45] as const).map((z) => <CylinderPart colour="#a9854e" key={`${x}:${z}`} position={[x, 1.08, z]} scale={[0.045, 2.16, 0.045]} shadowsEnabled={shadowsEnabled} />))}
          <Part colour="#a9854e" position={[0, 2.14, 0.45]} scale={[0.98, 0.045, 0.045]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#a9854e" position={[0, 2.14, -0.45]} scale={[0.98, 0.045, 0.045]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#67564a" position={[0, 0.72, 0.45]} scale={[0.94, 0.65, 0.08]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'sofa':
      return (
        <>
          <RoundedPart colour="#4f7f72" position={[-0.23, 0.3, 0.02]} scale={[0.43, 0.34, 0.7]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#4f7f72" position={[0.23, 0.3, 0.02]} scale={[0.43, 0.34, 0.7]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f6b60" position={[-0.23, 0.69, 0.36]} scale={[0.43, 0.5, 0.18]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f6b60" position={[0.23, 0.69, 0.36]} scale={[0.43, 0.5, 0.18]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#365f55" position={[-0.47, 0.48, 0.01]} scale={[0.1, 0.42, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#365f55" position={[0.47, 0.48, 0.01]} scale={[0.1, 0.42, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f6b60" finishRole="accent" position={[-0.23, 0.96, 0.4]} scale={[0.32, 0.18, 0.12]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f6b60" finishRole="accent" position={[0.23, 0.96, 0.4]} scale={[0.32, 0.18, 0.12]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'sectional_sofa':
      return (
        <>
          {/* Five square seats: two on each equal arm plus the connecting corner. */}
          {([[-0.32, 0.32], [0, 0.32], [0.32, 0.32], [0.32, 0], [0.32, -0.32]] as const).map(([x, z]) => (
            <RoundedPart colour="#536f79" key={`seat:${x}:${z}`} position={[x, 0.3, z]} scale={[0.31, 0.34, 0.31]} shadowsEnabled={shadowsEnabled} />
          ))}
          {([-0.32, 0, 0.32] as const).map((x) => (
            <RoundedPart colour="#405b65" key={`back-x:${x}`} position={[x, 0.67, 0.48]} scale={[0.31, 0.5, 0.13]} shadowsEnabled={shadowsEnabled} />
          ))}
          {([-0.32, 0, 0.32] as const).map((z) => (
            <RoundedPart colour="#405b65" key={`back-z:${z}`} position={[0.48, 0.67, z]} scale={[0.13, 0.5, 0.31]} shadowsEnabled={shadowsEnabled} />
          ))}
          {([-0.32, 0] as const).map((x) => (
            <RoundedPart colour="#405b65" finishRole="accent" key={`head-x:${x}`} position={[x, 0.98, 0.5]} scale={[0.24, 0.2, 0.1]} shadowsEnabled={shadowsEnabled} />
          ))}
          {([-0.32, 0] as const).map((z) => (
            <RoundedPart colour="#405b65" finishRole="accent" key={`head-z:${z}`} position={[0.5, 0.98, z]} scale={[0.1, 0.2, 0.24]} shadowsEnabled={shadowsEnabled} />
          ))}
        </>
      );
    case 'loveseat':
      return (
        <>
          <RoundedPart colour="#775544" position={[0, 0.3, 0]} scale={[0.72, 0.34, 0.72]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#624538" position={[0, 0.68, 0.37]} scale={[0.72, 0.52, 0.16]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#624538" position={[-0.38, 0.48, 0]} scale={[0.12, 0.42, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#624538" position={[0.38, 0.48, 0]} scale={[0.12, 0.42, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#624538" finishRole="accent" position={[0, 0.96, 0.4]} scale={[0.42, 0.18, 0.12]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'sleeper_sofa':
      return (
        <>
          <RoundedPart colour="#4f6661" position={[0, 0.22, -0.12]} scale={[1, 0.24, 0.88]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#6f9288" position={[0, 0.42, 0.18]} scale={[0.94, 0.18, 0.72]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f5550" position={[0, 0.7, 0.4]} scale={[0.94, 0.5, 0.15]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f5550" finishRole="accent" position={[-0.35, 0.97, 0.42]} scale={[0.28, 0.18, 0.12]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f5550" finishRole="accent" position={[0, 0.97, 0.42]} scale={[0.28, 0.18, 0.12]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f5550" finishRole="accent" position={[0.35, 0.97, 0.42]} scale={[0.28, 0.18, 0.12]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'curved_sofa':
      return (
        <>
          {/* Faceted arc: the three modules turn gently instead of forming a box. */}
          <RoundedPart colour="#3f7069" position={[-0.32, 0.3, 0.02]} rotation={[0, -0.28, 0]} scale={[0.38, 0.34, 0.66]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#4b7e75" position={[0, 0.3, 0.12]} scale={[0.38, 0.34, 0.66]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f7069" position={[0.32, 0.3, 0.02]} rotation={[0, 0.28, 0]} scale={[0.38, 0.34, 0.66]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#315c56" position={[-0.37, 0.67, 0.31]} rotation={[0, -0.28, 0]} scale={[0.36, 0.5, 0.14]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#38685f" position={[0, 0.7, 0.42]} scale={[0.36, 0.5, 0.14]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#315c56" position={[0.37, 0.67, 0.31]} rotation={[0, 0.28, 0]} scale={[0.36, 0.5, 0.14]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#315c56" finishRole="accent" position={[-0.37, 0.98, 0.34]} rotation={[0, -0.28, 0]} scale={[0.25, 0.18, 0.1]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#38685f" finishRole="accent" position={[0, 1.0, 0.45]} scale={[0.25, 0.18, 0.1]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#315c56" finishRole="accent" position={[0.37, 0.98, 0.34]} rotation={[0, 0.28, 0]} scale={[0.25, 0.18, 0.1]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'chesterfield_sofa':
      return (
        <>
          <RoundedPart colour="#3b241c" position={[0, 0.3, 0]} scale={[0.92, 0.38, 0.72]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#4b2d23" position={[0, 0.68, 0.38]} scale={[0.94, 0.52, 0.18]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#4b2d23" position={[-0.46, 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.18, 0.78, 0.18]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#4b2d23" position={[0.46, 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.18, 0.78, 0.18]} shadowsEnabled={shadowsEnabled} />
          {([-0.3, -0.1, 0.1, 0.3] as const).map((x) => <SpherePart colour="#251713" key={x} position={[x, 0.72, 0.28]} scale={[0.04, 0.04, 0.04]} shadowsEnabled={false} />)}
          <CylinderPart colour="#2b1d18" position={[-0.34, 0.08, 0]} scale={[0.06, 0.16, 0.06]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#2b1d18" position={[0.34, 0.08, 0]} scale={[0.06, 0.16, 0.06]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'tuxedo_sofa':
      return (
        <>
          <RoundedPart colour="#cbc4b8" position={[0, 0.28, 0]} scale={[0.88, 0.34, 0.72]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#b4aa9c" position={[0, 0.68, 0.38]} scale={[0.9, 0.55, 0.16]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#b4aa9c" position={[-0.46, 0.59, 0]} scale={[0.12, 0.58, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#b4aa9c" position={[0.46, 0.59, 0]} scale={[0.12, 0.58, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#ede8df" position={[-0.23, 0.44, -0.06]} scale={[0.4, 0.15, 0.52]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#ede8df" position={[0.23, 0.44, -0.06]} scale={[0.4, 0.15, 0.52]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b0925c" position={[-0.38, 0.08, 0]} scale={[0.04, 0.16, 0.04]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b0925c" position={[0.38, 0.08, 0]} scale={[0.04, 0.16, 0.04]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'chaise_sofa':
      return (
        <>
          <RoundedPart colour="#405c58" position={[-0.18, 0.3, 0.12]} scale={[0.64, 0.34, 0.68]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#405c58" position={[0.32, 0.3, -0.16]} scale={[0.34, 0.34, 0.96]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#324a47" position={[-0.18, 0.68, 0.4]} scale={[0.64, 0.52, 0.16]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#324a47" position={[-0.5, 0.5, 0.12]} scale={[0.1, 0.44, 0.72]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#d1a66e" position={[-0.2, 0.72, 0.24]} scale={[0.2, 0.28, 0.1]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#d1a66e" position={[0.08, 0.72, 0.24]} scale={[0.2, 0.28, 0.1]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'cloud_sofa':
      return (
        <>
          {([-0.32, 0, 0.32] as const).map((x) => <RoundedPart colour="#d8d1c5" key={`seat:${x}`} position={[x, 0.3, 0]} scale={[0.31, 0.36, 0.72]} shadowsEnabled={shadowsEnabled} />)}
          {([-0.32, 0, 0.32] as const).map((x) => <RoundedPart colour="#c8c0b4" key={`back:${x}`} position={[x, 0.68, 0.36]} rotation={[-0.08, 0, 0]} scale={[0.31, 0.5, 0.2]} shadowsEnabled={shadowsEnabled} />)}
          <RoundedPart colour="#c8c0b4" position={[-0.5, 0.42, 0]} scale={[0.12, 0.38, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#c8c0b4" position={[0.5, 0.42, 0]} scale={[0.12, 0.38, 0.76]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'camelback_sofa':
      return (
        <>
          <RoundedPart colour="#6c3f34" position={[0, 0.3, 0]} scale={[0.88, 0.34, 0.68]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#7e4c3e" position={[-0.3, 0.67, 0.35]} rotation={[0, 0, 0.12]} scale={[0.42, 0.52, 0.16]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#7e4c3e" position={[0.3, 0.67, 0.35]} rotation={[0, 0, -0.12]} scale={[0.42, 0.52, 0.16]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#8c5a48" position={[0, 0.83, 0.35]} scale={[0.28, 0.32, 0.17]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#704236" position={[-0.47, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.14, 0.72, 0.14]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#704236" position={[0.47, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.14, 0.72, 0.14]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'lawson_sofa':
      return (
        <>
          <RoundedPart colour="#868d88" position={[0, 0.25, 0]} scale={[0.94, 0.3, 0.72]} shadowsEnabled={shadowsEnabled} />
          {([-0.3, 0, 0.3] as const).map((x) => <RoundedPart colour="#9ca39d" key={`seat:${x}`} position={[x, 0.43, -0.04]} scale={[0.29, 0.18, 0.58]} shadowsEnabled={shadowsEnabled} />)}
          {([-0.3, 0, 0.3] as const).map((x) => <RoundedPart colour="#737b76" key={`back:${x}`} position={[x, 0.72, 0.35]} rotation={[-0.12, 0, 0]} scale={[0.29, 0.5, 0.18]} shadowsEnabled={shadowsEnabled} />)}
          <RoundedPart colour="#69716d" position={[-0.5, 0.48, 0]} scale={[0.1, 0.4, 0.74]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#69716d" position={[0.5, 0.48, 0]} scale={[0.1, 0.4, 0.74]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'cabriole_sofa':
      return (
        <>
          <RoundedPart colour="#3f625a" position={[0, 0.32, 0]} scale={[0.82, 0.3, 0.66]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#52766d" position={[0, 0.68, 0.34]} scale={[0.72, 0.55, 0.16]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#52766d" position={[-0.44, 0.57, 0.03]} rotation={[0, 0, -0.22]} scale={[0.12, 0.44, 0.65]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#52766d" position={[0.44, 0.57, 0.03]} rotation={[0, 0, 0.22]} scale={[0.12, 0.44, 0.65]} shadowsEnabled={shadowsEnabled} />
          {([-0.34, 0.34] as const).map((x) => <Part colour="#ad8b52" key={x} position={[x, 0.1, 0]} rotation={[0, 0, x < 0 ? -0.18 : 0.18]} scale={[0.06, 0.2, 0.06]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'modular_island_sofa':
      return (
        <>
          {([[-0.28, -0.24], [0.28, -0.24], [-0.28, 0.24], [0.28, 0.24]] as const).map(([x, z]) => <RoundedPart colour="#b5aa99" key={`${x}:${z}`} position={[x, 0.28, z]} scale={[0.52, 0.34, 0.44]} shadowsEnabled={shadowsEnabled} />)}
          <RoundedPart colour="#8f8271" position={[0, 0.66, 0]} scale={[0.18, 0.48, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#8f8271" position={[0, 0.94, 0]} scale={[0.14, 0.14, 0.6]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'dual_power_recliner_sofa':
      return (
        <>
          {([-0.25, 0.25] as const).map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <RoundedPart colour="#3b3430" position={[0, 0.28, -0.03]} scale={[0.46, 0.36, 0.78]} shadowsEnabled={shadowsEnabled} />
              <RoundedPart colour="#504640" position={[0, 0.7, 0.3]} rotation={[-0.16, 0, 0]} scale={[0.44, 0.62, 0.2]} shadowsEnabled={shadowsEnabled} />
              <RoundedPart colour="#675a51" position={[0, 0.96, 0.36]} rotation={[-0.08, 0, 0]} scale={[0.34, 0.22, 0.18]} shadowsEnabled={shadowsEnabled} />
              <RoundedPart colour="#292522" position={[0, 0.18, -0.44]} rotation={[0.12, 0, 0]} scale={[0.4, 0.16, 0.3]} shadowsEnabled={shadowsEnabled} />
            </group>
          ))}
          {([-0.5, 0, 0.5] as const).map((x) => <RoundedPart colour="#2c2825" key={x} position={[x, 0.47, 0]} scale={[0.08, 0.4, 0.8]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'theatre_recliner_sofa':
      return (
        <>
          {([-0.33, 0, 0.33] as const).map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <RoundedPart colour="#242827" position={[0, 0.3, -0.03]} scale={[0.3, 0.38, 0.76]} shadowsEnabled={shadowsEnabled} />
              <RoundedPart colour="#333a38" position={[0, 0.7, 0.31]} rotation={[-0.14, 0, 0]} scale={[0.29, 0.58, 0.2]} shadowsEnabled={shadowsEnabled} />
              <RoundedPart colour="#59615d" position={[0, 0.96, 0.36]} scale={[0.23, 0.2, 0.17]} shadowsEnabled={shadowsEnabled} />
              <RoundedPart colour="#181c1b" position={[0, 0.16, -0.43]} scale={[0.27, 0.15, 0.28]} shadowsEnabled={shadowsEnabled} />
            </group>
          ))}
          {([-0.5, -0.165, 0.165, 0.5] as const).map((x) => <RoundedPart colour="#151918" key={x} position={[x, 0.46, 0]} scale={[0.055, 0.38, 0.78]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'chair':
      return (
        <>
          <FourLegs colour="#76513a" shadowsEnabled={shadowsEnabled} />
          <Part colour="#a77a55" position={[0, 0.48, 0]} scale={[0.9, 0.12, 0.82]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#8c6548" position={[0, 0.73, 0.39]} scale={[0.9, 0.5, 0.1]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'armchair':
      return (
        <>
          <Part colour="#8b665d" position={[0, 0.35, 0]} scale={[0.78, 0.42, 0.7]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#73534d" position={[0, 0.7, 0.34]} scale={[0.8, 0.55, 0.18]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#624740" position={[-0.43, 0.48, 0]} scale={[0.12, 0.45, 0.76]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#624740" position={[0.43, 0.48, 0]} scale={[0.12, 0.45, 0.76]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'dining_chair':
      return (
        <>
          <FourLegs colour="#394b45" shadowsEnabled={shadowsEnabled} />
          <Part colour="#d0b078" position={[0, 0.48, 0]} scale={[0.86, 0.11, 0.78]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#394b45" position={[0, 0.74, 0.4]} scale={[0.84, 0.54, 0.08]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'lounge_chair':
      return (
        <>
          <Part colour="#76634f" position={[0, 0.24, -0.04]} scale={[0.8, 0.28, 0.82]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#574735" position={[0, 0.57, 0.3]} scale={[0.8, 0.5, 0.2]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#574735" position={[-0.38, 0.42, 0]} scale={[0.1, 0.38, 0.86]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#574735" position={[0.38, 0.42, 0]} scale={[0.1, 0.38, 0.86]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'recliner':
      return (
        <>
          <Part colour="#4b5358" position={[0, 0.25, -0.12]} scale={[0.86, 0.34, 0.94]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#3c454a" position={[0, 0.68, 0.24]} rotation={[0.38, 0, 0]} scale={[0.86, 0.58, 0.18]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#3c454a" position={[-0.42, 0.45, -0.02]} scale={[0.1, 0.4, 0.9]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#3c454a" position={[0.42, 0.45, -0.02]} scale={[0.1, 0.4, 0.9]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'wingback_chair':
      return (
        <>
          <RoundedPart colour="#7d6a59" position={[0, 0.32, 0]} scale={[0.74, 0.38, 0.72]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#6c594a" position={[0, 0.76, 0.34]} scale={[0.68, 0.8, 0.18]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#6c594a" position={[-0.4, 0.76, 0.3]} rotation={[0, -0.3, 0]} scale={[0.18, 0.72, 0.26]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#6c594a" position={[0.4, 0.76, 0.3]} rotation={[0, 0.3, 0]} scale={[0.18, 0.72, 0.26]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#3f3229" position={[-0.28, 0.1, 0]} scale={[0.08, 0.2, 0.08]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#3f3229" position={[0.28, 0.1, 0]} scale={[0.08, 0.2, 0.08]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'lounge_ottoman_chair':
      return (
        <>
          <RoundedPart colour="#3f332c" position={[-0.12, 0.42, 0.18]} rotation={[-0.18, 0, 0]} scale={[0.74, 0.5, 0.62]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#513f35" position={[-0.12, 0.77, 0.4]} rotation={[-0.26, 0, 0]} scale={[0.7, 0.55, 0.16]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3f332c" position={[0.15, 0.22, -0.38]} scale={[0.58, 0.24, 0.42]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#9d8457" position={[-0.12, 0.12, 0.08]} scale={[0.1, 0.24, 0.1]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#9d8457" position={[-0.12, 0.04, 0.08]} scale={[0.55, 0.05, 0.55]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'executive_chair':
      return (
        <>
          <RoundedPart colour="#202625" position={[0, 0.48, 0]} scale={[0.72, 0.18, 0.68]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#252d2c" position={[0, 0.86, 0.32]} rotation={[-0.08, 0, 0]} scale={[0.68, 0.7, 0.16]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#343c3b" position={[-0.4, 0.62, 0]} scale={[0.08, 0.1, 0.55]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#343c3b" position={[0.4, 0.62, 0]} scale={[0.08, 0.1, 0.55]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#6f7775" position={[0, 0.23, 0]} scale={[0.08, 0.36, 0.08]} shadowsEnabled={shadowsEnabled} />
          {([0, 1.256, 2.512, 3.768, 5.024] as const).map((angle) => <Part colour="#4d5654" key={angle} position={[Math.cos(angle) * 0.24, 0.05, Math.sin(angle) * 0.24]} rotation={[0, -angle, 0]} scale={[0.42, 0.05, 0.06]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'barrel_chair':
      return (
        <>
          <RoundedPart colour="#7c6451" position={[0, 0.33, -0.02]} scale={[0.75, 0.4, 0.72]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#684f3e" position={[0, 0.62, 0.1]} rotation={[0, 0, Math.PI / 2]} scale={[0.78, 0.74, 0.78]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#aa9075" position={[0, 0.47, -0.13]} scale={[0.58, 0.16, 0.5]} shadowsEnabled={shadowsEnabled} />
          {([-0.24, 0.24] as const).map((x) => <Part colour="#ac8c58" key={x} position={[x, 0.1, 0]} scale={[0.05, 0.2, 0.05]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'swivel_boucle_chair':
      return (
        <>
          <RoundedPart colour="#dfd7c9" position={[0, 0.38, 0]} scale={[0.78, 0.48, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#cfc5b5" position={[0, 0.7, 0.28]} scale={[0.74, 0.48, 0.22]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#766851" position={[0, 0.13, 0]} scale={[0.52, 0.16, 0.52]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#b59a68" position={[0, 0.05, 0]} scale={[0.66, 0.05, 0.66]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'rocking_lounge_chair':
      return (
        <>
          <RoundedPart colour="#76513b" position={[0, 0.4, -0.03]} rotation={[-0.12, 0, 0]} scale={[0.68, 0.24, 0.72]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#62432f" position={[0, 0.74, 0.3]} rotation={[-0.2, 0, 0]} scale={[0.64, 0.58, 0.18]} shadowsEnabled={shadowsEnabled} />
          {([-0.33, 0.33] as const).map((x) => <Part colour="#3e2b20" key={x} position={[x, 0.14, 0]} rotation={[0.12, 0, 0]} scale={[0.06, 0.08, 0.9]} shadowsEnabled={shadowsEnabled} />)}
          {([-0.33, 0.33] as const).map((x) => <Part colour="#9a6f4d" key={`arm:${x}`} position={[x, 0.58, 0]} scale={[0.06, 0.08, 0.62]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'accent_shell_chair':
      return (
        <>
          <RoundedPart colour="#294d45" position={[0, 0.4, -0.05]} scale={[0.68, 0.3, 0.68]} shadowsEnabled={shadowsEnabled} />
          {([-0.27, -0.13, 0, 0.13, 0.27] as const).map((x) => <RoundedPart colour="#37685c" key={x} position={[x, 0.76, 0.27 - Math.abs(x) * 0.12]} rotation={[0, 0, -x * 0.65]} scale={[0.17, 0.62, 0.16]} shadowsEnabled={shadowsEnabled} />)}
          <CylinderPart colour="#bd9957" position={[0, 0.14, 0]} scale={[0.06, 0.28, 0.06]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#bd9957" position={[0, 0.04, 0]} scale={[0.58, 0.04, 0.58]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'chaise_lounge_chair':
      return (
        <>
          <RoundedPart colour="#4b342a" position={[0, 0.28, -0.12]} scale={[0.72, 0.3, 0.88]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#5f4032" position={[0, 0.62, 0.32]} rotation={[-0.42, 0, 0]} scale={[0.7, 0.58, 0.18]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3b2922" position={[0, 0.15, -0.45]} scale={[0.68, 0.18, 0.42]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#b5955c" position={[-0.28, 0.08, 0]} scale={[0.05, 0.16, 0.05]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#b5955c" position={[0.28, 0.08, 0]} scale={[0.05, 0.16, 0.05]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'leather_power_recliner':
      return (
        <>
          <RoundedPart colour="#382e29" position={[0, 0.3, -0.05]} scale={[0.72, 0.38, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#4c3c34" position={[0, 0.72, 0.3]} rotation={[-0.18, 0, 0]} scale={[0.68, 0.66, 0.2]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#645147" position={[0, 1.0, 0.37]} scale={[0.5, 0.22, 0.18]} shadowsEnabled={shadowsEnabled} />
          {([-0.42, 0.42] as const).map((x) => <RoundedPart colour="#2d2622" key={x} position={[x, 0.47, 0]} scale={[0.11, 0.4, 0.8]} shadowsEnabled={shadowsEnabled} />)}
          <RoundedPart colour="#2b2420" position={[0, 0.15, -0.43]} rotation={[0.13, 0, 0]} scale={[0.62, 0.16, 0.3]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'zero_gravity_recliner':
      return (
        <>
          <RoundedPart colour="#a6a098" position={[0, 0.35, -0.18]} rotation={[0.18, 0, 0]} scale={[0.72, 0.3, 0.9]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#85817b" position={[0, 0.74, 0.28]} rotation={[-0.42, 0, 0]} scale={[0.68, 0.58, 0.2]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#bbb5ab" position={[0, 0.18, -0.52]} rotation={[0.18, 0, 0]} scale={[0.64, 0.18, 0.46]} shadowsEnabled={shadowsEnabled} />
          {([-0.38, 0.38] as const).map((x) => <Part colour="#242a29" key={x} position={[x, 0.26, 0]} rotation={[0.25, 0, 0]} scale={[0.055, 0.5, 0.9]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'swivel_recliner_chair':
      return (
        <>
          <RoundedPart colour="#d2c7b8" position={[0, 0.35, -0.03]} scale={[0.76, 0.42, 0.76]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#b7aa99" position={[0, 0.74, 0.29]} rotation={[-0.16, 0, 0]} scale={[0.7, 0.62, 0.2]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#e1d8ca" position={[0, 0.98, 0.36]} scale={[0.48, 0.2, 0.18]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#4d4a45" position={[0, 0.1, 0]} scale={[0.1, 0.2, 0.1]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#6d665c" position={[0, 0.035, 0]} scale={[0.62, 0.06, 0.62]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'table':
    case 'dining_table':
    case 'side_table':
    case 'desk':
      return <TableShape shadowsEnabled={shadowsEnabled} />;
    case 'coffee_table':
      return <TableShape low shadowsEnabled={shadowsEnabled} />;
    case 'marble_dining_table':
      return (
        <>
          <RoundedPart colour="#e5e1d8" position={[0, 0.86, 0]} scale={[1, 0.16, 0.92]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b7b2aa" position={[-0.3, 0.88, -0.47]} rotation={[0, 0.3, 0]} scale={[0.5, 0.018, 0.02]} shadowsEnabled={false} />
          <Part colour="#323736" position={[-0.32, 0.4, 0]} rotation={[0, 0, -0.18]} scale={[0.12, 0.78, 0.12]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#323736" position={[0.32, 0.4, 0]} rotation={[0, 0, 0.18]} scale={[0.12, 0.78, 0.12]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#323736" position={[0, 0.08, 0]} scale={[0.74, 0.08, 0.52]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'glass_coffee_table':
      return (
        <>
          <RoundedPart colour="#8fa6a8" position={[0, 0.68, 0]} scale={[1, 0.09, 0.9]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#1c2525" position={[-0.38, 0.34, -0.32]} scale={[0.06, 0.64, 0.06]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#1c2525" position={[0.38, 0.34, 0.32]} scale={[0.06, 0.64, 0.06]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b18b56" position={[0, 0.18, 0]} scale={[0.68, 0.06, 0.52]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'pedestal_table':
      return (
        <>
          <CylinderPart colour="#d9d1c2" position={[0, 0.84, 0]} scale={[1, 0.12, 1]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#867665" position={[0, 0.42, 0]} scale={[0.34, 0.76, 0.34]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#65594e" position={[0, 0.08, 0]} scale={[0.68, 0.12, 0.68]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#eee8dc" position={[0, 0.91, 0]} scale={[0.9, 0.025, 0.9]} shadowsEnabled={false} />
        </>
      );
    case 'sculptural_stone_table':
      return (
        <>
          <RoundedPart colour="#c8beb0" position={[0, 0.87, 0]} scale={[1, 0.14, 0.9]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#9f9385" position={[-0.28, 0.43, 0]} rotation={[0, 0, -0.18]} scale={[0.24, 0.76, 0.56]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#b2a697" position={[0.28, 0.43, 0]} rotation={[0, 0, 0.18]} scale={[0.24, 0.76, 0.56]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#736c64" position={[0.1, 0.9, -0.46]} rotation={[0, 0.35, 0]} scale={[0.5, 0.015, 0.018]} shadowsEnabled={false} />
        </>
      );
    case 'live_edge_table':
      return (
        <>
          <RoundedPart colour="#704b30" position={[0, 0.86, 0]} scale={[1, 0.16, 0.88]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#8a5e3a" position={[0, 0.91, 0]} scale={[0.95, 0.06, 0.96]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#242b2a" position={[-0.32, 0.4, 0]} rotation={[0, 0, -0.12]} scale={[0.1, 0.78, 0.68]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#242b2a" position={[0.32, 0.4, 0]} rotation={[0, 0, 0.12]} scale={[0.1, 0.78, 0.68]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'nesting_coffee_table':
      return (
        <>
          <CylinderPart colour="#2d3433" position={[-0.18, 0.52, 0.06]} scale={[0.7, 0.08, 0.7]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#d2c5ad" position={[0.24, 0.34, -0.12]} scale={[0.58, 0.08, 0.58]} shadowsEnabled={shadowsEnabled} />
          {([[-0.42, 0.2], [0.06, 0.2], [-0.18, -0.24], [0.04, -0.32], [0.44, -0.32]] as const).map(([x, z]) => <CylinderPart colour="#b69658" key={`${x}:${z}`} position={[x, 0.22, z]} scale={[0.035, 0.44, 0.035]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'luxury_console_table':
      return (
        <>
          <RoundedPart colour="#ddd8cf" position={[0, 0.88, 0]} scale={[1, 0.12, 0.82]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b59353" position={[-0.4, 0.42, 0]} scale={[0.05, 0.8, 0.62]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b59353" position={[0.4, 0.42, 0]} scale={[0.05, 0.8, 0.62]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#2e3534" position={[0, 0.24, 0]} scale={[0.72, 0.08, 0.58]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'oval_dining_table':
      return (
        <>
          <CylinderPart colour="#67442f" position={[0, 0.86, 0]} scale={[1, 0.12, 0.58]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#4d3325" position={[0, 0.43, 0]} scale={[0.28, 0.78, 0.28]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#b9985d" position={[0, 0.06, 0]} scale={[0.62, 0.08, 0.62]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'wardrobe':
    case 'cupboard':
      return <StorageShape tall shadowsEnabled={shadowsEnabled} />;
    case 'bookshelf':
      return <StorageShape open tall shadowsEnabled={shadowsEnabled} />;
    case 'cabinet':
    case 'dresser':
    case 'nightstand':
      return <StorageShape shadowsEnabled={shadowsEnabled} />;
    case 'glass_wardrobe':
      return (
        <>
          <Part colour="#3a302b" position={[0, 0.5, 0.02]} scale={[1, 1, 0.95]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#526164" position={[-0.25, 0.52, -0.49]} scale={[0.46, 0.9, 0.025]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#526164" position={[0.25, 0.52, -0.49]} scale={[0.46, 0.9, 0.025]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b69661" position={[0, 0.52, -0.52]} scale={[0.025, 0.82, 0.02]} shadowsEnabled={false} />
          {([-0.34, 0.34] as const).map((x) => <Part colour="#d2b87c" key={x} position={[x, 0.52, -0.53]} scale={[0.018, 0.28, 0.018]} shadowsEnabled={false} />)}
          <Part colour="#d8bc75" position={[0, 0.94, -0.48]} scale={[0.86, 0.025, 0.025]} shadowsEnabled={false} />
        </>
      );
    case 'fluted_sideboard':
      return (
        <>
          <RoundedPart colour="#6c4a34" position={[0, 0.48, 0]} scale={[1, 0.72, 0.92]} shadowsEnabled={shadowsEnabled} />
          {([-0.42, -0.3, -0.18, -0.06, 0.06, 0.18, 0.3, 0.42] as const).map((x) => <Part colour="#8c6548" key={x} position={[x, 0.48, -0.47]} scale={[0.035, 0.58, 0.025]} shadowsEnabled={false} />)}
          <RoundedPart colour="#d4c4a4" position={[0, 0.88, 0]} scale={[1, 0.09, 0.95]} shadowsEnabled={shadowsEnabled} />
          {([-0.38, 0.38] as const).map((x) => <Part colour="#b9955c" key={x} position={[x, 0.13, 0]} scale={[0.06, 0.25, 0.06]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'display_cabinet':
      return (
        <>
          <Part colour="#252c2b" position={[0, 0.5, 0]} scale={[1, 1, 0.92]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#708183" position={[0, 0.55, -0.48]} scale={[0.88, 0.78, 0.025]} shadowsEnabled={shadowsEnabled} />
          {([-0.28, 0, 0.28] as const).map((y) => <Part colour="#c3a267" key={y} position={[0, y + 0.52, -0.5]} scale={[0.82, 0.025, 0.025]} shadowsEnabled={false} />)}
          <Part colour="#c3a267" position={[0, 0.55, -0.52]} scale={[0.025, 0.72, 0.02]} shadowsEnabled={false} />
          <Part colour="#e2bd68" position={[0, 0.9, -0.46]} scale={[0.72, 0.02, 0.02]} shadowsEnabled={false} />
        </>
      );
    case 'mirrored_wardrobe':
      return (
        <>
          <Part colour="#302a27" position={[0, 0.5, 0]} scale={[1, 1, 0.94]} shadowsEnabled={shadowsEnabled} />
          {([-0.32, 0, 0.32] as const).map((x) => <RoundedPart colour="#817a70" key={x} position={[x, 0.52, -0.49]} scale={[0.3, 0.9, 0.025]} shadowsEnabled={shadowsEnabled} />)}
          {([-0.48, -0.16, 0.16, 0.48] as const).map((x) => <Part colour="#b79758" key={x} position={[x, 0.52, -0.52]} scale={[0.018, 0.86, 0.018]} shadowsEnabled={false} />)}
          <Part colour="#d3b36a" position={[0, 0.96, -0.5]} scale={[0.9, 0.02, 0.02]} shadowsEnabled={false} />
        </>
      );
    case 'arched_cabinet':
      return (
        <>
          <RoundedPart colour="#493a31" position={[0, 0.46, 0]} scale={[0.96, 0.92, 0.9]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#6e7d78" position={[0, 0.52, -0.47]} scale={[0.78, 0.76, 0.025]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#493a31" position={[0, 0.9, -0.47]} rotation={[Math.PI / 2, 0, 0]} scale={[0.82, 0.03, 0.82]} shadowsEnabled={shadowsEnabled} />
          {([-0.24, 0, 0.24] as const).map((y) => <Part colour="#b39056" key={y} position={[0, y + 0.48, -0.5]} scale={[0.7, 0.025, 0.02]} shadowsEnabled={false} />)}
        </>
      );
    case 'media_console':
      return (
        <>
          <RoundedPart colour="#5e4938" position={[0, 0.5, 0]} scale={[1, 0.68, 0.92]} shadowsEnabled={shadowsEnabled} />
          {([-0.33, 0, 0.33] as const).map((x) => <RoundedPart colour="#755b45" key={x} position={[x, 0.5, -0.48]} scale={[0.3, 0.52, 0.025]} shadowsEnabled={false} />)}
          <Part colour="#be9d61" position={[0, 0.87, 0]} scale={[1, 0.04, 0.92]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#242c2b" position={[0, 0.14, 0]} scale={[0.72, 0.08, 0.64]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'open_display_shelf':
      return (
        <>
          {([-0.47, 0, 0.47] as const).map((x) => <Part colour="#b49458" key={`post:${x}`} position={[x, 0.5, 0]} scale={[0.045, 1, 0.9]} shadowsEnabled={shadowsEnabled} />)}
          {([-0.4, -0.12, 0.16, 0.44] as const).map((y) => <Part colour="#47372d" key={`shelf:${y}`} position={[0, y + 0.5, 0]} scale={[1, 0.045, 0.9]} shadowsEnabled={shadowsEnabled} />)}
          <Part colour="#47372d" position={[-0.24, 0.64, 0]} scale={[0.04, 0.52, 0.86]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#47372d" position={[0.24, 0.36, 0]} scale={[0.04, 0.52, 0.86]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'luxury_bookcase':
      return (
        <>
          <Part colour="#332a24" position={[0, 0.5, 0]} scale={[1, 1, 0.94]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#201b18" position={[0, 0.52, -0.49]} scale={[0.88, 0.86, 0.025]} shadowsEnabled={false} />
          {([-0.3, 0, 0.3] as const).map((x) => <Part colour="#a9854f" key={`post:${x}`} position={[x, 0.52, -0.51]} scale={[0.025, 0.82, 0.018]} shadowsEnabled={false} />)}
          {([-0.27, 0, 0.27] as const).map((y) => <Part colour="#a9854f" key={`shelf:${y}`} position={[0, y + 0.52, -0.51]} scale={[0.82, 0.025, 0.018]} shadowsEnabled={false} />)}
          {([-0.38, -0.22, -0.06, 0.1, 0.26, 0.4] as const).map((x, index) => <Part colour={index % 2 === 0 ? '#7a4a36' : '#536b65'} key={x} position={[x, 0.35 + (index % 3) * 0.27, -0.54]} scale={[0.08, 0.18, 0.03]} shadowsEnabled={false} />)}
        </>
      );
    case 'sliding_panel_wardrobe':
      return (
        <>
          <RoundedPart colour="#292d2c" position={[0, 0.5, 0]} scale={[1, 1, 0.94]} shadowsEnabled={shadowsEnabled} />
          {([-0.32, 0, 0.32] as const).map((x, index) => <RoundedPart colour={index === 1 ? '#b6aa96' : '#777a75'} key={x} position={[x, 0.52, -0.49]} scale={[0.31, 0.9, 0.025]} shadowsEnabled={shadowsEnabled} />)}
          {([-0.48, -0.16, 0.16, 0.48] as const).map((x) => <Part colour="#b59861" key={x} position={[x, 0.52, -0.52]} scale={[0.015, 0.86, 0.018]} shadowsEnabled={false} />)}
        </>
      );
    case 'cane_credenza':
      return (
        <>
          <RoundedPart colour="#6e4a32" position={[0, 0.48, 0]} scale={[1, 0.7, 0.92]} shadowsEnabled={shadowsEnabled} />
          {([-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4] as const).map((x) => <Part colour="#c09a67" key={x} position={[x, 0.5, -0.48]} scale={[0.025, 0.52, 0.025]} shadowsEnabled={false} />)}
          <Part colour="#d9c6a5" position={[0, 0.86, 0]} scale={[1, 0.07, 0.94]} shadowsEnabled={shadowsEnabled} />
          {([-0.38, 0.38] as const).map((x) => <Part colour="#3b3028" key={x} position={[x, 0.12, 0]} scale={[0.05, 0.24, 0.05]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'leather_bar_cabinet':
      return (
        <>
          <RoundedPart colour="#272725" position={[0, 0.5, 0]} scale={[1, 1, 0.94]} shadowsEnabled={shadowsEnabled} />
          {([-0.24, 0.24] as const).map((x) => <RoundedPart colour="#5f4639" key={x} position={[x, 0.52, -0.49]} scale={[0.45, 0.88, 0.025]} shadowsEnabled={shadowsEnabled} />)}
          <Part colour="#b89355" position={[0, 0.52, -0.53]} scale={[0.025, 0.82, 0.018]} shadowsEnabled={false} />
          {([-0.1, 0.1] as const).map((x) => <CylinderPart colour="#d0aa65" key={x} position={[x, 0.52, -0.56]} scale={[0.025, 0.22, 0.025]} shadowsEnabled={false} />)}
        </>
      );
    case 'sculptural_sideboard':
      return (
        <>
          <RoundedPart colour="#aaa092" position={[0, 0.5, 0]} scale={[1, 0.72, 0.94]} shadowsEnabled={shadowsEnabled} />
          {([-0.4, -0.2, 0, 0.2, 0.4] as const).map((x, index) => <RoundedPart colour={index % 2 === 0 ? '#c8beb0' : '#81796f'} key={x} position={[x, 0.5, -0.49]} rotation={[0, 0, x * 0.15]} scale={[0.18, 0.56, 0.035]} shadowsEnabled={shadowsEnabled} />)}
          <RoundedPart colour="#ded8cf" position={[0, 0.88, 0]} scale={[1, 0.08, 0.96]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'shoe_storage_bench':
      return (
        <>
          <RoundedPart colour="#4f4137" position={[0, 0.36, 0]} scale={[1, 0.54, 0.9]} shadowsEnabled={shadowsEnabled} />
          {([-0.25, 0.25] as const).map((x) => <Part colour="#b1915e" key={x} position={[x, 0.36, -0.47]} scale={[0.025, 0.42, 0.018]} shadowsEnabled={false} />)}
          <RoundedPart colour="#c6b6a1" position={[0, 0.77, 0]} scale={[1, 0.22, 0.94]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'corner_display_cabinet':
      return (
        <>
          <Part colour="#292b29" position={[0, 0.5, 0]} scale={[1, 1, 0.94]} shadowsEnabled={shadowsEnabled} />
          <GlassPart position={[0, 0.55, -0.49]} scale={[0.88, 0.78, 0.025]} shadowsEnabled={shadowsEnabled} />
          {([-0.3, 0, 0.3] as const).map((y) => <Part colour="#b28d50" key={y} position={[0, y + 0.5, -0.52]} scale={[0.84, 0.025, 0.02]} shadowsEnabled={false} />)}
          {([-0.45, 0.45] as const).map((x) => <Part colour="#c09a5d" key={x} position={[x, 0.52, -0.53]} scale={[0.025, 0.86, 0.02]} shadowsEnabled={false} />)}
        </>
      );
    case 'fluted_oak_wardrobe':
      return (
        <>
          <RoundedPart colour="#493629" position={[0, 0.5, 0]} scale={[1, 1, 0.94]} shadowsEnabled={shadowsEnabled} />
          {([-0.43, -0.34, -0.25, -0.16, -0.07, 0.07, 0.16, 0.25, 0.34, 0.43] as const).map((x) => <RoundedPart colour="#8c6747" key={x} position={[x, 0.52, -0.5]} scale={[0.055, 0.86, 0.035]} shadowsEnabled={shadowsEnabled} />)}
          <Part colour="#c3a16a" position={[0, 0.52, -0.54]} scale={[0.018, 0.72, 0.02]} shadowsEnabled={false} />
          <Part colour="#2a2420" position={[0, 0.06, 0]} scale={[0.84, 0.08, 0.82]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'reeded_glass_wardrobe':
      return (
        <>
          <Part colour="#202625" position={[0, 0.5, 0]} scale={[1, 1, 0.94]} shadowsEnabled={shadowsEnabled} />
          {([-0.25, 0.25] as const).map((x) => <GlassPart key={x} position={[x, 0.52, -0.5]} scale={[0.46, 0.88, 0.025]} shadowsEnabled={shadowsEnabled} />)}
          {([-0.44, -0.36, -0.28, -0.2, -0.12, -0.04, 0.04, 0.12, 0.2, 0.28, 0.36, 0.44] as const).map((x) => <Part colour="#60706d" key={x} position={[x, 0.52, -0.53]} scale={[0.012, 0.84, 0.012]} shadowsEnabled={false} />)}
          <Part colour="#87928f" position={[0, 0.52, -0.545]} scale={[0.018, 0.62, 0.015]} shadowsEnabled={false} />
        </>
      );
    case 'walnut_panel_wardrobe':
      return (
        <>
          <RoundedPart colour="#2f2520" position={[0, 0.5, 0]} scale={[1, 1, 0.95]} shadowsEnabled={shadowsEnabled} />
          {([-0.33, 0, 0.33] as const).map((x) => <RoundedPart colour="#5d4130" key={x} position={[x, 0.52, -0.5]} scale={[0.31, 0.88, 0.035]} shadowsEnabled={shadowsEnabled} />)}
          {([-0.46, -0.165, 0.165, 0.46] as const).map((x) => <Part colour="#9a7449" key={x} position={[x, 0.52, -0.54]} scale={[0.014, 0.84, 0.014]} shadowsEnabled={false} />)}
          {([-0.1, 0.1] as const).map((x) => <CylinderPart colour="#b89a63" key={x} position={[x, 0.5, -0.57]} scale={[0.022, 0.24, 0.022]} shadowsEnabled={false} />)}
        </>
      );
    case 'carved_heritage_wardrobe':
      return (
        <>
          <RoundedPart colour="#4b3023" position={[0, 0.5, 0]} scale={[1, 1, 0.95]} shadowsEnabled={shadowsEnabled} />
          {([-0.25, 0.25] as const).map((x) => <RoundedPart colour="#6d4932" key={`door:${x}`} position={[x, 0.52, -0.5]} scale={[0.46, 0.88, 0.035]} shadowsEnabled={shadowsEnabled} />)}
          {([-0.36, -0.16, 0.16, 0.36] as const).map((x) => <CylinderPart colour="#9a7045" key={x} position={[x, 0.66, -0.55]} rotation={[Math.PI / 2, 0, 0]} scale={[0.09, 0.025, 0.2]} shadowsEnabled={false} />)}
          {([-0.28, 0.28] as const).map((x) => <RoundedPart colour="#8a5f3d" key={x} position={[x, 0.28, -0.54]} rotation={[0, 0, x]} scale={[0.22, 0.26, 0.025]} shadowsEnabled={false} />)}
          <Part colour="#bd9259" position={[0, 0.95, -0.52]} scale={[0.9, 0.035, 0.025]} shadowsEnabled={false} />
        </>
      );
    case 'lacquer_pocket_wardrobe':
      return (
        <>
          <RoundedPart colour="#242827" position={[0, 0.5, 0]} scale={[1, 1, 0.95]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#aaa59c" position={[-0.27, 0.52, -0.5]} scale={[0.44, 0.88, 0.035]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#d5d0c6" position={[0.22, 0.52, -0.54]} scale={[0.5, 0.88, 0.035]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#575d5b" position={[0.01, 0.52, -0.58]} scale={[0.018, 0.78, 0.018]} shadowsEnabled={false} />
          <Part colour="#1a1e1d" position={[0.45, 0.52, -0.56]} scale={[0.025, 0.65, 0.018]} shadowsEnabled={false} />
        </>
      );
    case 'open_dressing_wardrobe':
      return (
        <>
          <Part colour="#332820" position={[0, 0.5, 0]} scale={[1, 1, 0.94]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#171b1a" position={[0, 0.52, -0.49]} scale={[0.9, 0.86, 0.025]} shadowsEnabled={false} />
          {([-0.31, 0.31] as const).map((x) => <Part colour="#8a6944" key={x} position={[x, 0.53, -0.52]} scale={[0.03, 0.82, 0.02]} shadowsEnabled={false} />)}
          {([-0.28, 0.02, 0.32] as const).map((y) => <Part colour="#a17b4e" key={y} position={[0, y + 0.5, -0.52]} scale={[0.84, 0.025, 0.02]} shadowsEnabled={false} />)}
          {([-0.34, 0, 0.34] as const).map((x) => <Part colour="#d5c1a2" key={x} position={[x, 0.66, -0.55]} scale={[0.2, 0.34, 0.025]} shadowsEnabled={false} />)}
          {([-0.34, 0, 0.34] as const).map((x) => <RoundedPart colour="#5b4434" key={`drawer:${x}`} position={[x, 0.18, -0.54]} scale={[0.25, 0.18, 0.03]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'television':
      return (
        <>
          <Part colour="#111817" position={[0, 0.58, 0]} scale={[1, 0.72, 0.16]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#233d43" position={[0, 0.58, -0.09]} scale={[0.92, 0.62, 0.03]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#343b39" position={[0, 0.15, 0]} scale={[0.08, 0.25, 0.08]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#343b39" position={[0, 0.04, 0]} scale={[0.34, 0.07, 0.28]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'wall_tv':
      return (
        <>
          <RoundedPart colour="#080d0e" position={[0, 0.62, 0]} scale={[1, 0.76, 0.13]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#1f3941" position={[0, 0.62, -0.075]} scale={[0.9, 0.64, 0.025]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#0b1112" position={[0, 0.17, -0.1]} scale={[0.66, 0.055, 0.11]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#151d1d" position={[0, 0.62, 0.12]} scale={[0.52, 0.38, 0.07]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#283638" position={[-0.32, 0.62, 0.16]} scale={[0.045, 0.52, 0.035]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#283638" position={[0.32, 0.62, 0.16]} scale={[0.045, 0.52, 0.035]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'premium_wall_tv':
      return (
        <>
          <RoundedPart colour="#080b0c" position={[0, 0.52, 0]} scale={[1, 0.9, 0.13]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#17282d" position={[0, 0.52, -0.075]} scale={[0.955, 0.84, 0.025]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#1d2423" position={[0, 0.035, -0.08]} scale={[0.72, 0.055, 0.08]} shadowsEnabled={shadowsEnabled} />
          {([-0.24, -0.12, 0, 0.12, 0.24] as const).map((x) => <Part colour="#566361" key={x} position={[x, 0.035, -0.13]} scale={[0.025, 0.02, 0.01]} shadowsEnabled={false} />)}
        </>
      );
    case 'frameless_wall_tv':
      return (
        <>
          <RoundedPart colour="#050708" position={[0, 0.5, 0]} scale={[1, 0.92, 0.075]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#132c34" position={[0, 0.5, -0.047]} scale={[0.975, 0.885, 0.018]} shadowsEnabled={false} />
          <Part colour="#263130" position={[0, 0.5, 0.075]} scale={[0.38, 0.42, 0.05]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#090d0d" position={[0, 0.01, -0.035]} scale={[0.58, 0.025, 0.05]} shadowsEnabled={false} />
        </>
      );
    case 'curved_tv':
      return (
        <>
          <Part colour="#101514" position={[0, 0.6, 0]} scale={[0.92, 0.7, 0.16]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#263130" position={[-0.46, 0.6, 0.08]} scale={[0.12, 0.66, 0.24]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#263130" position={[0.46, 0.6, 0.08]} scale={[0.12, 0.66, 0.24]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'console_tv':
      return (
        <>
          <Part colour="#111716" position={[0, 0.72, 0]} scale={[0.9, 0.5, 0.12]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#262f2d" position={[0, 0.25, 0]} scale={[1, 0.34, 0.76]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'cinema_tv':
      return <Part colour="#080b0b" position={[0, 0.62, 0]} scale={[1, 0.86, 0.1]} shadowsEnabled={shadowsEnabled} />;
    case 'refrigerator':
      return (
        <>
          <Part colour="#c9d2d0" position={[0, 0.5, 0]} scale={[1, 1, 1]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#e8eeee" position={[0, 0.72, -0.51]} scale={[0.94, 0.5, 0.03]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#dce4e3" position={[0, 0.24, -0.51]} scale={[0.94, 0.42, 0.03]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#5a6764" position={[0.39, 0.55, -0.54]} scale={[0.025, 0.34, 0.02]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'microwave':
      return (
        <>
          <RoundedPart colour="#252a2a" position={[0, 0.5, 0]} scale={[1, 1, 0.92]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#111819" position={[-0.12, 0.54, -0.48]} scale={[0.68, 0.68, 0.025]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#30464b" position={[-0.12, 0.54, -0.5]} scale={[0.6, 0.58, 0.012]} shadowsEnabled={false} />
          <Part colour="#c8d8d3" position={[0.34, 0.78, -0.5]} scale={[0.2, 0.12, 0.018]} shadowsEnabled={false} />
          {([0.6, 0.47, 0.34, 0.21] as const).map((y) => <CylinderPart colour="#b8beba" key={y} position={[0.34, y, -0.51]} rotation={[Math.PI / 2, 0, 0]} scale={[0.075, 0.025, 0.075]} shadowsEnabled={false} />)}
          <Part colour="#adb4b1" position={[0.35, 0.11, -0.51]} scale={[0.12, 0.12, 0.025]} shadowsEnabled={false} />
          <Part colour="#8d9693" position={[-0.43, 0.53, -0.53]} scale={[0.025, 0.54, 0.025]} shadowsEnabled={false} />
        </>
      );
    case 'oven':
      return (
        <>
          <RoundedPart colour="#303534" position={[0, 0.5, 0]} scale={[1, 1, 0.92]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#11191a" position={[0, 0.42, -0.48]} scale={[0.82, 0.58, 0.025]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#697876" position={[0, 0.79, -0.5]} scale={[0.82, 0.08, 0.035]} shadowsEnabled={false} />
          {([-0.34, 0.34] as const).map((x) => <CylinderPart colour="#b8bebb" key={x} position={[x, 0.89, -0.51]} rotation={[Math.PI / 2, 0, 0]} scale={[0.11, 0.04, 0.11]} shadowsEnabled={false} />)}
          <Part colour="#9ec3c0" position={[0, 0.89, -0.51]} scale={[0.24, 0.1, 0.02]} shadowsEnabled={false} />
        </>
      );
    case 'dishwasher':
      return (
        <>
          <RoundedPart colour="#aeb5b3" position={[0, 0.5, 0]} scale={[1, 1, 0.96]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#2d3433" position={[0, 0.83, -0.5]} scale={[0.78, 0.07, 0.03]} shadowsEnabled={false} />
          <Part colour="#5d6866" position={[0, 0.68, -0.49]} scale={[0.9, 0.025, 0.025]} shadowsEnabled={false} />
          <Part colour="#273332" position={[0.31, 0.91, -0.5]} scale={[0.2, 0.08, 0.02]} shadowsEnabled={false} />
        </>
      );
    case 'kitchen_sink':
      return (
        <>
          <RoundedPart colour="#b8bfbd" position={[0, 0.42, 0]} scale={[1, 0.16, 0.92]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#586563" position={[-0.2, 0.38, 0]} scale={[0.48, 0.12, 0.62]} shadowsEnabled={false} />
          <RoundedPart colour="#586563" position={[0.3, 0.38, 0]} scale={[0.36, 0.12, 0.62]} shadowsEnabled={false} />
          <CylinderPart colour="#c5cecb" position={[0.35, 0.67, 0.28]} scale={[0.06, 0.5, 0.06]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#c5cecb" position={[0.23, 0.88, 0.28]} rotation={[0, 0, Math.PI / 2]} scale={[0.06, 0.28, 0.06]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#303b39" position={[-0.2, 0.36, 0]} scale={[0.08, 0.025, 0.08]} shadowsEnabled={false} />
        </>
      );
    case 'washing_machine':
    case 'tumble_dryer': {
      const dryer = kind === 'tumble_dryer';
      return (
        <>
          <RoundedPart colour={dryer ? '#a7aeac' : '#e3e6e3'} position={[0, 0.5, 0]} scale={[1, 1, 0.96]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#222a2a" position={[0, 0.48, -0.5]} rotation={[Math.PI / 2, 0, 0]} scale={[0.58, 0.05, 0.58]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#4c666a" position={[0, 0.48, -0.54]} rotation={[Math.PI / 2, 0, 0]} scale={[0.44, 0.025, 0.44]} shadowsEnabled={false} />
          <Part colour="#24302f" position={[0.18, 0.86, -0.51]} scale={[0.3, 0.12, 0.025]} shadowsEnabled={false} />
          <CylinderPart colour="#7e8986" position={[-0.31, 0.86, -0.52]} rotation={[Math.PI / 2, 0, 0]} scale={[0.14, 0.035, 0.14]} shadowsEnabled={false} />
          {dryer && <Part colour="#b7815d" position={[0, 0.12, -0.51]} scale={[0.42, 0.035, 0.02]} shadowsEnabled={false} />}
        </>
      );
    }
    case 'cooktop':
      return (
        <>
          <RoundedPart colour="#151b1b" position={[0, 0.5, 0]} scale={[1, 1, 0.96]} shadowsEnabled={shadowsEnabled} />
          {([[-0.28, -0.23], [0.28, -0.23], [-0.28, 0.23], [0.28, 0.23]] as const).map(([x, z]) => <CylinderPart colour="#566260" key={`${x}:${z}`} position={[x, 1.01, z]} scale={[0.3, 0.018, 0.3]} shadowsEnabled={false} />)}
          <Part colour="#c4d2cf" position={[0, 1.02, -0.4]} scale={[0.24, 0.015, 0.025]} shadowsEnabled={false} />
        </>
      );
    case 'range_hood':
      return (
        <>
          <Part colour="#a9b0ae" position={[0, 0.22, 0]} scale={[1, 0.28, 0.92]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#697370" position={[0, 0.67, 0.18]} scale={[0.42, 0.72, 0.42]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#313b39" position={[0, 0.07, -0.25]} scale={[0.72, 0.03, 0.32]} shadowsEnabled={false} />
          {([-0.28, 0.28] as const).map((x) => <SpherePart colour="#f1d69a" key={x} position={[x, 0.06, -0.25]} scale={[0.08, 0.04, 0.08]} shadowsEnabled={false} />)}
        </>
      );
    case 'espresso_machine':
      return (
        <>
          <RoundedPart colour="#303534" position={[0, 0.5, 0.08]} scale={[0.9, 0.92, 0.82]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#aeb6b3" position={[0, 0.72, -0.36]} scale={[0.7, 0.2, 0.08]} shadowsEnabled={false} />
          {([-0.2, 0, 0.2] as const).map((x) => <CylinderPart colour="#d1d5d2" key={x} position={[x, 0.73, -0.43]} rotation={[Math.PI / 2, 0, 0]} scale={[0.08, 0.03, 0.08]} shadowsEnabled={false} />)}
          <CylinderPart colour="#b6bfbc" position={[0, 0.35, -0.35]} scale={[0.07, 0.34, 0.07]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#aeb6b3" position={[0, 0.1, -0.18]} scale={[0.72, 0.07, 0.5]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#e7e2d8" position={[0, 0.2, -0.31]} scale={[0.28, 0.24, 0.28]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'toaster':
      return (
        <>
          <RoundedPart colour="#b8a581" position={[0, 0.48, 0]} scale={[1, 0.8, 0.92]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#202524" position={[-0.22, 0.9, 0]} scale={[0.32, 0.035, 0.58]} shadowsEnabled={false} />
          <Part colour="#202524" position={[0.22, 0.9, 0]} scale={[0.32, 0.035, 0.58]} shadowsEnabled={false} />
          <Part colour="#555d5b" position={[0.52, 0.52, 0]} scale={[0.04, 0.32, 0.04]} shadowsEnabled={false} />
        </>
      );
    case 'air_fryer':
      return (
        <>
          <RoundedPart colour="#1d2423" position={[0, 0.5, 0]} scale={[0.92, 1, 0.92]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#34413f" position={[0, 0.72, -0.48]} scale={[0.58, 0.2, 0.025]} shadowsEnabled={false} />
          <RoundedPart colour="#0f1515" position={[0, 0.35, -0.48]} scale={[0.7, 0.42, 0.03]} shadowsEnabled={false} />
          <Part colour="#aeb8b5" position={[0, 0.2, -0.54]} scale={[0.18, 0.08, 0.05]} shadowsEnabled={false} />
        </>
      );
    case 'water_purifier':
      return (
        <>
          <RoundedPart colour="#e5e9e6" position={[0, 0.55, 0]} scale={[0.9, 0.88, 0.84]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#8bb2b3" position={[0, 0.72, -0.44]} scale={[0.65, 0.25, 0.025]} shadowsEnabled={false} />
          <CylinderPart colour="#b9c4c1" position={[0, 0.35, -0.42]} scale={[0.06, 0.25, 0.06]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b9c4c1" position={[0.08, 0.24, -0.42]} rotation={[0, 0, Math.PI / 2]} scale={[0.05, 0.18, 0.05]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#87a6a5" position={[0, 0.15, -0.43]} scale={[0.08, 0.04, 0.08]} shadowsEnabled={false} />
        </>
      );
    case 'kitchen_chimney':
      return (
        <>
          <Part colour="#aeb4b2" position={[0, 0.25, 0]} scale={[1, 0.26, 0.9]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#7d8582" position={[0, 0.68, 0.22]} scale={[0.5, 0.7, 0.44]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#252d2c" position={[0, 0.1, -0.28]} scale={[0.76, 0.035, 0.32]} shadowsEnabled={false} />
          {([-0.28, 0, 0.28] as const).map((x) => <CylinderPart colour="#f0cf85" key={x} position={[x, 0.08, -0.28]} scale={[0.07, 0.025, 0.07]} shadowsEnabled={false} />)}
          <Part colour="#293331" position={[0, 0.24, -0.47]} scale={[0.3, 0.07, 0.02]} shadowsEnabled={false} />
        </>
      );
    case 'gas_range':
      return (
        <>
          <RoundedPart colour="#aeb5b3" position={[0, 0.5, 0]} scale={[1, 1, 0.96]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#151b1b" position={[0, 0.42, -0.49]} scale={[0.82, 0.58, 0.025]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#252c2b" position={[0, 0.87, -0.5]} scale={[0.88, 0.16, 0.03]} shadowsEnabled={false} />
          {([-0.34, -0.17, 0, 0.17, 0.34] as const).map((x) => <CylinderPart colour="#c7cecb" key={x} position={[x, 0.88, -0.53]} rotation={[Math.PI / 2, 0, 0]} scale={[0.09, 0.035, 0.09]} shadowsEnabled={false} />)}
          {([[-0.27, -0.24], [0.27, -0.24], [-0.27, 0.24], [0.27, 0.24]] as const).map(([x, z]) => <CylinderPart colour="#202625" key={`${x}:${z}`} position={[x, 1.02, z]} scale={[0.28, 0.025, 0.28]} shadowsEnabled={false} />)}
        </>
      );
    case 'electric_kettle':
      return (
        <>
          <CylinderPart colour="#c5c9c6" position={[0, 0.45, 0]} scale={[0.72, 0.78, 0.72]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#252c2b" position={[0, 0.08, 0]} scale={[0.84, 0.1, 0.84]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#2f3735" position={[0.48, 0.48, 0]} scale={[0.12, 0.5, 0.48]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#c5c9c6" position={[-0.43, 0.68, 0]} rotation={[0, 0, -0.3]} scale={[0.35, 0.14, 0.42]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#394241" position={[0, 0.91, 0]} scale={[0.56, 0.06, 0.56]} shadowsEnabled={false} />
        </>
      );
    case 'blender':
      return (
        <>
          <RoundedPart colour="#303736" position={[0, 0.18, 0]} scale={[0.82, 0.32, 0.82]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#7b9291" position={[0, 0.58, 0]} scale={[0.58, 0.62, 0.58]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#d1d4d0" position={[0, 0.91, 0]} scale={[0.62, 0.06, 0.62]} shadowsEnabled={false} />
          <CylinderPart colour="#b9c0bd" position={[0, 0.18, -0.43]} rotation={[Math.PI / 2, 0, 0]} scale={[0.12, 0.03, 0.12]} shadowsEnabled={false} />
          <Part colour="#2f3836" position={[0.39, 0.58, 0]} scale={[0.12, 0.48, 0.12]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'stand_mixer':
      return (
        <>
          <RoundedPart colour="#5f2f2a" position={[0, 0.16, 0]} scale={[0.84, 0.2, 0.78]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#774038" position={[0, 0.68, 0.12]} rotation={[0.15, 0, 0]} scale={[0.78, 0.32, 0.72]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#774038" position={[0.34, 0.44, 0.25]} scale={[0.16, 0.58, 0.2]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#b7c0bd" position={[-0.08, 0.34, -0.04]} scale={[0.62, 0.42, 0.62]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#d0d5d2" position={[-0.08, 0.53, -0.04]} scale={[0.5, 0.03, 0.5]} shadowsEnabled={false} />
        </>
      );
    case 'rice_cooker':
      return (
        <>
          <RoundedPart colour="#d6d9d5" position={[0, 0.42, 0]} scale={[0.92, 0.7, 0.9]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#8c9693" position={[0, 0.8, 0]} scale={[0.82, 0.08, 0.82]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#2c3937" position={[0, 0.48, -0.47]} scale={[0.48, 0.15, 0.025]} shadowsEnabled={false} />
          {([-0.16, 0.16] as const).map((x) => <CylinderPart colour="#75817e" key={x} position={[x, 0.3, -0.48]} rotation={[Math.PI / 2, 0, 0]} scale={[0.08, 0.025, 0.08]} shadowsEnabled={false} />)}
        </>
      );
    case 'vacuum_cleaner':
      return (
        <>
          <RoundedPart colour="#273c3a" position={[0, 0.25, -0.1]} scale={[0.8, 0.42, 0.78]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#34564f" position={[0, 0.62, 0.08]} rotation={[-0.12, 0, 0]} scale={[0.42, 0.58, 0.42]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#9b8051" position={[0, 1.08, 0.18]} rotation={[-0.12, 0, 0]} scale={[0.1, 0.72, 0.1]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#1d2725" position={[0, 0.05, -0.2]} scale={[0.92, 0.1, 0.58]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'robot_vacuum':
      return (
        <>
          <CylinderPart colour="#252c2b" position={[0, 0.45, 0]} scale={[1, 0.82, 1]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#3d4846" position={[0, 0.9, 0]} scale={[0.88, 0.08, 0.88]} shadowsEnabled={false} />
          <CylinderPart colour="#8fa7a3" position={[0.24, 0.95, -0.16]} scale={[0.18, 0.08, 0.18]} shadowsEnabled={false} />
          <Part colour="#131918" position={[0, 0.08, -0.18]} scale={[0.7, 0.06, 0.08]} shadowsEnabled={false} />
        </>
      );
    case 'dehumidifier':
      return (
        <>
          <RoundedPart colour="#e0e3df" position={[0, 0.5, 0]} scale={[0.92, 1, 0.9]} shadowsEnabled={shadowsEnabled} />
          {([-0.3, -0.18, -0.06, 0.06, 0.18, 0.3] as const).map((x) => <Part colour="#7f8e8a" key={x} position={[x, 0.72, -0.46]} scale={[0.035, 0.3, 0.025]} shadowsEnabled={false} />)}
          <Part colour="#263331" position={[0, 0.92, -0.47]} scale={[0.4, 0.1, 0.025]} shadowsEnabled={false} />
          <CylinderPart colour="#515e5b" position={[-0.32, 0.08, -0.28]} rotation={[Math.PI / 2, 0, 0]} scale={[0.12, 0.08, 0.12]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#515e5b" position={[0.32, 0.08, -0.28]} rotation={[Math.PI / 2, 0, 0]} scale={[0.12, 0.08, 0.12]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'water_heater':
      return (
        <>
          <CylinderPart colour="#e1e4e0" position={[0, 0.5, 0]} scale={[0.9, 1, 0.9]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#b8c0bd" position={[0, 0.96, 0]} scale={[0.75, 0.05, 0.75]} shadowsEnabled={false} />
          <Part colour="#263432" position={[0, 0.46, -0.47]} scale={[0.42, 0.16, 0.025]} shadowsEnabled={false} />
          <CylinderPart colour="#b99053" position={[-0.18, 0.03, 0]} scale={[0.05, 0.18, 0.05]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#6d8d91" position={[0.18, 0.03, 0]} scale={[0.05, 0.18, 0.05]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'steam_iron':
      return (
        <>
          <RoundedPart colour="#344b4a" position={[0, 0.32, 0]} rotation={[0, 0, -0.12]} scale={[0.92, 0.42, 0.82]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#c1c8c5" position={[0, 0.08, 0]} scale={[1, 0.08, 0.9]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#202a29" position={[0, 0.7, 0.08]} rotation={[0, 0, -0.12]} scale={[0.58, 0.18, 0.22]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#aab7b4" position={[0.24, 0.55, -0.36]} scale={[0.08, 0.12, 0.08]} shadowsEnabled={false} />
        </>
      );
    case 'wine_cooler':
      return (
        <>
          <RoundedPart colour="#252b2a" position={[0, 0.5, 0]} scale={[1, 1, 0.94]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#3c4c4e" position={[0, 0.5, -0.49]} scale={[0.84, 0.82, 0.025]} shadowsEnabled={shadowsEnabled} />
          {([-0.27, -0.09, 0.09, 0.27] as const).map((y) => <Part colour="#aeb6b3" key={y} position={[0, y + 0.5, -0.51]} scale={[0.72, 0.025, 0.02]} shadowsEnabled={false} />)}
          {([-0.26, 0, 0.26] as const).flatMap((x) => ([-0.2, 0.02, 0.24] as const).map((y) => <CylinderPart colour="#6e382f" key={`${x}:${y}`} position={[x, y + 0.5, -0.54]} rotation={[Math.PI / 2, 0, 0]} scale={[0.08, 0.04, 0.08]} shadowsEnabled={false} />))}
          <Part colour="#b9c5c2" position={[0.4, 0.5, -0.53]} scale={[0.025, 0.65, 0.025]} shadowsEnabled={false} />
        </>
      );
    case 'smart_wc':
      return (
        <>
          <RoundedPart colour="#e9e7e0" position={[0, 0.22, -0.08]} scale={[0.72, 0.38, 0.9]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#f5f3ed" position={[0, 0.43, -0.08]} scale={[0.78, 0.16, 0.94]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#dedcd6" position={[0, 0.68, 0.34]} scale={[0.78, 0.58, 0.26]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#2f3a39" position={[0.22, 0.7, 0.19]} scale={[0.16, 0.045, 0.025]} shadowsEnabled={false} />
          <CylinderPart colour="#b99a61" position={[-0.3, 0.45, -0.18]} scale={[0.04, 0.08, 0.04]} shadowsEnabled={false} />
        </>
      );
    case 'wall_hung_wc':
      return (
        <>
          <RoundedPart colour="#eceae4" position={[0, 0.38, -0.08]} scale={[0.78, 0.42, 0.88]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#faf8f2" position={[0, 0.6, -0.1]} scale={[0.82, 0.12, 0.92]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#bbb8b0" position={[0, 0.75, 0.45]} scale={[0.48, 0.16, 0.04]} shadowsEnabled={shadowsEnabled} />
          {([-0.1, 0.1] as const).map((x) => <CylinderPart colour="#7d8683" key={x} position={[x, 0.76, 0.42]} rotation={[Math.PI / 2, 0, 0]} scale={[0.045, 0.03, 0.045]} shadowsEnabled={false} />)}
        </>
      );
    case 'pedestal_basin':
      return (
        <>
          <CylinderPart colour="#dedbd3" position={[0, 0.35, 0.12]} scale={[0.36, 0.7, 0.36]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#f3f0e8" position={[0, 0.72, -0.02]} scale={[0.96, 0.22, 0.78]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#9fa8a5" position={[0, 0.77, -0.08]} scale={[0.62, 0.07, 0.48]} shadowsEnabled={false} />
          <CylinderPart colour="#b79558" position={[0, 0.94, 0.2]} scale={[0.07, 0.26, 0.07]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b79558" position={[0, 0.98, 0.08]} scale={[0.08, 0.06, 0.28]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'vanity_basin':
      return (
        <>
          <RoundedPart colour="#55463b" position={[0, 0.38, 0]} scale={[1, 0.7, 0.92]} shadowsEnabled={shadowsEnabled} />
          {([-0.25, 0.25] as const).map((x) => <RoundedPart colour="#6d5a49" key={x} position={[x, 0.4, -0.48]} scale={[0.46, 0.56, 0.025]} shadowsEnabled={shadowsEnabled} />)}
          <RoundedPart colour="#ddd6ca" position={[0, 0.78, 0]} scale={[1, 0.1, 0.96]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#a6b0ad" position={[0, 0.83, -0.02]} scale={[0.52, 0.06, 0.5]} shadowsEnabled={false} />
          <CylinderPart colour="#b99658" position={[0, 0.96, 0.22]} scale={[0.05, 0.24, 0.05]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b99658" position={[0, 0.98, 0.1]} scale={[0.06, 0.05, 0.25]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'rainfall_shower':
      return (
        <>
          <CylinderPart colour="#b79658" position={[0, 0.5, 0.42]} scale={[0.055, 1, 0.055]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b79658" position={[0, 0.92, 0.18]} scale={[0.06, 0.055, 0.52]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#c7aa70" position={[0, 0.88, -0.12]} scale={[0.5, 0.06, 0.5]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#333b39" position={[0, 0.48, 0.38]} scale={[0.36, 0.18, 0.05]} shadowsEnabled={shadowsEnabled} />
          {([-0.1, 0.1] as const).map((x) => <CylinderPart colour="#c3a368" key={x} position={[x, 0.48, 0.33]} rotation={[Math.PI / 2, 0, 0]} scale={[0.045, 0.03, 0.045]} shadowsEnabled={false} />)}
        </>
      );
    case 'glass_shower_enclosure':
      return (
        <>
          <GlassPart position={[-0.48, 0.5, 0]} scale={[0.025, 1, 1]} shadowsEnabled={shadowsEnabled} />
          <GlassPart position={[0, 0.5, -0.48]} scale={[1, 1, 0.025]} shadowsEnabled={shadowsEnabled} />
          <GlassPart position={[0.48, 0.5, 0]} scale={[0.025, 1, 1]} shadowsEnabled={shadowsEnabled} />
          {([-0.5, 0.5] as const).flatMap((x) => ([-0.48, 0.48] as const).map((z) => <Part colour="#b79355" key={`${x}:${z}`} position={[x, 0.5, z]} scale={[0.025, 1, 0.025]} shadowsEnabled={shadowsEnabled} />))}
          <CylinderPart colour="#c0a064" position={[0.35, 0.5, -0.53]} scale={[0.025, 0.22, 0.025]} shadowsEnabled={false} />
          <RoundedPart colour="#d9d4c9" position={[0, 0.025, 0]} scale={[1, 0.05, 1]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'freestanding_bathtub':
      return (
        <>
          <RoundedPart colour="#e4e0d7" position={[0, 0.42, 0]} scale={[1, 0.74, 0.96]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#8ea3a3" position={[0, 0.65, 0]} scale={[0.78, 0.2, 0.7]} shadowsEnabled={false} />
          <CylinderPart colour="#b9975c" position={[0.43, 0.68, 0.26]} scale={[0.04, 0.55, 0.04]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b9975c" position={[0.32, 0.88, 0.26]} scale={[0.25, 0.04, 0.04]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'bathroom_mirror_cabinet':
      return (
        <>
          <RoundedPart colour="#2c3332" position={[0, 0.5, 0]} scale={[1, 1, 0.42]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#aabfbd" position={[0, 0.52, -0.23]} scale={[0.86, 0.84, 0.025]} shadowsEnabled={false} />
          {([-0.46, 0.46] as const).map((x) => <Part colour="#e8d39a" key={x} position={[x, 0.52, -0.25]} scale={[0.025, 0.88, 0.018]} shadowsEnabled={false} />)}
          {([-0.45, 0.45] as const).map((y) => <Part colour="#e8d39a" key={y} position={[0, y + 0.5, -0.25]} scale={[0.9, 0.025, 0.018]} shadowsEnabled={false} />)}
          <Part colour="#b69255" position={[0, 0.52, -0.28]} scale={[0.02, 0.3, 0.018]} shadowsEnabled={false} />
        </>
      );
    case 'flower_pot':
      return (
        <>
          <Part colour="#a96245" position={[0, 0.28, 0]} scale={[0.7, 0.56, 0.7]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#517d4d" position={[0, 0.68, 0]} scale={[0.55, 0.45, 0.55]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'indoor_plant':
      return (
        <>
          <Part colour="#9d6043" position={[0, 0.17, 0]} scale={[0.55, 0.34, 0.55]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#476b3e" position={[0, 0.54, 0]} scale={[0.18, 0.68, 0.18]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#5b8d52" position={[-0.2, 0.7, 0]} scale={[0.42, 0.22, 0.25]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#4f8249" position={[0.22, 0.84, 0.05]} scale={[0.42, 0.22, 0.25]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'miniature_statue':
      return (
        <>
          <Part colour="#aaa9a3" position={[0, 0.12, 0]} scale={[0.76, 0.24, 0.76]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#d1d0c9" position={[0, 0.48, 0]} scale={[0.35, 0.56, 0.35]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#d1d0c9" position={[0, 0.83, 0]} scale={[0.46, 0.22, 0.46]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'floor_lamp':
      return (
        <>
          <Part colour="#3e4643" position={[0, 0.05, 0]} scale={[0.7, 0.1, 0.7]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#4e5a56" position={[0, 0.5, 0]} scale={[0.08, 0.9, 0.08]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#d8c79b" position={[0, 0.87, 0]} scale={[0.75, 0.26, 0.75]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'rug':
      return <Part colour="#9c715d" position={[0, 0.5, 0]} scale={[1, 1, 1]} shadowsEnabled={shadowsEnabled} />;
    case 'ceramic_vase':
      return (
        <>
          <CylinderPart colour="#b8a184" position={[0, 0.42, 0]} scale={[0.72, 0.68, 0.72]} shadowsEnabled={shadowsEnabled} />
          <SpherePart colour="#c8b69a" position={[0, 0.48, 0]} scale={[0.88, 0.72, 0.88]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#9f896e" position={[0, 0.82, 0]} scale={[0.34, 0.34, 0.34]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#6f5e4a" position={[0, 0.99, 0]} scale={[0.42, 0.035, 0.42]} shadowsEnabled={false} />
        </>
      );
    case 'glass_vase':
      return (
        <>
          <SpherePart colour="#4f696b" position={[0, 0.42, 0]} scale={[0.82, 0.72, 0.82]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#647f81" position={[0, 0.76, 0]} scale={[0.34, 0.45, 0.34]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#31484a" position={[0, 0.98, 0]} scale={[0.4, 0.035, 0.4]} shadowsEnabled={false} />
        </>
      );
    case 'wall_art':
      return (
        <>
          <RoundedPart colour="#2b2420" position={[0, 0.5, 0]} scale={[1, 1, 0.12]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#ddd1bb" position={[0, 0.5, -0.07]} scale={[0.88, 0.84, 0.02]} shadowsEnabled={false} />
          <Part colour="#86634d" position={[-0.18, 0.55, -0.09]} rotation={[0, 0, 0.35]} scale={[0.25, 0.62, 0.015]} shadowsEnabled={false} />
          <SpherePart colour="#425e59" position={[0.18, 0.48, -0.1]} scale={[0.32, 0.42, 0.03]} shadowsEnabled={false} />
        </>
      );
    case 'round_mirror':
      return (
        <>
          <CylinderPart colour="#b79354" position={[0, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.16, 1]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#a9bdba" position={[0, 0.5, -0.09]} rotation={[Math.PI / 2, 0, 0]} scale={[0.84, 0.025, 0.84]} shadowsEnabled={false} />
        </>
      );
    case 'candle_holder':
      return (
        <>
          {([[-0.28, 0.36], [0, 0.58], [0.28, 0.46]] as const).map(([x, height]) => (
            <group key={x}>
              <CylinderPart colour="#b8914f" position={[x, height / 2, 0]} scale={[0.12, height, 0.12]} shadowsEnabled={shadowsEnabled} />
              <CylinderPart colour="#e4d8bd" position={[x, height + 0.1, 0]} scale={[0.14, 0.2, 0.14]} shadowsEnabled={shadowsEnabled} />
              <SpherePart colour="#f3bd52" position={[x, height + 0.23, 0]} scale={[0.07, 0.13, 0.07]} shadowsEnabled={false} />
            </group>
          ))}
        </>
      );
    case 'decorative_bowl':
      return (
        <>
          <SpherePart colour="#b8aa91" position={[0, 0.18, 0]} scale={[1, 0.45, 1]} shadowsEnabled={shadowsEnabled} />
          <SpherePart colour="#61594d" position={[0, 0.29, 0]} scale={[0.72, 0.22, 0.72]} shadowsEnabled={false} />
          {([[-0.2, 0.22], [0.16, 0.26], [0, 0.35]] as const).map(([x, z]) => <SpherePart colour="#8a6347" key={`${x}:${z}`} position={[x, 0.38, z - 0.25]} scale={[0.22, 0.22, 0.22]} shadowsEnabled={shadowsEnabled} />)}
        </>
      );
    case 'bonsai':
      return (
        <>
          <RoundedPart colour="#5f4536" position={[0, 0.14, 0]} scale={[0.72, 0.28, 0.52]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#584234" position={[0, 0.48, 0]} rotation={[0, 0, -0.25]} scale={[0.12, 0.62, 0.12]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#584234" position={[-0.12, 0.68, 0]} rotation={[0, 0, 0.75]} scale={[0.07, 0.4, 0.07]} shadowsEnabled={shadowsEnabled} />
          <SpherePart colour="#31523a" position={[-0.28, 0.8, 0]} scale={[0.5, 0.3, 0.4]} shadowsEnabled={shadowsEnabled} />
          <SpherePart colour="#3e6647" position={[0.16, 0.82, 0.02]} scale={[0.58, 0.34, 0.44]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'table_lamp':
      return (
        <>
          <CylinderPart colour="#b08c54" position={[0, 0.08, 0]} scale={[0.62, 0.16, 0.62]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#b08c54" position={[0, 0.42, 0]} scale={[0.08, 0.62, 0.08]} shadowsEnabled={shadowsEnabled} />
          <CylinderPart colour="#e1d1b3" position={[0, 0.75, 0]} scale={[0.72, 0.45, 0.72]} shadowsEnabled={shadowsEnabled} />
          <SpherePart colour="#f1c875" position={[0, 0.67, 0]} scale={[0.12, 0.12, 0.12]} shadowsEnabled={false} />
        </>
      );
    case 'floor_sculpture':
      return (
        <>
          <CylinderPart colour="#3d403e" position={[0, 0.08, 0]} scale={[0.72, 0.16, 0.72]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#a89473" position={[-0.14, 0.45, 0]} rotation={[0.2, 0, -0.35]} scale={[0.24, 0.72, 0.26]} shadowsEnabled={shadowsEnabled} />
          <RoundedPart colour="#796b58" position={[0.16, 0.68, 0]} rotation={[-0.25, 0, 0.42]} scale={[0.22, 0.82, 0.24]} shadowsEnabled={shadowsEnabled} />
          <SpherePart colour="#b9a786" position={[0.04, 0.98, 0]} scale={[0.38, 0.34, 0.38]} shadowsEnabled={shadowsEnabled} />
        </>
      );
  }
  })();
  return <group ref={group}>{shape}</group>;
}

function FurnitureModel({ item, selected, shadowsEnabled }: { readonly item: FurnitureItem; readonly selected: boolean; readonly shadowsEnabled: boolean }) {
  const width = mmToWorld(item.bounds.width);
  const depth = mmToWorld(item.bounds.depth);
  const height = mmToWorld(item.bounds.height);
  return (
    <group scale={[width, height, depth]}>
      <FurnitureShape designId={item.designId} kind={item.kind} shadowsEnabled={shadowsEnabled} />
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial depthWrite={false} opacity={0} transparent />
      </mesh>
      {selected && (
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[1.05, 1.05, 1.05]} />
          <meshBasicMaterial depthWrite={false} opacity={0} transparent />
          <Edges color="#83efbd" lineWidth={2} />
        </mesh>
      )}
    </group>
  );
}

export function FurnitureLayer({
  editable,
  focusedRoom,
  items,
  onAdd,
  onDragEnd,
  onDragStart,
  onMove,
  onSelect,
  pendingKind,
  pendingDesignId,
  planBounds,
  selectedId,
  shadowsEnabled,
}: FurnitureLayerProps) {
  const root = useRef<Group>(null);
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const raycaster = useThree((state) => state.raycaster);
  const dragPlane = useMemo(() => new Plane(new Vector3(0, 1, 0), -0.02), []);
  const intersection = useMemo(() => new Vector3(), []);
  const dragPointer = useMemo(() => new Vector2(), []);
  const activeDrag = useRef<{ readonly id: string; readonly pointerId: number } | null>(null);
  const onDragEndRef = useRef(onDragEnd);
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onDragEndRef.current = onDragEnd;
    onMoveRef.current = onMove;
  }, [onDragEnd, onMove]);
  useEffect(() => {
    const moveDraggedFurniture = (event: PointerEvent) => {
      const active = activeDrag.current;
      if (!active || active.pointerId !== event.pointerId) return;
      const bounds = gl.domElement.getBoundingClientRect();
      dragPointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      );
      raycaster.setFromCamera(dragPointer, camera);
      if (raycaster.ray.intersectPlane(dragPlane, intersection)) {
        root.current?.worldToLocal(intersection);
        const nextPosition = [
          worldToMm(intersection.x),
          worldToMm(intersection.z),
        ] as const;
        if (isRoomFocusedPlacementAllowed(nextPosition, focusedRoom)) {
          onMoveRef.current(active.id, nextPosition);
        }
      }
    };
    const cancelFurnitureDrag = () => {
      const active = activeDrag.current;
      if (!active) return;
      activeDrag.current = null;
      if (gl.domElement.hasPointerCapture(active.pointerId)) {
        gl.domElement.releasePointerCapture(active.pointerId);
      }
      onDragEndRef.current();
    };
    const endFurnitureDrag = (event: PointerEvent) => {
      if (activeDrag.current?.pointerId === event.pointerId) cancelFurnitureDrag();
    };
    window.addEventListener('pointermove', moveDraggedFurniture, true);
    window.addEventListener('pointerup', endFurnitureDrag, true);
    window.addEventListener('pointercancel', endFurnitureDrag, true);
    window.addEventListener('blur', cancelFurnitureDrag);
    gl.domElement.addEventListener('lostpointercapture', endFurnitureDrag);
    return () => {
      window.removeEventListener('pointermove', moveDraggedFurniture, true);
      window.removeEventListener('pointerup', endFurnitureDrag, true);
      window.removeEventListener('pointercancel', endFurnitureDrag, true);
      window.removeEventListener('blur', cancelFurnitureDrag);
      gl.domElement.removeEventListener('lostpointercapture', endFurnitureDrag);
      cancelFurnitureDrag();
    };
  }, [camera, dragPlane, dragPointer, focusedRoom, gl, intersection, raycaster]);
  useEffect(() => {
    const active = activeDrag.current;
    if (!active || (editable && items.some(item => item.id === active.id))) return;
    if (gl.domElement.hasPointerCapture(active.pointerId)) gl.domElement.releasePointerCapture(active.pointerId);
    activeDrag.current = null; onDragEndRef.current();
  }, [editable, gl, items]);
  const centreX = mmToWorld((planBounds.minX + planBounds.maxX) / 2);
  const centreZ = mmToWorld((planBounds.minY + planBounds.maxY) / 2);
  const planeWidth = Math.max(mmToWorld(planBounds.width), 1);
  const planeDepth = Math.max(mmToWorld(planBounds.depth), 1);
  const focusedRoomShape = useMemo(
    () => focusedRoom ? createRoomShape(focusedRoom, 'floor') : null,
    [focusedRoom],
  );

  return (
    <group ref={root}>
      {items.map((item) => (
        <group
          key={item.id}
          onPointerDown={(event) => {
            if (!editable || event.button !== 0 || !isRoomFocusedPlacementAllowed(item.position, focusedRoom)) return;
            stopFurnitureInteraction(event);
            dragPlane.constant = -(root.current?.localToWorld(new Vector3(0, 0.025 + mmToWorld(item.elevation), 0)).y ?? 0.025 + mmToWorld(item.elevation));
            gl.domElement.setPointerCapture(event.pointerId);
            activeDrag.current = { id: item.id, pointerId: event.pointerId };
            onSelect(item.id);
            onDragStart(item.id);
          }}
          position={[mmToWorld(item.position[0]), 0.025 + mmToWorld(item.elevation), mmToWorld(item.position[1])]}
          rotation={[0, -item.rotationDegrees * Math.PI / 180, 0]}
        >
          <FurnitureModel
            item={item}
            selected={selectedId === item.id}
            shadowsEnabled={shadowsEnabled}
          />
        </group>
      ))}
      {editable && pendingKind && pendingDesignId && focusedRoomShape && (
        <mesh
          onPointerDown={(event) => {
            event.stopPropagation();
            const local = root.current?.worldToLocal(event.point.clone()) ?? event.point;
            const point = [worldToMm(local.x), worldToMm(local.z)] as const;
            if (isRoomFocusedPlacementAllowed(point, focusedRoom)) {
              onAdd(pendingKind, pendingDesignId, point);
            }
          }}
          position={[0, mmToWorld(focusedRoom?.floorElevation ?? 0) + 0.02, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <shapeGeometry args={[focusedRoomShape]} />
          <meshBasicMaterial depthWrite={false} opacity={0.002} transparent />
        </mesh>
      )}
      {editable && pendingKind && pendingDesignId && !focusedRoomShape && (
        <mesh
          onPointerDown={(event) => {
            event.stopPropagation();
            const local = root.current?.worldToLocal(event.point.clone()) ?? event.point;
            onAdd(pendingKind, pendingDesignId, [worldToMm(local.x), worldToMm(local.z)]);
          }}
          position={[centreX, 0.02, centreZ]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[planeWidth, planeDepth]} />
          <meshBasicMaterial depthWrite={false} opacity={0.002} transparent />
        </mesh>
      )}
    </group>
  );
}
