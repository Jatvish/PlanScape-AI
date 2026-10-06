import type { FloorPlan } from '../domain/floorPlan';
import type { OpeningEvidence } from '../evidence/evidenceTypes';
import { pointAtWallOffset } from './graphicalOpeningPlacement';
import type { ProposalOpening, ProposalRoom, ReviewedOpeningAddition } from './reconstructionTypes';
import type { SpatialPoint } from './spatialReview';

export function openingLabel(kind: ProposalOpening['kind'] | ReviewedOpeningAddition['kind']): string {
  if (kind === 'sliding_door') return 'Sliding door';
  if (kind === 'unknown_opening') return 'Opening — choose a type';
  if (kind === 'wall_opening') return 'Pass-through';
  return kind[0].toUpperCase() + kind.slice(1);
}

export function openingSuggestionName(opening: ProposalOpening, rooms: readonly ProposalRoom[]): string {
  const names = opening.associatedRoomCandidateIds.flatMap((id) => {
    const room = rooms.find((item) => item.id === id);
    return room ? [room.rawLabels[0] ?? room.normalizedLabel.value ?? 'Unnamed room'] : [];
  });
  return [opening.code, openingLabel(opening.kind), names.join(' / ')].filter(Boolean).join(' · ');
}

/** Regions locate symbols only: a door swing bounding box is never an aperture width. */
export function openingEvidenceRegion(opening: ProposalOpening, evidence: readonly OpeningEvidence[], pageIndex: number) {
  const source = evidence.find((item) => item.pageIndex === pageIndex && opening.provenance.sourceEvidenceIds.includes(item.id));
  const region = source?.approximateRegion;
  return region && [region.x, region.y, region.width, region.height].every(Number.isFinite)
    && region.x >= 0 && region.y >= 0 && region.width > 0 && region.height > 0
    && region.x + region.width <= 1 && region.y + region.height <= 1
    ? region : null;
}

export function measuredOpeningMarker(opening: ReviewedOpeningAddition, plan: FloorPlan | null, widthMm: number | null, heightMm: number | null, offsetMm: SpatialPoint = { x: 0, y: 0 }) {
  if (!plan || !widthMm || !heightMm || ![widthMm, heightMm, offsetMm.x, offsetMm.y].every(Number.isFinite) || widthMm <= 0 || heightMm <= 0) return null;
  const wall = plan.walls.find((item) => item.id === opening.wallId);
  const point = wall ? pointAtWallOffset(wall, opening.offsetMm + opening.widthMm / 2) : null;
  return point ? { x: (point[0] - offsetMm.x) / widthMm, y: (point[1] - offsetMm.y) / heightMm } : null;
}

export function openingPlacementError(opening: ReviewedOpeningAddition, plan: FloorPlan, others: readonly ReviewedOpeningAddition[]): string | null {
  const wall = plan.walls.find((item) => item.id === opening.wallId);
  if (!wall) return 'Prepare the walls again before editing this opening.';
  if (![opening.offsetMm, opening.widthMm, opening.heightMm, opening.sillHeightMm].every(Number.isFinite)
    || opening.offsetMm < 0 || opening.widthMm <= 0 || opening.heightMm <= 0 || opening.sillHeightMm < 0) return 'Enter positive width and height, and a non-negative position and bottom height.';
  if (opening.offsetMm + opening.widthMm > Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])) return 'This opening extends past the end of the wall.';
  if (opening.sillHeightMm + opening.heightMm > wall.height) return 'The top of this opening is above the wall.';
  if (others.some((item) => item.id !== opening.id && item.wallId === opening.wallId
    && Math.min(item.offsetMm + item.widthMm, opening.offsetMm + opening.widthMm) > Math.max(item.offsetMm, opening.offsetMm))) return 'This opening overlaps another opening. Adjust its position or width.';
  return null;
}
