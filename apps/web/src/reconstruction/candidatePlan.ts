import { NO_EXTERIOR_EDGE_INVENTORY } from '../fixtures/goldenExteriorEdges';
import { createCandidateFloorSupports } from '../geometry/candidateFloorInfill';
import { getFloorPlanBounds } from '../geometry/planBounds';
import type { PromotionResult } from './reconstructionTypes';

export function createCandidatePlanEntry(result: PromotionResult) {
  const firstPersonEnabled =
    result.candidate.doors.length > 0 ||
    (result.candidate.wallOpenings?.length ?? 0) > 0;
  return {
    id: 'candidate' as const,
    label: 'Candidate',
    floorPlan: result.candidate,
    environmentGround: null,
    exteriorEdges: NO_EXTERIOR_EDGE_INVENTORY,
    playerSpawns: [],
    traversalSupports: createCandidateFloorSupports(result.candidate),
    bounds: getFloorPlanBounds(result.candidate),
    confidenceSummary: `Reviewed candidate ${result.manifest.candidateId} · ${Math.round(result.manifest.confidence * 100)}% reconciler confidence`,
    firstPersonEnabled,
  };
}
