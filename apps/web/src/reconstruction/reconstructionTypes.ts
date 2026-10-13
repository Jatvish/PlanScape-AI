import type { FloorPlan } from '../domain/floorPlan';
import type { ArchitecturalEvidence } from '../evidence/evidenceTypes';

export type DerivationKind =
  | 'DIRECT_EVIDENCE'
  | 'NORMALIZED_TEXT'
  | 'DERIVED_FROM_DIMENSION'
  | 'DERIVED_FROM_ALIGNMENT'
  | 'DERIVED_FROM_ADJACENCY'
  | 'DERIVED_FROM_OPENING'
  | 'ESTIMATED'
  | 'HUMAN_CONFIRMED'
  | 'HUMAN_OVERRIDDEN'
  | 'UNRESOLVED';

export interface ProvenanceRecord {
  readonly assumptionIds: readonly string[];
  readonly confidence: number;
  readonly derivationKind: DerivationKind;
  readonly humanOverrideStatus: 'NONE' | 'CONFIRMED' | 'OVERRIDDEN' | 'REJECTED';
  readonly reasoningSummary: string;
  readonly sourceEvidenceIds: readonly string[];
  readonly warnings: readonly string[];
}

export interface NumericProposalField {
  readonly alternatives: readonly {
    readonly confidence: number;
    readonly label: string;
    readonly value: number;
  }[];
  readonly provenance: ProvenanceRecord;
  readonly resolved: boolean;
  readonly value: number | null;
}

export interface TextProposalField {
  readonly alternatives: readonly {
    readonly confidence: number;
    readonly value: string;
  }[];
  readonly provenance: ProvenanceRecord;
  readonly resolved: boolean;
  readonly value: string | null;
}

export type CandidateStatus = 'RESOLVED' | 'AMBIGUOUS' | 'UNRESOLVED' | 'REJECTED';
export type ProposalStatus =
  | 'DRAFT'
  | 'PARTIALLY_RESOLVED'
  | 'REVIEW_REQUIRED'
  | 'VALIDATED'
  | 'REJECTED'
  | 'PROMOTABLE';

export interface ProposalRoom {
  readonly confidence: number;
  readonly dimensions: {
    readonly orientationResolved: boolean;
    readonly rawEvidence: readonly string[];
    readonly selectedDepthMm: NumericProposalField;
    readonly selectedWidthMm: NumericProposalField;
    readonly sideAMm: NumericProposalField;
    readonly sideBMm: NumericProposalField;
  };
  readonly id: string;
  readonly identityWarnings: readonly string[];
  readonly normalizedLabel: TextProposalField;
  readonly placement: {
    readonly alternatives: readonly {
      readonly confidence: number;
      readonly derivationSummary: string;
      readonly id: string;
      readonly rotationDegrees: number;
      readonly xMm: number;
      readonly yMm: number;
    }[];
    readonly rotationDegrees: NumericProposalField;
    readonly xMm: NumericProposalField;
    readonly yMm: NumericProposalField;
  };
  readonly rawLabels: readonly string[];
  readonly requiredForPromotion: boolean;
  readonly sourceEvidenceIds: readonly string[];
  readonly status: CandidateStatus;
}

export interface ProposalWall {
  readonly classification: 'EXTERIOR' | 'SHARED' | 'PARTITION' | 'UNRESOLVED';
  readonly confidence: number;
  readonly end: { readonly x: number; readonly y: number };
  readonly heightMm: NumericProposalField;
  readonly id: string;
  readonly provenance: ProvenanceRecord;
  readonly sourceRoomCandidateIds: readonly string[];
  readonly start: { readonly x: number; readonly y: number };
  readonly status: CandidateStatus;
  readonly thicknessMm: NumericProposalField;
  readonly warnings: readonly string[];
}

export interface ProposalOpening {
  readonly associatedRoomCandidateIds: readonly string[];
  readonly code: string | null;
  readonly confidence: number;
  readonly heightMm: NumericProposalField;
  readonly id: string;
  readonly kind: 'door' | 'sliding_door' | 'window' | 'vent' | 'unknown_opening';
  readonly offsetMm: NumericProposalField;
  readonly parentWallCandidates: readonly {
    readonly rank: number;
    readonly reasons: readonly string[];
    readonly score: number;
    readonly wallCandidateId: string;
  }[];
  readonly provenance: ProvenanceRecord;
  readonly requiredForPromotion: boolean;
  readonly selectedParentWallId: string | null;
  readonly sillHeightMm: NumericProposalField;
  readonly status: CandidateStatus;
  readonly warnings: readonly string[];
  readonly widthMm: NumericProposalField;
}

