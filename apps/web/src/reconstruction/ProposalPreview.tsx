import { Canvas } from '@react-three/fiber';
import { Suspense, useMemo } from 'react';

import type { FloorPlan } from '../domain/floorPlan';
import { NO_EXTERIOR_EDGE_INVENTORY } from '../fixtures/goldenExteriorEdges';
import { NO_TRAVERSAL_SUPPORTS } from '../geometry/traversalSupport';
import { PlanScene } from '../scene/PlanScene';
import { createProposalPreviewFloorPlan } from './reconstructionPresentation';
import type { ReconstructionProposal } from './reconstructionTypes';
import type { ReviewedExteriorEdgeAddition } from './reconstructionTypes';
import { EMPTY_WALL_FINISH_STATE } from '../interiors/wallFinishTypes';
import { EMPTY_FLOOR_FINISH_STATE } from '../interiors/floorFinishTypes';
import { EMPTY_CEILING_STATE } from '../interiors/ceilingTypes';
import { EMPTY_DOOR_DESIGN_STATE } from '../interiors/doorDesignTypes';

interface ProposalPreviewProps {
  readonly exteriorEdges?: readonly ReviewedExteriorEdgeAddition[];
  readonly floorPlanOverride?: FloorPlan | null;
  readonly proposal: ReconstructionProposal;
}

export function ProposalPreview({ exteriorEdges = [], floorPlanOverride, proposal }: ProposalPreviewProps) {
  const floorPlan = useMemo(
    () => floorPlanOverride ?? createProposalPreviewFloorPlan(proposal),
    [floorPlanOverride, proposal],
  );

  if (floorPlan.rooms.length === 0 || floorPlan.walls.length === 0) {
    return (
      <p className="evidence-message evidence-message--error">
        No finite resolved geometry is available for a safe preview.
      </p>
    );
  }

  return (
    <div className="proposal-preview" aria-label="Unvalidated proposal preview">
      <div className="proposal-preview__warning">
        UNVALIDATED PROPOSAL PREVIEW · overview only · unresolved entities excluded
      </div>
      <Canvas
        camera={{ far: 200, fov: 48, near: 0.05, position: [13, 11, 14] }}
        dpr={[1, 1.5]}
        gl={{ antialias: true }}
        shadows={false}
      >
        <Suspense fallback={null}>
          <PlanScene
            ceilingState={EMPTY_CEILING_STATE}
            doorDesignState={EMPTY_DOOR_DESIGN_STATE}
            doorsOpen
            environmentGround={null}
            exteriorEdges={exteriorEdges.length === 0 ? NO_EXTERIOR_EDGE_INVENTORY : exteriorEdges.map((edge) => ({
              id: edge.id,
              spaceId: edge.spaceName,
              canonicalWallId: edge.wallId,
              classification: edge.classification,
              accessOpeningId: edge.accessOpeningId,
              curbHeightMm: edge.curbHeightMm,
              railingHeightMm: edge.railingHeightMm,
            }))}
            floorPlan={floorPlan}
            floorFinishState={EMPTY_FLOOR_FINISH_STATE}
            focusedRoomId={null}
            furnitureDraggingId={null}
            furnitureEditable={false}
            furnitureItems={[]}
              furniturePendingKind={null}
              furniturePendingDesignId={null}
            furnitureSelectedId={null}
            isPointerLocked={false}
            mode="overview"
            roomFocusPicking={false}
            onFurnitureAdd={() => undefined}
            onFurnitureDragEnd={() => undefined}
            onFurnitureDragStart={() => undefined}
            onFurnitureMove={() => undefined}
            onFurnitureSelect={() => undefined}
            onRoomFocusPick={() => undefined}
            onPlayerPositionChange={() => undefined}
            onPointerLockChange={() => undefined}
            onReturnToOverview={() => undefined}
            onSpatialSpawnPick={() => undefined}
            onWallFinishArea={() => undefined}
            onWallFinishDividerAdd={() => undefined}
            onWallFinishDividerMove={() => undefined}
            onWallFinishFill={() => undefined}
            playerSpawn={null}
            selectedSpatialSpawn={null}
            shadowsEnabled={false}
            showAssemblies
            showAxes
            showCeilings={false}
            showGrid
            showOpenings
            showRoomLabels
            spawnSelectionActive={false}
            traversalSupports={NO_TRAVERSAL_SUPPORTS}
            wallFinishEditing={false}
            wallFinishState={EMPTY_WALL_FINISH_STATE}
            wallFinishTool="navigate"
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
