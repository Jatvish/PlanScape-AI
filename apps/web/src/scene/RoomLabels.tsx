import { Html } from '@react-three/drei';

import type { Room } from '../domain/floorPlan';
import { getRoomBounds } from '../geometry/planBounds';
import { mmToWorld } from '../geometry/scale';

interface RoomLabelsProps {
  readonly rooms: readonly Room[];
}

export function RoomLabels({ rooms }: RoomLabelsProps) {
  return (
    <group name="room-labels">
      {rooms.map((room) => {
        const bounds = getRoomBounds(room);
        const position: [number, number, number] = [
          mmToWorld((bounds.minX + bounds.maxX) / 2),
          mmToWorld(room.floorElevation) + 0.06,
          mmToWorld((bounds.minY + bounds.maxY) / 2),
        ];

        return (
          <Html center key={room.id} position={position} zIndexRange={[2, 1]} style={{pointerEvents:'none'}}>
            <span className="room-label">
              <strong>{room.name}</strong>
              <small>
                {bounds.width} × {bounds.depth} mm
              </small>
            </span>
          </Html>
        );
      })}
    </group>
  );
}
