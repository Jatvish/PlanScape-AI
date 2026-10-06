import type { FloorPlan } from '../domain/floorPlan';
import type {
  PromotionResult,
  ReconstructionProposal,
  ReconstructionReview,
  ReviewedExteriorEdgeAddition,
  ReviewedOpeningAddition,
  ReviewedRoomAddition,
  ReviewedWallAddition,
  ReviewDecision,
} from './reconstructionTypes';

export interface ProposalSummary {
  readonly blockingDiagnosticCount: number;
  readonly openingCount: number;
  readonly requiredOpeningCount: number;
  readonly resolvedRoomCount: number;
  readonly roomCount: number;
  readonly unresolvedRoomCount: number;
  readonly wallCount: number;
}

export interface OpeningReviewValues {
  readonly heightMm: string;
  readonly offsetMm: string;
  readonly sillHeightMm: string;
  readonly widthMm: string;
}

export interface RoomReviewPlacement {
  readonly depthMm: number;
  readonly rotationDegrees: 0 | 90 | 180 | 270;
  readonly widthMm: number;
  readonly xMm: number;
  readonly yMm: number;
}

export interface ReviewDraft {
  readonly acceptProposal: boolean;
  readonly acceptWallEstimates: boolean;
  readonly exteriorEdgeAdditions?: readonly ReviewedExteriorEdgeAddition[];
  readonly openingValues: Readonly<Record<string, OpeningReviewValues>>;
  readonly openingAdditions?: readonly ReviewedOpeningAddition[];
  readonly rejectedCandidateIds: ReadonlySet<string>;
  readonly roomAdditions?: readonly ReviewedRoomAddition[];
  readonly roomPlacements?: Readonly<Record<string, RoomReviewPlacement>>;
  readonly wallAdditions?: readonly ReviewedWallAddition[];
}

export function restoreOpeningReviewValues(
  proposal: ReconstructionProposal,
  decisions: readonly ReviewDecision[],
): Record<string, OpeningReviewValues> {
  const values: Record<string, OpeningReviewValues> = {};
  for (const opening of proposal.openings) {
    if (!opening.requiredForPromotion) continue;
    values[opening.id] = {
      offsetMm: opening.offsetMm.value?.toString() ?? '',
      widthMm: opening.widthMm.value?.toString() ?? '',
      heightMm: opening.heightMm.value?.toString() ?? '',
      sillHeightMm: opening.sillHeightMm.value?.toString() ?? '',
    };
  }
  for (const decision of decisions) {
    const id = decision.targetEntityId;
    const field = decision.targetField;
    if (decision.kind !== 'OVERRIDE_NUMERIC' || !id
      || !proposal.openings.some((opening) => opening.id === id)
      || typeof decision.numericValue !== 'number' || !Number.isFinite(decision.numericValue)
      || (field !== 'offsetMm' && field !== 'widthMm' && field !== 'heightMm' && field !== 'sillHeightMm')) continue;
    const current = values[id] ?? { offsetMm: '', widthMm: '', heightMm: '', sillHeightMm: '' };
    values[id] = { ...current, [field]: decision.numericValue.toString() };
  }
  return values;
}

export function createProposalSummary(
  proposal: ReconstructionProposal,
): ProposalSummary {
  const resolvedRoomCount = proposal.rooms.filter(
    (room) => room.status === 'RESOLVED',
  ).length;
  return {
    blockingDiagnosticCount: proposal.diagnostics.filter(
      (item) => item.severity === 'BLOCKING',
    ).length,
    openingCount: proposal.openings.length,
    requiredOpeningCount: proposal.openings.filter(
      (opening) => opening.requiredForPromotion,
    ).length,
    resolvedRoomCount,
    roomCount: proposal.rooms.length,
    unresolvedRoomCount: proposal.rooms.length - resolvedRoomCount,
    wallCount: proposal.walls.length,
  };
}

function isFiniteNumber(value: number | null): value is number {
  return value !== null && Number.isFinite(value);
}

