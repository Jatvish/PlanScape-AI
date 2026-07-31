import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { SimpleEvidenceImportPanel } from './SimpleEvidenceImportPanel';

describe('SimpleEvidenceImportPanel presentation', () => {
  it('makes the compact ChatGPT workflow primary', () => {
    const markup = renderToStaticMarkup(createElement(SimpleEvidenceImportPanel, {
      apiBaseUrl: '',
      onClear: vi.fn(),
      onImported: vi.fn(),
    }));

    expect(markup).toContain('Recommended concierge workflow');
    expect(markup).toContain('Copy ChatGPT Prompt');
    expect(markup).toContain('Download ChatGPT Prompt');
    expect(markup).toContain('Paste ChatGPT JSON');
    expect(markup).toContain('SimpleArchitecturalEvidence JSON');
    expect(markup).toContain('Validate and import');
    expect(markup).not.toContain('Paste ArchitecturalEvidence JSON');
  });

  it('shows all guidance and the two-stage validation warning', () => {
    const markup = renderToStaticMarkup(createElement(SimpleEvidenceImportPanel, {
      apiBaseUrl: '',
      onClear: vi.fn(),
      onImported: vi.fn(),
    }));

    for (let step = 1; step <= 10; step += 1) {
      expect(markup).toContain(`Step ${step}`);
    }
    expect(markup).toContain('PlanScape does not trust AI output automatically.');
    expect(markup).toContain('validated before deterministic canonical mapping');
    expect(markup).toContain('reviewed before reconstruction');
    expect(markup).toContain('does not expose PlanScape’s internal ArchitecturalEvidence schema');
  });
});
