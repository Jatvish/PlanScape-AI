import { Canvas } from '@react-three/fiber';
import { Suspense, useMemo } from 'react';

import type { FloorPlan } from '../domain/floorPlan';
import { NO_EXTERIOR_EDGE_INVENTORY } from '../fixtures/goldenExteriorEdges';
import { NO_TRAVERSAL_SUPPORTS } from '../geometry/traversalSupport';
import { PlanScene } from '../scene/PlanScene';
import { createProposalPreviewFloorPlan } from './reconstructionPresentation';
import type { ReconstructionProposal } from './reconstructionTypes';

interface ProposalPreviewProps {
  readonly floorPlanOverride?: FloorPlan | null;
  readonly proposal: ReconstructionProposal;
}

export function ProposalPreview({ floorPlanOverride, proposal }: ProposalPreviewProps) {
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
            environmentGround={null}
            exteriorEdges={NO_EXTERIOR_EDGE_INVENTORY}
            floorPlan={floorPlan}
            furnitureDraggingId={null}
            furnitureEditable={false}
            furnitureItems={[]}
            furniturePendingKind={null}
            furnitureSelectedId={null}
            isPointerLocked={false}
            mode="overview"
            onFurnitureAdd={() => undefined}
            onFurnitureDragEnd={() => undefined}
            onFurnitureDragStart={() => undefined}
            onFurnitureMove={() => undefined}
            onFurnitureSelect={() => undefined}
            onPlayerPositionChange={() => undefined}
            onPointerLockChange={() => undefined}
            onSpatialSpawnPick={() => undefined}
            playerSpawn={null}
            selectedSpatialSpawn={null}
            shadowsEnabled={false}
            showAssemblies={false}
            showAxes
            showCeilings={false}
            showGrid
            showOpenings
            showRoomLabels
            spawnSelectionActive={false}
            traversalSupports={NO_TRAVERSAL_SUPPORTS}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
