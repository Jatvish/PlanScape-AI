import { useEffect, useMemo, useState } from 'react';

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

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

interface ProposalReviewPanelProps {
  readonly evidence: ArchitecturalEvidence;
  readonly onCandidatePromoted: (result: PromotionResult) => void;
  readonly initialWorkspace?: ReconstructionWorkspaceState | null;
  readonly onWorkspaceChange?: (workspace: ReconstructionWorkspaceState | null) => void;
}

type ProposalRequestStatus = 'idle' | 'processing' | 'success';

async function apiError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null && 'detail' in body) {
      const detail = body.detail;
      if (typeof detail === 'string') {
        return detail;
      }
      if (Array.isArray(detail)) {
        const first = detail.find((item) => typeof item === 'object' && item !== null && 'msg' in item && typeof item.msg === 'string');
        if (first && typeof first === 'object' && 'msg' in first) return String(first.msg);
      }
      if (
        typeof detail === 'object' &&
        detail !== null &&
        'message' in detail &&
        typeof detail.message === 'string'
      ) {
        return detail.message;
      }
    }
  } catch {
    // The status fallback remains useful for a non-JSON upstream failure.
  }
  return `Reconstruction request failed with HTTP ${response.status}.`;
}

function initialOpeningValues(
  proposal: ReconstructionProposal,
): Record<string, OpeningReviewValues> {
  return Object.fromEntries(
    proposal.openings
      .filter((opening) => opening.requiredForPromotion)
      .map((opening) => [
        opening.id,
        {
          offsetMm: opening.offsetMm.value?.toString() ?? '',
          widthMm: opening.widthMm.value?.toString() ?? '',
          heightMm: opening.heightMm.value?.toString() ?? '',
          sillHeightMm: opening.sillHeightMm.value?.toString() ?? '',
        },
      ]),
  );
}