export function createProposalPreviewFloorPlan(
  proposal: ReconstructionProposal,
): FloorPlan {
  const rooms = proposal.rooms.flatMap((room) => {
    const x = room.placement.xMm.value;
    const y = room.placement.yMm.value;
    const width = room.dimensions.selectedWidthMm.value;
    const depth = room.dimensions.selectedDepthMm.value;
    if (
      room.status !== 'RESOLVED' ||
      !isFiniteNumber(x) ||
      !isFiniteNumber(y) ||
      !isFiniteNumber(width) ||
      !isFiniteNumber(depth) ||
      width <= 0 ||
      depth <= 0
    ) {
      return [];
    }
    return [
      {
        id: room.id,
        name: room.normalizedLabel.value ?? room.rawLabels[0] ?? room.id,
        polygon: [
          [x, y],
          [x + width, y],
          [x + width, y + depth],
          [x, y + depth],
        ] as const,
        floorElevation: 0,
        ceilingHeight: 3000,
      },
    ];
  });
  const walls = proposal.walls.flatMap((wall) => {
    const values = [
      wall.start.x,
      wall.start.y,
      wall.end.x,
      wall.end.y,
      wall.thicknessMm.value,
      wall.heightMm.value,
    ];
    if (
      wall.status !== 'RESOLVED' ||
      !values.every(isFiniteNumber) ||
      wall.thicknessMm.value === null ||
      wall.heightMm.value === null ||
      wall.thicknessMm.value <= 0 ||
      wall.heightMm.value <= 0 ||
      (wall.start.x === wall.end.x && wall.start.y === wall.end.y)
    ) {
      return [];
    }
    return [
      {
        id: wall.id,
        start: [wall.start.x, wall.start.y] as const,
        end: [wall.end.x, wall.end.y] as const,
        thickness: wall.thicknessMm.value,
        height: wall.heightMm.value,
      },
    ];
  });
  const wallIds = new Set(walls.map((wall) => wall.id));
  const validOpenings = proposal.openings.filter(
    (opening) =>
      opening.selectedParentWallId !== null &&
      wallIds.has(opening.selectedParentWallId) &&
      isFiniteNumber(opening.offsetMm.value) &&
      isFiniteNumber(opening.widthMm.value) &&
      isFiniteNumber(opening.heightMm.value) &&
      isFiniteNumber(opening.sillHeightMm.value) &&
      opening.offsetMm.value >= 0 &&
      opening.widthMm.value > 0 &&
      opening.heightMm.value > 0 &&
      opening.sillHeightMm.value >= 0,
  );
  const adaptOpening = (opening: (typeof validOpenings)[number]) => ({
    id: opening.id,
    code: opening.code ?? undefined,
    wallId: opening.selectedParentWallId as string,
    offset: opening.offsetMm.value as number,
    width: opening.widthMm.value as number,
    height: opening.heightMm.value as number,
    sillHeight: opening.sillHeightMm.value as number,
  });

  return {
    version: '1.0',
    units: 'mm',
    building: {
      name: `Unvalidated proposal: ${proposal.metadata.sourceFilename}`,
      defaultCeilingHeight: 3000,
    },
    source: {
      kind: proposal.metadata.sourceFilename.toLowerCase().endsWith('.pdf')
        ? 'pdf'
        : 'image',
      scaleStatus: 'estimated',
      filename: proposal.metadata.sourceFilename,
      scaleEvidence:
        'Preview-only placement from explicit proposal constraints; not accepted geometry.',
    },
    walls,
    rooms,
    doors: validOpenings
      .filter((opening) =>
        opening.kind === 'door' || opening.kind === 'sliding_door',
      )
      .map(adaptOpening),
    wallOpenings: [],
    windows: validOpenings
      .filter((opening) => opening.kind === 'window')
      .map(adaptOpening),
    vents: validOpenings
      .filter((opening) => opening.kind === 'vent')
      .map(adaptOpening),
    diagnostics: [
      {
        severity: 'warning',
        code: 'UNVALIDATED_PROPOSAL_PREVIEW',
        message:
          'Only finite resolved proposal entities are included; this is not a promoted candidate.',
        entityId: null,
      },
    ],
  };
}

