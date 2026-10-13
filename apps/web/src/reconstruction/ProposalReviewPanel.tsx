import { useEffect, useMemo, useRef, useState } from 'react';

import type { FloorPlan } from '../domain/floorPlan';
import type { ArchitecturalEvidence } from '../evidence/evidenceTypes';
import {
  ProposalInspection,
  type GoldenProposalEvaluation,
} from './ProposalInspection';
import { ProposalPreview } from './ProposalPreview';
import { ReviewedOpeningEditor } from './ReviewedOpeningEditor';
import { ReviewedStructureEditor } from './ReviewedStructureEditor';
import { SpatialRoomPlacementEditor } from './SpatialRoomPlacementEditor';
import type { OpeningPlacementRequest } from './graphicalOpeningPlacement';
import {
  createProposalSummary,
  createReconstructionReview,
  downloadStableJson,
  restoreOpeningReviewValues,
  type OpeningReviewValues,
  type RoomReviewPlacement,
} from './reconstructionPresentation';
import {
  parsePromotionResult,
  parseReconstructionProposal,
  parseReviewedProposalPreview,
  type PromotionResult,
  type ReconstructionProposal,
  type ReconstructionReview,
  type ReviewedOpeningAddition,
  type ReviewedExteriorEdgeAddition,
  type ReviewedRoomAddition,
  type ReviewedWallAddition,
  type ReviewResult,
} from './reconstructionTypes';
import type { ReconstructionWorkspaceState } from './reconstructionWorkspace';
import { emptyOpeningScheduleReview, type OpeningScheduleReview } from './openingScheduleReview';
import { parseGoldenProposalEvaluation, parseReviewResult } from './reconstructionResponses';
import { FailureNotice } from '../ui/FailureNotice';
import { createFailure, type AppFailure, type FailureOperation } from '../ui/failures';
import { requestJson, RequestCancelled, RequestFailure } from '../ui/jsonRequest';
import { restoreActionFocus } from '../ui/restoreActionFocus';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

interface ProposalReviewPanelProps {
  readonly sourceImage?: File | null;
  readonly evidence: ArchitecturalEvidence;
  readonly onCandidatePromoted: (result: PromotionResult) => void;
  readonly initialWorkspace?: ReconstructionWorkspaceState | null;
  readonly onWorkspaceChange?: (workspace: ReconstructionWorkspaceState | null) => void;
}

type ProposalRequestStatus = 'idle' | 'processing' | 'success';

