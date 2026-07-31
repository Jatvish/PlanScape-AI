import { describe, expect, it } from 'vitest';

import type { ArchitecturalEvidence } from './evidenceTypes';
import {
  createChatGptPromptExport,
  createChatGptPromptText,
  createManualImportExports,
  createRepairChatGptPromptText,
  createValidationErrorExports,
  formatNormalizationRule,
  manualImportToEvidenceResponse,
  parseManualImportFailure,
  parseManualImportResponse,
  parseManualPromptPackage,
  stableJson,
  type ManualImportResponse,
} from './manualEvidenceImport';

const evidence = {
  version: '1.0',
  source: { filename: 'concierge-plan.pdf', sourceType: 'pdf', pages: [] },
  drawing: {
    title: null,
    confidence: 0.5,
    scaleAnnotations: [],
    uncertaintyReasons: ['Synthetic test fixture.'],
  },
  units: {
    detectedUnit: 'unknown',
    confidence: 0,
    sourceEvidenceDescription: 'No supported dimension evidence in this test fixture.',
    uncertaintyReasons: ['Unknown in test fixture.'],
  },
  rooms: [],
  dimensions: [],
  openings: [],
  adjacencyCandidates: [],
  annotations: [],
  warnings: [],
  extractionMetadata: {
    provider: 'manual_json',
    modelIdentifier: 'operator-supplied',
    evidenceSchemaVersion: '1.0',
    pagesExtracted: 0,
  },
} satisfies ArchitecturalEvidence;

const rawJson = JSON.stringify(evidence);
const checksum = 'a'.repeat(64);
const importResponse: ManualImportResponse = {
  evidence,
  importMetadata: {
    importMethod: 'manual_json',
    importedFilename: 'evidence.json',
    importTimestamp: '2026-07-17T10:00:00Z',
    evidenceSchemaVersion: '1.0',
    normalizationOccurred: false,
    normalizationRules: [],
    normalizationWarning: null,
    normalizedJsonSha256: checksum,
    operatorNote: 'Customer approved manual processing.',
    originalSourcePlanFilename: 'concierge-plan.pdf',
    rawJsonSha256: checksum,
    canonicalEvidenceSha256: checksum,
  },
  rawJson,
  warnings: [],
};