export interface ProposalDiagnostic {
  readonly code: string;
  readonly entityId: string | null;
  readonly message: string;
  readonly severity: 'INFO' | 'WARNING' | 'ERROR' | 'BLOCKING';
}

export interface SpatialConstraint {
  readonly confidence: number;
  readonly entityIds: readonly string[];
  readonly id: string;
  readonly kind: string;
  readonly status: 'SATISFIED' | 'VIOLATED' | 'UNRESOLVED';
  readonly strength: 'HARD' | 'SOFT';
  readonly violationMm: number | null;
}

export interface ReconstructionProposal {
  readonly adjacencies: readonly {
    readonly confidence: number;
    readonly geometryStatus: 'SATISFIED' | 'VIOLATED' | 'UNRESOLVED' | 'REJECTED';
    readonly id: string;
    readonly relationshipKind: string;
    readonly roomCandidateIds: readonly [string, string];
  }[];
  readonly circulationCandidates: readonly unknown[];
  readonly constraints: readonly SpatialConstraint[];
  readonly coordinateSystem: {
    readonly originAnchorRoomId: string | null;
    readonly originDescription: string;
    readonly planUnit: 'mm' | null;
    readonly provisionalScaleXMmPerNormalizedUnit: NumericProposalField;
    readonly provisionalScaleYMmPerNormalizedUnit: NumericProposalField;
    readonly warnings: readonly string[];
    readonly xAxis: 'IMAGE_RIGHT';
    readonly yAxis: 'IMAGE_DOWN';
  };
  readonly diagnostics: readonly ProposalDiagnostic[];
  readonly metadata: {
    readonly algorithmVersion: string;
    readonly generatedAt: string;
    readonly proposalId: string;
    readonly proposalSchemaVersion: '1.0';
    readonly sourceEvidenceVersion: '1.0';
    readonly sourceFilename: string;
  };
  readonly openings: readonly ProposalOpening[];
  readonly rooms: readonly ProposalRoom[];
  readonly sourceEvidenceSummary: Readonly<Record<string, number | string | null>>;
  readonly status: ProposalStatus;
  readonly unitReconciliation: {
    readonly canonicalUnit: 'mm' | null;
    readonly confidence: number;
    readonly conversionFactorToMm: number | null;
    readonly selectedSourceUnit: string;
    readonly warnings: readonly string[];
  };
  readonly version: '1.0';
  readonly walls: readonly ProposalWall[];
}

export type ReviewDecisionKind =
  | 'ACCEPT_PROPOSAL'
  | 'REJECT_CANDIDATE'
  | 'SELECT_ALTERNATIVE'
  | 'OVERRIDE_NUMERIC'
  | 'MARK_UNRESOLVED'
  | 'ACCEPT_ESTIMATE';

export interface ReviewDecision {
  readonly id: string;
  readonly kind: ReviewDecisionKind;
  readonly note: string;
  readonly numericValue?: number;
  readonly selectedAlternativeId?: string;
  readonly targetEntityId?: string;
  readonly targetField?: string;
}

export interface ReconstructionReview {
  readonly decisions: readonly ReviewDecision[];
  readonly exteriorEdgeAdditions: readonly ReviewedExteriorEdgeAddition[];
  readonly openingAdditions: readonly ReviewedOpeningAddition[];
  readonly proposalId: string;
  readonly reviewId: string;
  readonly reviewedAt: string;
  readonly reviewer: string;
  readonly roomAdditions: readonly ReviewedRoomAddition[];
  readonly wallAdditions: readonly ReviewedWallAddition[];
  readonly status: 'DRAFT' | 'ACCEPTED' | 'REJECTED';
  readonly version: '1.0';
}

export interface ReviewedRoomAddition {
  /** Human-reviewed right-angle outline; omitted for legacy rectangular additions. */
  readonly polygonMm?: readonly (readonly [number, number])[];
  /** An explicit replacement of this proposed room, preserving its canonical ID. */
  readonly sourceRoomCandidateId?: string;
  readonly depthMm: number;
  readonly id: string;
  readonly name: string;
  readonly widthMm: number;
  readonly xMm: number;
  readonly yMm: number;
}

