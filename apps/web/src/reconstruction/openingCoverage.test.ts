import { describe, expect, it } from 'vitest';
import type { OpeningEvidence } from '../evidence/evidenceTypes';
import { openingCoverage } from './openingCoverage';
import type { ProposalOpening, ReviewedOpeningAddition } from './reconstructionTypes';

const suggestions = [
  { id: 'a', code: 'W1', requiredForPromotion: false, provenance: { sourceEvidenceIds: ['p0-a'] } },
  { id: 'b', code: 'W1', requiredForPromotion: false, provenance: { sourceEvidenceIds: ['p1-b'] } },
  { id: 'required', code: 'D1', requiredForPromotion: true, provenance: { sourceEvidenceIds: ['p0-door'] } },
  { id: 'unknown', code: 'D1', requiredForPromotion: false, provenance: { sourceEvidenceIds: ['missing'] } },
] as unknown as ProposalOpening[];
const evidence = [
  { id: 'p0-a', pageIndex: 0, approximateRegion: { x: 0.2, y: 0.1, width: 0.1, height: 0.02 } },
  { id: 'p1-b', pageIndex: 1, approximateRegion: null },
  { id: 'p0-door', pageIndex: 0, approximateRegion: null },
] as OpeningEvidence[];
const additions = [{ id: 'measured-a', sourceOpeningCandidateId: 'a' }, { id: 'manual-door' }] as ReviewedOpeningAddition[];

describe('opening review coverage', () => {
  it('counts identities by source link, not repeated architectural codes', () => {
    expect(openingCoverage(suggestions, evidence, additions, new Set(['unknown']), 0)).toEqual({ onPage: 2, otherPages: 1, unknownPage: 1, missingRegions: 1, placed: 1, ignored: 1, pending: 2, requiredPending: 1, manuallyAdded: 1 });
  });
  it('reports other pages separately and never places their symbols on this page', () => {
    expect(openingCoverage(suggestions, evidence, additions, new Set(), 1)).toMatchObject({ onPage: 1, otherPages: 2, missingRegions: 1, unknownPage: 1 });
  });
  it('keeps rejected required suggestions unresolved even with an invalid retained link', () => {
    expect(openingCoverage(suggestions, evidence, [...additions, { ...additions[0], id: 'bad', sourceOpeningCandidateId: 'required' }], new Set(['required']), 0)).toMatchObject({ placed: 1, requiredPending: 1 });
  });
  it('does not turn an empty detector result into successful coverage', () => {
    expect(openingCoverage([], [], [], new Set(), 0)).toEqual({ onPage: 0, otherPages: 0, unknownPage: 0, missingRegions: 0, placed: 0, ignored: 0, pending: 0, requiredPending: 0, manuallyAdded: 0 });
  });
});
