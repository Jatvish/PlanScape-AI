import type {
  ArchitecturalEvidence,
  GoldenEvaluationReport,
  PrintedDimensions,
  RecallMetric,
} from './evidenceTypes';

export interface EvidenceSummary {
  readonly adjacencyCount: number;
  readonly annotationCount: number;
  readonly dimensionCount: number;
  readonly doorCount: number;
  readonly openingCount: number;
  readonly pageCount: number;
  readonly roomCount: number;
  readonly slidingOpeningCount: number;
  readonly unit: string;
  readonly ventCount: number;
  readonly warningCount: number;
  readonly windowCount: number;
}

export interface EvaluationMetricRow {
  readonly detected: number;
  readonly expected: number;
  readonly falsePositives: number | null;
  readonly label: string;
  readonly recallPercent: string;
}

export function createEvidenceSummary(
  evidence: ArchitecturalEvidence,
): EvidenceSummary {
  return {
    adjacencyCount: evidence.adjacencyCandidates.length,
    annotationCount: evidence.annotations.length,
    dimensionCount: evidence.dimensions.length,
    doorCount: evidence.openings.filter(({ kind }) => kind === 'door').length,
    openingCount: evidence.openings.length,
    pageCount: evidence.source.pages.length,
    roomCount: evidence.rooms.length,
    slidingOpeningCount: evidence.openings.filter(
      ({ kind }) => kind === 'sliding_door',
    ).length,
    unit: evidence.units.detectedUnit,
    ventCount: evidence.openings.filter(({ kind }) => kind === 'vent').length,
    warningCount: evidence.warnings.length,
    windowCount: evidence.openings.filter(({ kind }) => kind === 'window').length,
  };
}

export function formatConfidence(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}

export function formatPrintedDimensions(
  dimensions: PrintedDimensions | null,
): string {
  if (dimensions === null) {
    return 'No associated printed dimensions';
  }
  if (dimensions.width === null || dimensions.depth === null) {
    return `Unparsed: ${dimensions.raw}`;
  }
  return `${dimensions.width} × ${dimensions.depth} ${dimensions.units}`;
}

function toMetricRow(label: string, metric: RecallMetric): EvaluationMetricRow {
  return {
    detected: metric.detectedExpectedCount,
    expected: metric.expectedCount,
    falsePositives: metric.recall === null || metric.expectedCount === 0
      ? null
      : metric.falsePositiveCount,
    label,
    recallPercent: metric.recall === null || metric.expectedCount === 0
      ? 'Not scored'
      : `${(metric.recall * 100).toFixed(1)}%`,
  };
}

export function createEvaluationMetricRows(
  evaluation: GoldenEvaluationReport,
): readonly EvaluationMetricRow[] {
  return [
    toMetricRow('Rooms', evaluation.rooms),
    toMetricRow('Door/opening codes', evaluation.openingCodes),
    toMetricRow('Windows', evaluation.windows),
    toMetricRow('Vents', evaluation.vents),
    toMetricRow('Important adjacencies', evaluation.adjacency),
  ];
}
