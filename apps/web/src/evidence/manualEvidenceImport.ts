import {
  parseEvidenceExtractionResponse,
  type ArchitecturalEvidence,
  type EvidenceExtractionResponse,
  type EvidenceWarning,
} from './evidenceTypes';

export interface ManualValidationIssue {
  readonly code: string;
  readonly invalidValueSummary: string | null;
  readonly message: string;
  readonly path: string;
}

export interface ManualImportFailure {
  readonly code: 'MANUAL_EVIDENCE_INVALID' | 'SIMPLE_EVIDENCE_INVALID';
  readonly errors: readonly ManualValidationIssue[];
  readonly message: string;
  readonly repairPrompt: string;
  readonly validationErrorSummary: string;
}

export interface ManualImportMetadata {
  readonly canonicalEvidenceSha256: string;
  readonly evidenceSchemaVersion: '1.0';
  readonly importMethod: 'manual_json';
  readonly importedFilename: string;
  readonly importTimestamp: string;
  readonly normalizationOccurred: boolean;
  readonly normalizationRules: readonly string[];
  readonly normalizationWarning: string | null;
  readonly normalizedJsonSha256: string;
  readonly operatorNote: string | null;
  readonly originalSourcePlanFilename: string | null;
  readonly rawJsonSha256: string;
}

export interface ManualImportResponse {
  readonly evidence: ArchitecturalEvidence;
  readonly importMetadata: ManualImportMetadata;
  readonly rawJson: string;
  readonly warnings: readonly EvidenceWarning[];
}

export interface ManualPromptPackage {
  readonly correctionPromptTemplate: string;
  readonly packageVersion: '1.0';
  readonly pdfToImageGuidance: string;
  readonly promptText: string;
  readonly promptVersion: string;
}

export interface TextExport {
  readonly content: string;
  readonly filename: string;
  readonly mediaType: 'application/json' | 'text/plain';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isSha256(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

export function parseManualImportResponse(value: unknown): ManualImportResponse {
  if (
    !isRecord(value) ||
    !isRecord(value.evidence) ||
    !isRecord(value.importMetadata) ||
    typeof value.rawJson !== 'string' ||
    !Array.isArray(value.warnings)
  ) {
    throw new TypeError('The API returned an invalid manual import response.');
  }
  const evidenceResponse = parseEvidenceExtractionResponse({
    evidence: value.evidence,
    evaluation: null,
    savedOutputPath: null,
    warnings: value.warnings,
  });
  const metadata = value.importMetadata;
  if (
    metadata.importMethod !== 'manual_json' ||
    metadata.evidenceSchemaVersion !== '1.0' ||
    typeof metadata.importedFilename !== 'string' ||
    typeof metadata.importTimestamp !== 'string' ||
    typeof metadata.normalizationOccurred !== 'boolean' ||
    !Array.isArray(metadata.normalizationRules) ||
    !metadata.normalizationRules.every((rule) => typeof rule === 'string') ||
    !isNullableString(metadata.normalizationWarning) ||
    !isNullableString(metadata.operatorNote) ||
    !isNullableString(metadata.originalSourcePlanFilename) ||
    !isSha256(metadata.rawJsonSha256) ||
    !isSha256(metadata.normalizedJsonSha256) ||
    !isSha256(metadata.canonicalEvidenceSha256) ||
    evidenceResponse.evidence.extractionMetadata.provider !== 'manual_json'
  ) {
    throw new TypeError('The API returned an invalid manual import response.');
  }
  return value as unknown as ManualImportResponse;
}

const NORMALIZATION_RULE_LABELS: Readonly<Record<string, string>> = {
  UTF8_BOM_REMOVED: 'Removed an invisible UTF-8 marker',
  MARKDOWN_FENCE_REMOVED: 'Removed a Markdown code fence',
  SURROUNDING_COMMENTARY_REMOVED: 'Removed brief text around the JSON object',
  SMART_JSON_DELIMITERS_NORMALIZED: 'Normalized smart JSON quotation marks',
  ASCII_ARCHITECTURAL_MEASUREMENT_PRIMES_NORMALIZED:
    'Converted unambiguous architectural measurement punctuation to Unicode primes',
  UNESCAPED_INCH_MARKS_ESCAPED: 'Preserved unescaped architectural inch marks',
  VISIBLE_QUOTE_SYMBOL_ESCAPED: 'Preserved a visible quotation-mark symbol',
  TRAILING_COMMAS_REMOVED: 'Removed trailing commas',
};

export function formatNormalizationRule(rule: string): string {
  return NORMALIZATION_RULE_LABELS[rule] ?? rule.toLowerCase().replaceAll('_', ' ');
}

export function parseManualImportFailure(value: unknown): ManualImportFailure | null {
  const candidate = isRecord(value) && isRecord(value.detail) ? value.detail : value;
  if (
    !isRecord(candidate) ||
    !['MANUAL_EVIDENCE_INVALID', 'SIMPLE_EVIDENCE_INVALID'].includes(
      String(candidate.code),
    ) ||
    typeof candidate.message !== 'string' ||
    typeof candidate.validationErrorSummary !== 'string' ||
    typeof candidate.repairPrompt !== 'string' ||
    !Array.isArray(candidate.errors)
  ) {
    return null;
  }
  const validErrors = candidate.errors.every(
    (error) =>
      isRecord(error) &&
      typeof error.path === 'string' &&
      typeof error.code === 'string' &&
      typeof error.message === 'string' &&
      isNullableString(error.invalidValueSummary),
  );
  return validErrors ? candidate as unknown as ManualImportFailure : null;
}

export function parseManualPromptPackage(value: unknown): ManualPromptPackage {
  if (
    !isRecord(value) ||
    value.packageVersion !== '1.0' ||
    typeof value.promptVersion !== 'string' ||
    typeof value.promptText !== 'string' ||
    typeof value.correctionPromptTemplate !== 'string' ||
    typeof value.pdfToImageGuidance !== 'string'
  ) {
    throw new TypeError('The API returned an invalid manual prompt package.');
  }
  return value as unknown as ManualPromptPackage;
}

function sortJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonValue);
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortJsonValue(value[key])]),
    );
  }
  return value;
}