export function ProposalReviewPanel({
  sourceImage = null,
  evidence,
  onCandidatePromoted,
  initialWorkspace = null,
  onWorkspaceChange,
}: ProposalReviewPanelProps) {
  const [proposal, setProposal] = useState<ReconstructionProposal | null>(initialWorkspace?.proposal ?? null);
  const [openingScheduleReview, setOpeningScheduleReview] = useState<OpeningScheduleReview | null>(initialWorkspace?.openingScheduleReview ?? null);
  const reviewRevision = useRef(0);
  const [status, setStatus] = useState<ProposalRequestStatus>(initialWorkspace ? 'success' : 'idle');
  const [requestFailure, setRequestFailure] = useState<AppFailure | null>(null);
  const [requestPending, setRequestPending] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => activeRequest.current?.abort(), []);
  async function callApi<T>(path: string, body: unknown, operation: FailureOperation, parse: (body: unknown) => T): Promise<T> {
    if (activeRequest.current) throw new RequestCancelled();
    const returnTarget = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const controller = new AbortController(); activeRequest.current = controller;
    setRequestPending(true); setRequestFailure(null);
    try {
      return await requestJson(`${API_BASE_URL}${path}`, { operation, parse,
        init: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal } });
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null;
      if (!controller.signal.aborted) { setRequestPending(false); restoreActionFocus(returnTarget); }
    }
  }
  function reportRequestError(caught: unknown, operation: FailureOperation) {
    if (caught instanceof RequestCancelled) return;
    setRequestFailure(caught instanceof RequestFailure ? caught.failure : createFailure(operation, 'INVALID_RESPONSE'));
  }
  const [showPreview, setShowPreview] = useState(false);
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'processing'>('idle');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [reviewedPreviewFloorPlan, setReviewedPreviewFloorPlan] =
    useState<FloorPlan | null>(null);
  const [evaluation, setEvaluation] = useState<GoldenProposalEvaluation | null>(
    null,
  );
  const initialDecisions = initialWorkspace?.review.decisions ?? [];
  const [acceptProposal, setAcceptProposal] = useState(initialWorkspace?.review.status === 'ACCEPTED');
  const [acceptWallEstimates, setAcceptWallEstimates] = useState(initialDecisions.some((item) => item.id === 'accept-wall-defaults'));
  const [openingValues, setOpeningValues] = useState<
    Record<string, OpeningReviewValues>
  >(() => initialWorkspace ? restoreOpeningReviewValues(initialWorkspace.proposal, initialDecisions) : {});
  const [roomPlacements, setRoomPlacements] = useState<
    Record<string, RoomReviewPlacement>
  >(() => Object.fromEntries(Object.entries(
    initialDecisions.filter((item) => item.kind === 'OVERRIDE_NUMERIC' && item.targetEntityId && item.targetField && typeof item.numericValue === 'number')
      .reduce<Record<string, Record<string, number>>>((result, item) => ({ ...result, [item.targetEntityId!]: { ...result[item.targetEntityId!], [item.targetField!]: item.numericValue! } }), {}),
  ).flatMap(([id, value]) => Number.isFinite(value.xMm) && Number.isFinite(value.yMm) && Number.isFinite(value.widthMm) && Number.isFinite(value.depthMm) && (value.rotationDegrees === 0 || value.rotationDegrees === 90 || value.rotationDegrees === 180 || value.rotationDegrees === 270)
    ? [[id, value as unknown as RoomReviewPlacement]] : [])));
  const [roomAdditions, setRoomAdditions] = useState<
    readonly ReviewedRoomAddition[]
  >(initialWorkspace?.review.roomAdditions ?? []);
  const [openingAdditions, setOpeningAdditions] = useState<
    readonly ReviewedOpeningAddition[]
  >(initialWorkspace?.review.openingAdditions ?? []);
  const [wallAdditions, setWallAdditions] = useState<
    readonly ReviewedWallAddition[]
  >(initialWorkspace?.review.wallAdditions ?? []);
  const [exteriorEdgeAdditions, setExteriorEdgeAdditions] = useState<
    readonly ReviewedExteriorEdgeAddition[]
  >((initialWorkspace?.review.exteriorEdgeAdditions ?? []).map((edge) =>
    edge.classification === 'EXPOSED_EDGE' && edge.curbHeightMm <= 0
      ? { ...edge, curbHeightMm: 150 }
      : edge,
  ));
  const [openingPlacement, setOpeningPlacement] =
    useState<OpeningPlacementRequest | null>(null);
  const [rejectedCandidateIds, setRejectedCandidateIds] = useState<Set<string>>(
    new Set(initialDecisions.filter((item) => item.kind === 'REJECT_CANDIDATE' && item.targetEntityId).map((item) => item.targetEntityId!)),
  );
  const [reviewedAt, setReviewedAt] = useState(initialWorkspace?.review.reviewedAt ?? '');
  const [reviewResult, setReviewResult] = useState<ReviewResult | null>(null);
  const [promotionResult, setPromotionResult] = useState<PromotionResult | null>(
    null,
  );
  const summary = useMemo(
    () => (proposal ? createProposalSummary(proposal) : null),
    [proposal],
  );
  const review = useMemo<ReconstructionReview | null>(
    () =>
      proposal
        ? createReconstructionReview(
            proposal,
            {
              acceptProposal,
              acceptWallEstimates,
              openingValues,
              rejectedCandidateIds,
              roomPlacements,
              roomAdditions,
              openingAdditions,
              wallAdditions,
              exteriorEdgeAdditions,
            },
            reviewedAt || proposal.metadata.generatedAt,
          )
        : null,
    [
      acceptProposal,
      acceptWallEstimates,
      openingValues,
      proposal,
      rejectedCandidateIds,
      reviewedAt,
      roomAdditions,
      roomPlacements,
      openingAdditions,
      wallAdditions,
      exteriorEdgeAdditions,
    ],
  );
  useEffect(() => {
    onWorkspaceChange?.(proposal && review ? { proposal, review, ...(openingScheduleReview ? { openingScheduleReview } : {}), ...(initialWorkspace?.scheduleRestoreWarning ? { scheduleRestoreWarning: initialWorkspace.scheduleRestoreWarning } : {}) } : null);
  }, [onWorkspaceChange, proposal, review, openingScheduleReview, initialWorkspace?.scheduleRestoreWarning]);

  const invalidateReview = (preservePreviewFloorPlan = false) => {
    reviewRevision.current += 1;
    setReviewResult(null);
    setPromotionResult(null);
    setPreviewError(null);
    if (!preservePreviewFloorPlan) setReviewedPreviewFloorPlan(null);
    setShowPreview(false);
  };

  const generateProposal = async () => {
    if (activeRequest.current) return;
    const revision = reviewRevision.current;
    setStatus('processing');
    try {
      const parsed = await callApi('/api/plans/reconstruction-proposals', { evidence }, 'proposal', parseReconstructionProposal);
      if (reviewRevision.current !== revision) { setStatus('idle'); return; }
      reviewRevision.current += 1;
      setEvaluation(null); setReviewResult(null); setPromotionResult(null);
      setReviewedPreviewFloorPlan(null); setPreviewError(null); setShowPreview(false);
      setProposal(parsed);
      setOpeningScheduleReview(emptyOpeningScheduleReview(parsed));
      setOpeningValues(restoreOpeningReviewValues(parsed, []));
      setRoomPlacements({});
      setRoomAdditions([]);
      setOpeningAdditions([]);
      setWallAdditions([]);
      setExteriorEdgeAdditions([]);
      setOpeningPlacement(null);
      setRejectedCandidateIds(new Set());
      setAcceptProposal(false);
      setAcceptWallEstimates(false);
      setReviewedAt(new Date().toISOString());
      setStatus('success');
    } catch (caught) {
      reportRequestError(caught, 'proposal');
      setStatus('idle');
    }
  };

  const generateReviewedPreview = async (showAfterGeneration: boolean) => {
    if (!proposal || !review || activeRequest.current) return;
    const revision = reviewRevision.current;
    setPreviewError(null);
    setPreviewStatus('processing');
    try {
      const parsed = await callApi('/api/plans/reconstruction-proposals/review-preview', { proposal, review, wallsOnly: !showAfterGeneration }, 'review-preview', parseReviewedProposalPreview);
      if (reviewRevision.current !== revision) return;
      setReviewedPreviewFloorPlan(parsed.floorPlan);
      setShowPreview(showAfterGeneration);
      if (showAfterGeneration) {
        window.setTimeout(() => {
          document
            .getElementById('reviewed-proposal-preview')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 0);
      }
    } catch (caught) {
      if (reviewRevision.current !== revision) return;
      if (caught instanceof RequestCancelled) return;
      reportRequestError(caught, 'review-preview');
      setPreviewError('Preview could not be prepared. Your drawing edits are retained; check the recovery message above and try again.');
    } finally {
      setPreviewStatus('idle');
    }
  };

  const togglePreview = async () => {
    if (showPreview) {
      setShowPreview(false);
      return;
    }
    await generateReviewedPreview(true);
  };

  const evaluateGolden = async () => {
    if (!proposal || activeRequest.current) return;
    const revision = reviewRevision.current;
    try {
      const parsed = await callApi('/api/plans/reconstruction-proposals/evaluate-golden', proposal, 'evaluation', parseGoldenProposalEvaluation);
      if (reviewRevision.current === revision) setEvaluation(parsed);
    } catch (caught) {
      if (reviewRevision.current === revision) reportRequestError(caught, 'evaluation');
    }
  };

  const submitReview = async () => {
    if (!proposal || !review || activeRequest.current) return;
    const revision = reviewRevision.current;
    try {
      const parsed = await callApi('/api/plans/reconstruction-proposals/review', { proposal, review }, 'review', body => parseReviewResult(body, proposal.metadata.proposalId, review.reviewId));
      if (reviewRevision.current === revision) setReviewResult(parsed);
    } catch (caught) {
      if (reviewRevision.current === revision) reportRequestError(caught, 'review');
    }
  };

  const promote = async () => {
    if (!proposal || !review || !reviewResult?.promotionReady || activeRequest.current) return;
    const revision = reviewRevision.current;
    try {
      const parsed = await callApi('/api/plans/reconstruction-proposals/promote', { proposal, review }, 'promotion', parsePromotionResult);
      if (reviewRevision.current !== revision) return;
      setPromotionResult(parsed);
      onCandidatePromoted(parsed);
    } catch (caught) {
      if (reviewRevision.current === revision) reportRequestError(caught, 'promotion');
    }
  };

  const setOpeningValue = (
    openingId: string,
    field: keyof OpeningReviewValues,
    value: string,
  ) => {
    invalidateReview(true);
    setOpeningValues((current) => ({
      ...current,
      [openingId]: {
        ...current[openingId],
        [field]: value,
      } as OpeningReviewValues,
    }));
  };

  const toggleRejected = (id: string) => {
    invalidateReview(true);
    setOpeningPlacement(null);
    setRejectedCandidateIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section className="proposal-workspace" aria-label="Reconstruction proposal">
      <div className="proposal-workspace__intro">
        <div>
          <div className="eyebrow">Build from your plan</div>
          <h2>Review the plan before building</h2>
          <p>
            Check the suggested layout on your drawing, correct anything missing,
            then preview and build your reviewed 3D model.
          </p>
        </div>
        <button disabled={status === 'processing' || requestPending} onClick={generateProposal} type="button">
          {status === 'processing'
            ? 'Finding the layout…'
            : proposal
              ? 'Start a new layout review'
              : 'Find the layout'}
        </button>
      </div>

      {requestFailure && <FailureNotice failure={requestFailure} />}
      {requestPending && <p role="status">Preparing the requested result. Your drawing edits are retained.</p>}

      {proposal && summary && (
        <div className="proposal-results">
          <section className="proposal-summary-card">
            <div>
              <strong>{proposal.metadata.sourceFilename}</strong>
              <span className={`proposal-status proposal-status--${proposal.status.toLowerCase()}`}>
                {summary.blockingDiagnosticCount ? 'Needs review' : 'Ready to review'}
              </span>
            </div>
            <dl className="evidence-stat-grid">
              <div><dt>Resolved rooms</dt><dd>{summary.resolvedRoomCount}</dd></div>
              <div><dt>Unresolved rooms</dt><dd>{summary.unresolvedRoomCount}</dd></div>
              <div><dt>Walls</dt><dd>{summary.wallCount}</dd></div>
              <div><dt>Openings</dt><dd>{summary.openingCount}</dd></div>
              <div><dt>Required openings</dt><dd>{summary.requiredOpeningCount}</dd></div>
              <div><dt>Checks to resolve</dt><dd>{summary.blockingDiagnosticCount}</dd></div>
            </dl>
            <div className="proposal-actions">
              <button
                disabled={previewStatus === 'processing' || requestPending}
                onClick={togglePreview}
                type="button"
              >
                {previewStatus === 'processing'
                  ? 'Generating reviewed preview…'
                  : showPreview
                    ? 'Close proposal preview'
                    : 'Preview reviewed model in 3D'}
              </button>
              {(
                <button
                  onClick={() => {
                    setShowPreview(false);
                    document
                      .getElementById('reviewed-room-footprints')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  type="button"
                >
                  Review drawing &amp; openings
                </button>
              )}
            </div>
          </section>

          {showPreview && (
            <div id="reviewed-proposal-preview">
              <div className="proposal-actions proposal-preview-return">
                <button className="upload-plan-action" onClick={() => {
                  setShowPreview(false);
                  window.setTimeout(() => document.getElementById('reviewed-room-footprints')
                    ?.scrollIntoView({behavior:'smooth',block:'start'}),0);
                }} type="button">Back to plan editing</button>
                <span>Edit rooms, doors, windows and wall openings on the drawing.</span>
              </div>
              <ProposalPreview
                floorPlanOverride={reviewedPreviewFloorPlan}
                proposal={proposal}
              />
            </div>
          )}

          <section className="evidence-list-card proposal-review-card">
            <h3>Check your plan</h3>
            <p>
              Work on the drawing below. Your corrections are saved with the project.
            </p>
            {(
              <nav className="review-workflow-links" aria-label="Human review sections">
                <button
                  onClick={() =>
                    document
                      .getElementById('reviewed-room-footprints')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  type="button"
                >
                  1. Rooms &amp; spaces
                </button>
                <button
                  onClick={() =>
                    document
                      .getElementById('reviewed-room-footprints')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  type="button"
                >
                  2. Doors, windows &amp; vents
                </button>
                <button
                  onClick={() =>
                    document
                      .getElementById('reviewed-structural-layout')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  type="button"
                >
                  3. Walls &amp; balcony edges
                </button>
              </nav>
            )}
            {(
              <SpatialRoomPlacementEditor
                key={proposal.metadata.proposalId}
                sourceImage={sourceImage}
                openingEvidence={evidence.openings}
                textEvidence={evidence}
                scheduleReview={openingScheduleReview ?? emptyOpeningScheduleReview(proposal)}
                scheduleRestoreWarning={initialWorkspace?.scheduleRestoreWarning}
                onScheduleChange={(next) => { setOpeningPlacement(null); setOpeningScheduleReview(next); }}
                openingSuggestions={proposal.openings}
                sourcePages={evidence.source.pages}
                rejectedIds={rejectedCandidateIds}
                onToggleRejected={toggleRejected}
                onOpeningsChange={(openings) => { invalidateReview(true); setOpeningAdditions([...openings]); }}
                onBeginOpeningPlacement={(request) => { setOpeningPlacement(request); document.getElementById('blueprint-spatial-canvas')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}
                onPrepareWalls={() => { setOpeningPlacement(null); void generateReviewedPreview(false); }}
                preparingWalls={previewStatus === 'processing'}
                onPlacementsChange={(placements) => {
                  invalidateReview();
                  setRoomPlacements({ ...placements });
                  setOpeningAdditions([]);
                  setWallAdditions([]);
                  setExteriorEdgeAdditions([]);
                  setOpeningPlacement(null);
                }}
                onRoomAdditionsChange={(additions) => {
                  invalidateReview();
                  setRoomAdditions([...additions]);
                  setOpeningAdditions([]);
                  setWallAdditions([]);
                  setExteriorEdgeAdditions([]);
                  setOpeningPlacement(null);
                }}
                onOpeningPlacementCancel={() => setOpeningPlacement(null)}
                onOpeningPlacementComplete={(opening) => {
                  invalidateReview(true);
                  if ('classification' in opening) {
                    setExteriorEdgeAdditions((current) => [...current, opening]);
                  } else {
                    setOpeningAdditions((current) => [...current.filter((item) => item.id !== opening.id && (!opening.sourceOpeningCandidateId || item.sourceOpeningCandidateId !== opening.sourceOpeningCandidateId)), opening]);
                  }
                  setOpeningPlacement(null);
                }}
                openingAdditions={openingAdditions}
                openingPlacement={openingPlacement}
                placements={roomPlacements}
                reviewedFloorPlan={reviewedPreviewFloorPlan}
                roomAdditions={roomAdditions}
                rooms={proposal.rooms}
              />
            )}
            <details className="drawing-review-advanced"><summary>Advanced walls &amp; balcony edges</summary>
              <ReviewedStructureEditor
                onOpenPreview={() => void generateReviewedPreview(true)}
                onWallsChange={(walls) => {
                  invalidateReview();
                  setWallAdditions([...walls]);
                  setExteriorEdgeAdditions([]);
                  setOpeningAdditions([]);
                }}
                walls={wallAdditions}
              />
            </details>
            <details className="drawing-review-advanced"><summary>Add a missing opening or balcony railing</summary>
              <ReviewedOpeningEditor
                activePlacement={openingPlacement}
                floorPlan={reviewedPreviewFloorPlan}
                generatingWalls={previewStatus === 'processing'}
                onBeginPlacement={(request) => {
                  setOpeningPlacement(request);
                  window.setTimeout(() => {
                    document
                      .getElementById('blueprint-spatial-canvas')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 0);
                }}
                onCancelPlacement={() => setOpeningPlacement(null)}
                onGenerateWalls={() => {
                  setOpeningPlacement(null);
                  void generateReviewedPreview(false).then(() => {
                    window.setTimeout(() => {
                      document
                        .getElementById('blueprint-spatial-canvas')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 0);
                  });
                }}
                onOpeningsChange={(openings) => {
                  invalidateReview(true);
                  setOpeningAdditions([...openings]);
                }}
                onOpenPreview={() => void generateReviewedPreview(true)}
                openings={openingAdditions}
                previewError={previewError}
              />
            </details>
            <details className="drawing-review-advanced"><summary>Advanced opening measurements</summary>
            {proposal.openings
              .filter((opening) => opening.requiredForPromotion && !openingAdditions.some((item) => item.sourceOpeningCandidateId === opening.id))
              .map((opening) => (
                <fieldset key={opening.id}>
                  <legend>{opening.code ?? opening.id} opening overrides (mm)</legend>
                  {(
                    [
                      ['offsetMm', 'Offset'],
                      ['widthMm', 'Width'],
                      ['heightMm', 'Height'],
                      ['sillHeightMm', 'Sill height'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field}>
                      {label}
                      <input
                        inputMode="decimal"
                        min="0"
                        onChange={(event) => setOpeningValue(opening.id, field, event.target.value)}
                        type="number"
                        value={openingValues[opening.id]?.[field] ?? ''}
                      />
                    </label>
                  ))}
                </fieldset>
              ))}
            </details>
            <label>
              <input
                checked={acceptWallEstimates}
                onChange={(event) => {
                  invalidateReview(true);
                  setAcceptWallEstimates(event.target.checked);
                }}
                type="checkbox"
              />
              Accept estimated 150 mm wall thickness and 3000 mm height
            </label>
            <label>
              <input
                checked={acceptProposal}
                onChange={(event) => {
                  invalidateReview(true);
                  setAcceptProposal(event.target.checked);
                }}
                type="checkbox"
              />
              I have checked this layout against my drawing
            </label>
            <div className="proposal-actions">
              <button disabled={requestPending} onClick={submitReview} type="button">Check for building issues</button>
              {review && (
                <button
                  onClick={() => downloadStableJson(`${review.reviewId}.json`, review)}
                  type="button"
                >
                  Export review JSON
                </button>
              )}
              <button
                disabled={!reviewResult?.promotionReady || requestPending}
                onClick={promote}
                type="button"
              >
                Build reviewed 3D model
              </button>
            </div>
            {reviewResult && (
              <div className="review-result" data-ready={reviewResult.promotionReady}>
                <strong>{reviewResult.effectiveStatus}</strong>
                <span>
                  {reviewResult.promotionReady
                    ? 'Your review passed. You can build the 3D model.'
                    : `${reviewResult.diagnostics.length} issue(s) still need attention.`}
                </span>
                {reviewResult.diagnostics.map((diagnostic) => (
                  <p key={`${diagnostic.code}-${diagnostic.entityId ?? 'proposal'}`}>
                    {diagnostic.code}: {diagnostic.message}
                  </p>
                ))}
              </div>
            )}
          </section>
          <details className="drawing-review-advanced">
            <summary>Technical details &amp; exports</summary>
            <p>{proposal.coordinateSystem.originDescription}</p>
            <div className="proposal-actions"><button disabled={requestPending} onClick={evaluateGolden} type="button">Run Golden proposal evaluation</button><button onClick={() => downloadStableJson(`${proposal.metadata.proposalId}.json`, proposal)} type="button">Export proposal JSON</button></div>
            <ProposalInspection evaluation={evaluation} onToggleRejected={toggleRejected} proposal={proposal} rejectedCandidateIds={rejectedCandidateIds} />
          </details>

          {promotionResult && (
            <section className="evidence-list-card candidate-success-card">
              <h3>Candidate created: {promotionResult.manifest.candidateId}</h3>
              <p>
                The candidate is session-only and selectable separately in the
                3D viewer. Sample and Golden were not overwritten.
              </p>
              <div className="proposal-actions">
                <button
                  onClick={() => downloadStableJson(`${promotionResult.manifest.candidateId}.floorplan.json`, promotionResult.candidate)}
                  type="button"
                >
                  Export candidate JSON
                </button>
                <button
                  onClick={() => downloadStableJson(`${promotionResult.manifest.candidateId}.manifest.json`, promotionResult.manifest)}
                  type="button"
                >
                  Export manifest JSON
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </section>
  );
}
