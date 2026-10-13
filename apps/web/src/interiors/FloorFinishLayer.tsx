import { useMemo } from "react";
import { DoubleSide } from "three";

import type { FloorPlan, Point2D } from "../domain/floorPlan";
import {
  finishedFloorShape,
  getRoomSurfacePositionY,
  getRoomSurfaceRotationX,
} from "../geometry/roomGeometry";
import {
  defaultFlooringConfig,
  getFloorFinishDesign,
  LEGACY_FLOOR_DESIGNS,
  type FloorFinishAssignment,
  type FloorFinishState,
} from "./floorFinishTypes";
import { FlooringMaterial } from "./FlooringMaterial";

export function FloorFinishLayer({
  floorPlan,
  state,
  holesByRoom,
}: {
  readonly floorPlan: FloorPlan;
  readonly state: FloorFinishState;
  readonly holesByRoom?: ReadonlyMap<string, readonly (readonly Point2D[])[]>;
}) {
  const assignments = useMemo(
    () => new Map(state.assignments.map((entry) => [entry.roomId, entry])),
    [state.assignments],
  );
  return (
    <group name="floor-finish-layer">
      {floorPlan.rooms.map((room) => {
        const assignment = assignments.get(room.id);
        if (!assignment || assignment.finishId === "default") return null;
        return (
          <FinishedRoomFloor
            holes={holesByRoom?.get(room.id)}
            assignment={assignment}
            floorPlan={floorPlan}
            key={room.id}
            room={room}
          />
        );
      })}
    </group>
  );
}

function FinishedRoomFloor({
  holes,
  assignment,
  floorPlan,
  room,
}: {
  readonly holes?: readonly (readonly Point2D[])[];
  readonly assignment: FloorFinishAssignment;
  readonly floorPlan: FloorPlan;
  readonly room: FloorPlan["rooms"][number];
}) {
  const { finishId } = assignment;
  const shape = useMemo(() => finishedFloorShape(room, holes), [room, holes]);
  const origin = useMemo(
    () =>
      [
        Math.min(...room.polygon.map((p) => p[0])),
        Math.min(...room.polygon.map((p) => p[1])),
      ] as const,
    [room],
  );
  const config = useMemo(
    () => assignment.config ?? defaultFlooringConfig(finishId),
    [assignment.config, finishId],
  );
  const finish = getFloorFinishDesign(finishId);
  const legacy = LEGACY_FLOOR_DESIGNS.some((d) => d.id === finishId);
  return (
    <mesh
      name={`${room.id}_finished_floor`}
      receiveShadow
      position={[
        0,
        getRoomSurfacePositionY(
          room,
          floorPlan.building.defaultCeilingHeight,
          "floor",
        ) + 0.003,
        0,
      ]}
      rotation={[getRoomSurfaceRotationX("floor"), 0, 0]}
    >
      <shapeGeometry args={[shape]} />
      {legacy ? (
        <meshStandardMaterial
          color={finish.color}
          roughness={finish.roughness}
          side={DoubleSide}
        />
      ) : (
        <FlooringMaterial finishId={finishId} config={config} origin={origin} />
      )}
    </mesh>
  );
}
