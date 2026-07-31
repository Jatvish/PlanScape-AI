export type ProviderName = 'gemini' | 'local_qwen' | 'mock' | 'openai';

export interface ProviderHealth {
  readonly endpointReachable?: boolean | null;
  readonly evidenceSchemaVersion: '1.0';
  readonly model: string;
  readonly modelAvailable?: boolean | null;
  readonly provider: ProviderName;
  readonly providerConfigured: boolean;
  readonly service: 'planscape-api';
  readonly status: 'ok';
}

export interface SafeProviderError {
  readonly code: string;
  readonly message: string;
  readonly provider: ProviderName;
  readonly requestId: string | null;
  readonly retryable: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseProviderHealth(value: unknown): ProviderHealth {
  if (
    !isRecord(value) ||
    value.status !== 'ok' ||
    value.service !== 'planscape-api' ||
    (value.provider !== 'mock' &&
      value.provider !== 'openai' &&
      value.provider !== 'gemini' &&
      value.provider !== 'local_qwen') ||
    typeof value.model !== 'string' ||
    typeof value.providerConfigured !== 'boolean' ||
    !(
      value.endpointReachable === undefined ||
      value.endpointReachable === null ||
      typeof value.endpointReachable === 'boolean'
    ) ||
    !(
      value.modelAvailable === undefined ||
      value.modelAvailable === null ||
      typeof value.modelAvailable === 'boolean'
    )
  ) {
    throw new TypeError('The API returned invalid provider health metadata.');
  }
  return value as unknown as ProviderHealth;
}

export function parseSafeProviderError(value: unknown): SafeProviderError | null {
  const candidate = isRecord(value) && isRecord(value.detail) ? value.detail : value;
  if (
    !isRecord(candidate) ||
    typeof candidate.code !== 'string' ||
    typeof candidate.message !== 'string' ||
    (candidate.provider !== 'mock' &&
      candidate.provider !== 'openai' &&
      candidate.provider !== 'gemini' &&
      candidate.provider !== 'local_qwen') ||
    typeof candidate.retryable !== 'boolean' ||
    !(candidate.requestId === null || typeof candidate.requestId === 'string')
  ) {
    return null;
  }
  return candidate as unknown as SafeProviderError;
}

export function formatProviderName(provider: ProviderName): string {
  return provider === 'local_qwen' ? 'LOCAL QWEN' : provider.toUpperCase();
}

export function formatProviderError(error: SafeProviderError): string {
  const request = error.requestId ? ` Request ID: ${error.requestId}.` : '';
  const retry = error.retryable ? ' This failure may be retried.' : '';
  return `${error.message} [${error.code}].${request}${retry}`;
}
