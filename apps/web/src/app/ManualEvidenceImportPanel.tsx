import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  createManualImportExports,
  createValidationErrorExports,
  formatNormalizationRule,
  type ManualImportFailure,
  type ManualImportResponse,
  type TextExport,
} from '../evidence/manualEvidenceImport';
import { copyTextWithFallback } from './clipboard';
import { downloadText } from './textDownload';
import { requestEvidenceImport } from './evidenceImportRequest';
import { FailureNotice } from '../ui/FailureNotice';
import { createFailure, type AppFailure } from '../ui/failures';
import { RequestFailure, RequestCancelled } from '../ui/jsonRequest';
import { restoreActionFocus } from '../ui/restoreActionFocus';

interface ManualEvidenceImportPanelProps {
  readonly apiBaseUrl: string;
  readonly onClear: () => void;
  readonly onImported: (response: ManualImportResponse) => void;
  readonly disabled?: boolean;
  readonly onProcessingChange?: (processing: boolean) => void;
}

export function ManualValidationErrors({
  failure,
  onCopyRepair,
  onExport,
  repairCopied,
}: {
  readonly failure: ManualImportFailure;
  readonly onCopyRepair: () => void;
  readonly onExport: (file: TextExport) => void;
  readonly repairCopied: boolean;
}) {
  return (
    <section className="manual-import-errors" aria-label="Manual import validation errors">
      <h3>Validation failed</h3>
      <p>{failure.message}</p>
      <ul>
        {failure.errors.map((error, index) => (
          <li key={`${error.path}-${error.code}-${index}`}>
            <code>{error.path}</code>
            <strong>{error.code}</strong>
            <span>{error.message}</span>
            {error.invalidValueSummary && <small>{error.invalidValueSummary}</small>}
          </li>
        ))}
      </ul>
      <div className="manual-import-actions">
        <button onClick={onCopyRepair} type="button">
          {repairCopied ? 'Repair prompt copied' : 'Copy repair prompt'}
        </button>
        {createValidationErrorExports(failure).map((file) => (
          <button key={file.filename} onClick={() => onExport(file)} type="button">
            Export {file.mediaType === 'application/json' ? 'errors JSON' : 'errors text'}
          </button>
        ))}
      </div>
    </section>
  );
}

export function ManualImportSuccess({
  response,
  onExport,
  title = 'Manual JSON imported',
}: {
  readonly response: ManualImportResponse;
  readonly onExport: (file: TextExport) => void;
  readonly title?: string;
}) {
  return (
    <section className="manual-import-success" aria-label="Manual import success">
      <h3>{title}</h3>
      <p>
        {response.evidence.source.filename} · schema{' '}
        {response.importMetadata.evidenceSchemaVersion}
      </p>
      <p>
        Canonical checksum: <code>{response.importMetadata.canonicalEvidenceSha256}</code>
      </p>
      {response.importMetadata.normalizationOccurred && (
        <aside className="manual-normalization-notice" aria-label="JSON formatting repaired">
          <strong>JSON formatting was repaired automatically.</strong>
          <p>Review the imported evidence against the source floor plan.</p>
          <p>
            Applied repairs:{' '}
            {response.importMetadata.normalizationRules
              .map(formatNormalizationRule)
              .join('; ')}
          </p>
        </aside>
      )}
      <div className="manual-import-actions">
        {createManualImportExports(response).map((file) => (
          <button key={file.filename} onClick={() => onExport(file)} type="button">
            {file.filename.includes('validated')
              ? 'Export validated evidence'
              : file.filename.includes('original')
                ? 'Export original JSON'
                : 'Export import metadata'}
          </button>
        ))}
      </div>
    </section>
  );
}

