import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { sampleApartment } from '../fixtures/sampleApartment';
import { ReviewedOpeningEditor } from './ReviewedOpeningEditor';

describe('reviewed structural opening editor', () => {
  it('requires reviewed wall geometry before opening entry', () => {
    const markup = renderToStaticMarkup(createElement(ReviewedOpeningEditor, {
      activePlacement: null,
      floorPlan: null,
      generatingWalls: false,
      onBeginPlacement: vi.fn(),
      onCancelPlacement: vi.fn(),
      onGenerateWalls: vi.fn(),
      openings: [],
      onOpeningsChange: vi.fn(),
      onOpenPreview: vi.fn(),
      previewError: null,
    }));

    expect(markup).toContain('Generate walls now');
    expect(markup).not.toContain('Add reviewed opening');
  });

  it('offers every supported opening kind against deterministic walls', () => {
    const markup = renderToStaticMarkup(createElement(ReviewedOpeningEditor, {
      activePlacement: null,
      floorPlan: sampleApartment,
      generatingWalls: false,
      onBeginPlacement: vi.fn(),
      onCancelPlacement: vi.fn(),
      onGenerateWalls: vi.fn(),
      openings: [],
      onOpeningsChange: vi.fn(),
      onOpenPreview: vi.fn(),
      previewError: null,
    }));

    expect(markup).toContain('Add doors, wall openings, windows, vents, and balcony railings');
    expect(markup).toContain('value="door"');
    expect(markup).toContain('value="wall_opening"');
    expect(markup).toContain('value="window"');
    expect(markup).toContain('value="vent"');
    expect(markup).toContain('value="balcony_railing"');
    expect(markup).toContain('deterministic wall segments are ready');
    expect(markup).toContain('Open reviewed 3D preview');
    expect(markup).toContain('Place door on blueprint');
    expect(markup).toContain('Printed plan code (optional)');
    expect(markup).toContain('D1, W2, or V1');
  });
});
