import { describe, expect, it } from 'vitest';

import {
  parsePromotionResult,
  parseReviewedProposalPreview,
  type PromotionResult,
} from './reconstructionTypes';
import { createCandidatePlanEntry } from './candidatePlan';

const result: PromotionResult = {
  candidate: {
    version: '1.0',
    units: 'mm',
    building: { name: 'Candidate', defaultCeilingHeight: 3000 },
    source: {
      kind: 'pdf',
      scaleStatus: 'estimated',
      filename: 'plan.pdf',
      scaleEvidence: 'Reviewed proposal constraints.',
    },
    rooms: [
      {
        id: 'room',
        name: 'Room',
        polygon: [[0, 0], [4000, 0], [4000, 3000], [0, 3000]],
        floorElevation: 0,
      },
    ],
    walls: [
      { id: 'wall', start: [0, 0], end: [4000, 0], thickness: 150, height: 3000 },
    ],
    doors: [],
    wallOpenings: [],
    windows: [],
    vents: [],
    diagnostics: [],
  },
  manifest: {
    version: '1.0',
    acceptedAssumptionIds: ['wall-default-height-mm'],
    candidateId: 'candidate-test',
    confidence: 0.75,
    excludedEntityIds: [],
    promotedAt: '2026-07-16T00:00:00Z',
    proposalId: 'proposal-test',
    reviewId: 'review-test',
    sourceEvidenceFilename: 'plan.pdf',
  },
};

describe('promoted candidate catalog adapter', () => {
  it('keeps a candidate without reviewed doors overview-only', () => {
    const entry = createCandidatePlanEntry(result);

    expect(entry.id).toBe('candidate');
    expect(entry.floorPlan).toBe(result.candidate);
    expect(entry.bounds).toMatchObject({ width: 4000, depth: 3000 });
    expect(entry.firstPersonEnabled).toBe(false);
    expect(entry.playerSpawns).toEqual([]);
  });

  it('enables validated spatial-start first person only after a reviewed door exists', () => {
    const entry = createCandidatePlanEntry({
      ...result,
      candidate: {
        ...result.candidate,
        doors: [
          {
            id: 'door-reviewed',
            wallId: 'wall',
            offset: 1000,
            width: 900,
            height: 2100,
            sillHeight: 0,
          },
        ],
      },
    });

    expect(entry.firstPersonEnabled).toBe(true);
    expect(entry.playerSpawns).toEqual([]);
  });

  it('also enables first person for a reviewed pass-through wall opening', () => {
    const entry = createCandidatePlanEntry({
      ...result,
      candidate: {
        ...result.candidate,
        wallOpenings: [
          {
            id: 'opening-reviewed',
            wallId: 'wall',
            offset: 1000,
            width: 900,
            height: 2100,
            sillHeight: 0,
          },
        ],
      },
    });

    expect(entry.firstPersonEnabled).toBe(true);
  });

  it('rejects an empty promoted candidate before viewer state can crash', () => {
    expect(() => parsePromotionResult({
      ...result,
      candidate: {
        ...result.candidate,
        rooms: [],
        walls: [],
      },
    })).toThrow('The API returned an invalid promoted candidate.');
  });

  it('accepts a reviewed preview only when it contains renderable geometry', () => {
    expect(
      parseReviewedProposalPreview({
        floorPlan: result.candidate,
        diagnostics: [],
      }).floorPlan,
    ).toBe(result.candidate);
    expect(() =>
      parseReviewedProposalPreview({
        floorPlan: { ...result.candidate, walls: [] },
        diagnostics: [],
      }),
    ).toThrow('The API returned an invalid reviewed proposal preview.');
  });
});
