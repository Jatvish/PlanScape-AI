import type { ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import { DoubleSide } from 'three';

import type { Room } from '../domain/floorPlan';
import {
  createRoomShape,
  getRoomSurfacePositionY,
  getRoomSurfaceRotationX,
  type RoomSurface,
} from '../geometry/roomGeometry';

interface RoomSurfaceMeshProps {
  readonly defaultCeilingHeight: number;
  readonly focused?: boolean;
  readonly onSelect?: (roomId: string) => void;
  readonly room: Room;
  readonly shadowsEnabled: boolean;
  readonly surface: RoomSurface;
}

export function RoomSurfaceMesh({
  defaultCeilingHeight,
  focused = false,
  onSelect,
  room,
  shadowsEnabled,
  surface,
}: RoomSurfaceMeshProps) {
  const shape = useMemo(() => createRoomShape(room, surface), [room, surface]);
  const isFloor = surface === 'floor';

  return (
    <mesh
      name={`${room.id}_${surface}`}
      onPointerDown={onSelect && isFloor ? (event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation();
        onSelect(room.id);
      } : undefined}
      position={[0, getRoomSurfacePositionY(room, defaultCeilingHeight, surface), 0]}
      receiveShadow={shadowsEnabled}
      castShadow={!isFloor && shadowsEnabled}
      rotation={[getRoomSurfaceRotationX(surface), 0, 0]}
    >
      <shapeGeometry args={[shape]} />
      <meshStandardMaterial
        color={isFloor ? (focused ? '#dfc878' : '#c8b79c') : '#f0eee8'}
        emissive={isFloor && focused ? '#473b18' : '#000000'}
        emissiveIntensity={isFloor && focused ? 0.25 : 0}
        roughness={isFloor ? 0.9 : 1}
        side={DoubleSide}
      />
    </mesh>
  );
}
