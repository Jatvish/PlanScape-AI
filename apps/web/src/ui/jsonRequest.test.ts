import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestJson, RequestCancelled, RequestFailure } from './jsonRequest';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const options = { operation: 'prompt' as const, parse: (value: unknown) => value };

describe('recoverable JSON requests', () => {
  it('passes only validated successful data to the caller', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"ok":true}')));
    expect(await requestJson('/api/example', { ...options, parse: body => {
      if (typeof body !== 'object' || body === null || !('ok' in body)) throw new Error('invalid');
      return body.ok;
    } })).toBe(true);
  });
  it('does not retry a failing POST automatically or expose raw connection exceptions', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('private URL and credentials'));
    vi.stubGlobal('fetch', fetch);
    await expect(requestJson('/api/example', { ...options, init: { method: 'POST', body: 'private request' } }))
      .rejects.toMatchObject({ failure: { code: 'CONNECTION_FAILED', retryable: true } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([200, 502])('handles non-JSON HTTP %i including an HTML proxy error', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>private error</html>', { status })));
    await expect(requestJson('/api/example', options)).rejects.toMatchObject({ failure: { code: status === 200 ? 'INVALID_RESPONSE' : 'SERVICE_ERROR', httpStatus: status } });
  });
  it('rejects valid JSON with an incompatible success schema', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
    await expect(requestJson('/api/example', { ...options, parse: () => { throw new Error('private schema value'); } })).rejects.toMatchObject({ failure: { code: 'INVALID_RESPONSE' } });
  });
  it('retains known validation responses for the existing field-level repair workflow', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"validation":true}', { status: 422 })));
    const outcome = await requestJson('/api/example', { ...options, parseRejected: value => value });
    expect(outcome).toEqual({ validation: true });
  });
  it('does not interpret server errors as correctable input validation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"validation":true}', { status: 500 })));
    const parseRejected = vi.fn().mockReturnValue({ validation: true });
    await expect(requestJson('/api/example', { ...options, parseRejected })).rejects.toBeInstanceOf(RequestFailure);
    expect(parseRejected).not.toHaveBeenCalled();
  });
  it('does not send an already cancelled request', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    const controller = new AbortController(); controller.abort();
    await expect(requestJson('/api/example', { ...options, init: { signal: controller.signal } })).rejects.toBeInstanceOf(RequestCancelled);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('ignores a late result after cancellation even when the transport does not abort', async () => {
    let complete: (response: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => new Promise<Response>(resolve => { complete = resolve; })));
    const controller = new AbortController(); const parse = vi.fn();
    const pending = requestJson('/api/example', { ...options, parse, init: { signal: controller.signal } });
    controller.abort(); complete(new Response('{}'));
    await expect(pending).rejects.toBeInstanceOf(RequestCancelled);
    expect(parse).not.toHaveBeenCalled();
  });
  it('distinguishes a time limit from user cancellation and clears timers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockImplementation((_url, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('private abort message', 'AbortError')));
    })));
    const pending = requestJson('/api/example', { ...options, timeoutMs: 20 });
    const assertion = expect(pending).rejects.toMatchObject({ failure: { code: 'REQUEST_TIMEOUT', retryable: true } });
    await vi.advanceTimersByTimeAsync(20); await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });
  it('covers timeouts while reading the body as well as connecting', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockImplementation((_url, init: RequestInit) => Promise.resolve({ ok: true, status: 200,
      json: () => new Promise((_resolve, reject) => { init.signal?.addEventListener('abort', () => reject(new Error('aborted'))); }),
    })));
    const assertion = expect(requestJson('/api/example', { ...options, timeoutMs: 20 })).rejects.toMatchObject({ failure: { code: 'REQUEST_TIMEOUT' } });
    await vi.advanceTimersByTimeAsync(20); await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });
});
