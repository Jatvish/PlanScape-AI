import { describe, expect, it } from 'vitest';

import {
  formatProviderError,
  formatProviderName,
  parseProviderHealth,
  parseSafeProviderError,
} from './providerDiagnostics';

describe('provider diagnostics', () => {
  it.each([
    ['mock', 'mock-architectural-evidence-v1', true],
    ['openai', 'gpt-test-model', true],
    ['openai', 'gpt-test-model', false],
    ['gemini', 'gemini-test-model', true],
    ['gemini', 'gemini-test-model', false],
    ['local_qwen', 'qwen2.5-vl-test', true],
    ['local_qwen', 'not-configured', false],
  ] as const)(
    'parses safe %s provider health metadata',
    (provider, model, providerConfigured) => {
      expect(
        parseProviderHealth({
          status: 'ok',
          service: 'planscape-api',
          evidenceSchemaVersion: '1.0',
          provider,
          model,
          providerConfigured,
          ...(provider === 'local_qwen'
            ? { endpointReachable: true, modelAvailable: providerConfigured }
            : {}),
        }),
      ).toMatchObject({ provider, model, providerConfigured });
    },
  );

  it.each([
    'PROVIDER_NOT_CONFIGURED',
    'PROVIDER_AUTHENTICATION_FAILED',
    'PROVIDER_BILLING_OR_QUOTA',
    'PROVIDER_MODEL_UNAVAILABLE',
    'PROVIDER_RATE_LIMITED',
    'PROVIDER_TIMEOUT',
    'STRUCTURED_OUTPUT_INVALID',
    'PROVIDER_UPSTREAM_ERROR',
    'LOCAL_PROVIDER_UNREACHABLE',
  ])('parses and displays %s instead of a generic HTTP status', (code) => {
    const parsed = parseSafeProviderError({
      code,
      message: 'Safe actionable message.',
      provider: 'openai',
      retryable: true,
      requestId: 'req_visible_123',
    });

    expect(parsed).not.toBeNull();
    expect(formatProviderError(parsed!)).toBe(
      `Safe actionable message. [${code}]. Request ID: req_visible_123. This failure may be retried.`,
    );
  });

  it('accepts a FastAPI detail wrapper for compatibility', () => {
    expect(
      parseSafeProviderError({
        detail: {
          code: 'PROVIDER_TIMEOUT',
          message: 'Timed out.',
          provider: 'openai',
          retryable: true,
          requestId: null,
        },
      }),
    ).toMatchObject({ code: 'PROVIDER_TIMEOUT' });
  });

  it('formats the local provider label for the development indicator', () => {
    expect(formatProviderName('local_qwen')).toBe('LOCAL QWEN');
    expect(formatProviderName('mock')).toBe('MOCK');
  });

  it('rejects incomplete or unsafe-shaped error bodies', () => {
    expect(parseSafeProviderError({ message: 'No structured fields.' })).toBeNull();
    expect(() => parseProviderHealth({ provider: 'unknown' })).toThrow(
      'invalid provider health metadata',
    );
  });
});
