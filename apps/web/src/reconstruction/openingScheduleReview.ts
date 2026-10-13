import type { ArchitecturalEvidence, OpeningEvidence } from '../evidence/evidenceTypes';
import type { ProposalOpening, ReconstructionProposal } from './reconstructionTypes';
import { parseSourceOpeningLength, type OpeningSizeValue, type SourceOpeningSizes } from './sourceOpeningSizes';

export type ScheduleKind = 'door' | 'sliding_door' | 'window' | 'vent';
export type ScheduleUnit = 'unknown' | 'mm' | 'cm' | 'm' | 'ft_in';
/** Human transcription, separate from extracted evidence and accepted geometry. */
export interface OpeningScheduleRow {
  readonly id: string;
  readonly pageIndex: number;
  readonly sheetLabel: string;
  readonly kind: ScheduleKind;
  readonly code: string;
  readonly widthRaw: string;
  readonly heightRaw: string;
  readonly sillRaw: string;
  readonly unit: ScheduleUnit;
  readonly sizeMeaning: 'unknown' | 'nominal' | 'aperture';
  readonly notes: string;
}
export interface OpeningScheduleLink {
  readonly openingId: string;
  readonly rowId: string;
  readonly apertureConfirmed: boolean;
}
export interface OpeningScheduleReview {
  readonly version: '1.0';
  readonly proposalId: string;
  readonly sourceFilename: string;
  readonly rows: readonly OpeningScheduleRow[];
  readonly links: readonly OpeningScheduleLink[];
}
const codeKey = (raw: string) => raw.trim().toUpperCase();
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function emptyOpeningScheduleReview(proposal: ReconstructionProposal): OpeningScheduleReview {
  return { version: '1.0', proposalId: proposal.metadata.proposalId, sourceFilename: proposal.metadata.sourceFilename, rows: [], links: [] };
}

export function scheduleLinkError(row: OpeningScheduleRow, opening: ProposalOpening, evidence: readonly OpeningEvidence[]): string | null {
  if (!record(opening) || row.kind !== opening.kind || typeof opening.code !== 'string' || !opening.code || codeKey(row.code) !== codeKey(opening.code)) return 'The schedule type and code must match this opening exactly.';
  if (!record(opening.provenance) || !Array.isArray(opening.provenance.sourceEvidenceIds) || !opening.provenance.sourceEvidenceIds.every((id) => typeof id === 'string')) return 'This opening needs valid source references before linking a schedule.';
  const sources = evidence.filter((item) => record(item) && opening.provenance.sourceEvidenceIds.includes(item.id));
  if (!sources.length || new Set(sources.map((item) => item.pageIndex)).size !== 1) return 'This opening needs an unambiguous source page before linking a schedule.';
  if (sources.some((item) => !Number.isInteger(item.pageIndex) || item.pageIndex < 0 || item.kind !== opening.kind
    || [item.normalizedCode, item.rawArchitecturalCode].some((code) => code !== null && code !== undefined && typeof code !== 'string')
    || !codeKey(item.normalizedCode ?? item.rawArchitecturalCode ?? '')
    || [item.normalizedCode, item.rawArchitecturalCode].some((code) => code?.trim() && codeKey(code) !== codeKey(row.code)))) return 'The original opening code or type disagrees with this suggestion.';
  return null;
}

