import { useMemo } from 'react';
import { DoubleSide } from 'three';

import type { FloorPlan } from '../domain/floorPlan';
import { createRoomShape, getRoomSurfacePositionY, getRoomSurfaceRotationX } from '../geometry/roomGeometry';
import { getFloorFinishDesign, type FloorFinishState } from './floorFinishTypes';

export function FloorFinishLayer({ floorPlan, state }: { readonly floorPlan: FloorPlan; readonly state: FloorFinishState }) {
  const assignments = useMemo(() => new Map(state.assignments.map((entry) => [entry.roomId, entry.finishId])), [state.assignments]);
  return (
    <group name="floor-finish-layer">
      {floorPlan.rooms.map((room) => {
        const finishId = assignments.get(room.id);
        if (!finishId) return null;
        return <FinishedRoomFloor finishId={finishId} floorPlan={floorPlan} key={room.id} room={room} />;
      })}
    </group>
  );
}

function FinishedRoomFloor({ finishId, floorPlan, room }: { readonly finishId: Parameters<typeof getFloorFinishDesign>[0]; readonly floorPlan: FloorPlan; readonly room: FloorPlan['rooms'][number] }) {
  const shape = useMemo(() => createRoomShape(room, 'floor'), [room]);
  const finish = getFloorFinishDesign(finishId);
  return <mesh position={[0, getRoomSurfacePositionY(room, floorPlan.building.defaultCeilingHeight, 'floor') + 0.003, 0]} rotation={[getRoomSurfaceRotationX('floor'), 0, 0]}>
    <shapeGeometry args={[shape]} />
    <meshStandardMaterial color={finish.color} roughness={finish.roughness} side={DoubleSide} />
  </mesh>;
}
