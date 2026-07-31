import type { FloorPlan } from '../domain/floorPlan';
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

interface BuildingStructureProps {
  readonly assemblyBoxes: readonly ArchitecturalAssemblyBox[];
  readonly floorPlan: FloorPlan;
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
  floorPlan,
  shadowsEnabled,
  safetyBoxes,
  showAssemblies,
  showCeilings,
  thresholds,
  traversalSupports,
  wallSolids,
}: BuildingStructureProps) {
  return (
    <group name="building-structure">
      {floorPlan.rooms.map((room) => (
        <RoomSurfaceMesh
          defaultCeilingHeight={floorPlan.building.defaultCeilingHeight}
          key={`${room.id}_floor`}
          room={room}
          shadowsEnabled={shadowsEnabled}
          surface="floor"
        />
      ))}

      {traversalSupports.map((support) => (
        <TraversalSupportMesh
          key={support.id}
          shadowsEnabled={shadowsEnabled}
          support={support}
        />
      ))}

      {showCeilings &&
        floorPlan.rooms.map((room) => (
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
          openingBoxes={assemblyBoxes}
          safetyBoxes={safetyBoxes}
          shadowsEnabled={shadowsEnabled}
        />
      )}
    </group>
  );
}