export function stableJson(value: unknown): string {
  return `${JSON.stringify(sortJsonValue(value), null, 2)}\n`;
}

export function createChatGptPromptText(promptPackage: ManualPromptPackage): string {
  return `${promptPackage.promptText.trim()}\n`;
}

export function createRepairChatGptPromptText(
  promptPackage: ManualPromptPackage,
  repairPrompt: string,
): string {
  return [
    createChatGptPromptText(promptPackage).trimEnd(),
    '',
    'Correct the previous response using these PlanScape validation errors:',
    '',
    repairPrompt.trim(),
    '',
    'Return the complete corrected SimpleArchitecturalEvidence JSON object only.',
    '',
  ].join('\n');
}

export function createChatGptPromptExport(
  promptPackage: ManualPromptPackage,
): TextExport {
  return {
    filename: 'planscape-chatgpt-prompt.txt',
    content: createChatGptPromptText(promptPackage),
    mediaType: 'text/plain',
  };
}

export function manualImportToEvidenceResponse(
  imported: ManualImportResponse,
): EvidenceExtractionResponse {
  return {
    evidence: imported.evidence,
    evaluation: null,
    savedOutputPath: null,
    warnings: imported.warnings,
  };
}

export function createManualImportExports(
  imported: ManualImportResponse,
): readonly TextExport[] {
  const sourceStem = imported.evidence.source.filename.replace(/\.[^.]+$/, '') || 'plan';
  return [
    {
      filename: `${sourceStem}-validated-architectural-evidence.json`,
      content: stableJson(imported.evidence),
      mediaType: 'application/json',
    },
    {
      filename: `${sourceStem}-original-manual-import.json`,
      content: imported.rawJson,
      mediaType: 'application/json',
    },
    {
      filename: `${sourceStem}-manual-import-metadata.json`,
      content: stableJson(imported.importMetadata),
      mediaType: 'application/json',
    },
  ];
}

export function createValidationErrorExports(
  failure: ManualImportFailure,
): readonly TextExport[] {
  return [
    {
      filename: 'manual-evidence-validation-errors.json',
      content: stableJson(failure.errors),
      mediaType: 'application/json',
    },
    {
      filename: 'manual-evidence-validation-errors.txt',
      content: `${failure.validationErrorSummary}\n`,
      mediaType: 'text/plain',
    },
  ];
}
