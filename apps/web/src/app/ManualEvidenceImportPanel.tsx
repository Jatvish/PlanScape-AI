import {
  type ChangeEvent,
  type FormEvent,
  useRef,
  useState,
} from 'react';

import {
  createManualImportExports,
  createValidationErrorExports,
  formatNormalizationRule,
  parseManualImportFailure,
  parseManualImportResponse,
  type ManualImportFailure,
  type ManualImportResponse,
  type TextExport,
} from '../evidence/manualEvidenceImport';
import { copyTextWithFallback } from './clipboard';
import { downloadText } from './textDownload';

interface ManualEvidenceImportPanelProps {
  readonly apiBaseUrl: string;
  readonly onClear: () => void;
  readonly onImported: (response: ManualImportResponse) => void;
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
}: ManualEvidenceImportPanelProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const manualCopyInput = useRef<HTMLTextAreaElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedJson, setPastedJson] = useState('');
  const [operatorNote, setOperatorNote] = useState('');
  const [sourceFilename, setSourceFilename] = useState('');
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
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
  };

  const updatePastedJson = (value: string) => {
    setPastedJson(value);
    if (value.trim()) {
      setSelectedFile(null);
      if (fileInput.current) fileInput.current.value = '';
    }
    setFailure(null);
    setMessage(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFile && !pastedJson.trim()) {
      setMessage('Choose one .json file or paste one JSON object.');
      return;
    }
    setProcessing(true);
    setFailure(null);
    setResult(null);
    setMessage(null);
    try {
      let response: Response;
      if (selectedFile) {
        const form = new FormData();
        form.append('file', selectedFile);
        if (operatorNote.trim()) form.append('operator_note', operatorNote.trim());
        if (sourceFilename.trim()) {
          form.append('original_source_plan_filename', sourceFilename.trim());
        }
        response = await fetch(`${apiBaseUrl}/api/plans/evidence/import`, {
          body: form,
          method: 'POST',
        });
      } else {
        response = await fetch(`${apiBaseUrl}/api/plans/evidence/import`, {
          body: JSON.stringify({
            rawJson: pastedJson,
            importedFilename: 'pasted-evidence.json',
            operatorNote: operatorNote.trim() || null,
            originalSourcePlanFilename: sourceFilename.trim() || null,
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        });
      }
      const body: unknown = await response.json();
      if (!response.ok) {
        const parsedFailure = parseManualImportFailure(body);
        if (parsedFailure) {
          setFailure(parsedFailure);
          return;
        }
        throw new Error(`Manual import failed with HTTP ${response.status}.`);
      }
      const imported = parseManualImportResponse(body);
      setResult(imported);
      setMessage('Manual evidence validated. Review it before reconstruction.');
      onImported(imported);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Manual import failed unexpectedly.');
    } finally {
      setProcessing(false);
    }
  };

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
      <form onSubmit={(event) => void submit(event)}>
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
          <button disabled={processing} type="submit">
            {processing ? 'Validating…' : 'Validate and import'}
          </button>
          <button onClick={clear} type="button">Clear</button>
        </div>
      </form>
      {message && <p className="evidence-message" role="status">{message}</p>}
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
