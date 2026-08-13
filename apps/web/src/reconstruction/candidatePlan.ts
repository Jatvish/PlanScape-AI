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
    // Older exported session projects predate reviewed exterior-edge records.
    // Treat their missing inventory as empty instead of preventing the project
    // from reopening; newly promoted candidates always include this field.
    exteriorEdges: (result.manifest.exteriorEdges ?? []).map((edge) => ({
      id: edge.id,
      spaceId: edge.spaceName,
      canonicalWallId: edge.wallId,
      classification: edge.classification,
      accessOpeningId: edge.accessOpeningId,
      curbHeightMm: edge.curbHeightMm,
      railingHeightMm: edge.railingHeightMm,
    })),
    playerSpawns: [],
    traversalSupports: createCandidateFloorSupports(result.candidate),
    bounds: getFloorPlanBounds(result.candidate),
    confidenceSummary: `Reviewed candidate ${result.manifest.candidateId} · ${Math.round(result.manifest.confidence * 100)}% reconciler confidence`,
    firstPersonEnabled,
  };
}
