import { describe, expect, it } from 'vitest';

import { goldenApartment } from '../fixtures/goldenApartment';
import { sampleApartment } from '../fixtures/sampleApartment';
import {
  createProposalPreviewFloorPlan,
  createProposalSummary,
  createReconstructionReview,
  restoreOpeningReviewValues,
  stableJson,
} from './reconstructionPresentation';
import type {
  NumericProposalField,
  ProvenanceRecord,
  ReconstructionProposal,
} from './reconstructionTypes';

const provenance: ProvenanceRecord = {
  assumptionIds: [],
  confidence: 0.9,
  derivationKind: 'DIRECT_EVIDENCE',
  humanOverrideStatus: 'NONE',
  reasoningSummary: 'Deterministic test provenance.',
  sourceEvidenceIds: ['evidence-room'],
  warnings: [],
};

function numeric(value: number | null): NumericProposalField {
  return {
    alternatives: [],
    provenance,
    resolved: value !== null,
    value,
  };
}

function proposalFixture(): ReconstructionProposal {
  return {
    version: '1.0',
    metadata: {
      algorithmVersion: 'phase-4b-deterministic-1',
      generatedAt: '2026-07-16T00:00:00Z',
      proposalId: 'proposal-test',
      proposalSchemaVersion: '1.0',
      sourceEvidenceVersion: '1.0',
      sourceFilename: 'plan.pdf',
    },
    sourceEvidenceSummary: { rooms: 2 },
    unitReconciliation: {
      canonicalUnit: 'mm',
      confidence: 0.99,
      conversionFactorToMm: 1,
      selectedSourceUnit: 'mm',
      warnings: [],
    },
    coordinateSystem: {
      originAnchorRoomId: 'room-resolved',
      originDescription: 'Test anchor',
      planUnit: 'mm',
      provisionalScaleXMmPerNormalizedUnit: numeric(10000),
      provisionalScaleYMmPerNormalizedUnit: numeric(10000),
      warnings: [],
      xAxis: 'IMAGE_RIGHT',
      yAxis: 'IMAGE_DOWN',
    },
    rooms: [
      {
        confidence: 0.95,
        dimensions: {
          orientationResolved: true,
          rawEvidence: ['4000 X 3000'],
          selectedDepthMm: numeric(3000),
          selectedWidthMm: numeric(4000),
          sideAMm: numeric(4000),
          sideBMm: numeric(3000),
        },
        id: 'room-resolved',
        identityWarnings: [],
        normalizedLabel: {
          alternatives: [],
          provenance,
          resolved: true,
          value: 'living',
        },
        placement: {
          alternatives: [],
          rotationDegrees: numeric(0),
          xMm: numeric(0),
          yMm: numeric(0),
        },
        rawLabels: ['LIVING'],
        requiredForPromotion: true,
        sourceEvidenceIds: ['evidence-room'],
        status: 'RESOLVED',
      },
      {
        confidence: 0.7,
        dimensions: {
          orientationResolved: false,
          rawEvidence: ['2000 X 2000'],
          selectedDepthMm: numeric(null),
          selectedWidthMm: numeric(null),
          sideAMm: numeric(2000),
          sideBMm: numeric(2000),
        },
        id: 'room-unresolved',
        identityWarnings: [],
        normalizedLabel: {
          alternatives: [],
          provenance,
          resolved: true,
          value: 'dress',
        },
        placement: {
          alternatives: [],
          rotationDegrees: numeric(null),
          xMm: numeric(null),
          yMm: numeric(null),
        },
        rawLabels: ['DRESS'],
        requiredForPromotion: false,
        sourceEvidenceIds: ['evidence-dress'],
        status: 'UNRESOLVED',
      },
    ],
    circulationCandidates: [],
    constraints: [],
    walls: [
      {
        classification: 'EXTERIOR',
        confidence: 0.7,
        end: { x: 4000, y: 0 },
        heightMm: numeric(3000),
        id: 'wall-valid',
        provenance,
        sourceRoomCandidateIds: ['room-resolved'],
        start: { x: 0, y: 0 },
        status: 'RESOLVED',
        thicknessMm: numeric(150),
        warnings: [],
      },
      {
        classification: 'UNRESOLVED',
        confidence: 0.2,
        end: { x: 0, y: 0 },
        heightMm: numeric(null),
        id: 'wall-invalid',
        provenance,
        sourceRoomCandidateIds: [],
        start: { x: 0, y: 0 },
        status: 'UNRESOLVED',
        thicknessMm: numeric(null),
        warnings: [],
      },
    ],
    openings: [
      {
        associatedRoomCandidateIds: ['room-resolved'],
        code: 'D1',
        confidence: 0.95,
        heightMm: numeric(null),
        id: 'opening-required',
        kind: 'door',
        offsetMm: numeric(null),
        parentWallCandidates: [
          { rank: 1, reasons: ['test'], score: 0.98, wallCandidateId: 'wall-valid' },
        ],
        provenance,
        requiredForPromotion: true,
        selectedParentWallId: 'wall-valid',
        sillHeightMm: numeric(null),
        status: 'AMBIGUOUS',
        warnings: [],
        widthMm: numeric(null),
      },
    ],
    adjacencies: [],
    diagnostics: [
      {
        code: 'OPENING_DIMENSIONS_UNRESOLVED',
        entityId: 'opening-required',
        message: 'Opening is incomplete.',
        severity: 'BLOCKING',
      },
    ],
    status: 'REVIEW_REQUIRED',
  };
}

