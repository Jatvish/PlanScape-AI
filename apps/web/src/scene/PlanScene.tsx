import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { useEffect, useMemo } from 'react';

import { FirstPersonPlayer } from '../controls/FirstPersonPlayer';
import {
  PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
  type PlayerWorldPosition,
} from '../controls/playerConstants';
import type { FloorPlan } from '../domain/floorPlan';
import {
  createDoorThresholdTransforms,
  createRoomFloorColliderMesh,
} from '../geometry/physicsGeometry';
import {
  type PlayerSpawn,
} from '../geometry/playerSpawn';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { BuildingColliders } from '../physics/BuildingColliders';
import { BuildingStructure } from './BuildingStructure';
import { RoomLabels } from './RoomLabels';
import { getShadowConfiguration } from './shadowSettings';
import { getFloorPlanBounds } from '../geometry/planBounds';
import { mmToWorld } from '../geometry/scale';
import type { Point2D } from '../domain/floorPlan';
import {
  removeReplacedDoorThresholds,
  type TraversalSupportSurface,
} from '../geometry/traversalSupport';
import { SpatialSpawnMarker } from './SpatialSpawnMarker';
import { validatePlayerSpawnAgainstSceneGeometry } from '../geometry/playerSpawnCatalog';
import { worldClickToPlanPoint } from '../geometry/spatialSpawn';
import {
  createEnvironmentGroundTransform,
  type EnvironmentGroundDescriptor,
} from '../geometry/environmentGround';
import { EnvironmentGroundMesh } from './EnvironmentGroundMesh';
import { OpeningLabels } from './OpeningLabels';
import type { GoldenExteriorEdgeEntry } from '../fixtures/goldenExteriorEdges';
import { createArchitecturalAssemblyLayout } from '../geometry/architecturalAssemblies';
import { createExteriorSafetyDescriptors } from '../geometry/exteriorSafety';
import { FurnitureLayer } from '../interiors/FurnitureLayer';
import type {
  FurnitureItem,
  FurnitureKind,
} from '../interiors/interiorTypes';

export type ViewerMode = 'overview' | 'firstPerson';

interface PlanSceneProps {
  readonly environmentGround: EnvironmentGroundDescriptor | null;
  readonly floorPlan: FloorPlan;
  readonly exteriorEdges: readonly GoldenExteriorEdgeEntry[];
  readonly furnitureDraggingId: string | null;
  readonly furnitureEditable: boolean;
  readonly furnitureItems: readonly FurnitureItem[];
  readonly furniturePendingKind: FurnitureKind | null;
  readonly furnitureSelectedId: string | null;
  readonly isPointerLocked: boolean;
  readonly mode: ViewerMode;
  readonly onFurnitureAdd: (
    kind: FurnitureKind,
    position: readonly [number, number],
  ) => void;
  readonly onFurnitureDragEnd: () => void;
  readonly onFurnitureDragStart: (id: string) => void;
  readonly onFurnitureMove: (
    id: string,
    position: readonly [number, number],
  ) => void;
  readonly onFurnitureSelect: (id: string) => void;
  readonly onPlayerPositionChange: (position: PlayerWorldPosition) => void;
  readonly onPointerLockChange: (locked: boolean) => void;
  readonly onSpatialSpawnPick: (point: Point2D) => void;
  readonly playerSpawn: PlayerSpawn | null;
  readonly selectedSpatialSpawn: PlayerSpawn | null;
  readonly showAxes: boolean;
  readonly showAssemblies: boolean;
  readonly showCeilings: boolean;
  readonly showGrid: boolean;
  readonly showOpenings: boolean;
  readonly showRoomLabels: boolean;
  readonly shadowsEnabled: boolean;
  readonly spawnSelectionActive: boolean;
  readonly traversalSupports: readonly TraversalSupportSurface[];
}

interface OverviewControlsProps {
  readonly centreX: number;
  readonly centreZ: number;
  readonly enabled: boolean;
  readonly span: number;
}

function OverviewControls({ centreX, centreZ, enabled, span }: OverviewControlsProps) {
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    camera.position.set(
      centreX + span * 0.8,
      Math.max(10, span * 0.8),
      centreZ + span * 0.9,
    );
    camera.lookAt(centreX, 0.8, centreZ);
    camera.updateMatrixWorld();
  }, [camera, centreX, centreZ, span]);

  return (
    <OrbitControls
      enabled={enabled}
      makeDefault
      maxDistance={Math.max(35, span * 4)}
      maxPolarAngle={Math.PI / 2 - 0.02}
      minDistance={4}
      target={[centreX, 0.8, centreZ]}
    />
  );
}

