import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { sampleApartment } from '../fixtures/sampleApartment';
import { ReviewedOpeningEditor } from './ReviewedOpeningEditor';

describe('reviewed structural opening editor', () => {
  it('requires reviewed wall geometry before opening entry', () => {
    const markup = renderToStaticMarkup(createElement(ReviewedOpeningEditor, {
      floorPlan: null,
      openings: [],
      onOpeningsChange: vi.fn(),
    }));

    expect(markup).toContain('Open the reviewed 3D preview first');
    expect(markup).not.toContain('Add reviewed opening');
  });

  it('offers every supported opening kind against deterministic walls', () => {
    const markup = renderToStaticMarkup(createElement(ReviewedOpeningEditor, {
      floorPlan: sampleApartment,
      openings: [],
      onOpeningsChange: vi.fn(),
    }));

    expect(markup).toContain('Add doors, windows, and vents');
    expect(markup).toContain('value="door"');
    expect(markup).toContain('value="sliding_door"');
    expect(markup).toContain('value="window"');
    expect(markup).toContain('value="vent"');
    expect(markup).toContain(sampleApartment.walls[0].id);
    expect(markup).toContain('Add reviewed opening');
  });
});
