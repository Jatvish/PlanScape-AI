import { parseSafeProviderError } from '../evidence/providerDiagnostics';

export type FailureOperation = 'extraction' | 'prompt' | 'simple-import' | 'manual-import'
  | 'project-open' | 'project-save' | 'local-recovery' | 'local-autosave' | 'feature' | 'furniture-model'
  | 'proposal' | 'review-preview' | 'review' | 'promotion' | 'evaluation';

const messages = {
  CONNECTION_FAILED: ['Could not reach the plan service.', 'Check your connection and that the API is running, then try again.'],
  REQUEST_TIMEOUT: ['The plan service took too long to respond.', 'Try again after checking the service. The earlier request may still finish on the server.'],
  SERVICE_ERROR: ['The plan service could not complete this request.', 'Wait a moment, then try again.'],
  SERVICE_BUSY: ['The plan service is busy.', 'Wait a little before trying again.'],
  FILE_TOO_LARGE: ['This file is too large for the plan service.', 'Choose a smaller supported file.'],
  UNSUPPORTED_FILE: ['The plan service does not support this file.', 'Choose the file format shown by this upload field.'],
  REQUEST_REJECTED: ['The plan service could not accept this request.', 'Check the selected file and input. If it still fails, use the report details.'],
  INVALID_RESPONSE: ['The plan service returned an unreadable or incompatible result.', 'Your previous review is retained. Try again; if this repeats, use the report details.'],
  PROVIDER_FAILED: ['The extraction provider could not complete this request.', 'Check the provider setup or try again when it is available.'],
  PROJECT_INVALID: ['This file could not be opened as a PlanScape project.', 'Choose a valid PlanScape project file. Your current project has not been replaced.'],
  PROJECT_SAVE_FAILED: ['The project download could not be prepared.', 'Your edits are still in this session. Try Save project again before refreshing.'],
  LOCAL_RECOVERY_FAILED: ['The locally saved project could not be restored.', 'Open a portable project file if you have one. Local storage may be unavailable or the saved file may be invalid.'],
  LOCAL_AUTOSAVE_FAILED: ['Your latest changes could not be saved on this device.', 'Use Save project for a portable backup before closing or refreshing. You can also retry local saving.'],
  FEATURE_LOAD_FAILED: ['This workspace could not load.', 'Return to the viewer and save your project, then check your connection and refresh. Browsers can cache failed module loads.'],
  MODEL_LOAD_FAILED: ['This furniture model could not load.', 'Your project data is retained. Check your connection and retry the model.'],
} as const;
export type FailureCode = keyof typeof messages;

export interface AppFailure {
  readonly operation: FailureOperation;
  readonly code: FailureCode;
  readonly message: string;
  readonly recovery: string;
  readonly retryable: boolean;
  readonly occurredAt: string;
  readonly reportId: string;
  readonly httpStatus: number | null;
  readonly requestId: string | null;
  readonly providerCode: string | null;
  readonly resource: string | null;
}

const providerCodes = new Set([
  'PROVIDER_NOT_CONFIGURED', 'PROVIDER_AUTHENTICATION_FAILED', 'PROVIDER_BILLING_OR_QUOTA',
  'PROVIDER_MODEL_UNAVAILABLE', 'PROVIDER_RATE_LIMITED', 'PROVIDER_TIMEOUT',
  'STRUCTURED_OUTPUT_INVALID', 'PROVIDER_UPSTREAM_ERROR', 'LOCAL_PROVIDER_UNREACHABLE',
]);

function safeIdentifier(value: unknown): string | null {
  return typeof value === 'string' && /^[a-zA-Z0-9_.:-]{1,128}$/.test(value) ? value : null;
}

export function createFailure(operation: FailureOperation, code: FailureCode, options: {
  readonly httpStatus?: number; readonly requestId?: unknown; readonly providerCode?: string;
  readonly retryable?: boolean; readonly message?: string; readonly resource?: string;
} = {}): AppFailure {
  return {
    operation, code, message: options.message ?? messages[code][0], recovery: messages[code][1],
    retryable: options.retryable ?? !['PROJECT_INVALID', 'FILE_TOO_LARGE', 'UNSUPPORTED_FILE', 'REQUEST_REJECTED', 'LOCAL_RECOVERY_FAILED', 'FEATURE_LOAD_FAILED'].includes(code),
    occurredAt: new Date().toISOString(),
    reportId: globalThis.crypto?.randomUUID?.() ?? `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    httpStatus: options.httpStatus ?? null,
    requestId: safeIdentifier(options.requestId),
    providerCode: options.providerCode && providerCodes.has(options.providerCode) ? options.providerCode : null,
    resource: safeIdentifier(options.resource),
  };
}

export function httpFailure(operation: FailureOperation, status: number, body: unknown): AppFailure {
  const provider = parseSafeProviderError(body);
  if (provider && providerCodes.has(provider.code)) {
    return createFailure(operation, 'PROVIDER_FAILED', {
      httpStatus: status, requestId: provider.requestId, providerCode: provider.code,
      retryable: provider.retryable, message: provider.message,
    });
  }
  const code: FailureCode = status === 429 ? 'SERVICE_BUSY' : status >= 500 ? 'SERVICE_ERROR'
    : status === 413 ? 'FILE_TOO_LARGE' : status === 415 ? 'UNSUPPORTED_FILE' : 'REQUEST_REJECTED';
  const requestId = typeof body === 'object' && body !== null && 'code' in body && body.code === 'SERVICE_ERROR'
    && 'requestId' in body ? body.requestId : null;
  // These 422 strings are application-authored upload/preprocessing validation.
  const applicationValidation = ['extraction', 'proposal', 'review-preview', 'review', 'promotion', 'evaluation'].includes(operation);
  const candidate = applicationValidation && status === 422 && typeof body === 'object' && body !== null && 'detail' in body ? body.detail : null;
  const validationMessage = typeof candidate === 'string' ? candidate : typeof candidate === 'object' && candidate !== null && 'message' in candidate ? candidate.message : null;
  const detail = typeof validationMessage === 'string' && validationMessage.length <= 500 ? validationMessage : undefined;
  return createFailure(operation, code, { httpStatus: status, requestId, message: detail });
}

/** Explicit allowlist: never copy request bodies, filenames, URLs, error messages or stacks. */
export function failureReport(failure: AppFailure): string {
  return JSON.stringify({
    format: 'PlanScapeErrorReport', version: '1.0', reportId: failure.reportId,
    occurredAt: failure.occurredAt, operation: failure.operation, code: failure.code,
    httpStatus: failure.httpStatus, requestId: failure.requestId, providerCode: failure.providerCode,
    resource: failure.resource,
  }, null, 2);
}
