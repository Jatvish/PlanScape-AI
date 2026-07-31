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
  readonly room: Room;
  readonly shadowsEnabled: boolean;
  readonly surface: RoomSurface;
}

export function RoomSurfaceMesh({
  defaultCeilingHeight,
  room,
  shadowsEnabled,
  surface,
}: RoomSurfaceMeshProps) {
  const shape = useMemo(() => createRoomShape(room, surface), [room, surface]);
  const isFloor = surface === 'floor';

  return (
    <mesh
      name={`${room.id}_${surface}`}
      position={[0, getRoomSurfacePositionY(room, defaultCeilingHeight, surface), 0]}
      receiveShadow={isFloor && shadowsEnabled}
      rotation={[getRoomSurfaceRotationX(surface), 0, 0]}
    >
      <shapeGeometry args={[shape]} />
      <meshStandardMaterial
        color={isFloor ? '#c8b79c' : '#f0eee8'}
        roughness={isFloor ? 0.9 : 1}
        side={DoubleSide}
      />
    </mesh>
  );
}
