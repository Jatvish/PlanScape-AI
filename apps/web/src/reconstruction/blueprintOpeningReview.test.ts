import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { OpeningEvidence } from '../evidence/evidenceTypes';
import { sampleApartment } from '../fixtures/sampleApartment';
import { measuredOpeningMarker, openingEvidenceRegion, openingPlacementError, openingSuggestionName } from './blueprintOpeningReview';
import { openingFromWallSpan, snapPointToWall } from './graphicalOpeningPlacement';
import { OpeningSuggestionReview } from './OpeningSuggestionReview';
import type { ProposalOpening, ProposalRoom, ReviewedOpeningAddition } from './reconstructionTypes';

const suggestion = {
  id: 'suggestion', code: 'D1', kind: 'door', associatedRoomCandidateIds: ['living'],
  provenance: { sourceEvidenceIds: ['detected-door'] }, warnings: [], requiredForPromotion: true,
} as unknown as ProposalOpening;
const rooms = [{ id: 'living', normalizedLabel: { value: 'Living room' }, rawLabels: [] }] as unknown as ProposalRoom[];
const evidence = [{ id: 'detected-door', pageIndex: 0, approximateRegion: { x: 0.2, y: 0.3, width: 0.1, height: 0.2 } }] as OpeningEvidence[];
const wall = sampleApartment.walls[0];
const addition: ReviewedOpeningAddition = { id: 'measured', sourceOpeningCandidateId: 'suggestion', kind: 'door', code: 'D1', wallId: wall.id, offsetMm: 100, widthMm: 900, sillHeightMm: 0, heightMm: 2100 };

describe('drawing opening suggestions', () => {
  it('locates a symbol without turning its region into measured dimensions', () => {
    expect(openingEvidenceRegion(suggestion, evidence, 0)).toEqual(evidence[0].approximateRegion);
    expect(suggestion).not.toHaveProperty('widthMm');
  });
  it('does not put other-page symbols or missing regions on a drawing', () => {
    expect(openingEvidenceRegion(suggestion, evidence, 1)).toBeNull();
    expect(openingEvidenceRegion(suggestion, [], 0)).toBeNull();
  });
  it.each([NaN, -0.2, 1.2])('rejects invalid image bounds (%s)', (x) => {
    expect(openingEvidenceRegion(suggestion, [{ ...evidence[0], approximateRegion: { x, y: 0.3, width: 0.1, height: 0.2 } }], 0)).toBeNull();
  });
  it('names suggestions using room labels rather than internal wall IDs', () => {
    expect(openingSuggestionName(suggestion, rooms)).toBe('D1 · Door · Living room');
  });
  it('uses wall-relative geometry to locate a measured marker', () => {
    const marker = measuredOpeningMarker(addition, sampleApartment, 10000, 10000);
    expect(marker).not.toBeNull();
    expect(measuredOpeningMarker(addition, null, 10000, 10000)).toBeNull();
    expect(measuredOpeningMarker({ ...addition, widthMm: 100000 }, sampleApartment, 10000, 10000)).toBeNull();
  });
  it('retains suggestion and measured IDs when redrawing in either direction', () => {
    const a = snapPointToWall(wall.start, wall, 100)!;
    const b = snapPointToWall([wall.start[0] + 900, wall.start[1]], wall, 100)!;
    const result = openingFromWallSpan('new-id', { kind: 'door', code: 'D1', bottomMm: 0, topMm: 2100, sourceOpeningCandidateId: 'suggestion', reviewedOpeningId: 'measured' }, b, a);
    expect(result).toMatchObject({ id: 'measured', sourceOpeningCandidateId: 'suggestion', offsetMm: 0, widthMm: 900 });
  });
  it('rejects overflow, height, overlap and invalid edits', () => {
    expect(openingPlacementError(addition, sampleApartment, [])).toBeNull();
    expect(openingPlacementError({ ...addition, widthMm: 100000 }, sampleApartment, [])).toContain('end of the wall');
    expect(openingPlacementError({ ...addition, heightMm: 100000 }, sampleApartment, [])).toContain('above the wall');
    expect(openingPlacementError(addition, sampleApartment, [{ ...addition, id: 'other' }])).toContain('overlaps');
    expect(openingPlacementError({ ...addition, offsetMm: NaN }, sampleApartment, [])).toContain('positive');
  });
  it('keeps unavailable heights blank and required suggestions non-skippable', () => {
    const markup = renderToStaticMarkup(createElement(OpeningSuggestionReview, {
      openings: [suggestion], rooms, additions: [], selectedId: suggestion.id, rejectedIds: new Set<string>(), floorPlan: null, calibrated: false, preparingWalls: false,
      onSelect: vi.fn(), onBegin: vi.fn(), onChange: vi.fn(), onToggleRejected: vi.fn(), onPrepareWalls: vi.fn(),
    }));
    expect(markup).toContain('Living room');
    expect(markup).toContain('value=""');
    expect(markup).toContain('Required connection');
    expect(markup).not.toContain('Ignore incorrect suggestion');
    expect(markup).toContain('disabled');
  });
  it('shows compatible source suggestions without filling or applying them automatically', () => {
    const markup = renderToStaticMarkup(createElement(OpeningSuggestionReview, {
      openings: [suggestion], rooms, additions: [], selectedId: suggestion.id, rejectedIds: new Set<string>(), floorPlan: sampleApartment, calibrated: true, preparingWalls: false,
      openingEvidence: [{ ...evidence[0], kind: 'door', normalizedCode: 'D1', rawArchitecturalCode: 'D1' }],
      textEvidence: { dimensions: [], annotations: [{ id: 'schedule', pageIndex: 0, evidenceBasis: ['VISIBLE_TEXT'], rawText: 'Door D1: width 900 mm; height 2100 mm' }] },
      onSelect: vi.fn(), onBegin: vi.fn(), onChange: vi.fn(), onToggleRejected: vi.fn(), onPrepareWalls: vi.fn(), pageIndex: 0,
    }));
    expect(markup).toContain('900 mm');
    expect(markup).toContain('Unknown');
    expect(markup).toContain('Copy available sizes');
    expect(markup.match(/value=""/gu)).toHaveLength(3);
  });
  it('requires the opening’s source page for its calibrated drawing placement', () => {
    const markup = renderToStaticMarkup(createElement(OpeningSuggestionReview, {
      openings: [suggestion], rooms, additions: [], selectedId: suggestion.id, rejectedIds: new Set<string>(), floorPlan: sampleApartment, calibrated: true, preparingWalls: false,
      openingEvidence: evidence, pageIndex: 1,
      onSelect: vi.fn(), onBegin: vi.fn(), onChange: vi.fn(), onToggleRejected: vi.fn(), onPrepareWalls: vi.fn(),
    }));
    expect(markup).toContain('another source page');
    expect(markup).toMatch(/<button disabled=""[^>]*>Mark its two edges/u);
  });
});
