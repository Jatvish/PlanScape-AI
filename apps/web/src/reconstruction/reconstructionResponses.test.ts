import { describe, expect, it } from 'vitest';
import { parseGoldenProposalEvaluation, parseReviewResult } from './reconstructionResponses';

const review = { proposalId: 'proposal-1', reviewId: 'review-1', promotionReady: false,
  effectiveStatus: 'REVIEW_REQUIRED', originalProposalStatus: 'DRAFT', appliedDecisionIds: [],
  diagnostics: [{ severity: 'BLOCKING', code: 'MISSING_DIMENSION', entityId: null, message: 'Confirm the measurement.' }] };
const evaluation = {
  benchmarkVersion: 'fixture', adjacency: { detectedExpectedCount: 0, expectedCount: 0, falsePositiveCount: 0, recall: 0 },
  dimensions: { expectedCount: 0, medianAbsoluteErrorMm: null, mismatchCount: 0, orderedMatchCount: 0, resolvedCount: 0, rotatedMatchCount: 0 },
  openings: { expectedCodeMatch: false, expectedConnectedPairMatch: false, expectedKindMatch: false, expectedParentWallMatch: false, unresolvedRequiredCount: 0 },
  placement: { matchedCount: 0, maximumCentroidErrorMm: null, medianCentroidErrorMm: null, medianEdgeErrorMm: null, translationXMm: null, translationYMm: null },
  relativeOrdering: { comparisonCount: 0, correctCount: 0 }, topology: { blockingDiagnosticCount: 0, expectedRoomCount: 0, reachableExpectedRoomCount: 0, unresolvedRoomCount: 0 },
  walls: { duplicateCount: 0, expectedSharedPairRecall: { detectedExpectedCount: 0, expectedCount: 0, recall: 0 }, nearParallelCount: 0, sharedCount: 0, totalCount: 0, zeroLengthCount: 0 },
};
describe('review/inspection response boundaries', () => {
  it('retains valid blocking diagnostics and their server decision', () => {
    expect(parseReviewResult(review, 'proposal-1', 'review-1')).toBe(review);
  });
  it.each([{ ...review, reviewId: 'foreign' }, { ...review, promotionReady: 'true' },
    { ...review, diagnostics: [null] }, { ...review, effectiveStatus: 'unknown' }])('rejects foreign/malformed review results', body => {
    expect(() => parseReviewResult(body, 'proposal-1', 'review-1')).toThrow();
  });
  it('retains missing evaluation measurements as null', () => {
    expect(parseGoldenProposalEvaluation(evaluation)).toBe(evaluation);
  });
  it.each([{ ...evaluation, placement: { ...evaluation.placement, medianCentroidErrorMm: 'wrong' } },
    { ...evaluation, walls: {} }, { ...evaluation, openings: {} },
    { ...evaluation, dimensions: { ...evaluation.dimensions, expectedCount: Infinity } }])('rejects incompatible inspection data before rendering', body => {
    expect(() => parseGoldenProposalEvaluation(body)).toThrow();
  });
});
