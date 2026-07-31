import { formatConfidence } from '../evidence/evidenceSummary';
import type { ReconstructionProposal } from './reconstructionTypes';

export interface GoldenProposalEvaluation {
  readonly adjacency: {
    readonly detectedExpectedCount: number;
    readonly expectedCount: number;
    readonly falsePositiveCount: number;
    readonly recall: number;
  };
  readonly benchmarkVersion: string;
  readonly dimensions: {
    readonly expectedCount: number;
    readonly medianAbsoluteErrorMm: number | null;
    readonly mismatchCount: number;
    readonly orderedMatchCount: number;
    readonly resolvedCount: number;
    readonly rotatedMatchCount: number;
  };
  readonly openings: {
    readonly expectedCodeMatch: boolean;
    readonly expectedConnectedPairMatch: boolean;
    readonly expectedKindMatch: boolean;
    readonly expectedParentWallMatch: boolean;
    readonly unresolvedRequiredCount: number;
  };
  readonly placement: {
    readonly matchedCount: number;
    readonly maximumCentroidErrorMm: number | null;
    readonly medianCentroidErrorMm: number | null;
    readonly medianEdgeErrorMm: number | null;
    readonly translationXMm: number | null;
    readonly translationYMm: number | null;
  };
  readonly relativeOrdering: {
    readonly comparisonCount: number;
    readonly correctCount: number;
  };
  readonly topology: {
    readonly blockingDiagnosticCount: number;
    readonly expectedRoomCount: number;
    readonly reachableExpectedRoomCount: number;
    readonly unresolvedRoomCount: number;
  };
  readonly walls: {
    readonly duplicateCount: number;
    readonly expectedSharedPairRecall: {
      readonly detectedExpectedCount: number;
      readonly expectedCount: number;
      readonly recall: number;
    };
    readonly nearParallelCount: number;
    readonly sharedCount: number;
    readonly totalCount: number;
    readonly zeroLengthCount: number;
  };
}

interface ProposalInspectionProps {
  readonly evaluation: GoldenProposalEvaluation | null;
  readonly onToggleRejected: (id: string) => void;
  readonly proposal: ReconstructionProposal;
  readonly rejectedCandidateIds: ReadonlySet<string>;
}

