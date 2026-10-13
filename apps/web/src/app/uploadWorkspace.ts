import {
  parseEvidenceExtractionResponse,
  type EvidenceExtractionResponse,
} from '../evidence/evidenceTypes';
import {
  parseReconstructionWorkspaceState,
  type ReconstructionWorkspaceState,
} from '../reconstruction/reconstructionWorkspace';
import { parseOpeningScheduleReview } from '../reconstruction/openingScheduleReview';

/** Saved state for returning to an Upload Plan session without treating it as geometry. */
export interface UploadWorkspaceState {
  readonly evidenceResponse: EvidenceExtractionResponse;
  readonly reconstruction: ReconstructionWorkspaceState | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseUploadWorkspaceState(value: unknown): UploadWorkspaceState | null {
  if (!isRecord(value) || !isRecord(value.evidenceResponse)) return null;
  try {
    const evidenceResponse = parseEvidenceExtractionResponse(value.evidenceResponse);
    const reconstruction = parseReconstructionWorkspaceState(value.reconstruction);
    const schedule = reconstruction?.openingScheduleReview;
    const validSchedule = schedule && parseOpeningScheduleReview(schedule, reconstruction.proposal, evidenceResponse.evidence);
    return {
      evidenceResponse,
      reconstruction: schedule && !validSchedule ? { ...reconstruction, openingScheduleReview: undefined,
        scheduleRestoreWarning: 'Saved schedule notes do not match this source or its openings and were not restored. Your structural review is preserved.' } : reconstruction,
    };
  } catch {
    return null;
  }
}
