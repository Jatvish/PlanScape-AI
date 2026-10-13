import type { ArchitecturalEvidence, OpeningEvidence } from '../evidence/evidenceTypes';
import type { ProposalOpening } from './reconstructionTypes';

export type OpeningSizeField = 'widthMm' | 'heightMm' | 'sillHeightMm';
export interface OpeningSizeSource {
  readonly evidenceId: string;
  readonly pageIndex: number;
  readonly rawText: string;
  readonly valueMm: number | null;
  readonly warnings: readonly string[];
}
export interface OpeningSizeValue {
  readonly status: 'unknown' | 'suggested' | 'conflict';
  readonly valueMm: number | null;
  readonly sources: readonly OpeningSizeSource[];
}
export interface SourceOpeningSizes {
  readonly widthMm: OpeningSizeValue;
  readonly heightMm: OpeningSizeValue;
  readonly sillHeightMm: OpeningSizeValue;
  readonly reason: string | null;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function inchesValue(raw: string): number | null {
  if (raw === '') return 0;
  if (/^\d+(?:\.\d+)?$/u.test(raw)) return Number(raw);
  const fraction = /^(?:(\d+)\s+)?(\d+)\/(\d+)$/u.exec(raw);
  if (fraction) {
    const numerator = Number(fraction[2]);
    const denominator = Number(fraction[3]);
    return numerator > 0 && numerator < denominator
      ? Number(fraction[1] ?? 0) + numerator / denominator : null;
  }
  const glyph = /^(\d+)?\s*([⅛¼⅜½⅝¾⅞])$/u.exec(raw);
  return glyph ? Number(glyph[1] ?? 0) + ({ '⅛': 0.125, '¼': 0.25, '⅜': 0.375, '½': 0.5, '⅝': 0.625, '¾': 0.75, '⅞': 0.875 }[glyph[2]] ?? 0) : null;
}

/** Source values require their own written units. Bare numbers/approximate values stay unknown. */
export function parseSourceOpeningLength(raw: string, allowZero = false): number | null {
  const text = raw.trim().replaceAll('′', "'").replaceAll('″', '"');
  const metric = /^(\d+(?:\.\d+)?)\s*(mm|cm|m)$/iu.exec(text);
  let value: number | null = null;
  if (metric) value = Number(metric[1]) * ({ mm: 1, cm: 10, m: 1000 }[metric[2].toLowerCase()] ?? 0);
  else {
    const imperial = /^(\d+(?:\.\d+)?)\s*'\s*(?:-\s*)?([^'"]*)\s*"?$/u.exec(text);
    if (imperial) {
      const inches = inchesValue(imperial[2].trim());
      if (inches !== null && inches < 12 && (imperial[2].trim() === '' || text.endsWith('"'))) value = Number(imperial[1]) * 304.8 + inches * 25.4;
    } else if (text.endsWith('"')) {
      const inches = inchesValue(text.slice(0, -1).trim());
      if (inches !== null) value = inches * 25.4;
    }
  }
  return value !== null && Number.isFinite(value) && (allowZero ? value >= 0 : value > 0) ? value : null;
}

const fieldLabels: Readonly<Record<string, OpeningSizeField>> = {
  width: 'widthMm', 'opening width': 'widthMm', height: 'heightMm', 'opening height': 'heightMm',
  sill: 'sillHeightMm', 'sill height': 'sillHeightMm', 'bottom above floor': 'sillHeightMm',
};

function normalizedCode(raw: string): string { return raw.trim().toUpperCase(); }

function summarized(sources: readonly OpeningSizeSource[]): OpeningSizeValue {
  const values = sources.flatMap((source) => source.valueMm === null ? [] : [source.valueMm]);
  // Any unreadable value is a conflict when another source proposes a number; never hide it.
  const conflict = values.length > 0 && (values.length !== sources.length || values.some((value) => Math.abs(value - values[0]) > 1e-6));
  return { status: conflict ? 'conflict' : values.length ? 'suggested' : 'unknown', valueMm: conflict ? null : values[0] ?? null, sources };
}

function labelledTableSources(rawText: string, kind: string, code: string): readonly { field: OpeningSizeField; valueMm: number | null }[] {
  const lines = rawText.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const heading = /^(sliding[ _-]door|door|window|vent) schedule(?:\s*\((mm|cm|m)\))?$/iu.exec(lines[0] ?? '');
  if (!heading || heading[1].toLowerCase().replace(/[ -]/gu, '_') !== kind) return [];
  const cells = (line: string) => line.split(/\||\t/u).map((cell) => cell.trim());
  const headers = cells(lines[1] ?? '');
  const codeColumns = headers.flatMap((header, index) => /^code$/iu.test(header) ? [index] : []);
  if (codeColumns.length !== 1 || headers.length < 2) return [];
  const fields = headers.map((header) => {
    const match = /^(opening width|opening height|bottom above floor|sill height|width|height|sill)(?:\s*\((mm|cm|m)\))?$/iu.exec(header);
    return match ? { name: fieldLabels[match[1].toLowerCase()], unit: match[2] ?? heading[2] } : null;
  });
  return lines.slice(2).flatMap((line) => {
    const values = cells(line);
    if (normalizedCode(values[codeColumns[0]] ?? '') !== normalizedCode(code)) return [];
    return fields.flatMap((field, index) => {
      if (!field?.name) return [];
      const raw = values[index] ?? '';
      // Only explicit table/column metric units may qualify a bare number; no plan-unit fallback.
      const length = /^\d+(?:\.\d+)?$/u.test(raw) && field.unit ? `${raw} ${field.unit}` : raw;
      return [{ field: field.name, valueMm: values.length === headers.length ? parseSourceOpeningLength(length, field.name === 'sillHeightMm') : null }];
    });
  });
}

/** Deliberately narrow: labelled rows in visible raw text, on the opening's own source page.
 * No table column order, code conventions, interpretations or symbol bounds imply dimensions. */
export function sourceOpeningSizes(
  opening: ProposalOpening,
  openingEvidence: readonly OpeningEvidence[],
  textEvidence: Pick<ArchitecturalEvidence, 'annotations' | 'dimensions'>,
): SourceOpeningSizes {
  const sources: Record<OpeningSizeField, OpeningSizeSource[]> = { widthMm: [], heightMm: [], sillHeightMm: [] };
  const linked = openingEvidence.filter((item) => opening.provenance.sourceEvidenceIds.includes(item.id));
  const pages = new Set(linked.map((item) => item.pageIndex));
  let reason: string | null = null;
  if (!opening.code || opening.kind === 'unknown_opening') reason = 'This opening needs an explicit code and type before source sizes can be matched.';
  else if (linked.length === 0 || pages.size !== 1 || ![...pages].every((page) => Number.isInteger(page) && page >= 0)) reason = 'This opening has no unambiguous source page. Sizes remain unknown.';
  else if (linked.some((item) => item.kind !== opening.kind || [item.normalizedCode, item.rawArchitecturalCode].filter((code): code is string => typeof code === 'string' && code.trim() !== '').some((code) => normalizedCode(code) !== normalizedCode(opening.code!)) || !normalizedCode(item.normalizedCode ?? item.rawArchitecturalCode ?? ''))) reason = 'The source opening code or type disagrees with this suggestion. Review it before using source sizes.';
  if (!reason) {
    for (const entity of [...textEvidence.annotations, ...textEvidence.dimensions]) {
      if (!record(entity) || typeof entity.id !== 'string' || entity.id === '' || typeof entity.rawText !== 'string'
        || !pages.has(entity.pageIndex as number) || !Array.isArray(entity.evidenceBasis) || !entity.evidenceBasis.includes('VISIBLE_TEXT')) continue;
      const warnings = Array.isArray(entity.uncertaintyReasons) ? entity.uncertaintyReasons.filter((item): item is string => typeof item === 'string') : [];
      for (const item of labelledTableSources(entity.rawText, opening.kind, opening.code!)) {
        sources[item.field].push({ evidenceId: entity.id, pageIndex: entity.pageIndex as number, rawText: entity.rawText, valueMm: item.valueMm, warnings });
      }
      for (const row of entity.rawText.split(/\r?\n/u)) {
        // A row must name its type and code. A mixed/multi-code row does not match this grammar.
        const header = /^\s*(sliding[ _-]door|door|window|vent)\s+([\p{L}\p{N}_-]+)\s*(?::|—|–|\|)\s*(.+)$/iu.exec(row);
        if (!header || header[1].toLowerCase().replace(/[ -]/gu, '_') !== opening.kind || normalizedCode(header[2]) !== normalizedCode(opening.code!)) continue;
        for (const part of header[3].split(/[;|,]/u)) {
          const field = /^\s*(opening width|opening height|bottom above floor|sill height|width|height|sill)\s*(?:[:=]\s*|\s+)(.+?)\s*$/iu.exec(part);
          if (!field) continue;
          const name = fieldLabels[field[1].toLowerCase()];
          if (!name) continue;
          sources[name].push({ evidenceId: entity.id, pageIndex: entity.pageIndex as number, rawText: row.trim(), valueMm: parseSourceOpeningLength(field[2], name === 'sillHeightMm'), warnings });
        }
      }
    }
  }
  return { widthMm: summarized(sources.widthMm), heightMm: summarized(sources.heightMm), sillHeightMm: summarized(sources.sillHeightMm), reason };
}