export function ProposalInspection({
  evaluation,
  onToggleRejected,
  proposal,
  rejectedCandidateIds,
}: ProposalInspectionProps) {
  return (
    <>
      <section className="evidence-list-card">
        <h3>Rooms</h3>
        <ul className="proposal-entity-list">
          {proposal.rooms.map((room) => (
            <li key={room.id} data-status={room.status}>
              <div>
                <strong>
                  {room.normalizedLabel.value ?? room.rawLabels.join(' / ')}
                </strong>
                <span>{room.status} · {formatConfidence(room.confidence)}</span>
              </div>
              <p>
                Dimensions {room.dimensions.selectedWidthMm.value ?? '?'} ×{' '}
                {room.dimensions.selectedDepthMm.value ?? '?'} mm · placement{' '}
                {room.placement.xMm.value ?? '?'}, {room.placement.yMm.value ?? '?'} mm
              </p>
              <p>
                Provenance:{' '}
                {room.dimensions.selectedWidthMm.provenance.derivationKind} ·{' '}
                {room.placement.xMm.provenance.derivationKind}
              </p>
              {room.identityWarnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </li>
          ))}
        </ul>
      </section>

      <section className="evidence-list-card">
        <h3>Canonical wall candidates</h3>
        <p>
          Physical shared spans are emitted once. Thickness and height are
          documented estimates requiring review acceptance.
        </p>
        <ul className="proposal-entity-list proposal-entity-list--dense">
          {proposal.walls.map((wall) => (
            <li key={wall.id}>
              <div>
                <strong>{wall.id}</strong>
                <span>
                  {wall.classification} · {formatConfidence(wall.confidence)}
                </span>
              </div>
              <p>
                ({wall.start.x}, {wall.start.y}) → ({wall.end.x}, {wall.end.y}) mm ·{' '}
                {wall.thicknessMm.value} mm thick · {wall.heightMm.value} mm high
              </p>
              <p>Rooms: {wall.sourceRoomCandidateIds.join(', ')}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="evidence-list-card">
        <h3>Opening candidates</h3>
        <ul className="proposal-entity-list proposal-entity-list--dense">
          {proposal.openings.map((opening) => (
            <li key={opening.id} data-status={opening.status}>
              <div>
                <strong>{opening.code ?? 'Uncoded'} · {opening.kind}</strong>
                <span>
                  {opening.requiredForPromotion ? 'REQUIRED' : opening.status} ·{' '}
                  {formatConfidence(opening.confidence)}
                </span>
              </div>
              <p>
                Parent {opening.selectedParentWallId ?? 'unresolved'} · ranked{' '}
                {opening.parentWallCandidates.length} candidate(s)
              </p>
              <p>
                Offset {opening.offsetMm.value ?? '?'} · width{' '}
                {opening.widthMm.value ?? '?'} · height {opening.heightMm.value ?? '?'} ·{' '}
                sill {opening.sillHeightMm.value ?? '?'} mm
              </p>
              {!opening.requiredForPromotion && (
                <label>
                  <input
                    checked={rejectedCandidateIds.has(opening.id)}
                    onChange={() => onToggleRejected(opening.id)}
                    type="checkbox"
                  />
                  Reject this non-blocking candidate in review overlay
                </label>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="evidence-list-card">
        <h3>Constraints and diagnostics</h3>
        <p>
          {proposal.constraints.filter((item) => item.status === 'SATISFIED').length}{' '}
          satisfied ·{' '}
          {proposal.constraints.filter((item) => item.status === 'VIOLATED').length}{' '}
          violated ·{' '}
          {proposal.constraints.filter((item) => item.status === 'UNRESOLVED').length}{' '}
          unresolved
        </p>
        <ul className="proposal-diagnostics">
          {proposal.diagnostics.map((diagnostic, index) => (
            <li
              data-severity={diagnostic.severity}
              key={`${diagnostic.code}-${diagnostic.entityId ?? index}`}
            >
              <strong>{diagnostic.severity} · {diagnostic.code}</strong>
              <span>{diagnostic.message}</span>
            </li>
          ))}
        </ul>
      </section>

      {evaluation && <GoldenEvaluationPanel evaluation={evaluation} />}
    </>
  );
}

function GoldenEvaluationPanel({
  evaluation,
}: {
  readonly evaluation: GoldenProposalEvaluation;
}) {
  return (
    <section className="evidence-list-card">
      <h3>Golden proposal benchmark · {evaluation.benchmarkVersion}</h3>
      <p>No aggregate accuracy score is produced.</p>
      <dl className="proposal-metrics">
        <div>
          <dt>Dimensions</dt>
          <dd>
            {evaluation.dimensions.orderedMatchCount} ordered +{' '}
            {evaluation.dimensions.rotatedMatchCount} rotated /{' '}
            {evaluation.dimensions.expectedCount}; median error{' '}
            {evaluation.dimensions.medianAbsoluteErrorMm ?? 'n/a'} mm
          </dd>
        </div>
        <div>
          <dt>Translation-aligned placement</dt>
          <dd>
            {evaluation.placement.matchedCount} rooms; median centroid{' '}
            {evaluation.placement.medianCentroidErrorMm?.toFixed(1) ?? 'n/a'} mm;
            max {evaluation.placement.maximumCentroidErrorMm?.toFixed(1) ?? 'n/a'} mm
          </dd>
        </div>
        <div>
          <dt>Relative ordering</dt>
          <dd>
            {evaluation.relativeOrdering.correctCount}/
            {evaluation.relativeOrdering.comparisonCount}
          </dd>
        </div>
        <div>
          <dt>Adjacency</dt>
          <dd>
            {evaluation.adjacency.detectedExpectedCount}/
            {evaluation.adjacency.expectedCount}; false positives{' '}
            {evaluation.adjacency.falsePositiveCount}
          </dd>
        </div>
        <div>
          <dt>Shared walls</dt>
          <dd>
            {evaluation.walls.expectedSharedPairRecall.detectedExpectedCount}/
            {evaluation.walls.expectedSharedPairRecall.expectedCount}; duplicates{' '}
            {evaluation.walls.duplicateCount}; zero length{' '}
            {evaluation.walls.zeroLengthCount}
          </dd>
        </div>
        <div>
          <dt>Opening</dt>
          <dd>
            code {String(evaluation.openings.expectedCodeMatch)} · kind{' '}
            {String(evaluation.openings.expectedKindMatch)} · connected rooms{' '}
            {String(evaluation.openings.expectedConnectedPairMatch)} · parent{' '}
            {String(evaluation.openings.expectedParentWallMatch)}
          </dd>
        </div>
        <div>
          <dt>Topology</dt>
          <dd>
            {evaluation.topology.reachableExpectedRoomCount}/
            {evaluation.topology.expectedRoomCount} reachable;{' '}
            {evaluation.topology.blockingDiagnosticCount} blocker(s)
          </dd>
        </div>
      </dl>
    </section>
  );
}
