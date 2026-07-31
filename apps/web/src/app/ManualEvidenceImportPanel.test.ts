import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type {
  ManualImportFailure,
  ManualImportResponse,
} from '../evidence/manualEvidenceImport';
import {
  ManualEvidenceImportPanel,
  ManualImportSuccess,
  ManualValidationErrors,
} from './ManualEvidenceImportPanel';

const failure: ManualImportFailure = {
  code: 'MANUAL_EVIDENCE_INVALID',
  message: 'Manual evidence JSON failed strict validation.',
  errors: [{
    path: 'rooms.0.confidence',
    code: 'VALUE_OUT_OF_RANGE',
    message: 'Input should be less than or equal to 1.',
    invalidValueSummary: 'number(2)',
  }],
  validationErrorSummary:
    'rooms.0.confidence [VALUE_OUT_OF_RANGE]: Input should be less than or equal to 1.',
  repairPrompt: 'Return corrected JSON only.',
};

const success = {
  evidence: {
    version: '1.0',
    source: { filename: 'customer-plan.pdf' },
  },
  importMetadata: {
    evidenceSchemaVersion: '1.0',
    canonicalEvidenceSha256: 'a'.repeat(64),
    normalizationOccurred: false,
    normalizationRules: [],
  },
} as unknown as ManualImportResponse;

const normalizedSuccess = {
  ...success,
  importMetadata: {
    ...success.importMetadata,
    normalizationOccurred: true,
    normalizationRules: [
      'MARKDOWN_FENCE_REMOVED',
      'UNESCAPED_INCH_MARKS_ESCAPED',
    ],
  },
} as unknown as ManualImportResponse;

describe('ManualEvidenceImportPanel presentation', () => {
  it('presents canonical import as a distinct advanced workflow', () => {
    const markup = renderToStaticMarkup(createElement(ManualEvidenceImportPanel, {
      apiBaseUrl: '',
      onClear: vi.fn(),
      onImported: vi.fn(),
    }));

    expect(markup).toContain('Import Internal ArchitecturalEvidence (Advanced)');
    expect(markup).toContain('accept=".json,application/json"');
    expect(markup).toContain('aria-label="Paste ArchitecturalEvidence JSON"');
    expect(markup).toContain('Validate and import');
    expect(markup).not.toContain('Copy ChatGPT Prompt');
    expect(markup).not.toContain('Step 1');
  });

  it('renders field paths, safe error codes, repair, and export actions', () => {
    const markup = renderToStaticMarkup(createElement(ManualValidationErrors, {
      failure,
      onCopyRepair: vi.fn(),
      onExport: vi.fn(),
      repairCopied: false,
    }));

    expect(markup).toContain('rooms.0.confidence');
    expect(markup).toContain('VALUE_OUT_OF_RANGE');
    expect(markup).toContain('Copy repair prompt');
    expect(markup).toContain('Export errors JSON');
    expect(markup).toContain('Export errors text');
    expect(markup.match(/rooms\.0\.confidence/g)).toHaveLength(1);
  });

  it('confirms when the repair prompt has been copied', () => {
    const markup = renderToStaticMarkup(createElement(ManualValidationErrors, {
      failure,
      onCopyRepair: vi.fn(),
      onExport: vi.fn(),
      repairCopied: true,
    }));

    expect(markup).toContain('Repair prompt copied');
  });

  it('renders provenance and all success exports after validation', () => {
    const markup = renderToStaticMarkup(createElement(ManualImportSuccess, {
      onExport: vi.fn(),
      response: success,
    }));

    expect(markup).toContain('Manual JSON imported');
    expect(markup).toContain('Canonical checksum');
    expect(markup).toContain('Export validated evidence');
    expect(markup).toContain('Export original JSON');
    expect(markup).toContain('Export import metadata');
    expect(markup).not.toContain('JSON formatting was repaired automatically.');
  });

  it('shows a calm notice and applied repairs for a normalized import', () => {
    const markup = renderToStaticMarkup(createElement(ManualImportSuccess, {
      onExport: vi.fn(),
      response: normalizedSuccess,
    }));

    expect(markup).toContain('JSON formatting was repaired automatically.');
    expect(markup).toContain('Review the imported evidence against the source floor plan.');
    expect(markup).toContain('Removed a Markdown code fence');
    expect(markup).toContain('Preserved unescaped architectural inch marks');
  });
});
