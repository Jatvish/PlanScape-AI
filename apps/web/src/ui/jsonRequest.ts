import { createFailure, httpFailure, type AppFailure, type FailureOperation } from './failures';

export class RequestFailure extends Error {
  constructor(readonly failure: AppFailure) { super(failure.message); }
}
export class RequestCancelled extends Error {
  constructor() { super('Request cancelled.'); }
}

/** One attempt only. POST retries are always a deliberate user action. */
export async function requestJson<T>(url: string, options: {
  readonly operation: FailureOperation;
  readonly init?: RequestInit;
  readonly parse: (body: unknown) => T;
  readonly parseRejected?: (body: unknown) => T | null;
  readonly timeoutMs?: number;
}): Promise<T> {
  const { operation, init = {}, parse, parseRejected, timeoutMs = 30_000 } = options;
  if (init.signal?.aborted) throw new RequestCancelled();
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  init.signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  let response: Response | null = null;
  try {
    response = await fetch(url, { ...init, signal: controller.signal });
    let body: unknown;
    try { body = await response.json(); }
    catch {
      if (controller.signal.aborted) throw new RequestCancelled();
      throw new RequestFailure(response.ok ? createFailure(operation, 'INVALID_RESPONSE', { httpStatus: response.status }) : httpFailure(operation, response.status, null));
    }
    if (controller.signal.aborted) throw new RequestCancelled();
    if (!response.ok) {
      const rejected = (response.status === 400 || response.status === 422) ? parseRejected?.(body) : null;
      if (rejected != null) return rejected;
      throw new RequestFailure(httpFailure(operation, response.status, body));
    }
    try { return parse(body); }
    catch { throw new RequestFailure(createFailure(operation, 'INVALID_RESPONSE', { httpStatus: response.status })); }
  } catch (error) {
    if (init.signal?.aborted) throw new RequestCancelled();
    if (timedOut) throw new RequestFailure(createFailure(operation, 'REQUEST_TIMEOUT'));
    if (error instanceof RequestFailure || error instanceof RequestCancelled) throw error;
    throw new RequestFailure(createFailure(operation, response ? 'INVALID_RESPONSE' : 'CONNECTION_FAILED'));
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', cancel);
  }
}
