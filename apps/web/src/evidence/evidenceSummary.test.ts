import { describe, expect, it } from 'vitest';

import {
  createEvaluationMetricRows,
  createEvidenceSummary,
  formatConfidence,
  formatPrintedDimensions,
} from './evidenceSummary';
import type {
  ArchitecturalEvidence,
  GoldenEvaluationReport,
} from './evidenceTypes';

const evidence = {
  version: '1.0',
  rooms: [{}, {}],
  openings: [
    { kind: 'door' },
    { kind: 'sliding_door' },
    { kind: 'window' },
    { kind: 'vent' },
    { kind: 'unknown_opening' },
  ],
  dimensions: [{}, {}, {}],
  adjacencyCandidates: [{}, {}],
  annotations: [{}],
  warnings: [{}, {}],
  source: { pages: [{}, {}] },
  units: { detectedUnit: 'mm' },
} as unknown as ArchitecturalEvidence;

describe('architectural evidence presentation helpers', () => {
  it('summarizes evidence collections without converting them to FloorPlan entities', () => {
    expect(createEvidenceSummary(evidence)).toEqual({
      adjacencyCount: 2,
      annotationCount: 1,
      dimensionCount: 3,
      doorCount: 1,
      openingCount: 5,
      pageCount: 2,
      roomCount: 2,
      slidingOpeningCount: 1,
      unit: 'mm',
      ventCount: 1,
      warningCount: 2,
      windowCount: 1,
    });
  });

  it('formats confidence and preserves raw or parsed dimension evidence', () => {
    expect(formatConfidence(0.724)).toBe('72%');
    expect(formatPrintedDimensions(null)).toBe(
      'No associated printed dimensions',
    );
    expect(
      formatPrintedDimensions({
        raw: '3500 x ?',
        width: null,
        depth: null,
        units: 'mm',
        parseConfidence: 0.2,
      }),
    ).toBe('Unparsed: 3500 x ?');
    expect(
      formatPrintedDimensions({
        raw: '3500 x 4200',
        width: 3500,
        depth: 4200,
        units: 'mm',
        parseConfidence: 0.9,
      }),
    ).toBe('3500 × 4200 mm');
  });

  it('keeps benchmark categories independent instead of creating one accuracy', () => {
    const metric = {
      detectedExpectedCount: 3,
      detectedTotalCount: 4,
      expectedCount: 5,
      falsePositiveCount: 1,
      recall: 0.6,
    };
    const evaluation = {
      rooms: { ...metric, unexpectedRoomCandidates: [] },
      openingCodes: metric,
      windows: metric,
      vents: metric,
      adjacency: metric,
    } as unknown as GoldenEvaluationReport;

    const rows = createEvaluationMetricRows(evaluation);

    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual({
      detected: 3,
      expected: 5,
      falsePositives: 1,
      label: 'Rooms',
      recallPercent: '60.0%',
    });
  });

  it('does not present missing reference counts as perfect recall', () => {
    const unscored = {
      detectedExpectedCount: 0,
      detectedTotalCount: 2,
      expectedCount: 0,
      falsePositiveCount: null,
      recall: null,
    };
    const evaluation = {
      rooms: { ...unscored, unexpectedRoomCandidates: [] },
      openingCodes: unscored,
      windows: unscored,
      vents: unscored,
      adjacency: unscored,
    } as unknown as GoldenEvaluationReport;
    const rows = createEvaluationMetricRows(evaluation);
    expect(rows.every((row) => row.recallPercent === 'Not scored')).toBe(true);
    expect(rows.every((row) => row.falsePositives === null)).toBe(true);
    const oldZeroCount = {
      ...evaluation,
      windows: { ...unscored, recall: 1, falsePositiveCount: 2 },
    };
    expect(createEvaluationMetricRows(oldZeroCount)[2].recallPercent).toBe('Not scored');
    expect(createEvaluationMetricRows(oldZeroCount)[2].falsePositives).toBeNull();
  });
});
