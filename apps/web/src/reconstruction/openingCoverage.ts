import type { OpeningEvidence } from '../evidence/evidenceTypes';
import { openingEvidenceRegion } from './blueprintOpeningReview';
import type { ProposalOpening, ReviewedOpeningAddition } from './reconstructionTypes';

export interface OpeningCoverage {
  readonly onPage: number;
  readonly otherPages: number;
  readonly unknownPage: number;
  readonly missingRegions: number;
  readonly placed: number;
  readonly ignored: number;
  readonly pending: number;
  readonly requiredPending: number;
  readonly manuallyAdded: number;
}

/** Review inventory, never detector recall: unseen source openings cannot be counted. */
export function openingCoverage(
  suggestions: readonly ProposalOpening[],
  evidence: readonly OpeningEvidence[],
  additions: readonly ReviewedOpeningAddition[],
  rejected: ReadonlySet<string>,
  pageIndex: number,
): OpeningCoverage {
  const pages = suggestions.map((opening) => ({ opening, sources: evidence.filter((item) => opening.provenance.sourceEvidenceIds.includes(item.id)) }));
  const onPage = pages.filter((item) => item.sources.some((source) => source.pageIndex === pageIndex));
  const placed = suggestions.filter((opening) => !rejected.has(opening.id) && additions.some((item) => item.sourceOpeningCandidateId === opening.id));
  const pending = suggestions.filter((opening) => !rejected.has(opening.id) && !placed.includes(opening));
  return {
    onPage: onPage.length,
    otherPages: pages.filter((item) => item.sources.length > 0 && !item.sources.some((source) => source.pageIndex === pageIndex)).length,
    unknownPage: pages.filter((item) => item.sources.length === 0).length,
    missingRegions: onPage.filter(({ opening }) => !openingEvidenceRegion(opening, evidence, pageIndex)).length,
    placed: placed.length,
    ignored: suggestions.filter((item) => rejected.has(item.id)).length,
    pending: pending.length,
    requiredPending: suggestions.filter((item) => item.requiredForPromotion && (rejected.has(item.id) || pending.includes(item))).length,
    manuallyAdded: additions.filter((item) => !item.sourceOpeningCandidateId).length,
  };
}
