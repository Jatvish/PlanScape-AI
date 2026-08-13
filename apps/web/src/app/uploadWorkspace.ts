import {
  parseEvidenceExtractionResponse,
  type EvidenceExtractionResponse,
} from '../evidence/evidenceTypes';
import {
  parseReconstructionWorkspaceState,
  type ReconstructionWorkspaceState,
} from '../reconstruction/reconstructionWorkspace';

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
    return {
      evidenceResponse: parseEvidenceExtractionResponse(value.evidenceResponse),
      reconstruction: parseReconstructionWorkspaceState(value.reconstruction),
    };
  } catch {
    return null;
  }
}
