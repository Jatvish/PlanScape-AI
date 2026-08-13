import {
  parseReconstructionProposal,
  type ReconstructionProposal,
  type ReconstructionReview,
} from './reconstructionTypes';

/** Serializable Upload Plan review state, kept separate from promoted geometry. */
export interface ReconstructionWorkspaceState {
  readonly proposal: ReconstructionProposal;
  readonly review: ReconstructionReview;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseReconstructionWorkspaceState(value: unknown): ReconstructionWorkspaceState | null {
  if (!isRecord(value) || !isRecord(value.proposal) || !isRecord(value.review)) return null;
  const review = value.review;
  if (
    review.version !== '1.0' ||
    typeof review.proposalId !== 'string' ||
    typeof review.reviewId !== 'string' ||
    typeof review.reviewedAt !== 'string' ||
    !Array.isArray(review.decisions) ||
    !Array.isArray(review.roomAdditions) ||
    !Array.isArray(review.openingAdditions) ||
    !Array.isArray(review.wallAdditions) ||
    !Array.isArray(review.exteriorEdgeAdditions)
  ) return null;
  const proposal = parseReconstructionProposal(value.proposal);
  return proposal.metadata.proposalId === review.proposalId
    ? { proposal, review: review as unknown as ReconstructionReview }
    : null;
}