describe('reconstruction presentation boundary', () => {
  it('summarizes resolved, unresolved, required, and blocking state', () => {
    expect(createProposalSummary(proposalFixture())).toEqual({
      blockingDiagnosticCount: 1,
      openingCount: 1,
      requiredOpeningCount: 1,
      resolvedRoomCount: 1,
      roomCount: 2,
      unresolvedRoomCount: 1,
      wallCount: 2,
    });
  });

  it('adapts only finite resolved geometry into an overview-only FloorPlan', () => {
    const preview = createProposalPreviewFloorPlan(proposalFixture());

    expect(preview.units).toBe('mm');
    expect(preview.rooms.map((room) => room.id)).toEqual(['room-resolved']);
    expect(preview.walls.map((wall) => wall.id)).toEqual(['wall-valid']);
    expect(preview.doors).toEqual([]);
    expect(preview.diagnostics[0]?.code).toBe('UNVALIDATED_PROPOSAL_PREVIEW');
  });

  it('does not mutate frozen Sample or Golden while adapting a proposal', () => {
    const goldenBefore = JSON.stringify(goldenApartment);
    const sampleBefore = JSON.stringify(sampleApartment);

    createProposalPreviewFloorPlan(proposalFixture());

    expect(JSON.stringify(goldenApartment)).toBe(goldenBefore);
    expect(JSON.stringify(sampleApartment)).toBe(sampleBefore);
    expect(goldenApartment.rooms).toHaveLength(27);
    expect(goldenApartment.walls).toHaveLength(54);
  });

  it('builds a separate explicit review with human opening overrides', () => {
    const proposal = proposalFixture();
    const before = JSON.stringify(proposal);
    const review = createReconstructionReview(
      proposal,
      {
        acceptProposal: true,
        acceptWallEstimates: true,
        openingValues: {
          'opening-required': {
            offsetMm: '200',
            widthMm: '900',
            heightMm: '2100',
            sillHeightMm: '0',
          },
        },
        rejectedCandidateIds: new Set(),
      },
      '2026-07-16T00:00:00Z',
    );

    expect(review.status).toBe('ACCEPTED');
    expect(review.decisions.map((decision) => decision.kind)).toEqual([
      'ACCEPT_PROPOSAL',
      'ACCEPT_ESTIMATE',
      'OVERRIDE_NUMERIC',
      'OVERRIDE_NUMERIC',
      'OVERRIDE_NUMERIC',
      'OVERRIDE_NUMERIC',
    ]);
    expect(review.decisions.at(-1)?.numericValue).toBe(0);
    expect(review.decisions.find((item) => item.targetField === 'widthMm')?.numericValue).toBe(900);
    expect(review.decisions.find((item) => item.targetField === 'sillHeightMm')?.numericValue).toBe(0);
    expect(JSON.stringify(proposal)).toBe(before);
  });

  it('keeps an unaccepted review in DRAFT state', () => {
    const review = createReconstructionReview(
      proposalFixture(),
      {
        acceptProposal: false,
        acceptWallEstimates: false,
        openingValues: {},
        rejectedCandidateIds: new Set(['opening-optional']),
      },
      '2026-07-16T00:00:00Z',
    );

    expect(review.status).toBe('DRAFT');
    expect(review.decisions).toHaveLength(1);
    expect(review.decisions[0]?.kind).toBe('REJECT_CANDIDATE');
  });

  it('serializes human room placement as deterministic numeric review decisions', () => {
    const review = createReconstructionReview(
      proposalFixture(),
      {
        acceptProposal: false,
        acceptWallEstimates: false,
        openingValues: {},
        rejectedCandidateIds: new Set(),
        roomPlacements: {
          'room-unresolved': {
            xMm: 1250,
            yMm: 2750,
            widthMm: 2000,
            depthMm: 2000,
            rotationDegrees: 90,
          },
        },
      },
      '2026-07-31T00:00:00Z',
    );

    expect(review.decisions).toEqual([
      expect.objectContaining({
        id: 'override-room-unresolved-xMm',
        targetField: 'xMm',
        numericValue: 1250,
      }),
      expect.objectContaining({
        id: 'override-room-unresolved-yMm',
        targetField: 'yMm',
        numericValue: 2750,
      }),
      expect.objectContaining({
        id: 'override-room-unresolved-widthMm',
        targetField: 'widthMm',
        numericValue: 2000,
      }),
      expect.objectContaining({
        id: 'override-room-unresolved-depthMm',
        targetField: 'depthMm',
        numericValue: 2000,
      }),
      expect.objectContaining({
        id: 'override-room-unresolved-rotationDegrees',
        targetField: 'rotationDegrees',
        numericValue: 90,
      }),
    ]);
  });

  it('keeps human-traced rooms and openings separate and deterministically sorted', () => {
    const review = createReconstructionReview(
      proposalFixture(),
      {
        acceptProposal: false,
        acceptWallEstimates: false,
        openingValues: {},
        rejectedCandidateIds: new Set(),
        roomAdditions: [
          { id: 'manual-room-002', name: 'Balcony', xMm: 10, yMm: 20, widthMm: 30, depthMm: 40 },
          { id: 'manual-room-001', name: 'Utility', xMm: 50, yMm: 60, widthMm: 70, depthMm: 80 },
        ],
        openingAdditions: [
          { id: 'manual-opening-001', kind: 'door', code: null, wallId: 'wall-valid', offsetMm: 100, widthMm: 900, heightMm: 2100, sillHeightMm: 0 },
        ],
      },
      '2026-07-31T00:00:00Z',
    );

    expect(review.roomAdditions.map((room) => room.id)).toEqual([
      'manual-room-001',
      'manual-room-002',
    ]);
    expect(review.openingAdditions[0]?.kind).toBe('door');
  });

  it('serializes exported JSON with stable key ordering and a final newline', () => {
    expect(stableJson({ zebra: 1, alpha: { delta: 2, beta: 3 } })).toBe(
      '{\n  "alpha": {\n    "beta": 3,\n    "delta": 2\n  },\n  "zebra": 1\n}\n',
    );
  });

  it('restores opening overrides without mistaking saved room widths for openings', () => {
    const proposal = proposalFixture();
    const opening = proposal.openings[0];
    const restored = restoreOpeningReviewValues(proposal, [
      { id: 'room-width', kind: 'OVERRIDE_NUMERIC', targetEntityId: proposal.rooms[0].id, targetField: 'widthMm', numericValue: 4000, note: 'Room size' },
      { id: 'door-width', kind: 'OVERRIDE_NUMERIC', targetEntityId: opening.id, targetField: 'widthMm', numericValue: 950, note: 'Reviewed door size' },
    ]);
    expect(restored).not.toHaveProperty(proposal.rooms[0].id);
    expect(restored[opening.id].widthMm).toBe('950');
    expect(Object.values(restored[opening.id]).every((value) => typeof value === 'string')).toBe(true);
    expect(() => createReconstructionReview(proposal, { acceptProposal: false, acceptWallEstimates: false, openingValues: restored, rejectedCandidateIds: new Set() }, proposal.metadata.generatedAt)).not.toThrow();
  });
});