export interface ReviewedOpeningAddition {
  readonly sourceOpeningCandidateId?: string | null;
  readonly code: string | null;
  readonly heightMm: number;
  readonly id: string;
  readonly kind: 'door' | 'sliding_door' | 'wall_opening' | 'window' | 'vent';
  readonly offsetMm: number;
  readonly sillHeightMm: number;
  readonly wallId: string;
  readonly widthMm: number;
}

export type ReviewedWallClassification = 'EXTERIOR' | 'PARTITION';

/** A human-measured wall segment. It never modifies raw evidence or proposal walls. */
export interface ReviewedWallAddition {
  readonly classification: ReviewedWallClassification;
  readonly endMm: { readonly x: number; readonly y: number };
  readonly heightMm: number;
  readonly id: string;
  readonly startMm: { readonly x: number; readonly y: number };
  readonly thicknessMm: number;
}

export type ReviewedExteriorEdgeClassification =
  | 'ACCESS_OPENING'
  | 'CONNECTED_TO_BUILDING'
  | 'EXPOSED_EDGE'
  | 'STRUCTURAL_WALL';

/** Explicit reviewed semantics for an outer candidate wall; never inferred from a room label. */
export interface ReviewedExteriorEdgeAddition {
  readonly accessOpeningId: string | null;
  readonly classification: ReviewedExteriorEdgeClassification;
  readonly curbHeightMm: number;
  readonly id: string;
  readonly railingHeightMm: number;
  readonly spaceName: string;
  readonly wallId: string;
}

export interface ReviewedProposalPreview {
  readonly diagnostics: readonly ProposalDiagnostic[];
  readonly floorPlan: FloorPlan;
}

export interface ReviewResult {
  readonly appliedDecisionIds: readonly string[];
  readonly diagnostics: readonly ProposalDiagnostic[];
  readonly effectiveStatus: ProposalStatus;
  readonly originalProposalStatus: ProposalStatus;
  readonly promotionReady: boolean;
  readonly proposalId: string;
  readonly reviewId: string;
}

export interface CandidateManifest {
  readonly acceptedAssumptionIds: readonly string[];
  readonly candidateId: string;
  readonly confidence: number;
  /** Present for newly promoted candidates; absent only in legacy saved projects. */
  readonly exteriorEdges?: readonly ReviewedExteriorEdgeAddition[];
  readonly excludedEntityIds: readonly string[];
  readonly promotedAt: string;
  readonly proposalId: string;
  readonly reviewId: string;
  readonly sourceEvidenceFilename: string;
  readonly version: '1.0';
}

export interface PromotionResult {
  readonly candidate: FloorPlan;
  readonly manifest: CandidateManifest;
}

export interface ProposalCreateRequest {
  readonly evidence: ArchitecturalEvidence;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseReconstructionProposal(value: unknown): ReconstructionProposal {
  if (
    !isRecord(value) ||
    value.version !== '1.0' ||
    !isRecord(value.metadata) ||
    typeof value.metadata.proposalId !== 'string' ||
    !Array.isArray(value.rooms) ||
    !Array.isArray(value.walls) ||
    !Array.isArray(value.openings) ||
    !Array.isArray(value.diagnostics)
  ) {
    throw new TypeError('The API returned an invalid reconstruction proposal.');
  }
  return value as unknown as ReconstructionProposal;
}

export function parsePromotionResult(value: unknown): PromotionResult {
  if (
    !isRecord(value) ||
    !isRecord(value.candidate) ||
    value.candidate.units !== 'mm' ||
    !Array.isArray(value.candidate.rooms) ||
    value.candidate.rooms.length === 0 ||
    !Array.isArray(value.candidate.walls) ||
    !isRecord(value.manifest) ||
    typeof value.manifest.candidateId !== 'string'
  ) {
    throw new TypeError('The API returned an invalid promoted candidate.');
  }
  return value as unknown as PromotionResult;
}

export function parseReviewedProposalPreview(value: unknown): ReviewedProposalPreview {
  if (
    !isRecord(value) ||
    !isRecord(value.floorPlan) ||
    value.floorPlan.units !== 'mm' ||
    !Array.isArray(value.floorPlan.rooms) ||
    value.floorPlan.rooms.length === 0 ||
    !Array.isArray(value.floorPlan.walls) ||
    value.floorPlan.walls.length === 0 ||
    !Array.isArray(value.diagnostics)
  ) {
    throw new TypeError('The API returned an invalid reviewed proposal preview.');
  }
  return value as unknown as ReviewedProposalPreview;
}