/** Invalid notes are discarded without discarding the existing structural review. */
export function parseOpeningScheduleReview(value: unknown, proposal: ReconstructionProposal, evidence?: ArchitecturalEvidence): OpeningScheduleReview | null {
  if (!record(value) || value.version !== '1.0' || value.proposalId !== proposal.metadata.proposalId || value.sourceFilename !== proposal.metadata.sourceFilename
    || !Array.isArray(value.rows) || !Array.isArray(value.links) || value.rows.length > 1000 || value.links.length > 1000) return null;
  if (evidence && (value.sourceFilename !== evidence.source.filename || !Array.isArray(evidence.source.pages) || !Array.isArray(evidence.openings)
    || !evidence.source.pages.every((page) => record(page) && typeof page.pageIndex === 'number' && Number.isInteger(page.pageIndex) && page.pageIndex >= 0))) return null;
  const rows: OpeningScheduleRow[] = [];
  for (const raw of value.rows) {
    if (!record(raw) || Object.keys(raw).some((key) => !['id', 'pageIndex', 'sheetLabel', 'kind', 'code', 'widthRaw', 'heightRaw', 'sillRaw', 'unit', 'sizeMeaning', 'notes'].includes(key))
      || !['id', 'sheetLabel', 'code', 'widthRaw', 'heightRaw', 'sillRaw', 'notes'].every((key) => typeof raw[key] === 'string' && (raw[key] as string).length <= 4000)
      || !(raw.id as string).trim() || !(raw.code as string).trim() || !Number.isInteger(raw.pageIndex) || (raw.pageIndex as number) < 0
      || !['door', 'sliding_door', 'window', 'vent'].includes(raw.kind as string)
      || !['unknown', 'mm', 'cm', 'm', 'ft_in'].includes(raw.unit as string)
      || !['unknown', 'nominal', 'aperture'].includes(raw.sizeMeaning as string)
      || rows.some((item) => item.id === raw.id) || (evidence && !evidence.source.pages.some((page) => page.pageIndex === raw.pageIndex))) return null;
    rows.push(raw as unknown as OpeningScheduleRow);
  }
  const links: OpeningScheduleLink[] = [];
  for (const raw of value.links) {
    if (!record(raw) || typeof raw.rowId !== 'string' || typeof raw.openingId !== 'string' || typeof raw.apertureConfirmed !== 'boolean' || links.some((item) => item.openingId === raw.openingId)) return null;
    const row = rows.find((item) => item.id === raw.rowId);
    const opening = proposal.openings.find((item) => record(item) && item.id === raw.openingId);
    if (!row || !opening || row.kind !== opening.kind || typeof opening.code !== 'string' || !opening.code || codeKey(row.code) !== codeKey(opening.code) || (evidence && (scheduleLinkError(row, opening, evidence.openings)
      || evidence.openings.filter((item) => record(item) && opening.provenance.sourceEvidenceIds.includes(item.id)).some((item) => !evidence.source.pages.some((page) => page.pageIndex === item.pageIndex))))) return null;
    links.push({ rowId: raw.rowId, openingId: raw.openingId, apertureConfirmed: raw.apertureConfirmed });
  }
  return { version: '1.0', proposalId: value.proposalId, sourceFilename: value.sourceFilename, rows, links };
}

export function scheduleLength(raw: string, unit: ScheduleUnit, allowZero = false): number | null {
  // Decimal feet are never inferred from bare numbers. Written primes are required.
  const qualified = /^\d+(?:\.\d+)?$/u.test(raw.trim()) && ['mm', 'cm', 'm'].includes(unit) ? `${raw.trim()} ${unit}` : raw;
  return parseSourceOpeningLength(qualified, allowZero);
}

export function scheduleRowSizes(row: OpeningScheduleRow, rows: readonly OpeningScheduleRow[]): SourceOpeningSizes {
  const peers = rows.filter((item) => item.pageIndex === row.pageIndex && item.sheetLabel.trim() === row.sheetLabel.trim() && item.kind === row.kind && codeKey(item.code) === codeKey(row.code));
  const field = (key: 'widthRaw' | 'heightRaw' | 'sillRaw'): OpeningSizeValue => {
    const sources = peers.filter((item) => item[key].trim()).map((item) => ({ evidenceId: item.id, pageIndex: item.pageIndex,
      rawText: `${item.sheetLabel || 'Schedule'} · ${item.kind} ${item.code}\nWidth: ${item.widthRaw || 'Unknown'}; Height: ${item.heightRaw || 'Unknown'}; Sill: ${item.sillRaw || 'Unknown'}\nColumn units: ${item.unit}; size meaning: ${item.sizeMeaning} (human transcription)`,
      valueMm: scheduleLength(item[key], item.unit, key === 'sillRaw'), warnings: [item.notes, 'Human transcription — compare the original schedule.'].filter(Boolean) }));
    const values = sources.flatMap((item) => item.valueMm === null ? [] : [item.valueMm]);
    const conflict = values.length > 0 && (values.length !== sources.length || values.some((v) => Math.abs(v - values[0]) > 1e-6));
    return { status: conflict ? 'conflict' : values.length ? 'suggested' : 'unknown', valueMm: conflict ? null : values[0] ?? null, sources };
  };
  return { widthMm: field('widthRaw'), heightMm: field('heightRaw'), sillHeightMm: field('sillRaw'), reason: null };
}

/** Combine independently found values; a linked row cannot silently overwrite a disagreement. */
export function combineOpeningSizes(a: SourceOpeningSizes, b: SourceOpeningSizes): SourceOpeningSizes {
  const field = (key: 'widthMm' | 'heightMm' | 'sillHeightMm'): OpeningSizeValue => {
    const sources = [...a[key].sources, ...b[key].sources];
    const values = sources.flatMap((s) => s.valueMm === null ? [] : [s.valueMm]);
    const conflict = a[key].status === 'conflict' || b[key].status === 'conflict' || (values.length > 0 && (values.length !== sources.length || values.some((v) => Math.abs(v - values[0]) > 1e-6)));
    return { sources, status: conflict ? 'conflict' : values.length ? 'suggested' : 'unknown', valueMm: conflict ? null : values[0] ?? null };
  };
  return { widthMm: field('widthMm'), heightMm: field('heightMm'), sillHeightMm: field('sillHeightMm'), reason: a.reason ?? b.reason };
}
