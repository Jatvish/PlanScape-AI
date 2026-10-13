import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { FloorPlan } from '../domain/floorPlan';
import { sampleApartment } from '../fixtures/sampleApartment';
import { openingPlacementError } from './blueprintOpeningReview';
import { openingWithReferenceWidth } from './graphicalOpeningPlacement';
import { OpeningPlacementDraftReview } from './OpeningPlacementDraftReview';
import type { ReviewedOpeningAddition } from './reconstructionTypes';

const plan: FloorPlan = { ...sampleApartment, walls: [{ id: 'wall', start: [0, 0], end: [4000, 0], height: 3000, thickness: 150 }] };
const drawn: ReviewedOpeningAddition = { id: 'reviewed', sourceOpeningCandidateId: 'opening-D1', kind: 'door', code: 'D1', wallId: 'wall', offsetMm: 1000, widthMm: 920, heightMm: 2100, sillHeightMm: 0 };
const props = { drawn, plan, others: [], useReference: false, onWidthChoice: vi.fn(), onConfirm: vi.fn(), onRedraw: vi.fn(), onCancel: vi.fn() };

describe('reviewed jamb placement drafts', () => {
  it('changes width around the measured centre while preserving links, IDs and heights', () => {
    const snapshot = JSON.stringify(drawn);
    const changed = openingWithReferenceWidth(drawn, 900);
    expect(changed).toEqual({ ...drawn, offsetMm: 1010, widthMm: 900 });
    expect(openingPlacementError(changed, plan, [])).toBeNull();
    expect(JSON.stringify(drawn)).toBe(snapshot);
  });
  it('does not clamp invalid source widths and retains overlap/height validation', () => {
    expect(openingPlacementError(openingWithReferenceWidth(drawn, 5000), plan, [])).not.toBeNull();
    expect(openingPlacementError(openingWithReferenceWidth(drawn, NaN), plan, [])).not.toBeNull();
    expect(openingPlacementError(openingWithReferenceWidth(drawn, 1000), plan, [{ ...drawn, id: 'other', offsetMm: 1930 }])).toContain('overlaps');
    expect(openingPlacementError({ ...drawn, heightMm: 3100 }, plan, [])).toContain('above the wall');
  });
  it('requires explicit confirmation and displays drawn/reference disagreement', () => {
    const markup = renderToStaticMarkup(createElement(OpeningPlacementDraftReview, { ...props, referenceWidthMm: 900 }));
    expect(markup).toContain('Drawing span: 920 mm');
    expect(markup).toContain('Reference width: 900 mm');
    expect(markup).toContain('Difference from drawing: 20 mm');
    expect(markup).toContain('Confirm placement');
    expect(markup).toContain('Redraw edges');
    expect(markup).toContain('Discard draft');
    expect(props.onConfirm).not.toHaveBeenCalled();
  });
  it('disables confirmation for invalid placement and does not invent a reference size', () => {
    const markup = renderToStaticMarkup(createElement(OpeningPlacementDraftReview, { ...props, drawn: { ...drawn, widthMm: 5000 } }));
    expect(markup).toContain('past the end');
    expect(markup).toContain('disabled');
    expect(markup).not.toContain('Use reference width');
  });
});
