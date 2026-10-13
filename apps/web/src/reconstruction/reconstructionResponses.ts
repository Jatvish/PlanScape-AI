import type { GoldenProposalEvaluation } from './ProposalInspection';
import type { ReviewResult } from './reconstructionTypes';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
const statuses = ['DRAFT', 'PARTIALLY_RESOLVED', 'REVIEW_REQUIRED', 'VALIDATED', 'REJECTED', 'PROMOTABLE'];

export function parseReviewResult(value: unknown, proposalId: string, reviewId: string): ReviewResult {
  if (!record(value) || value.proposalId !== proposalId || value.reviewId !== reviewId
    || typeof value.promotionReady !== 'boolean' || !statuses.includes(String(value.effectiveStatus))
    || !statuses.includes(String(value.originalProposalStatus)) || !Array.isArray(value.appliedDecisionIds)
    || !value.appliedDecisionIds.every(id => typeof id === 'string') || !Array.isArray(value.diagnostics)
    || !value.diagnostics.every(item => record(item) && typeof item.code === 'string' && typeof item.message === 'string'
      && (item.entityId === null || typeof item.entityId === 'string') && ['INFO', 'WARNING', 'ERROR', 'BLOCKING'].includes(String(item.severity)))) {
    throw new TypeError('The API returned an incompatible review result.');
  }
  return value as unknown as ReviewResult;
}

/** Validate the existing inspection response; no evaluation math or benchmark changes. */
export function parseGoldenProposalEvaluation(value: unknown): GoldenProposalEvaluation {
  const groups = {
    adjacency: ['detectedExpectedCount', 'expectedCount', 'falsePositiveCount', 'recall'],
    dimensions: ['expectedCount', 'mismatchCount', 'orderedMatchCount', 'resolvedCount', 'rotatedMatchCount'],
    placement: ['matchedCount'], relativeOrdering: ['comparisonCount', 'correctCount'],
    topology: ['blockingDiagnosticCount', 'expectedRoomCount', 'reachableExpectedRoomCount', 'unresolvedRoomCount'],
    walls: ['duplicateCount', 'nearParallelCount', 'sharedCount', 'totalCount', 'zeroLengthCount'],
  };
  const nullableGroups = {
    dimensions: ['medianAbsoluteErrorMm'],
    placement: ['maximumCentroidErrorMm', 'medianCentroidErrorMm', 'medianEdgeErrorMm', 'translationXMm', 'translationYMm'],
  };
  const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  if (!record(value) || typeof value.benchmarkVersion !== 'string'
    || !Object.entries(groups).every(([group, keys]) => {
      const entry = value[group]; return record(entry) && keys.every(key => finite(entry[key]));
    }) || !Object.entries(nullableGroups).every(([group, keys]) => {
      const entry = value[group]; return record(entry) && keys.every(key => entry[key] === null || finite(entry[key]));
    }) || !record(value.openings) || !finite(value.openings.unresolvedRequiredCount)
    || !['expectedCodeMatch', 'expectedConnectedPairMatch', 'expectedKindMatch', 'expectedParentWallMatch'].every(key => record(value.openings) && typeof value.openings[key] === 'boolean')
    || !record(value.walls) || !record(value.walls.expectedSharedPairRecall)
    || !['detectedExpectedCount', 'expectedCount', 'recall'].every(key => record(value.walls) && record(value.walls.expectedSharedPairRecall) && finite(value.walls.expectedSharedPairRecall[key]))) {
    throw new TypeError('The API returned an incompatible evaluation result.');
  }
  return value as unknown as GoldenProposalEvaluation;
}
