import { describe, expect, it } from 'vitest';
import { createFailure, failureReport, httpFailure } from './failures';

describe('readable production failures and local reports', () => {
  it.each([
    [429, 'SERVICE_BUSY', true], [500, 'SERVICE_ERROR', true], [502, 'SERVICE_ERROR', true],
    [413, 'FILE_TOO_LARGE', false], [415, 'UNSUPPORTED_FILE', false],
    [400, 'REQUEST_REJECTED', false], [401, 'REQUEST_REJECTED', false], [422, 'REQUEST_REJECTED', false],
  ] as const)('classifies HTTP %i without copying arbitrary upstream text', (status, code, retryable) => {
    const failure = httpFailure('extraction', status, { detail: '<html>secret upstream debug</html>' });
    expect(failure).toMatchObject({ code, httpStatus: status, retryable });
    if (status !== 422) expect(failure.message).not.toContain('secret');
  });
  it('keeps application upload-validation guidance, but excludes it from copied reports', () => {
    const failure = httpFailure('extraction', 422, { detail: 'Uploaded image could not be decoded.' });
    expect(failure.message).toBe('Uploaded image could not be decoded.');
    expect(failureReport(failure)).not.toContain('could not be decoded');
  });
  it('retains structured provider guidance, request identity and nonretryable configuration failures', () => {
    const failure = httpFailure('extraction', 503, {
      detail: { code: 'PROVIDER_NOT_CONFIGURED', message: 'Configure the extraction provider.',
        provider: 'openai', requestId: 'req_123', retryable: false },
    });
    expect(failure).toMatchObject({ code: 'PROVIDER_FAILED', providerCode: 'PROVIDER_NOT_CONFIGURED', requestId: 'req_123', retryable: false });
    expect(failure.message).toBe('Configure the extraction provider.');
  });
  it('correlates generic service errors and rejects unsafe or unknown diagnostic identifiers', () => {
    expect(httpFailure('prompt', 500, { code: 'SERVICE_ERROR', requestId: 'abc123' }).requestId).toBe('abc123');
    expect(createFailure('feature', 'FEATURE_LOAD_FAILED', { requestId: 'https://secret/?token=x', resource: 'private plan.png', providerCode: 'user supplied text' })).toMatchObject({ requestId: null, resource: null, providerCode: null });
  });
  it('uses an explicit report allowlist even when input has confidential extra fields', () => {
    const failure = { ...createFailure('project-open', 'PROJECT_INVALID'), message: 'private message',
      recovery: 'private recovery', filename: 'private-plan.pdf', body: 'private JSON', stack: 'private stack', url: 'private URL' };
    const report = failureReport(failure);
    expect(report).not.toContain('private');
    expect(JSON.parse(report)).toEqual({ format: 'PlanScapeErrorReport', version: '1.0', reportId: failure.reportId,
      occurredAt: failure.occurredAt, operation: 'project-open', code: 'PROJECT_INVALID',
      httpStatus: null, requestId: null, providerCode: null, resource: null });
    expect(createFailure('project-open', 'PROJECT_INVALID').reportId).not.toBe(failure.reportId);
  });
});
