import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';

import {
  createEvaluationMetricRows,
  createEvidenceSummary,
  formatConfidence,
  formatPrintedDimensions,
} from '../evidence/evidenceSummary';
import {
  parseEvidenceExtractionResponse,
  type EvidenceExtractionResponse,
} from '../evidence/evidenceTypes';
import { ProposalReviewPanel } from '../reconstruction/ProposalReviewPanel';
import type { PromotionResult } from '../reconstruction/reconstructionTypes';
import {
  formatProviderName,
  parseProviderHealth,
  type ProviderHealth,
} from '../evidence/providerDiagnostics';
import {
  manualImportToEvidenceResponse,
  type ManualImportResponse,
} from '../evidence/manualEvidenceImport';
import { ManualEvidenceImportPanel } from './ManualEvidenceImportPanel';
import { SimpleEvidenceImportPanel } from './SimpleEvidenceImportPanel';
import type { UploadWorkspaceState } from './uploadWorkspace';
import type { ReconstructionWorkspaceState } from '../reconstruction/reconstructionWorkspace';

import { usePanelFocus } from '../ui/usePanelFocus';
import { FailureNotice } from '../ui/FailureNotice';
import type { AppFailure } from '../ui/failures';
import { requestJson, RequestFailure, RequestCancelled } from '../ui/jsonRequest';
import { restoreActionFocus } from '../ui/restoreActionFocus';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

interface EvidenceWorkspaceProps {
  readonly active: boolean;
  readonly onCandidatePromoted: (result: PromotionResult) => void;
  readonly onReturnToViewer: () => void;
  readonly initialWorkspace?: UploadWorkspaceState | null;
  readonly onWorkspaceChange?: (workspace: UploadWorkspaceState | null) => void;
}

type RequestStatus = 'idle' | 'processing' | 'success';

