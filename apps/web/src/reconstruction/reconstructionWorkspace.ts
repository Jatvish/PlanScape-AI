import {
  parseReconstructionProposal,
  type ReconstructionProposal,
  type ReconstructionReview,
} from './reconstructionTypes';
import { parseOpeningScheduleReview, type OpeningScheduleReview } from './openingScheduleReview';
import { isValidSavedRoomOutline } from './reviewedRoomPolygons';

/** Serializable Upload Plan review state, kept separate from promoted geometry. */
export interface ReconstructionWorkspaceState {
  readonly proposal: ReconstructionProposal;
  readonly review: ReconstructionReview;
  readonly openingScheduleReview?: OpeningScheduleReview;
  readonly scheduleRestoreWarning?: string;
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
  if (proposal.metadata.proposalId !== review.proposalId) return null;
  const roomIds = new Set(proposal.rooms.map(room => room.id));
  if (!review.roomAdditions.every(item => isValidSavedRoomOutline(item, roomIds))) return null;
  const outlineTargets = review.roomAdditions.flatMap(item => isRecord(item) && typeof item.sourceRoomCandidateId === 'string' ? [item.sourceRoomCandidateId] : []);
  if (new Set(outlineTargets).size !== outlineTargets.length) return null;
  const schedule = value.openingScheduleReview === undefined ? undefined : parseOpeningScheduleReview(value.openingScheduleReview, proposal);
  return { proposal, review: review as unknown as ReconstructionReview,
    ...(schedule ? { openingScheduleReview: schedule } : {}),
    ...(schedule === null ? { scheduleRestoreWarning: 'Saved schedule notes were invalid and were not restored. Your structural review is preserved.' } : {}),
  };
}
