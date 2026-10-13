import { Html } from '@react-three/drei';

import type { Room } from '../domain/floorPlan';
import { getRoomBounds } from '../geometry/planBounds';
import { mmToWorld } from '../geometry/scale';
import { isRectangularRoom, roomInteriorPoint } from '../geometry/roomInteriorPoint';

interface RoomLabelsProps {
  readonly rooms: readonly Room[];
}

export function RoomLabels({ rooms }: RoomLabelsProps) {
  return (
    <group name="room-labels">
      {rooms.map((room) => {
        const bounds = getRoomBounds(room);
        const point = roomInteriorPoint(room);
        const position: [number, number, number] = [
          mmToWorld(point[0]),
          mmToWorld(room.floorElevation) + 0.06,
          mmToWorld(point[1]),
        ];

        return (
          <Html center key={room.id} position={position} zIndexRange={[2, 1]} style={{pointerEvents:'none'}}>
            <span className="room-label">
              <strong>{room.name}</strong>
              <small>
                {isRectangularRoom(room) ? '' : 'Bounds: '}{Math.round(bounds.width * 10) / 10} × {Math.round(bounds.depth * 10) / 10} mm
              </small>
            </span>
          </Html>
        );
      })}
    </group>
  );
}
