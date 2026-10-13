import type { WalkthroughSettings } from '../controls/walkthroughSettings';
import { DEFAULT_WALKTHROUGH } from '../controls/walkthroughSettings';
import { Html, OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, type ReactNode } from 'react';
import { LazyFeature } from '../app/LazyFeature';
import { RoomLighting } from './RoomLighting';
import { DEFAULT_ROOM_LOOK, type RoomLookSettings } from './roomLook';
import { SkirtingLayer } from './SkirtingLayer';
import { RoomRenderStats } from './RoomRenderStats';
import { FixtureLights } from './FixtureLights';
import { StaticShadowCache } from './StaticShadowCache';
import { fixtureShadowSignature } from './staticShadows';
import type { FixtureRoomLight } from './fixtureLighting';

import {
  PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
  type PlayerWorldPosition,
} from '../controls/playerConstants';
import type { FloorPlan } from '../domain/floorPlan';
import {
  createDoorThresholdTransforms,
  createRoomFloorColliderMesh,
  createRoomCeilingColliderMesh,
} from '../geometry/physicsGeometry';
import {
  type PlayerSpawn,
} from '../geometry/playerSpawn';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';
import { BuildingStructure } from './BuildingStructure';
import { RoomLabels } from './RoomLabels';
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
import { createArchitecturalAssemblyLayout } from '../geometry/architecturalAssemblies';
import { createExteriorSafetyDescriptors, type ExteriorEdgeEntry } from '../geometry/exteriorSafety';
import { FurnitureLayer } from '../interiors/FurnitureLayer';
import type {
  FurnitureItem,
  FurnitureKind,
  InteriorDesignId,
} from '../interiors/interiorTypes';
import { WallFinishLayer } from '../interiors/WallFinishLayer';
import type {
  WallDividerOrientation,
  WallFinishState,
  WallFinishSurfaceBounds,
  WallFinishTool,
  WallSurfaceSide,
} from '../interiors/wallFinishTypes';
import type { Wall } from '../domain/floorPlan';
import { getRoomFocusBounds } from '../interiors/roomFocus';
import type { CeilingState } from '../interiors/ceilingTypes';
import type { CeilingInteraction } from '../interiors/CeilingLayer';
import type { FloorFinishState } from '../interiors/floorFinishTypes';
import type { DoorDesignState } from '../interiors/doorDesignTypes';

export type ViewerMode = 'overview' | 'firstPerson';

const loadWalkthrough = () => import('../physics/PlanWalkthrough').then(module => ({ default: module.PlanWalkthrough }));
const walkthroughNotice = (notice: ReactNode) => <Html center>{notice}</Html>;

interface PlanSceneProps {
  readonly fixtureLights?: readonly FixtureRoomLight[];
  readonly roomLook?: RoomLookSettings;
  readonly walkthrough?: WalkthroughSettings;
  readonly materialLighting?: boolean;
  readonly ceilingState: CeilingState;
  readonly ceilingInteraction?: CeilingInteraction;
  readonly ceilingDraggingId?: string | null;
  readonly doorDesignState: DoorDesignState;
  readonly doorsOpen: boolean;
  readonly environmentGround: EnvironmentGroundDescriptor | null;
  readonly floorPlan: FloorPlan;
  readonly floorFinishState: FloorFinishState;
  readonly focusedRoomId: string | null;
  readonly exteriorEdges: readonly ExteriorEdgeEntry[];
  readonly furnitureDraggingId: string | null;
  readonly furnitureEditable: boolean;
  readonly furnitureItems: readonly FurnitureItem[];
  readonly furniturePendingKind: FurnitureKind | null;
  readonly furniturePendingDesignId: InteriorDesignId | null;
  readonly furnitureSelectedId: string | null;
  readonly isPointerLocked: boolean;
  readonly mode: ViewerMode;
  readonly roomFocusPicking: boolean;
  readonly onFurnitureAdd: (
    kind: FurnitureKind,
    designId: InteriorDesignId,
    position: readonly [number, number],
  ) => void;
  readonly onFurnitureDragEnd: () => void;
  readonly onFurnitureDragStart: (id: string) => void;
  readonly onFurnitureMove: (
    id: string,
    position: readonly [number, number],
  ) => void;
  readonly onFurnitureSelect: (id: string) => void;
  readonly onRoomFocusPick: (roomId: string) => void;
  readonly onPlayerPositionChange: (position: PlayerWorldPosition) => void;
  readonly onPointerLockChange: (locked: boolean) => void;
  readonly onReturnToOverview: () => void;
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
  readonly wallFinishEditing: boolean;
  readonly wallFinishState: WallFinishState;
  readonly wallFinishTool: WallFinishTool;
  readonly onWallFinishArea: (
    wall: Wall,
    side: WallSurfaceSide,
    start: readonly [number, number],
    end: readonly [number, number],
  ) => void;
  readonly onWallFinishDividerAdd: (
    wall: Wall,
    side: WallSurfaceSide,
    orientation: WallDividerOrientation,
    offsetMm: number,
  ) => void;
  readonly onWallFinishDividerMove: (wall: Wall, dividerId: string, offsetMm: number) => void;
  readonly onWallFinishFill: (
    wall: Wall,
    side: WallSurfaceSide,
    uMm: number,
    vMm: number,
    bounds: WallFinishSurfaceBounds,
  ) => void;
}

