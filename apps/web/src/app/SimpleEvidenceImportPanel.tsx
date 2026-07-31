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
  parseManualImportFailure,
  parseManualImportResponse,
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

interface SimpleEvidenceImportPanelProps {
  readonly apiBaseUrl: string;
  readonly onClear: () => void;
  readonly onImported: (response: ManualImportResponse) => void;
}

export function SimpleEvidenceImportPanel({
  apiBaseUrl,
  onClear,
  onImported,
}: SimpleEvidenceImportPanelProps) {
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
        const response = await fetch(
          `${apiBaseUrl}/api/plans/evidence/manual-prompt-package`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(`ChatGPT prompt could not be loaded (HTTP ${response.status}).`);
        }
        setPromptPackage(parseManualPromptPackage(await response.json() as unknown));
      } catch (error) {
        if (!controller.signal.aborted) {
          setMessage(
            error instanceof Error ? error.message : 'ChatGPT prompt could not be loaded.',
          );
        }
      }
    };
    void loadPromptPackage();
    return () => controller.abort();
  }, [apiBaseUrl]);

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
      setMessage('Choose one ChatGPT .json file or paste its JSON response.');
      return;
    }
    if (selectedFile && !selectedFile.name.toLowerCase().endsWith('.json')) {
      setMessage('ChatGPT evidence files must use the .json extension.');
      return;
    }
    setProcessing(true);
    setFailure(null);
    setResult(null);
    setMessage(null);
    try {
      const rawJson = selectedFile ? await selectedFile.text() : pastedJson;
      if (!rawJson.trim()) throw new Error('The selected ChatGPT JSON is empty.');
      const response = await fetch(`${apiBaseUrl}/api/plans/evidence/import-simple`, {
        body: JSON.stringify({
          rawJson,
          importedFilename: selectedFile?.name ?? 'pasted-chatgpt-evidence.json',
          operatorNote: operatorNote.trim() || null,
          originalSourcePlanFilename: sourceFilename.trim() || null,
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        const parsedFailure = parseManualImportFailure(body);
        if (parsedFailure) {
          setFailure(parsedFailure);
          return;
        }
        throw new Error(`ChatGPT evidence import failed with HTTP ${response.status}.`);
      }
      const imported = parseManualImportResponse(body);
      setResult(imported);
      setMessage(
        'ChatGPT JSON mapped to ArchitecturalEvidence 1.0. Review it before reconstruction.',
      );
      onImported(imported);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'ChatGPT evidence import failed unexpectedly.',
      );
    } finally {
      setProcessing(false);
    }
  };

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
        <button disabled={!promptPackage} onClick={() => void copyChatGptPrompt()} type="button">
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
      <p className="manual-import-format-note">
        The prompt is compact and requests architectural observations only. It does not
        expose PlanScape’s internal ArchitecturalEvidence schema.
      </p>
      <form onSubmit={(event) => void submit(event)}>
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
          <button disabled={processing} type="submit">
            {processing ? 'Validating and mapping…' : 'Validate and import'}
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