describe('manual evidence import helpers', () => {
  it('parses a strict manual-origin response and adapts it to the existing review flow', () => {
    const parsed = parseManualImportResponse(importResponse);
    const adapted = manualImportToEvidenceResponse(parsed);

    expect(parsed.importMetadata.importMethod).toBe('manual_json');
    expect(adapted.evidence).toBe(parsed.evidence);
    expect(adapted.evaluation).toBeNull();
    expect(adapted.savedOutputPath).toBeNull();
  });

  it('rejects a response that relabels automated evidence as a manual import', () => {
    expect(() => parseManualImportResponse({
      ...importResponse,
      evidence: {
        ...evidence,
        extractionMetadata: { ...evidence.extractionMetadata, provider: 'mock' },
      },
    })).toThrow('invalid manual import response');
  });

  it('exports canonical evidence, exact raw JSON, and provenance separately', () => {
    const exports = createManualImportExports(importResponse);

    expect(exports.map((item) => item.filename)).toEqual([
      'concierge-plan-validated-architectural-evidence.json',
      'concierge-plan-original-manual-import.json',
      'concierge-plan-manual-import-metadata.json',
    ]);
    expect(exports[1]?.content).toBe(rawJson);
    expect(JSON.parse(exports[0]?.content ?? '')).toEqual(evidence);
    expect(JSON.parse(exports[2]?.content ?? '')).toEqual(importResponse.importMetadata);
  });

  it('keeps malformed original text while exporting validated canonical evidence', () => {
    const malformedRaw = '```json\n{"printedDimensions":"17\'6" x 13\'0""}\n```';
    const normalizedImport: ManualImportResponse = {
      ...importResponse,
      rawJson: malformedRaw,
      importMetadata: {
        ...importResponse.importMetadata,
        normalizationOccurred: true,
        normalizationRules: [
          'MARKDOWN_FENCE_REMOVED',
          'UNESCAPED_INCH_MARKS_ESCAPED',
        ],
        normalizationWarning: 'Syntax was repaired; accuracy was not verified.',
        normalizedJsonSha256: 'b'.repeat(64),
      },
    };

    const parsed = parseManualImportResponse(normalizedImport);
    const exports = createManualImportExports(parsed);

    expect(exports[1]?.content).toBe(malformedRaw);
    expect(JSON.parse(exports[0]?.content ?? '')).toEqual(evidence);
    expect(parsed.importMetadata.normalizationOccurred).toBe(true);
    expect(formatNormalizationRule('UNESCAPED_INCH_MARKS_ESCAPED')).toContain(
      'architectural inch marks',
    );
    expect(formatNormalizationRule(
      'ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED',
    )).toContain('Unicode primes');
  });

  it('parses and exports safe field-level validation diagnostics', () => {
    const failureBody = {
      code: 'MANUAL_EVIDENCE_INVALID',
      message: 'Manual evidence JSON failed strict validation.',
      errors: [{
        path: 'version',
        code: 'WRONG_SCHEMA_VERSION',
        message: 'Input should be 1.0.',
        invalidValueSummary: 'string(length=3)',
      }],
      validationErrorSummary: 'version [WRONG_SCHEMA_VERSION]: Input should be 1.0.',
      repairPrompt: 'Return corrected JSON only.',
    };
    const failure = parseManualImportFailure(failureBody);

    expect(failure?.errors[0]?.path).toBe('version');
    expect(createValidationErrorExports(failure!)).toHaveLength(2);
    expect(parseManualImportFailure({ detail: failureBody })).toEqual(failure);
    expect(parseManualImportFailure({
      ...failureBody,
      code: 'SIMPLE_EVIDENCE_INVALID',
    })?.code).toBe('SIMPLE_EVIDENCE_INVALID');
  });

  it('creates one compact plain-text SimpleArchitecturalEvidence prompt', () => {
    const promptPackage = parseManualPromptPackage({
      packageVersion: '1.0',
      promptVersion: 'simple-architectural-evidence-v1',
      promptText: 'Return one SimpleArchitecturalEvidence JSON object only.',
      correctionPromptTemplate: 'Correct these validation errors and return JSON only.',
      pdfToImageGuidance: 'Render every PDF page to an image before visual review.',
    });
    const copied = createChatGptPromptText(promptPackage);
    const downloaded = createChatGptPromptExport(promptPackage);

    expect(copied).toBe('Return one SimpleArchitecturalEvidence JSON object only.\n');
    expect(copied).not.toContain('ArchitecturalEvidence 1.0');
    expect(copied).not.toContain('JSON Schema');
    expect(downloaded).toEqual({
      filename: 'planscape-chatgpt-prompt.txt',
      content: copied,
      mediaType: 'text/plain',
    });
  });

  it('combines repair instructions with the same compact external prompt', () => {
    const promptPackage = parseManualPromptPackage({
      packageVersion: '1.0',
      promptVersion: 'simple-architectural-evidence-v1',
      promptText: 'Return one SimpleArchitecturalEvidence JSON object only.',
      correctionPromptTemplate: 'Correct these validation errors and return JSON only.',
      pdfToImageGuidance: 'Render every PDF page to an image before visual review.',
    });
    const repaired = createRepairChatGptPromptText(
      promptPackage,
      'confidence [UNKNOWN_FIELD]: Field is not allowed.',
    );

    expect(repaired).toContain('Return one SimpleArchitecturalEvidence JSON object only.');
    expect(repaired).toContain('confidence [UNKNOWN_FIELD]');
    expect(repaired).toContain('complete corrected SimpleArchitecturalEvidence JSON object');
  });

  it('keeps stable JSON formatting for evidence and metadata exports', () => {
    expect(stableJson({ z: 1, a: { y: 2, b: 3 } })).toBe(
      '{\n  "a": {\n    "b": 3,\n    "y": 2\n  },\n  "z": 1\n}\n',
    );
  });
});