function parseReviewNumber(value: string): number | null {
  if (typeof value !== 'string' || value.trim() === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function createReconstructionReview(
  proposal: ReconstructionProposal,
  draft: ReviewDraft,
  reviewedAt: string,
): ReconstructionReview {
  const decisions: ReviewDecision[] = [];
  if (draft.acceptProposal) {
    decisions.push({
      id: 'accept-proposal',
      kind: 'ACCEPT_PROPOSAL',
      note: 'Explicitly accept the reviewed proposal layer for guarded promotion.',
    });
  }
  if (draft.acceptWallEstimates) {
    decisions.push({
      id: 'accept-wall-defaults',
      kind: 'ACCEPT_ESTIMATE',
      targetEntityId: 'wall-defaults',
      note: 'Accept documented 150 mm wall thickness and 3000 mm height estimates.',
    });
  }
  [...draft.rejectedCandidateIds].sort().forEach((id) => {
    decisions.push({
      id: `reject-${id}`,
      kind: 'REJECT_CANDIDATE',
      targetEntityId: id,
      note: 'Reviewer rejected this candidate without mutating source evidence.',
    });
  });
  Object.entries(draft.openingValues)
    .sort(([left], [right]) => left.localeCompare(right))
    .forEach(([openingId, values]) => {
      (
        [
          ['offsetMm', values.offsetMm],
          ['widthMm', values.widthMm],
          ['heightMm', values.heightMm],
          ['sillHeightMm', values.sillHeightMm],
        ] as const
      ).forEach(([field, rawValue]) => {
        const numericValue = parseReviewNumber(rawValue);
        if (numericValue === null) {
          return;
        }
        decisions.push({
          id: `override-${openingId}-${field}`,
          kind: 'OVERRIDE_NUMERIC',
          targetEntityId: openingId,
          targetField: field,
          numericValue,
          note: 'Human review override; not treated as visible PDF evidence.',
        });
      });
    });
  Object.entries(draft.roomPlacements ?? {})
    .sort(([left], [right]) => left.localeCompare(right))
    .forEach(([roomId, placement]) => {
      (
        [
          ['xMm', placement.xMm],
          ['yMm', placement.yMm],
          ['widthMm', placement.widthMm],
          ['depthMm', placement.depthMm],
          ['rotationDegrees', placement.rotationDegrees],
        ] as const
      ).forEach(([field, numericValue]) => {
        decisions.push({
          id: `override-${roomId}-${field}`,
          kind: 'OVERRIDE_NUMERIC',
          targetEntityId: roomId,
          targetField: field,
          numericValue,
          note: 'Human-reviewed spatial placement; not treated as extracted source evidence.',
        });
      });
    });
  return {
    version: '1.0',
    reviewId: `review-${proposal.metadata.proposalId}`,
    proposalId: proposal.metadata.proposalId,
    status: draft.acceptProposal ? 'ACCEPTED' : 'DRAFT',
    reviewer: 'local-developer-reviewer',
    reviewedAt,
    decisions,
    roomAdditions: [...(draft.roomAdditions ?? [])].sort((left, right) =>
      left.id.localeCompare(right.id),
    ),
    wallAdditions: [...(draft.wallAdditions ?? [])].sort((left, right) =>
      left.id.localeCompare(right.id),
    ),
    openingAdditions: [...(draft.openingAdditions ?? [])].sort((left, right) =>
      left.id.localeCompare(right.id),
    ),
    exteriorEdgeAdditions: [...(draft.exteriorEdgeAdditions ?? [])].sort((left, right) =>
      left.id.localeCompare(right.id),
    ),
  };
}

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJson);
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, sortJson(item)]),
    );
  }
  return value;
}

export function stableJson(value: unknown): string {
  return `${JSON.stringify(sortJson(value), null, 2)}\n`;
}

export function downloadStableJson(filename: string, value: unknown): void {
  const blob = new Blob([stableJson(value)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function candidateArtifacts(result: PromotionResult): readonly unknown[] {
  return [result.candidate, result.manifest];
}
