export type EvidenceUnit = 'cm' | 'ft_in' | 'm' | 'mm' | 'unknown';

export interface EvidenceWarning {
  readonly code: string;
  readonly message: string;
  readonly pageIndex: number | null;
}

export interface PrintedDimensions {
  readonly depth: number | null;
  readonly parseConfidence: number;
  readonly raw: string;
  readonly units: EvidenceUnit;
  readonly width: number | null;
}

export interface RoomEvidence {
  readonly confidence: number;
  readonly id: string;
  readonly normalizedLabel: string | null;
  readonly pageIndex: number;
  readonly possibleDuplicateOf: readonly string[];
  readonly printedDimensions: PrintedDimensions | null;
  readonly rawLabel: string;
  readonly uncertaintyReasons: readonly string[];
}

export type OpeningKind =
  | 'door'
  | 'sliding_door'
  | 'unknown_opening'
  | 'vent'
  | 'window';

export interface OpeningEvidence {
  readonly approximateRegion?: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null;
  readonly confidence: number;
  readonly id: string;
  readonly kind: OpeningKind;
  readonly normalizedCode: string | null;
  readonly pageIndex: number;
  readonly rawArchitecturalCode: string | null;
  readonly uncertaintyReasons: readonly string[];
}

export interface AdjacencyEvidence {
  readonly confidence: number;
  readonly id: string;
  readonly pageIndex: number;
  readonly relationshipKind:
    | 'DOOR_CONNECTION'
    | 'LIKELY_ADJACENT'
    | 'OPEN_CONNECTION'
    | 'SLIDING_CONNECTION'
    | 'UNKNOWN';
  readonly sourceRoomEvidenceId: string;
  readonly supportingOpeningEvidenceId: string | null;
  readonly targetRoomEvidenceId: string;
  readonly uncertaintyReasons: readonly string[];
}

export interface SourcePageEvidence {
  readonly imageHeight: number;
  readonly imageWidth: number;
  readonly pageIndex: number;
  readonly preprocessing: {
    readonly appliedTransformations: readonly string[];
    readonly originalHeight: number;
    readonly originalWidth: number;
    readonly processedHeight: number;
    readonly processedWidth: number;
    readonly scaleFactor: number;
  };
  readonly sourceType: 'jpeg' | 'pdf' | 'png';
}

export interface ArchitecturalEvidence {
  readonly adjacencyCandidates: readonly AdjacencyEvidence[];
  readonly annotations: readonly unknown[];
  readonly dimensions: readonly unknown[];
  readonly drawing: {
    readonly confidence: number;
    readonly scaleAnnotations: readonly string[];
    readonly title: string | null;
    readonly uncertaintyReasons: readonly string[];
  };
  readonly extractionMetadata: {
    readonly evidenceSchemaVersion: '1.0';
    readonly modelIdentifier: string;
    readonly pagesExtracted: number;
    readonly provider: 'gemini' | 'local_qwen' | 'manual_json' | 'mock' | 'openai';
  };
  readonly openings: readonly OpeningEvidence[];
  readonly rooms: readonly RoomEvidence[];
  readonly source: {
    readonly filename: string;
    readonly pages: readonly SourcePageEvidence[];
    readonly sourceType: 'jpeg' | 'pdf' | 'png';
  };
  readonly units: {
    readonly confidence: number;
    readonly detectedUnit: EvidenceUnit;
    readonly sourceEvidenceDescription: string;
    readonly uncertaintyReasons: readonly string[];
  };
  readonly version: '1.0';
  readonly warnings: readonly EvidenceWarning[];
}

export interface RecallMetric {
  readonly detectedExpectedCount: number;
  readonly detectedTotalCount: number;
  readonly expectedCount: number;
  readonly falsePositiveCount: number | null;
  readonly recall: number | null;
}

export interface GoldenEvaluationReport {
  readonly adjacency: RecallMetric;
  readonly benchmarkVersion: string;
  readonly dimensions: {
    readonly exactMatchCount: number;
    readonly expectedCount: number;
    readonly medianAbsoluteErrorMm: number | null;
    readonly mismatchCount: number;
    readonly orderedMatchCount: number;
    readonly parsedCandidateCount: number;
    readonly rotatedMatchCount: number;
  };
  readonly notes: readonly string[];
  readonly openingCodes: RecallMetric;
  readonly primaryUnitMatch: boolean;
  readonly rooms: RecallMetric & {
    readonly unexpectedRoomCandidates: readonly string[];
  };
  readonly vents: RecallMetric;
  readonly windows: RecallMetric;
}

export interface EvidenceExtractionResponse {
  readonly evidence: ArchitecturalEvidence;
  readonly evaluation: GoldenEvaluationReport | null;
  readonly savedOutputPath: string | null;
  readonly warnings: readonly EvidenceWarning[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseEvidenceExtractionResponse(
  value: unknown,
): EvidenceExtractionResponse {
  if (!isRecord(value) || !isRecord(value.evidence)) {
    throw new TypeError('The API returned an invalid evidence response.');
  }
  const evidence = value.evidence;
  if (
    evidence.version !== '1.0' ||
    !Array.isArray(evidence.rooms) ||
    !Array.isArray(evidence.openings) ||
    !isRecord(evidence.source) ||
    typeof evidence.source.filename !== 'string' ||
    !isRecord(evidence.units) ||
    typeof evidence.units.detectedUnit !== 'string' ||
    !isRecord(evidence.extractionMetadata) ||
    !Array.isArray(value.warnings)
  ) {
    throw new TypeError('The API returned an invalid evidence response.');
  }
  return value as unknown as EvidenceExtractionResponse;
}