export function EvidenceWorkspace({
  active,
  initialWorkspace = null,
  onCandidatePromoted,
  onReturnToViewer,
  onWorkspaceChange,
}: EvidenceWorkspaceProps) {
  const workspaceRef = useRef<HTMLElement>(null);
  usePanelFocus(workspaceRef, active);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [evaluateGolden, setEvaluateGolden] = useState(false);
  const [saveResult, setSaveResult] = useState(false);
  const [status, setStatus] = useState<RequestStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [requestFailure, setRequestFailure] = useState<AppFailure | null>(null);
  const [importProcessing, setImportProcessing] = useState(false);
  const extractionRequest = useRef<AbortController | null>(null);
  const extractButton = useRef<HTMLButtonElement>(null);
  useEffect(() => () => extractionRequest.current?.abort(), []);
  const [response, setResponse] = useState<EvidenceExtractionResponse | null>(initialWorkspace?.evidenceResponse ?? null);
  const [responseSourceImage, setResponseSourceImage] = useState<File | null>(null);
  const [resultRevision, setResultRevision] = useState(0);
  const [reconstruction, setReconstruction] = useState<ReconstructionWorkspaceState | null>(initialWorkspace?.reconstruction ?? null);
  const [manualImport, setManualImport] = useState<ManualImportResponse | null>(
    null,
  );
  const [providerHealth, setProviderHealth] = useState<ProviderHealth | null>(
    null,
  );
  const summary = useMemo(
    () => (response ? createEvidenceSummary(response.evidence) : null),
    [response],
  );
  const roomLabelsById = useMemo(
    () => new Map(
      response?.evidence.rooms.map((room) => [room.id, room.rawLabel]) ?? [],
    ),
    [response],
  );

  useEffect(() => {
    onWorkspaceChange?.(response ? { evidenceResponse: response, reconstruction } : null);
  }, [onWorkspaceChange, reconstruction, response]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let active = true;
    void fetch(`${API_BASE_URL}/health`)
      .then(async (result) => {
        if (!result.ok) throw new Error(`Health returned HTTP ${result.status}.`);
        return parseProviderHealth(await result.json() as unknown);
      })
      .then((health) => {
        if (active) setProviderHealth(health);
      })
      .catch(() => {
        if (active) setProviderHealth(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const extract = async () => {
    if (extractionRequest.current || importProcessing) return;
    if (selectedFile === null) {
      setError('Choose a PDF, PNG, JPG, or JPEG plan first.');
      return;
    }

    setStatus('processing');
    setError(null);
    setRequestFailure(null);
    const controller = new AbortController();
    extractionRequest.current = controller;
    const form = new FormData();
    form.append('file', selectedFile);
    form.append('evaluate_golden', String(evaluateGolden));
    form.append('save_result', String(saveResult));

    try {
      const parsed = await requestJson(`${API_BASE_URL}/api/plans/evidence`, {
        operation: 'extraction', timeoutMs: 30 * 60_000,
        init: { body: form, method: 'POST', signal: controller.signal },
        parse: parseEvidenceExtractionResponse,
      });
      if (controller.signal.aborted) return;
      // Replace the reviewed workspace only after the new result validates.
      setResponse(parsed);
      setResponseSourceImage(selectedFile.type.startsWith('image/') ? selectedFile : null);
      setResultRevision(value => value + 1);
      setReconstruction(null);
      setManualImport(null);
      setStatus('success');
    } catch (caught) {
      if (caught instanceof RequestCancelled) return;
      if (caught instanceof RequestFailure) setRequestFailure(caught.failure);
      setStatus('idle');
    } finally {
      if (extractionRequest.current === controller) extractionRequest.current = null;
      if (!controller.signal.aborted) restoreActionFocus(extractButton.current);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void extract(); };
  const cancelExtraction = () => {
    extractionRequest.current?.abort();
    extractionRequest.current = null;
    setStatus('idle');
    setError('Extraction cancelled here. Your previous review is retained; the server may still finish the earlier request.');
    restoreActionFocus(extractButton.current);
  };

  return (
    <main
      ref={workspaceRef}
      tabIndex={-1}
      aria-label="Plan editing"
      aria-hidden={!active}
      className="evidence-workspace"
      hidden={!active}
    >
      <header className="evidence-workspace__header">
        <div>
          <div className="eyebrow">Phase 4A · source evidence</div>
          <h1>Upload Plan</h1>
          <p>
            Extract reviewable evidence only. This does not create walls,
            coordinates, room polygons, or a normalized FloorPlan.
          </p>
        </div>
        <button onClick={onReturnToViewer} type="button">
          Return to 3D viewer
        </button>
      </header>

      <section className="evidence-path-grid" aria-label="Evidence extraction paths">
        <article className="evidence-path-card">
          <strong>Mock extraction</strong>
          <span>Deterministic development evidence without an external AI call.</span>
        </article>
        <article className="evidence-path-card">
          <strong>Configured automated provider extraction</strong>
          <span>
            Send the uploaded plan to the provider shown by the development indicator.
          </span>
        </article>
        <article className="evidence-path-card evidence-path-card--manual">
          <strong>ChatGPT concierge import</strong>
          <span>
            Import compact SimpleArchitecturalEvidence, map it deterministically, then use
            the same review flow.
          </span>
        </article>
      </section>

      {import.meta.env.DEV && providerHealth && (
        <aside
          className="provider-indicator"
          data-configured={providerHealth.providerConfigured}
          data-provider={providerHealth.provider}
        >
          <strong>{formatProviderName(providerHealth.provider)}</strong>
          <span>{providerHealth.model}</span>
          {providerHealth.provider === 'local_qwen' && (
            <>
              <span>
                {providerHealth.providerConfigured ? 'Configured' : 'Unconfigured'}
              </span>
              <span>
                {providerHealth.endpointReachable === true
                  ? 'Endpoint reachable'
                  : providerHealth.endpointReachable === false
                    ? 'LM Studio unreachable'
                    : 'Endpoint not checked'}
              </span>
              {providerHealth.modelAvailable === false && (
                <span>Model unavailable</span>
              )}
            </>
          )}
          {!providerHealth.providerConfigured &&
            providerHealth.provider !== 'local_qwen' && (
              <span>API key not configured</span>
            )}
        </aside>
      )}

      <section className="evidence-upload-card" aria-label="Plan upload">
        <div className="evidence-card-heading">
          <div className="eyebrow">Automated provider path</div>
          <h2>Upload a plan for extraction</h2>
          <p>
            This path uses the configured backend provider. Mock mode remains
            deterministic and does not inspect the uploaded plan.
          </p>
        </div>
        <form onSubmit={submit}>
          <label className="file-picker">
            <span>Architectural plan</span>
            <input
              disabled={status === 'processing' || importProcessing}
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              onChange={(event) =>
                setSelectedFile(event.target.files?.item(0) ?? null)
              }
              type="file"
            />
            <output>
              {selectedFile ? `Selected: ${selectedFile.name}` : 'No file selected'}
            </output>
            <small>PDF, PNG, JPG, or JPEG · maximum size is set by the API</small>
          </label>
          <div className="evidence-options">
            <label>
              <input
                disabled={status === 'processing' || importProcessing}
                checked={evaluateGolden}
                onChange={(event) => setEvaluateGolden(event.target.checked)}
                type="checkbox"
              />
              Evaluate against the Golden visible-evidence benchmark
            </label>
            <label>
              <input
                disabled={status === 'processing' || importProcessing}
                checked={saveResult}
                onChange={(event) => setSaveResult(event.target.checked)}
                type="checkbox"
              />
              Save development JSON explicitly
            </label>
          </div>
          <button ref={extractButton} disabled={status === 'processing' || importProcessing} type="submit">
            {status === 'processing' ? 'Extracting page evidence…' : 'Extract evidence'}
          </button>
        </form>
        {status === 'processing' && <button type="button" onClick={cancelExtraction}>Cancel extraction</button>}
        {error && <p className="evidence-message" role="status">{error}</p>}
        {requestFailure && <FailureNotice failure={requestFailure} onRetry={importProcessing ? undefined : () => void extract()} retryLabel="Retry extraction" />}
        {status === 'success' && (
          <p className="evidence-message evidence-message--success">
            Evidence extracted. Review uncertainty before using it downstream.
          </p>
        )}
      </section>

      <SimpleEvidenceImportPanel
        disabled={status === 'processing' || importProcessing}
        onProcessingChange={setImportProcessing}
        apiBaseUrl={API_BASE_URL}
        onClear={() => {
          if (manualImport) {
            setManualImport(null);
            setResponse(null);
            setStatus('idle');
          }
        }}
        onImported={(imported) => {
          setError(null);
          setRequestFailure(null);
          setReconstruction(null);
          setResponseSourceImage(null);
          setResultRevision(value => value + 1);
          setManualImport(imported);
          setResponse(manualImportToEvidenceResponse(imported));
          setStatus('success');
        }}
      />

      <details className="advanced-import-disclosure">
        <summary>Import Internal ArchitecturalEvidence (Advanced)</summary>
        <ManualEvidenceImportPanel
          disabled={status === 'processing' || importProcessing}
          onProcessingChange={setImportProcessing}
          apiBaseUrl={API_BASE_URL}
          onClear={() => {
            if (manualImport) {
              setManualImport(null);
              setResponse(null);
              setStatus('idle');
            }
          }}
          onImported={(imported) => {
            setError(null);
            setRequestFailure(null);
            setReconstruction(null);
            setResponseSourceImage(null);
            setResultRevision(value => value + 1);
            setManualImport(imported);
            setResponse(manualImportToEvidenceResponse(imported));
            setStatus('success');
          }}
        />
      </details>

      {response && summary && (
        <div className="evidence-results">
          <ProposalReviewPanel
            evidence={response.evidence}
            sourceImage={responseSourceImage}
            key={`${response.evidence.source.filename}-${response.evidence.extractionMetadata.modelIdentifier}-${resultRevision}`}
            initialWorkspace={reconstruction}
            onCandidatePromoted={onCandidatePromoted}
            onWorkspaceChange={setReconstruction}
          />
          <details className="drawing-review-advanced"><summary>Extraction details &amp; source evidence</summary>
          <section className="evidence-summary-card">
            <div>
              <div className="eyebrow">Extraction summary</div>
              <h2>{response.evidence.source.filename}</h2>
              <p>
                {response.evidence.extractionMetadata.provider} ·{' '}
                {response.evidence.extractionMetadata.modelIdentifier} · schema{' '}
                {response.evidence.version}
              </p>
            </div>
            <dl className="evidence-stat-grid">
              <div><dt>Pages</dt><dd>{summary.pageCount}</dd></div>
              <div><dt>Rooms</dt><dd>{summary.roomCount}</dd></div>
              <div><dt>Dimensions</dt><dd>{summary.dimensionCount}</dd></div>
              <div><dt>Doors</dt><dd>{summary.doorCount}</dd></div>
              <div><dt>Sliding openings</dt><dd>{summary.slidingOpeningCount}</dd></div>
              <div><dt>Windows</dt><dd>{summary.windowCount}</dd></div>
              <div><dt>Vents</dt><dd>{summary.ventCount}</dd></div>
              <div><dt>All openings</dt><dd>{summary.openingCount}</dd></div>
              <div><dt>Adjacency candidates</dt><dd>{summary.adjacencyCount}</dd></div>
              <div><dt>Warnings</dt><dd>{summary.warningCount}</dd></div>
            </dl>
            <p className="evidence-unit">
              Detected unit: <strong>{summary.unit}</strong> at{' '}
              {formatConfidence(response.evidence.units.confidence)} confidence
            </p>
            <p>{response.evidence.units.sourceEvidenceDescription}</p>
            {manualImport && (
              <div className="manual-import-provenance">
                <p>
                  Imported from {manualImport.importMetadata.importedFilename} on{' '}
                  {manualImport.importMetadata.importTimestamp}.
                </p>
                <p>
                  Canonical SHA-256:{' '}
                  <code>{manualImport.importMetadata.canonicalEvidenceSha256}</code>
                </p>
                {manualImport.importMetadata.originalSourcePlanFilename && (
                  <p>
                    Original plan: {manualImport.importMetadata.originalSourcePlanFilename}
                  </p>
                )}
                {manualImport.importMetadata.operatorNote && (
                  <p>Operator note: {manualImport.importMetadata.operatorNote}</p>
                )}
              </div>
            )}
            {response.savedOutputPath && (
              <p className="evidence-saved-path">
                Saved development output: {response.savedOutputPath}
              </p>
            )}
          </section>

          <section className="evidence-list-card">
            <h2>Room label evidence</h2>
            {response.evidence.rooms.length === 0 ? (
              <p>No room labels were returned.</p>
            ) : (
              <ul className="evidence-entity-list">
                {response.evidence.rooms.map((room) => (
                  <li key={room.id}>
                    <div>
                      <strong>{room.rawLabel}</strong>
                      <span>Page {room.pageIndex + 1} · {formatConfidence(room.confidence)}</span>
                    </div>
                    <p>
                      Normalized candidate: {room.normalizedLabel ?? 'unknown'}
                    </p>
                    <p>{formatPrintedDimensions(room.printedDimensions)}</p>
                    {room.possibleDuplicateOf.length > 0 && (
                      <p>Possible duplicate of {room.possibleDuplicateOf.join(', ')}</p>
                    )}
                    {room.uncertaintyReasons.length > 0 && (
                      <p>Uncertainty: {room.uncertaintyReasons.join('; ')}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="evidence-list-card">
            <h2>Opening code evidence</h2>
            {response.evidence.openings.length === 0 ? (
              <p>No opening codes or symbols were returned.</p>
            ) : (
              <ul className="evidence-entity-list evidence-entity-list--compact">
                {response.evidence.openings.map((opening) => (
                  <li key={opening.id}>
                    <div>
                      <strong>
                        {opening.normalizedCode ?? opening.rawArchitecturalCode ?? 'Uncoded'}
                      </strong>
                      <span>{opening.kind} · page {opening.pageIndex + 1} ·{' '}
                        {formatConfidence(opening.confidence)}</span>
                    </div>
                    {opening.uncertaintyReasons.length > 0 && (
                      <p>Uncertainty: {opening.uncertaintyReasons.join('; ')}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="evidence-list-card">
            <h2>Adjacency candidates</h2>
            {response.evidence.adjacencyCandidates.length === 0 ? (
              <p>No adjacency candidates were returned.</p>
            ) : (
              <ul className="evidence-entity-list evidence-entity-list--compact">
                {response.evidence.adjacencyCandidates.map((adjacency) => (
                  <li key={adjacency.id}>
                    <div>
                      <strong>
                        {roomLabelsById.get(adjacency.sourceRoomEvidenceId) ??
                          adjacency.sourceRoomEvidenceId}
                        {' ↔ '}
                        {roomLabelsById.get(adjacency.targetRoomEvidenceId) ??
                          adjacency.targetRoomEvidenceId}
                      </strong>
                      <span>{formatConfidence(adjacency.confidence)}</span>
                    </div>
                    <p>
                      {adjacency.relationshipKind}
                      {adjacency.supportingOpeningEvidenceId
                        ? ` · opening ${adjacency.supportingOpeningEvidenceId}`
                        : ''}
                    </p>
                    {adjacency.uncertaintyReasons.length > 0 && (
                      <p>
                        Uncertainty: {adjacency.uncertaintyReasons.join('; ')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {response.warnings.length > 0 && (
            <section className="evidence-list-card evidence-warning-card">
              <h2>Warnings and uncertainty</h2>
              <ul>
                {response.warnings.map((warning, index) => (
                  <li key={`${warning.code}-${warning.pageIndex ?? 'all'}-${index}`}>
                    <strong>{warning.code}</strong> — {warning.message}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {response.evaluation && (
            <section className="evidence-list-card">
              <h2>Golden visible-evidence benchmark</h2>
              <p>
                Independent metrics only; there is intentionally no aggregate
                “accuracy” score.
              </p>
              <div className="metric-table" role="table" aria-label="Golden metrics">
                {createEvaluationMetricRows(response.evaluation).map((metric) => (
                  <div className="metric-row" key={metric.label} role="row">
                    <strong role="cell">{metric.label}</strong>
                    <span role="cell">
                      {metric.expected > 0
                        ? `${metric.detected}/${metric.expected}`
                        : 'No reference count'}
                    </span>
                    <span role="cell">
                      {metric.recallPercent === 'Not scored'
                        ? 'Not scored'
                        : `Recall ${metric.recallPercent}`}
                    </span>
                    <span role="cell">Unexpected {metric.falsePositives ?? 'n/a'}</span>
                  </div>
                ))}
              </div>
              <p>
                Exact room dimension pairs:{' '}
                {response.evaluation.dimensions.exactMatchCount}/
                {response.evaluation.dimensions.expectedCount}; median absolute
                error {response.evaluation.dimensions.medianAbsoluteErrorMm ?? 'n/a'} mm.
              </p>
            </section>
          )}

          </details>
        </div>
      )}
    </main>
  );
}
