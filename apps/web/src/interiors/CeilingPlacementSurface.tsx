import { useMemo, useState } from 'react';
import { DoubleSide } from 'three';
import type { FloorPlan, Point2D, Room } from '../domain/floorPlan';
import { createRoomShape, getRoomSurfacePositionY, getRoomSurfaceRotationX, type RoomSurface } from '../geometry/roomGeometry';
import { mmToWorld, worldToMm } from '../geometry/scale';
import { isCeilingMountInsideRoom } from './ceilingFootprint';

function RoomPlacementSurface({ room, height, surface, onPlace, onHover }: {
  readonly room: Room; readonly height: number; readonly surface: RoomSurface;
  readonly onPlace: (point: Point2D) => void;
  readonly onHover: (point: [number, number, number] | null) => void;
}) {
  const shape = useMemo(() => createRoomShape(room, surface), [room, surface]);
  const y = getRoomSurfacePositionY(room, height, surface) + (surface === 'floor' ? 0.03 : -0.03);
  return <mesh name={`ceiling-placement:${room.id}`} position={[0, y, 0]} rotation={[getRoomSurfaceRotationX(surface), 0, 0]}
    onClick={event => {
      if (event.button !== 0 || event.delta > 4) return; // Orbiting must never place a fixture.
      event.stopPropagation(); onPlace([Math.round(worldToMm(event.point.x)), Math.round(worldToMm(event.point.z))]);
    }}
    onPointerMove={event => {
      event.stopPropagation();
      const point: Point2D = [worldToMm(event.point.x), worldToMm(event.point.z)];
      onHover(isCeilingMountInsideRoom(point, room) ? [mmToWorld(point[0]), y, mmToWorld(point[1])] : null);
    }} onPointerOut={() => onHover(null)}>
    <shapeGeometry args={[shape]} />
    <meshBasicMaterial transparent opacity={0} depthWrite={false} side={DoubleSide} />
  </mesh>;
}

/** Pick the floor footprint in overview, and the actual ceiling in a released-cursor walkthrough. */
export function CeilingPlacementSurface({ plan, surface, onPlace }: {
  readonly plan: FloorPlan; readonly surface: RoomSurface; readonly onPlace: (point: Point2D) => void;
}) {
  const [hover, setHover] = useState<[number, number, number] | null>(null);
  return <group name="ceiling-fixture-placement-targets">
    {plan.rooms.map(room => <RoomPlacementSurface key={room.id} room={room} height={plan.building.defaultCeilingHeight}
      surface={surface} onPlace={onPlace} onHover={setHover} />)}
    {hover && <mesh position={hover} rotation={[-Math.PI / 2, 0, 0]} raycast={() => undefined}>
      <ringGeometry args={[0.16, 0.2, 40]} /><meshBasicMaterial color="#f0c768" side={DoubleSide} depthTest={false} depthWrite={false} />
    </mesh>}
  </group>;
}
