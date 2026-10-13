import { parseManualImportFailure, parseManualImportResponse, type ManualImportFailure, type ManualImportResponse } from '../evidence/manualEvidenceImport';
import { requestJson } from '../ui/jsonRequest';

export type EvidenceImportOutcome = { readonly kind: 'imported'; readonly value: ManualImportResponse }
  | { readonly kind: 'invalid'; readonly value: ManualImportFailure };

export function requestEvidenceImport(url: string, init: RequestInit, operation: 'simple-import' | 'manual-import') {
  return requestJson<EvidenceImportOutcome>(url, {
    init, operation,
    parse: body => ({ kind: 'imported', value: parseManualImportResponse(body) }),
    parseRejected: body => {
      const failure = parseManualImportFailure(body);
      return failure ? { kind: 'invalid', value: failure } : null;
    },
  });
}