export function PlanScene({
  environmentGround,
  floorPlan,
  exteriorEdges,
  furnitureDraggingId,
  furnitureEditable,
  furnitureItems,
  furniturePendingKind,
  furnitureSelectedId,
  isPointerLocked,
  mode,
  onFurnitureAdd,
  onFurnitureDragEnd,
  onFurnitureDragStart,
  onFurnitureMove,
  onFurnitureSelect,
  onPlayerPositionChange,
  onPointerLockChange,
  onSpatialSpawnPick,
  playerSpawn,
  selectedSpatialSpawn,
  showAxes,
  showAssemblies,
  showCeilings,
  showGrid,
  showOpenings,
  showRoomLabels,
  shadowsEnabled,
  spawnSelectionActive,
  traversalSupports,
}: PlanSceneProps) {
  const shadowConfiguration = getShadowConfiguration(shadowsEnabled);
  const wallLayout = useMemo(
    () => segmentFloorPlanWalls(floorPlan),
    [floorPlan],
  );
  const assemblyLayout = useMemo(
    () => createArchitecturalAssemblyLayout(wallLayout.openings),
    [wallLayout],
  );
  const safetyAssemblies = useMemo(
    () => createExteriorSafetyDescriptors(floorPlan, exteriorEdges),
    [exteriorEdges, floorPlan],
  );
  const thresholds = useMemo(
    () =>
      removeReplacedDoorThresholds(
        createDoorThresholdTransforms(wallLayout.doorways),
        traversalSupports,
      ),
    [traversalSupports, wallLayout],
  );
  const floorColliders = useMemo(
    () =>
      [...floorPlan.rooms, ...traversalSupports].map(
        createRoomFloorColliderMesh,
      ),
    [floorPlan, traversalSupports],
  );
  const validatedSpawn = useMemo(
    () => playerSpawn
      ? validatePlayerSpawnAgainstSceneGeometry(
          floorPlan,
          playerSpawn,
          PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
        )
      : null,
    [floorPlan, playerSpawn],
  );
  const environmentGroundTransform = useMemo(
    () => environmentGround
      ? createEnvironmentGroundTransform(environmentGround)
      : null,
    [environmentGround],
  );
  const planBounds = useMemo(
    () =>
      getFloorPlanBounds(
        floorPlan,
        traversalSupports.flatMap((support) => support.polygon),
      ),
    [floorPlan, traversalSupports],
  );
  const minX = mmToWorld(planBounds.minX);
  const maxX = mmToWorld(planBounds.maxX);
  const minZ = mmToWorld(planBounds.minY);
  const maxZ = mmToWorld(planBounds.maxY);
  const centreX = (minX + maxX) / 2;
  const centreZ = (minZ + maxZ) / 2;
  const span = Math.max(maxX - minX, maxZ - minZ, 1);
  const gridSize = Math.ceil(span / 5) * 5;

  return (
    <>
      <color attach="background" args={['#17201e']} />
      <fog attach="fog" args={['#17201e', span * 1.2, span * 3.5]} />

      {mode === 'overview' && (
        <OverviewControls
          centreX={centreX}
          centreZ={centreZ}
          enabled={!furnitureDraggingId}
          span={span}
        />
      )}

      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#d9eeff', '#5d4934', 1.25]} />
      <directionalLight
        castShadow={shadowConfiguration.directionalLightCastShadow}
        intensity={2.1}
        position={[centreX + span * 0.5, span, centreZ + span * 0.35]}
        shadow-mapSize-height={shadowsEnabled ? 2048 : undefined}
        shadow-mapSize-width={shadowsEnabled ? 2048 : undefined}
      />

      {mode === 'overview' && showRoomLabels && (
        <RoomLabels rooms={floorPlan.rooms} />
      )}
      {mode === 'overview' && showOpenings && (
        <OpeningLabels openings={wallLayout.openings} />
      )}

      {environmentGround && environmentGroundTransform && (
        <EnvironmentGroundMesh
          descriptor={environmentGround}
          shadowsEnabled={shadowsEnabled}
          transform={environmentGroundTransform}
        />
      )}

      <BuildingStructure
        assemblyBoxes={assemblyLayout.boxes}
        floorPlan={floorPlan}
        shadowsEnabled={shadowsEnabled}
        safetyBoxes={safetyAssemblies.flatMap((assembly) => assembly.visualBoxes)}
        showAssemblies={showAssemblies}
        showCeilings={showCeilings}
        thresholds={thresholds}
        traversalSupports={traversalSupports}
        wallSolids={wallLayout.solids}
      />

      <FurnitureLayer
        draggingId={furnitureDraggingId}
        editable={mode === 'overview' && furnitureEditable}
        items={furnitureItems}
        onAdd={onFurnitureAdd}
        onDragEnd={onFurnitureDragEnd}
        onDragStart={onFurnitureDragStart}
        onMove={onFurnitureMove}
        onSelect={onFurnitureSelect}
        pendingKind={furniturePendingKind}
        planBounds={planBounds}
        selectedId={furnitureSelectedId}
        shadowsEnabled={shadowsEnabled}
      />

      {mode === 'overview' && (
        <SpatialSpawnMarker
          bounds={environmentGround?.bounds ?? planBounds}
          onPick={(worldPoint) =>
            onSpatialSpawnPick(worldClickToPlanPoint(worldPoint))
          }
          selectionActive={spawnSelectionActive}
          spawn={selectedSpatialSpawn}
        />
      )}

      <Physics
        gravity={[0, -9.81, 0]}
        interpolate
        paused={mode === 'overview'}
        timeStep={1 / 60}
      >
        <BuildingColliders
          environmentGround={environmentGroundTransform}
          floors={floorColliders}
          safetyBarriers={safetyAssemblies.map((assembly) => assembly.barrier)}
          thresholds={thresholds}
          wallSolids={wallLayout.solids}
        />
        {mode === 'firstPerson' && validatedSpawn && (
          <FirstPersonPlayer
            isPointerLocked={isPointerLocked}
            onPlayerPositionChange={onPlayerPositionChange}
            onPointerLockChange={onPointerLockChange}
            spawn={validatedSpawn}
          />
        )}
      </Physics>

      {mode === 'overview' && showGrid && (
        <gridHelper
          args={[gridSize, gridSize, '#638e7d', '#344c44']}
          position={[centreX, -0.01, centreZ]}
        />
      )}
      {mode === 'overview' && showAxes && (
        <axesHelper args={[2]} position={[0, 0.01, 0]} />
      )}
    </>
  );
}