export function ProposalReviewPanel({
  evidence,
  onCandidatePromoted,
  initialWorkspace = null,
  onWorkspaceChange,
}: ProposalReviewPanelProps) {
  const [proposal, setProposal] = useState<ReconstructionProposal | null>(initialWorkspace?.proposal ?? null);
  const [status, setStatus] = useState<ProposalRequestStatus>(initialWorkspace ? 'success' : 'idle');
  const [error, setError] = useState<string | null>(null);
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
  >(() => {
    const values = initialWorkspace ? initialOpeningValues(initialWorkspace.proposal) : {};
    initialDecisions.filter((item) => item.kind === 'OVERRIDE_NUMERIC' && item.targetEntityId && item.targetField && typeof item.numericValue === 'number').forEach((item) => {
      if (item.targetField === 'offsetMm' || item.targetField === 'widthMm' || item.targetField === 'heightMm' || item.targetField === 'sillHeightMm') {
        values[item.targetEntityId!] = { ...values[item.targetEntityId!], [item.targetField]: item.numericValue!.toString() } as OpeningReviewValues;
      }
    });
    return values;
  });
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
  const needsSpatialReview = useMemo(
    () =>
      proposal !== null &&
      proposal.coordinateSystem.originAnchorRoomId === null,
    [proposal],
  );

  useEffect(() => {
    onWorkspaceChange?.(proposal && review ? { proposal, review } : null);
  }, [onWorkspaceChange, proposal, review]);

  const invalidateReview = (preservePreviewFloorPlan = false) => {
    setReviewResult(null);
    setPromotionResult(null);
    setPreviewError(null);
    if (!preservePreviewFloorPlan) setReviewedPreviewFloorPlan(null);
    setShowPreview(false);
  };

  const generateProposal = async () => {
    setStatus('processing');
    setError(null);
    setEvaluation(null);
    setReviewResult(null);
    setPromotionResult(null);
    setReviewedPreviewFloorPlan(null);
    setPreviewError(null);
    setShowPreview(false);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/plans/reconstruction-proposals`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ evidence }),
        },
      );
      if (!response.ok) {
        throw new Error(await apiError(response));
      }
      const parsed = parseReconstructionProposal(await response.json() as unknown);
      setProposal(parsed);
      setOpeningValues(initialOpeningValues(parsed));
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
      setError(
        caught instanceof Error
          ? caught.message
          : 'Proposal generation failed unexpectedly.',
      );
      setStatus('idle');
    }
  };

  const generateReviewedPreview = async (showAfterGeneration: boolean) => {
    if (!proposal || !review) return;
    if (!needsSpatialReview) {
      setReviewedPreviewFloorPlan(null);
      setShowPreview(showAfterGeneration);
      return;
    }
    setError(null);
    setPreviewError(null);
    setPreviewStatus('processing');
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/plans/reconstruction-proposals/review-preview`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ proposal, review }),
        },
      );
      if (!response.ok) throw new Error(await apiError(response));
      const parsed = parseReviewedProposalPreview(await response.json() as unknown);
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
      const message = caught instanceof Error
        ? caught.message
        : 'Reviewed preview generation failed.';
      setError(message);
      setPreviewError(message);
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
    if (!proposal) return;
    setError(null);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/plans/reconstruction-proposals/evaluate-golden`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(proposal),
        },
      );
      if (!response.ok) throw new Error(await apiError(response));
      setEvaluation(await response.json() as GoldenProposalEvaluation);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Evaluation failed.');
    }
  };

  const submitReview = async () => {
    if (!proposal || !review) return;
    setError(null);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/plans/reconstruction-proposals/review`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ proposal, review }),
        },
      );
      if (!response.ok) throw new Error(await apiError(response));
      setReviewResult(await response.json() as ReviewResult);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Review failed.');
    }
  };

  const promote = async () => {
    if (!proposal || !review || !reviewResult?.promotionReady) return;
    setError(null);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/plans/reconstruction-proposals/promote`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ proposal, review }),
        },
      );
      if (!response.ok) throw new Error(await apiError(response));
      const parsed = parsePromotionResult(await response.json() as unknown);
      setPromotionResult(parsed);
      onCandidatePromoted(parsed);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Promotion failed.');
    }
  };

  const setOpeningValue = (
    openingId: string,
    field: keyof OpeningReviewValues,
    value: string,
  ) => {
    invalidateReview();
    setOpeningValues((current) => ({
      ...current,
      [openingId]: {
        ...current[openingId],
        [field]: value,
      } as OpeningReviewValues,
    }));
  };

  const toggleRejected = (id: string) => {
    invalidateReview();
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
          <div className="eyebrow">Phase 4B · deterministic reconciliation</div>
          <h2>Reconstruction proposal</h2>
          <p>
            This is a proposed reconstruction and may be incomplete. It remains
            separate from Sample, Golden, and normalized accepted geometry.
          </p>
        </div>
        <button disabled={status === 'processing'} onClick={generateProposal} type="button">
          {status === 'processing'
            ? 'Generating proposal…'
            : proposal
              ? 'Regenerate reconstruction proposal'
              : 'Generate reconstruction proposal'}
        </button>
      </div>

      {error && <p className="evidence-message evidence-message--error">{error}</p>}

      {proposal && summary && (
        <div className="proposal-results">
          <section className="proposal-summary-card">
            <div>
              <strong>{proposal.metadata.proposalId}</strong>
              <span className={`proposal-status proposal-status--${proposal.status.toLowerCase()}`}>
                {proposal.status}
              </span>
            </div>
            <p>
              Unit {proposal.unitReconciliation.canonicalUnit ?? 'unresolved'} · anchor{' '}
              {proposal.coordinateSystem.originAnchorRoomId ?? 'unresolved'}
            </p>
            <p>{proposal.coordinateSystem.originDescription}</p>
            <dl className="evidence-stat-grid">
              <div><dt>Resolved rooms</dt><dd>{summary.resolvedRoomCount}</dd></div>
              <div><dt>Unresolved rooms</dt><dd>{summary.unresolvedRoomCount}</dd></div>
              <div><dt>Walls</dt><dd>{summary.wallCount}</dd></div>
              <div><dt>Openings</dt><dd>{summary.openingCount}</dd></div>
              <div><dt>Required openings</dt><dd>{summary.requiredOpeningCount}</dd></div>
              <div><dt>Blocking diagnostics</dt><dd>{summary.blockingDiagnosticCount}</dd></div>
            </dl>
            <div className="proposal-actions">
              <button
                disabled={previewStatus === 'processing'}
                onClick={togglePreview}
                type="button"
              >
                {previewStatus === 'processing'
                  ? 'Generating reviewed preview…'
                  : showPreview
                    ? 'Close proposal preview'
                    : needsSpatialReview
                      ? 'Open reviewed 3D preview'
                      : 'Open proposal preview'}
              </button>
              <button onClick={evaluateGolden} type="button">Run Golden proposal evaluation</button>
              {needsSpatialReview && (
                <button
                  onClick={() =>
                    document
                      .getElementById('reviewed-structural-openings')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  type="button"
                >
                  Add doors, windows &amp; vents
                </button>
              )}
              <button
                onClick={() => downloadStableJson(`${proposal.metadata.proposalId}.json`, proposal)}
                type="button"
              >
                Export proposal JSON
              </button>
            </div>
          </section>

          {showPreview && (
            <div id="reviewed-proposal-preview">
              <ProposalPreview
                floorPlanOverride={reviewedPreviewFloorPlan}
                proposal={proposal}
              />
            </div>
          )}

          <ProposalInspection
            evaluation={evaluation}
            onToggleRejected={toggleRejected}
            proposal={proposal}
            rejectedCandidateIds={rejectedCandidateIds}
          />

          <section className="evidence-list-card proposal-review-card">
            <h3>Human review overlay</h3>
            <p>
              Decisions are stored separately. Raw evidence and the original
              proposal are not changed by these controls.
            </p>
            {needsSpatialReview && (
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
                      .getElementById('reviewed-structural-openings')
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
            {needsSpatialReview && (
              <SpatialRoomPlacementEditor
                key={proposal.metadata.proposalId}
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
                    setOpeningAdditions((current) => [...current, opening]);
                  }
                  setOpeningPlacement(null);
                  window.setTimeout(() => {
                    document
                      .getElementById('reviewed-structural-openings')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 0);
                }}
                openingAdditions={openingAdditions}
                openingPlacement={openingPlacement}
                placements={roomPlacements}
                reviewedFloorPlan={reviewedPreviewFloorPlan}
                roomAdditions={roomAdditions}
                rooms={proposal.rooms}
              />
            )}
            {needsSpatialReview && (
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
            )}
            {needsSpatialReview && (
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
            )}
            {proposal.openings
              .filter((opening) => opening.requiredForPromotion)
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
            <label>
              <input
                checked={acceptWallEstimates}
                onChange={(event) => {
                  invalidateReview();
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
                  invalidateReview();
                  setAcceptProposal(event.target.checked);
                }}
                type="checkbox"
              />
              Explicitly accept this reviewed proposal
            </label>
            <div className="proposal-actions">
              <button onClick={submitReview} type="button">Validate review overlay</button>
              {review && (
                <button
                  onClick={() => downloadStableJson(`${review.reviewId}.json`, review)}
                  type="button"
                >
                  Export review JSON
                </button>
              )}
              <button
                disabled={!reviewResult?.promotionReady}
                onClick={promote}
                type="button"
              >
                Promote to new candidate FloorPlan
              </button>
            </div>
            {reviewResult && (
              <div className="review-result" data-ready={reviewResult.promotionReady}>
                <strong>{reviewResult.effectiveStatus}</strong>
                <span>
                  {reviewResult.promotionReady
                    ? 'Zero review blockers; candidate promotion is enabled.'
                    : `${reviewResult.diagnostics.length} review blocker(s) remain.`}
                </span>
                {reviewResult.diagnostics.map((diagnostic) => (
                  <p key={`${diagnostic.code}-${diagnostic.entityId ?? 'proposal'}`}>
                    {diagnostic.code}: {diagnostic.message}
                  </p>
                ))}
              </div>
            )}
          </section>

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