interface OverviewControlsProps {
  readonly centreX: number;
  readonly centreZ: number;
  readonly enabled: boolean;
  readonly focused: boolean;
  readonly span: number;
}

function OverviewControls({ centreX, centreZ, enabled, focused, span }: OverviewControlsProps) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree(state => state.invalidate);

  useEffect(() => {
    camera.position.set(
      centreX + span * 0.8,
      Math.max(focused ? 3.8 : 10, span * (focused ? 1.15 : 0.8)),
      centreZ + span * 0.9,
    );
    camera.lookAt(centreX, 0.8, centreZ);
    camera.updateMatrixWorld();
    invalidate();
  }, [camera, centreX, centreZ, focused, span, invalidate]);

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
  roomLook = DEFAULT_ROOM_LOOK,
  walkthrough = DEFAULT_WALKTHROUGH,
  fixtureLights = [],
  ceilingState,
  ceilingInteraction,
  ceilingDraggingId,
  doorDesignState,
  doorsOpen,
  environmentGround,
  floorPlan,
  floorFinishState,
  focusedRoomId,
  exteriorEdges,
  furnitureDraggingId,
  furnitureEditable,
  furnitureItems,
  furniturePendingKind,
  furniturePendingDesignId,
  furnitureSelectedId,
  isPointerLocked,
  mode,
  roomFocusPicking,
  onFurnitureAdd,
  onFurnitureDragEnd,
  onFurnitureDragStart,
  onFurnitureMove,
  onFurnitureSelect,
  onRoomFocusPick,
  onPlayerPositionChange,
  onPointerLockChange,
  onReturnToOverview,
  onSpatialSpawnPick,
  onWallFinishArea,
  onWallFinishDividerAdd,
  onWallFinishDividerMove,
  onWallFinishFill,
  playerSpawn,
  selectedSpatialSpawn,
  showAxes,
  showAssemblies,
  showCeilings,
  showGrid,
  showOpenings,
  showRoomLabels,
  shadowsEnabled,
  materialLighting = false,
  spawnSelectionActive,
  traversalSupports,
  wallFinishEditing,
  wallFinishState,
  wallFinishTool,
}: PlanSceneProps) {
  const sceneShadows = shadowsEnabled || fixtureLights.length > 0;
  const lightSignature = fixtureShadowSignature(fixtureLights);
  const shadowRevision = useMemo(() => ({ floorPlan, ceilingState, doorDesignState, doorsOpen,
    furnitureItems, showCeilings, showAssemblies, shadowsEnabled, materialLighting, exteriorEdges,
    focusedRoomId, roomLook, floorFinishState, wallFinishState, traversalSupports, environmentGround, lightSignature }),
    [floorPlan, ceilingState, doorDesignState, doorsOpen,
    furnitureItems, showCeilings, showAssemblies, shadowsEnabled, materialLighting, exteriorEdges,
    focusedRoomId, roomLook, floorFinishState, wallFinishState, traversalSupports, environmentGround, lightSignature]);
  const wallLayout = useMemo(
    () => segmentFloorPlanWalls(floorPlan),
    [floorPlan],
  );
  const assemblyLayout = useMemo(
    () => createArchitecturalAssemblyLayout(wallLayout.openings, { doorsOpen }),
    [doorsOpen, wallLayout],
  );
  const doorDesigns = useMemo(
    () => new Map(doorDesignState.assignments.map((assignment) => [assignment.doorId, assignment.designId])),
    [doorDesignState.assignments],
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
  createRoomCeilingColliderMesh,
      ),
    [floorPlan, traversalSupports],
  );
  const validatedSpawn = useMemo(
    () => mode === 'firstPerson' && playerSpawn
      ? validatePlayerSpawnAgainstSceneGeometry(
          floorPlan,
          playerSpawn,
          PLAYER_MINIMUM_SPAWN_CLEARANCE_MM,
          walkthrough.heightMm,
        )
      : null,
    [floorPlan, playerSpawn, walkthrough.heightMm, mode],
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
  const focusedRoom = useMemo(
    () => focusedRoomId
      ? floorPlan.rooms.find((room) => room.id === focusedRoomId) ?? null
      : null,
    [floorPlan.rooms, focusedRoomId],
  );
  const focusedBounds = useMemo(
    () => focusedRoom ? getRoomFocusBounds(focusedRoom) : null,
    [focusedRoom],
  );
  const viewCentreX = focusedBounds ? mmToWorld(focusedBounds.centreX) : centreX;
  const viewCentreZ = focusedBounds ? mmToWorld(focusedBounds.centreY) : centreZ;
  const viewSpan = focusedBounds
    ? Math.max(mmToWorld(focusedBounds.width), mmToWorld(focusedBounds.depth), 1)
    : span;

  return (
    <>
      <color attach="background" args={['#17201e']} />
      <StaticShadowCache revision={shadowRevision} />
      {roomLook.quality === 'presentation' && <RoomRenderStats />}
      <fog attach="fog" args={['#17201e', span * 1.2, span * 3.5]} />

      {mode === 'overview' && (
        <OverviewControls
          centreX={viewCentreX}
          centreZ={viewCentreZ}
          enabled={!furnitureDraggingId && !ceilingDraggingId && (!wallFinishEditing || wallFinishTool === 'navigate')}
          focused={Boolean(focusedRoom)}
          span={viewSpan}
        />
      )}

      <RoomLighting settings={roomLook} materialLighting={materialLighting} shadows={shadowsEnabled}
        centreX={viewCentreX} centreZ={viewCentreZ} span={viewSpan} plan={floorPlan} focusedRoomId={focusedRoomId} />
      <FixtureLights lights={fixtureLights} />
      {roomLook.skirting && <SkirtingLayer plan={floorPlan} solids={wallLayout.solids} shadows={sceneShadows} />}

      {mode === 'overview' && showRoomLabels && (
        <RoomLabels rooms={floorPlan.rooms} />
      )}
      {mode === 'overview' && showOpenings && (
        <OpeningLabels openings={wallLayout.openings} />
      )}

      {environmentGround && environmentGroundTransform && (
        <EnvironmentGroundMesh
          descriptor={environmentGround}
          shadowsEnabled={sceneShadows}
          transform={environmentGroundTransform}
        />
      )}

      <BuildingStructure
        assemblyBoxes={assemblyLayout.boxes}
        ceilingState={ceilingState}
        ceilingInteraction={ceilingInteraction}
        doorDesigns={doorDesigns}
        floorPlan={floorPlan}
        floorFinishState={floorFinishState}
        focusedRoomId={roomLook.quality === 'presentation' ? null : focusedRoomId}
        onRoomFocusPick={roomFocusPicking ? onRoomFocusPick : null}
        shadowsEnabled={sceneShadows}
        safetyBoxes={safetyAssemblies.flatMap((assembly) => assembly.visualBoxes)}
        showAssemblies={showAssemblies}
        showCeilings={showCeilings}
        thresholds={thresholds}
        traversalSupports={traversalSupports}
        wallSolids={wallLayout.solids}
      />

      <WallFinishLayer
        shadows={sceneShadows}
        editing={wallFinishEditing}
        onArea={(event, end) => onWallFinishArea(event.wall, event.side, [event.uMm, event.vMm], end)}
        onDividerAdd={(event, orientation) => onWallFinishDividerAdd(
          event.wall,
          event.side,
          orientation,
          orientation === 'vertical' ? event.uMm : event.vMm,
        )}
        onDividerMove={onWallFinishDividerMove}
        onFill={(event) => onWallFinishFill(event.wall, event.side, event.uMm, event.vMm, event.surfaceBounds)}
        state={wallFinishState}
        tool={wallFinishTool}
        wallSolids={wallLayout.solids}
        walls={floorPlan.walls}
      />

      <FurnitureLayer
        editable={furnitureEditable}
        focusedRoom={focusedRoom}
        items={furnitureItems}
        onAdd={onFurnitureAdd}
        onDragEnd={onFurnitureDragEnd}
        onDragStart={onFurnitureDragStart}
        onMove={onFurnitureMove}
        onSelect={onFurnitureSelect}
        pendingKind={furniturePendingKind}
        pendingDesignId={furniturePendingDesignId}
        planBounds={planBounds}
        selectedId={furnitureSelectedId}
        shadowsEnabled={sceneShadows}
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

      {mode === 'firstPerson' && validatedSpawn && <LazyFeature
        load={loadWalkthrough} label={walkthrough.view === 'thirdPerson' ? 'Third person walkthrough' : 'First person walkthrough'} layout="scene"
        onCancel={onReturnToOverview} renderNotice={walkthroughNotice}
        componentProps={{ environmentGround: environmentGroundTransform, floors: floorColliders,
          safetyBarriers: safetyAssemblies.map(assembly => assembly.barrier), thresholds, wallSolids: wallLayout.solids,
          walkthrough, onReturnToOverview, spawn: validatedSpawn, isPointerLocked, pointerLockEnabled: !furnitureEditable,
          onPlayerPositionChange, onPointerLockChange }}
      />}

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
