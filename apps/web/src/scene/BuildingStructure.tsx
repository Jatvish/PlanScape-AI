import type { FloorPlan } from '../domain/floorPlan';
import { useMemo } from 'react';
import type { DoorThresholdTransform } from '../geometry/physicsGeometry';
import type { WallSolid } from '../geometry/wallSegmentation';
import type { TraversalSupportSurface } from '../geometry/traversalSupport';
import { DoorThresholdMesh } from './DoorThresholdMesh';
import { RoomSurfaceMesh } from './RoomSurfaceMesh';
import { WallMesh } from './WallMesh';
import { TraversalSupportMesh } from './TraversalSupportMesh';
import type { ArchitecturalAssemblyBox } from '../geometry/architecturalAssemblies';
import type { SafetyVisualBox } from '../geometry/exteriorSafety';
import { ArchitecturalAssemblies } from './ArchitecturalAssemblies';
import { FloorFinishLayer } from '../interiors/FloorFinishLayer';
import type { FloorFinishState } from '../interiors/floorFinishTypes';
import { CeilingLayer, type CeilingInteraction } from '../interiors/CeilingLayer';
import type { CeilingState } from '../interiors/ceilingTypes';
import { fitRoomCeilingToWalls } from '../geometry/surfaceSeams';
import type { DoorDesignId } from '../interiors/doorDesignTypes';

interface BuildingStructureProps {
  readonly assemblyBoxes: readonly ArchitecturalAssemblyBox[];
  readonly ceilingState: CeilingState;
  readonly ceilingInteraction?: CeilingInteraction;
  readonly doorDesigns: ReadonlyMap<string, DoorDesignId>;
  readonly floorPlan: FloorPlan;
  readonly floorFinishState: FloorFinishState;
  readonly focusedRoomId: string | null;
  readonly onRoomFocusPick: ((roomId: string) => void) | null;
  readonly shadowsEnabled: boolean;
  readonly safetyBoxes: readonly SafetyVisualBox[];
  readonly showAssemblies: boolean;
  readonly showCeilings: boolean;
  readonly thresholds: readonly DoorThresholdTransform[];
  readonly traversalSupports: readonly TraversalSupportSurface[];
  readonly wallSolids: readonly WallSolid[];
}

export function BuildingStructure({
  assemblyBoxes,
  ceilingState,
  ceilingInteraction,
  doorDesigns,
  floorPlan,
  floorFinishState,
  focusedRoomId,
  onRoomFocusPick,
  shadowsEnabled,
  safetyBoxes,
  showAssemblies,
  showCeilings,
  thresholds,
  traversalSupports,
  wallSolids,
}: BuildingStructureProps) {
  const ceilingRooms = useMemo(() => floorPlan.rooms.map(room =>
    fitRoomCeilingToWalls(room, floorPlan.walls, floorPlan.building.defaultCeilingHeight)), [floorPlan]);
  return (
    <group name="building-structure">
      {floorPlan.rooms.map((room) => (
        <RoomSurfaceMesh
          defaultCeilingHeight={floorPlan.building.defaultCeilingHeight}
          focused={room.id === focusedRoomId}
          key={`${room.id}_floor`}
          onSelect={onRoomFocusPick ?? undefined}
          room={room}
          shadowsEnabled={shadowsEnabled}
          surface="floor"
        />
      ))}
      <FloorFinishLayer floorPlan={floorPlan} state={floorFinishState} />
      <CeilingLayer floorPlan={floorPlan} state={ceilingState} interaction={ceilingInteraction} />

      {traversalSupports.map((support) => (
        <TraversalSupportMesh
          key={support.id}
          shadowsEnabled={shadowsEnabled}
          support={support}
        />
      ))}

      {showCeilings &&
        ceilingRooms.map((room) => (
          <RoomSurfaceMesh
            defaultCeilingHeight={floorPlan.building.defaultCeilingHeight}
            key={`${room.id}_ceiling`}
            room={room}
            shadowsEnabled={shadowsEnabled}
            surface="ceiling"
          />
        ))}

      {thresholds.map((threshold) => (
        <DoorThresholdMesh
          key={threshold.id}
          shadowsEnabled={shadowsEnabled}
          threshold={threshold}
        />
      ))}

      {wallSolids.map((solid) => (
        <WallMesh key={solid.id} shadowsEnabled={shadowsEnabled} solid={solid} />
      ))}

      {showAssemblies && (
        <ArchitecturalAssemblies
          doorDesigns={doorDesigns}
          openingBoxes={assemblyBoxes}
          safetyBoxes={safetyBoxes}
          shadowsEnabled={shadowsEnabled}
        />
      )}
    </group>
  );
}
