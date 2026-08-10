import { Edges } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { Plane, Vector3 } from 'three';

import type { PlanBounds } from '../geometry/planBounds';
import { mmToWorld, worldToMm } from '../geometry/scale';
import type { FurnitureItem, FurnitureKind } from './interiorTypes';

interface FurnitureLayerProps {
  readonly editable: boolean;
  readonly items: readonly FurnitureItem[];
  readonly onAdd: (kind: FurnitureKind, position: readonly [number, number]) => void;
  readonly onDragEnd: () => void;
  readonly onDragStart: (id: string) => void;
  readonly onMove: (id: string, position: readonly [number, number]) => void;
  readonly onSelect: (id: string) => void;
  readonly pendingKind: FurnitureKind | null;
  readonly planBounds: PlanBounds;
  readonly selectedId: string | null;
  readonly shadowsEnabled: boolean;
  readonly draggingId: string | null;
}

interface PartProps {
  readonly colour: string;
  readonly position: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  readonly shadowsEnabled: boolean;
}

function Part({ colour, position, scale, shadowsEnabled }: PartProps) {
  return (
    <mesh
      castShadow={shadowsEnabled}
      position={position}
      receiveShadow={shadowsEnabled}
      scale={scale}
    >
      <boxGeometry />
      <meshStandardMaterial color={colour} roughness={0.72} />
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
      <Part colour="#edf1ea" position={double ? [-0.24, 0.66, 0.29] : [0, 0.66, 0.29]} scale={[double ? 0.38 : 0.62, 0.12, 0.22]} shadowsEnabled={shadowsEnabled} />
      {double && <Part colour="#edf1ea" position={[0.24, 0.66, 0.29]} scale={[0.38, 0.12, 0.22]} shadowsEnabled={shadowsEnabled} />}
    </>
  );
}

function FurnitureShape({ kind, shadowsEnabled }: { readonly kind: FurnitureKind; readonly shadowsEnabled: boolean }) {
  switch (kind) {
    case 'single_bed':
      return <Bed double={false} shadowsEnabled={shadowsEnabled} />;
    case 'double_bed':
      return <Bed double shadowsEnabled={shadowsEnabled} />;
    case 'sofa':
      return (
        <>
          <Part colour="#4f7f72" position={[0, 0.28, 0.04]} scale={[0.94, 0.34, 0.72]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#3f6b60" position={[0, 0.68, 0.38]} scale={[0.94, 0.55, 0.18]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#365f55" position={[-0.47, 0.49, 0.03]} scale={[0.1, 0.45, 0.78]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#365f55" position={[0.47, 0.49, 0.03]} scale={[0.1, 0.45, 0.78]} shadowsEnabled={shadowsEnabled} />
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
    case 'table':
      return (
        <>
          <FourLegs colour="#76513a" shadowsEnabled={shadowsEnabled} />
          <Part colour="#a77a55" position={[0, 0.78, 0]} scale={[1, 0.16, 1]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'wardrobe':
      return (
        <>
          <Part colour="#8b684a" position={[0, 0.5, 0]} scale={[1, 1, 1]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#a47b56" position={[-0.25, 0.51, -0.505]} scale={[0.48, 0.96, 0.025]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#a47b56" position={[0.25, 0.51, -0.505]} scale={[0.48, 0.96, 0.025]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#d9c58e" position={[-0.04, 0.52, -0.53]} scale={[0.025, 0.08, 0.025]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#d9c58e" position={[0.04, 0.52, -0.53]} scale={[0.025, 0.08, 0.025]} shadowsEnabled={shadowsEnabled} />
        </>
      );
    case 'cabinet':
      return (
        <>
          <Part colour="#6c7b70" position={[0, 0.46, 0]} scale={[1, 0.88, 1]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#84978a" position={[-0.25, 0.47, -0.505]} scale={[0.48, 0.78, 0.025]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#84978a" position={[0.25, 0.47, -0.505]} scale={[0.48, 0.78, 0.025]} shadowsEnabled={shadowsEnabled} />
          <Part colour="#b49c67" position={[0, 0.95, 0]} scale={[1.04, 0.1, 1.04]} shadowsEnabled={shadowsEnabled} />
        </>
      );
  }
}

function FurnitureModel({ item, selected, shadowsEnabled }: { readonly item: FurnitureItem; readonly selected: boolean; readonly shadowsEnabled: boolean }) {
  const width = mmToWorld(item.bounds.width);
  const depth = mmToWorld(item.bounds.depth);
  const height = mmToWorld(item.bounds.height);
  return (
    <group scale={[width, height, depth]}>
      <FurnitureShape kind={item.kind} shadowsEnabled={shadowsEnabled} />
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
  items,
  onAdd,
  onDragEnd,
  onDragStart,
  onMove,
  onSelect,
  pendingKind,
  planBounds,
  selectedId,
  shadowsEnabled,
  draggingId,
}: FurnitureLayerProps) {
  const dragPlane = useMemo(() => new Plane(new Vector3(0, 1, 0), -0.02), []);
  const intersection = useMemo(() => new Vector3(), []);
  const moveFromRay = (event: ThreeEvent<PointerEvent>, id: string) => {
    if (event.ray.intersectPlane(dragPlane, intersection)) {
      onMove(id, [worldToMm(intersection.x), worldToMm(intersection.z)]);
    }
  };
  const centreX = mmToWorld((planBounds.minX + planBounds.maxX) / 2);
  const centreZ = mmToWorld((planBounds.minY + planBounds.maxY) / 2);
  const planeWidth = Math.max(mmToWorld(planBounds.width), 1);
  const planeDepth = Math.max(mmToWorld(planBounds.depth), 1);

  return (
    <group>
      {items.map((item) => (
        <group
          key={item.id}
          onPointerDown={(event) => {
            if (!editable) return;
            event.stopPropagation();
            (event.target as HTMLElement | null)?.setPointerCapture(event.pointerId);
            onSelect(item.id);
            onDragStart(item.id);
          }}
          onPointerMove={(event) => {
            if (!editable || draggingId !== item.id) return;
            event.stopPropagation();
            moveFromRay(event, item.id);
          }}
          onPointerUp={(event) => {
            if (!editable || draggingId !== item.id) return;
            event.stopPropagation();
            (event.target as HTMLElement | null)?.releasePointerCapture(event.pointerId);
            onDragEnd();
          }}
          position={[mmToWorld(item.position[0]), 0.025, mmToWorld(item.position[1])]}
          rotation={[0, -item.rotationDegrees * Math.PI / 180, 0]}
        >
          <FurnitureModel
            item={item}
            selected={selectedId === item.id}
            shadowsEnabled={shadowsEnabled}
          />
        </group>
      ))}
      {editable && pendingKind && (
        <mesh
          onPointerDown={(event) => {
            event.stopPropagation();
            onAdd(pendingKind, [worldToMm(event.point.x), worldToMm(event.point.z)]);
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