export function ManualEvidenceImportPanel({
  apiBaseUrl,
  onClear,
  onImported,
  disabled = false,
  onProcessingChange,
}: ManualEvidenceImportPanelProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const manualCopyInput = useRef<HTMLTextAreaElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedJson, setPastedJson] = useState('');
  const [operatorNote, setOperatorNote] = useState('');
  const [sourceFilename, setSourceFilename] = useState('');
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [requestFailure, setRequestFailure] = useState<AppFailure | null>(null);
  const importRequest = useRef<AbortController | null>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  useEffect(() => () => importRequest.current?.abort(), []);
  const [failure, setFailure] = useState<ManualImportFailure | null>(null);
  const [result, setResult] = useState<ManualImportResponse | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<'repair' | null>(null);
  const [manualCopy, setManualCopy] = useState<{
    readonly content: string;
    readonly title: string;
  } | null>(null);

  const clear = () => {
    setSelectedFile(null);
    setPastedJson('');
    setOperatorNote('');
    setSourceFilename('');
    setMessage(null);
    setRequestFailure(null);
    setFailure(null);
    setResult(null);
    setCopiedTarget(null);
    setManualCopy(null);
    if (fileInput.current) fileInput.current.value = '';
    onClear();
  };

  const selectFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.item(0) ?? null;
    setSelectedFile(file);
    if (file) setPastedJson('');
    setFailure(null);
    setMessage(null);
    setRequestFailure(null);
  };

  const updatePastedJson = (value: string) => {
    setPastedJson(value);
    if (value.trim()) {
      setSelectedFile(null);
      if (fileInput.current) fileInput.current.value = '';
    }
    setFailure(null);
    setMessage(null);
    setRequestFailure(null);
  };

  const importEvidence = async () => {
    if (disabled || importRequest.current) return;
    if (!selectedFile && !pastedJson.trim()) {
      setMessage('Choose one .json file or paste one JSON object.');
      return;
    }
    setProcessing(true);
    onProcessingChange?.(true);
    const controller = new AbortController();
    importRequest.current = controller;
    setFailure(null);
    setMessage(null);
    setRequestFailure(null);
    try {
      let init: RequestInit;
      if (selectedFile) {
        const form = new FormData();
        form.append('file', selectedFile);
        if (operatorNote.trim()) form.append('operator_note', operatorNote.trim());
        if (sourceFilename.trim()) {
          form.append('original_source_plan_filename', sourceFilename.trim());
        }
        init = {
          body: form,
          method: 'POST',
        };
      } else {
        init = {
          body: JSON.stringify({
            rawJson: pastedJson,
            importedFilename: 'pasted-evidence.json',
            operatorNote: operatorNote.trim() || null,
            originalSourcePlanFilename: sourceFilename.trim() || null,
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        };
      }
      const outcome = await requestEvidenceImport(`${apiBaseUrl}/api/plans/evidence/import`, { ...init, signal: controller.signal }, 'manual-import');
      if (controller.signal.aborted) return;
      if (outcome.kind === 'invalid') { setFailure(outcome.value); return; }
      const imported = outcome.value;
      setResult(imported);
      setMessage('Manual evidence validated. Review it before reconstruction.');
      onImported(imported);
    } catch (error) {
      if (error instanceof RequestCancelled || controller.signal.aborted) return;
      setRequestFailure(error instanceof RequestFailure ? error.failure : createFailure('manual-import', 'REQUEST_REJECTED'));
    } finally {
      importRequest.current = null;
      if (!controller.signal.aborted) { setProcessing(false); onProcessingChange?.(false); restoreActionFocus(importButton.current); }
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void importEvidence(); };

  const copyContent = async (
    content: string,
    target: 'repair',
    title: string,
  ) => {
    try {
      await copyTextWithFallback(content);
      setCopiedTarget(target);
      setManualCopy(null);
      setMessage('Repair prompt copied.');
    } catch {
      setCopiedTarget(null);
      setManualCopy({ content, title });
      setMessage(
        'The browser blocked automatic copying. Select the text below and press Ctrl+C.',
      );
      requestAnimationFrame(() => {
        manualCopyInput.current?.focus();
        manualCopyInput.current?.select();
      });
    }
  };

  const copyRepairPrompt = async () => {
    if (!failure) return;
    try {
      await copyContent(failure.repairPrompt, 'repair', 'Validation repair prompt');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Repair prompt copy failed.');
    }
  };

  return (
    <section className="manual-import-card" aria-labelledby="manual-import-title">
      <div>
        <div className="eyebrow">Advanced</div>
        <h2 id="manual-import-title">Import Internal ArchitecturalEvidence (Advanced)</h2>
        <p>
          Import an existing canonical ArchitecturalEvidence 1.0 document. This format is
          intended for PlanScape integrations and technical operators, not for ChatGPT.
        </p>
      </div>
      <p className="manual-import-format-note">
        Strict canonical validation remains unchanged. Unknown fields, incomplete metadata,
        and non-manual provenance are rejected.
      </p>
      <form onSubmit={submit}>
        <fieldset className="request-fields" disabled={processing || disabled}>
        <label className="file-picker">
          <span>Choose ArchitecturalEvidence JSON</span>
          <input
            accept=".json,application/json"
            onChange={selectFile}
            ref={fileInput}
            type="file"
          />
          <output>{selectedFile ? `Selected: ${selectedFile.name}` : 'No JSON file selected'}</output>
        </label>
        <label>
          <span>Or paste ArchitecturalEvidence 1.0 JSON</span>
          <textarea
            aria-label="Paste ArchitecturalEvidence JSON"
            onChange={(event) => updatePastedJson(event.target.value)}
            placeholder='{"version":"1.0", ...}'
            rows={10}
            value={pastedJson}
          />
        </label>
        <div className="manual-import-metadata-fields">
          <label>
            <span>Original source plan filename (optional)</span>
            <input
              onChange={(event) => setSourceFilename(event.target.value)}
              type="text"
              value={sourceFilename}
            />
          </label>
          <label>
            <span>Operator note (optional)</span>
            <input
              maxLength={1000}
              onChange={(event) => setOperatorNote(event.target.value)}
              type="text"
              value={operatorNote}
            />
          </label>
        </div>
        <div className="manual-import-actions">
          <button ref={importButton} disabled={processing} type="submit">
            {processing ? 'Validating…' : 'Validate and import'}
          </button>
          <button onClick={clear} type="button">Clear</button>
        </div>
        </fieldset>
      </form>
      {message && <p className="evidence-message" role="status">{message}</p>}
      {requestFailure && <FailureNotice failure={requestFailure} onRetry={disabled ? undefined : () => void importEvidence()} retryLabel="Retry import" />}
      {manualCopy && (
        <section className="manual-copy-fallback" aria-label="Manual clipboard fallback">
          <h3>{manualCopy.title}</h3>
          <p>Select all of the text below and press Ctrl+C.</p>
          <textarea
            aria-label={`${manualCopy.title} text`}
            onFocus={(event) => event.currentTarget.select()}
            readOnly
            ref={manualCopyInput}
            rows={12}
            value={manualCopy.content}
          />
          <button onClick={() => setManualCopy(null)} type="button">Close</button>
        </section>
      )}
      {failure && (
        <ManualValidationErrors
          failure={failure}
          onCopyRepair={() => void copyRepairPrompt()}
          onExport={downloadText}
          repairCopied={copiedTarget === 'repair'}
        />
      )}
      {result && <ManualImportSuccess onExport={downloadText} response={result} />}
    </section>
  );
}
