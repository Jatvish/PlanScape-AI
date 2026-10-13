import { useRef, useState } from 'react';
import { copyTextWithFallback } from '../app/clipboard';
import { failureReport, type AppFailure } from './failures';

export function FailureNotice({ failure, onRetry, retryLabel = 'Try again', compact = false }: {
  readonly failure: AppFailure; readonly onRetry?: () => void;
  readonly retryLabel?: string; readonly compact?: boolean;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<{ readonly reportId: string; readonly message: string } | null>(null);
  const copyMessage = copied?.reportId === failure.reportId ? copied.message : null;
  const report = failureReport(failure);
  async function copy() {
    try { await copyTextWithFallback(report); setCopied({ reportId: failure.reportId, message: 'Report details copied.' }); }
    catch {
      setCopied({ reportId: failure.reportId, message: 'Select these details and press Ctrl+C to copy.' });
      if (details.current) details.current.open = true;
      text.current?.focus(); text.current?.select();
    }
  }
  return <section className={`failure-notice${compact ? ' failure-notice--compact' : ''}`} aria-label="Recovery options">
    <div role="alert"><strong>{failure.message}</strong><p>{failure.recovery}</p></div>
    {onRetry && failure.retryable && <button type="button" onClick={onRetry}>{retryLabel}</button>}
    <details ref={details}>
      <summary>Report details</summary>
      <p>These details contain error codes and request IDs. Nothing is sent automatically.</p>
      <textarea ref={text} aria-label="Error report details" readOnly rows={compact ? 5 : 8} value={report} />
      <button type="button" onClick={() => void copy()}>Copy report details</button>
      {copyMessage && <p role="status">{copyMessage}</p>}
    </details>
  </section>;
}
