import { NO_EXTERIOR_EDGE_INVENTORY } from '../fixtures/goldenExteriorEdges';
import { getFloorPlanBounds } from '../geometry/planBounds';
import { NO_TRAVERSAL_SUPPORTS } from '../geometry/traversalSupport';
import type { PromotionResult } from './reconstructionTypes';

export function createCandidatePlanEntry(result: PromotionResult) {
  const firstPersonEnabled = result.candidate.doors.length > 0;
  return {
    id: 'candidate' as const,
    label: 'Candidate',
    floorPlan: result.candidate,
    environmentGround: null,
    exteriorEdges: NO_EXTERIOR_EDGE_INVENTORY,
    playerSpawns: [],
    traversalSupports: NO_TRAVERSAL_SUPPORTS,
    bounds: getFloorPlanBounds(result.candidate),
    confidenceSummary: `Reviewed candidate ${result.manifest.candidateId} · ${Math.round(result.manifest.confidence * 100)}% reconciler confidence`,
    firstPersonEnabled,
  };
}
