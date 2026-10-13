import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  createChatGptPromptExport,
  createChatGptPromptText,
  createRepairChatGptPromptText,
  parseManualPromptPackage,
  type ManualImportFailure,
  type ManualImportResponse,
  type ManualPromptPackage,
} from '../evidence/manualEvidenceImport';
import { copyTextWithFallback } from './clipboard';
import {
  ManualImportSuccess,
  ManualValidationErrors,
} from './ManualEvidenceImportPanel';
import { downloadText } from './textDownload';
import { requestEvidenceImport } from './evidenceImportRequest';
import { FailureNotice } from '../ui/FailureNotice';
import { createFailure, type AppFailure } from '../ui/failures';
import { requestJson, RequestFailure, RequestCancelled } from '../ui/jsonRequest';
import { restoreActionFocus } from '../ui/restoreActionFocus';

interface SimpleEvidenceImportPanelProps {
  readonly apiBaseUrl: string;
  readonly onClear: () => void;
  readonly onImported: (response: ManualImportResponse) => void;
  readonly disabled?: boolean;
  readonly onProcessingChange?: (processing: boolean) => void;
}

export function SimpleEvidenceImportPanel({
  apiBaseUrl,
  onClear,
  onImported,
  disabled = false,
  onProcessingChange,
}: SimpleEvidenceImportPanelProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const manualCopyInput = useRef<HTMLTextAreaElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedJson, setPastedJson] = useState('');
  const [operatorNote, setOperatorNote] = useState('');
  const [sourceFilename, setSourceFilename] = useState('');
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [requestFailure, setRequestFailure] = useState<AppFailure | null>(null);
  const [promptFailure, setPromptFailure] = useState<AppFailure | null>(null);
  const [promptAttempt, setPromptAttempt] = useState(0);
  const [promptLoading, setPromptLoading] = useState(true);
  const importRequest = useRef<AbortController | null>(null);
  const importButton = useRef<HTMLButtonElement>(null);
  const promptButton = useRef<HTMLButtonElement>(null);
  useEffect(() => () => importRequest.current?.abort(), []);
  const [failure, setFailure] = useState<ManualImportFailure | null>(null);
  const [result, setResult] = useState<ManualImportResponse | null>(null);
  const [promptPackage, setPromptPackage] = useState<ManualPromptPackage | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<'chatgpt' | 'repair' | null>(null);
  const [manualCopy, setManualCopy] = useState<{
    readonly content: string;
    readonly title: string;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const loadPromptPackage = async () => {
      try {
        const prompt = await requestJson(
          `${apiBaseUrl}/api/plans/evidence/manual-prompt-package`,
          { operation: 'prompt', init: { signal: controller.signal }, parse: parseManualPromptPackage },
        );
        if (!controller.signal.aborted) { setPromptPackage(prompt); setPromptFailure(null); }
      } catch (error) {
        if (!controller.signal.aborted && error instanceof RequestFailure) setPromptFailure(error.failure);
      } finally {
        if (!controller.signal.aborted) { setPromptLoading(false); if (promptAttempt > 0) restoreActionFocus(promptButton.current); }
      }
    };
    void loadPromptPackage();
    return () => controller.abort();
  }, [apiBaseUrl, promptAttempt]);
  const retryPrompt = () => { setPromptFailure(null); setPromptLoading(true); setPromptAttempt(value => value + 1); };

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
      setMessage('Choose one ChatGPT .json file or paste its JSON response.');
      return;
    }
    if (selectedFile && !selectedFile.name.toLowerCase().endsWith('.json')) {
      setMessage('ChatGPT evidence files must use the .json extension.');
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
      const rawJson = selectedFile ? await selectedFile.text() : pastedJson;
      if (!rawJson.trim()) { setMessage('The selected ChatGPT JSON is empty.'); return; }
      if (controller.signal.aborted) return;
      const outcome = await requestEvidenceImport(`${apiBaseUrl}/api/plans/evidence/import-simple`, {
        body: JSON.stringify({
          rawJson,
          importedFilename: selectedFile?.name ?? 'pasted-chatgpt-evidence.json',
          operatorNote: operatorNote.trim() || null,
          originalSourcePlanFilename: sourceFilename.trim() || null,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        signal: controller.signal,
      }, 'simple-import');
      if (controller.signal.aborted) return;
      if (outcome.kind === 'invalid') { setFailure(outcome.value); return; }
      const imported = outcome.value;
      setResult(imported);
      setMessage(
        'ChatGPT JSON mapped to ArchitecturalEvidence 1.0. Review it before reconstruction.',
      );
      onImported(imported);
    } catch (error) {
      if (error instanceof RequestCancelled || controller.signal.aborted) return;
      setRequestFailure(error instanceof RequestFailure ? error.failure : createFailure('simple-import', 'REQUEST_REJECTED', { message: 'The selected JSON file could not be read. Choose it again.' }));
    } finally {
      importRequest.current = null;
      if (!controller.signal.aborted) { setProcessing(false); onProcessingChange?.(false); restoreActionFocus(importButton.current); }
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void importEvidence(); };

  const copyContent = async (
    content: string,
    target: 'chatgpt' | 'repair',
    title: string,
  ) => {
    try {
      await copyTextWithFallback(content);
      setCopiedTarget(target);
      setManualCopy(null);
      setMessage(target === 'chatgpt' ? 'ChatGPT prompt copied.' : 'Repair prompt copied.');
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

  const copyChatGptPrompt = async () => {
    if (!promptPackage) return;
    await copyContent(
      createChatGptPromptText(promptPackage),
      'chatgpt',
      'ChatGPT prompt',
    );
  };

  const copyRepairPrompt = async () => {
    if (!promptPackage || !failure) return;
    await copyContent(
      createRepairChatGptPromptText(promptPackage, failure.repairPrompt),
      'repair',
      'Validation repair prompt',
    );
  };

  return (
    <section className="manual-import-card" aria-labelledby="simple-import-title">
      <div>
        <div className="eyebrow">Recommended concierge workflow</div>
        <h2 id="simple-import-title">Create evidence with ChatGPT</h2>
        <p>
          ChatGPT returns a compact observation document. PlanScape supplies all internal
          IDs, confidence defaults, and provenance deterministically after validation.
        </p>
      </div>
      <section className="concierge-guide" aria-labelledby="concierge-guide-title">
        <h3 id="concierge-guide-title">How to analyze your floor plan</h3>
        <ol>
          <li><strong>Step 1</strong><span>Upload your floor plan PDF.</span></li>
          <li>
            <strong>Step 2</strong>
            <span>
              If your AI tool cannot understand PDFs well, convert each page into a
              high-resolution PNG or JPEG.
            </span>
          </li>
          <li><strong>Step 3</strong><span>Open ChatGPT (or another supported AI).</span></li>
          <li><strong>Step 4</strong><span>Upload the plan images.</span></li>
          <li>
            <strong>Step 5</strong>
            <span>Click “Copy ChatGPT Prompt” and paste it into the chat.</span>
          </li>
          <li>
            <strong>Step 6</strong>
            <span>Wait for the AI to return SimpleArchitecturalEvidence JSON.</span>
          </li>
          <li><strong>Step 7</strong><span>Paste or upload the JSON below.</span></li>
          <li><strong>Step 8</strong><span>Validate and map it.</span></li>
          <li><strong>Step 9</strong><span>Review evidence.</span></li>
          <li>
            <strong>Step 10</strong>
            <span>Generate the reconstruction proposal.</span>
          </li>
        </ol>
      </section>
      <aside className="manual-import-trust" aria-label="AI evidence safety">
        <strong>AI output is always checked</strong>
        <p>PlanScape does not trust AI output automatically.</p>
        <p>Simple JSON is validated before deterministic canonical mapping.</p>
        <p>Evidence must still be reviewed before reconstruction.</p>
      </aside>
      <div className="manual-import-actions">
        <button ref={promptButton} disabled={!promptPackage} onClick={() => void copyChatGptPrompt()} type="button">
          {copiedTarget === 'chatgpt' ? 'ChatGPT Prompt Copied' : 'Copy ChatGPT Prompt'}
        </button>
        <button
          disabled={!promptPackage}
          onClick={() => {
            if (promptPackage) downloadText(createChatGptPromptExport(promptPackage));
          }}
          type="button"
        >
          Download ChatGPT Prompt
        </button>
      </div>
      {promptLoading && <p role="status">Loading ChatGPT prompt…</p>}
      {promptFailure && <FailureNotice failure={promptFailure} onRetry={retryPrompt} retryLabel="Retry loading prompt" />}
      <p className="manual-import-format-note">
        The prompt is compact and requests architectural observations only. It does not
        expose PlanScape’s internal ArchitecturalEvidence schema.
      </p>
      <form onSubmit={submit}>
        <fieldset className="request-fields" disabled={processing || disabled}>
        <label className="file-picker">
          <span>Choose ChatGPT JSON</span>
          <input
            accept=".json,application/json"
            onChange={selectFile}
            ref={fileInput}
            type="file"
          />
          <output>{selectedFile ? `Selected: ${selectedFile.name}` : 'No JSON file selected'}</output>
        </label>
        <label>
          <span>Paste ChatGPT JSON</span>
          <textarea
            aria-label="Paste ChatGPT JSON"
            onChange={(event) => updatePastedJson(event.target.value)}
            placeholder='{"source":{"filename":"plan.pdf","type":"pdf"},"units":{"primary":"unknown"}}'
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
            {processing ? 'Validating and mapping…' : 'Validate and import'}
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
      {result && (
        <ManualImportSuccess
          onExport={downloadText}
          response={result}
          title="ChatGPT JSON imported"
        />
      )}
    </section>
  );
}
