import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { OpeningEvidence } from '../evidence/evidenceTypes';
import type { ProposalOpening } from './reconstructionTypes';
import { SourceOpeningSizeCard } from './SourceOpeningSizeCard';
import { parseSourceOpeningLength, sourceOpeningSizes } from './sourceOpeningSizes';

const opening = { id: 'opening-door', code: 'D1', kind: 'door', provenance: { sourceEvidenceIds: ['door'] } } as unknown as ProposalOpening;
const source = { id: 'door', pageIndex: 0, kind: 'door', normalizedCode: 'D1', rawArchitecturalCode: 'D1', approximateRegion: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 } } as OpeningEvidence;
const text = (rawText: string, extra = {}) => ({ id: 'schedule', pageIndex: 0, rawText, evidenceBasis: ['VISIBLE_TEXT'], uncertaintyReasons: [], ...extra });
const sizes = (annotations: readonly unknown[], candidate = opening, sources = [source]) => sourceOpeningSizes(candidate, sources, { annotations, dimensions: [] });

describe('source-backed opening size drafts', () => {
  it('matches visible, labelled code/type/page and retains raw evidence without changing it', () => {
    const annotations = [text('Door D1: width 90 cm; height 2.1 m; sill 0 mm')];
    const before = JSON.stringify({ opening, source, annotations });
    const result = sizes(annotations);
    expect(result.widthMm.valueMm).toBe(900);
    expect(result.heightMm.valueMm).toBe(2100);
    expect(result.sillHeightMm.valueMm).toBe(0);
    expect(result.widthMm.sources[0]).toMatchObject({ evidenceId: 'schedule', pageIndex: 0, rawText: annotations[0].rawText });
    expect(JSON.stringify({ opening, source, annotations })).toBe(before);
  });
  it('uses explicit table headers and per-column units without guessing column order', () => {
    const result = sizes([text('Door schedule (mm)\nCode | Height | Width (cm) | Sill\nD10 | 2500 | 110 | 0\nD1 | 2100 | 90 | 0')]);
    expect(result.widthMm.valueMm).toBe(900);
    expect(result.heightMm.valueMm).toBe(2100);
    expect(result.sillHeightMm.valueMm).toBe(0);
    expect(result.widthMm.sources[0].rawText).toContain('Width (cm)');
  });
  it('keeps unlabelled, unitless or differently typed table values unknown', () => {
    expect(sizes([text('Door schedule\nCode | Width | Height\nD1 | 900 | 2100')]).widthMm.valueMm).toBeNull();
    expect(sizes([text('Door schedule (mm)\nCode | Size\nD1 | 900 x 2100')]).widthMm.valueMm).toBeNull();
    expect(sizes([text('Window schedule (mm)\nCode | Width\nD1 | 900')]).widthMm.valueMm).toBeNull();
  });
  it('surfaces conflicting table rows, including malformed rows instead of hiding them', () => {
    const result = sizes([text('Door schedule (mm)\nCode | Width | Height\nD1 | 900 | 2100\nD1 | 1000 | 2100')]);
    expect(result.widthMm.status).toBe('conflict');
    expect(result.heightMm.valueMm).toBe(2100);
    expect(sizes([text('Door schedule (mm)\nCode | Width | Height\nD1 | 900 | 2100\nD1 | 1000')]).widthMm.status).toBe('conflict');
  });
  it('matches sliding doors exactly and accepts tab-delimited headers', () => {
    const candidate = { ...opening, code: 'SLD1', kind: 'sliding_door' } as ProposalOpening;
    const evidence = { ...source, kind: 'sliding_door', normalizedCode: 'SLD1', rawArchitecturalCode: 'SLD1' } as OpeningEvidence;
    expect(sizes([text('Sliding door schedule\nCode\tHeight\tWidth\nSLD1\t7′0″\t6′0″')], candidate, [evidence]).widthMm.valueMm).toBeCloseTo(1828.8);
  });
  it.each([
    'Door D10: width 900 mm', 'Window D1: width 900 mm', 'Door D1/D2: width 900 mm',
    'D1 900 x 2100', 'Living room: width 900 mm', 'Door D1: head height 2100 mm',
  ])('does not guess dimensions from unrelated or ambiguous text: %s', (row) => {
    const result = sizes([text(row)]);
    expect(result.widthMm.valueMm).toBeNull();
    expect(result.heightMm.valueMm).toBeNull();
  });
  it('does not infer sill, height, offset or wall from a known width or a symbol box', () => {
    const result = sizes([text('Door D1: width 900 mm')]);
    expect(result.widthMm.valueMm).toBe(900);
    expect(result.sillHeightMm.valueMm).toBeNull();
    expect(result.heightMm.valueMm).toBeNull();
    expect(result).not.toHaveProperty('offsetMm');
    expect(result).not.toHaveProperty('wallId');
    expect(sizes([]).widthMm.valueMm).toBeNull();
  });
  it('ignores other-page, inferred and interpretation-only measurements', () => {
    const row = 'Door D1: width 900 mm';
    expect(sizes([text(row, { pageIndex: 1 })]).widthMm.valueMm).toBeNull();
    expect(sizes([text(row, { evidenceBasis: ['INFERRED_RELATIONSHIP'] })]).widthMm.valueMm).toBeNull();
    expect(sizes([text('D1', { interpretation: row })]).widthMm.valueMm).toBeNull();
  });
  it('requires an unambiguous source page, code and opening type', () => {
    const rows = [text('Door D1: width 900 mm')];
    expect(sizes(rows, opening, []).reason).toContain('source page');
    expect(sizes(rows, opening, [source, { ...source, pageIndex: 1 }]).reason).toContain('source page');
    expect(sizes(rows, { ...opening, code: null }).reason).toContain('code and type');
    expect(sizes(rows, { ...opening, kind: 'unknown_opening' }).reason).toContain('code and type');
    expect(sizes(rows, opening, [{ ...source, kind: 'window' }]).reason).toContain('disagrees');
    expect(sizes(rows, opening, [{ ...source, normalizedCode: 'D2' }]).reason).toContain('disagrees');
  });
  it('surfaces field-specific conflicts and source uncertainty; equivalent units agree', () => {
    const rows = [text('Door D1: width 900 mm; height 2100 mm'), text('Door D1: width 100 cm; height 2.1 m', { id: 'other', uncertaintyReasons: ['Faint text'] })];
    const result = sizes(rows);
    expect(result.widthMm.status).toBe('conflict');
    expect(result.widthMm.valueMm).toBeNull();
    expect(result.heightMm.status).toBe('suggested');
    expect(result.widthMm.sources[1].warnings).toEqual(['Faint text']);
  });
  it('does not hide a range, unknown unit or illegible repeated value behind a readable one', () => {
    for (const ambiguous of ['900–1000 mm', '900', 'unknown', '≈900 mm']) {
      const result = sizes([text(`Door D1: width 900 mm; width ${ambiguous}`)]);
      expect(result.widthMm.status).toBe('conflict');
      expect(result.widthMm.valueMm).toBeNull();
    }
  });
  it('does not let a normalized code hide a conflicting raw code', () => {
    const result = sizes([text('Door D1: width 900 mm')], opening, [{ ...source, normalizedCode: 'D1', rawArchitecturalCode: 'D10' }]);
    expect(result.reason).toContain('disagrees');
    expect(result.widthMm.valueMm).toBeNull();
  });
  it('validates unknown text evidence at the boundary and also uses labelled dimensions', () => {
    expect(sizes([null, {}, 900, text('Door D1: width 900 mm', { pageIndex: '0' })]).widthMm.valueMm).toBeNull();
    expect(sourceOpeningSizes(opening, [source], { annotations: [], dimensions: [text('Door D1: opening width = 900 mm')] }).widthMm.valueMm).toBe(900);
  });
  it.each([['3′0″', 914.4], ['3\'-0 1/2"', 927.1], ['2′11½″', 901.7], ['36"', 914.4], ['2.1 m', 2100]])('converts explicit source units: %s', (raw, mm) => {
    expect(parseSourceOpeningLength(String(raw))).toBeCloseTo(Number(mm));
  });
  it.each(['900', '≈900 mm', '-900 mm', '900-1000 mm', '3′12″', '3′2', '3′0 1/0″', 'Infinity mm', 'NaN mm', '0 mm'])('keeps unsupported or invalid lengths unknown: %s', (raw) => {
    expect(parseSourceOpeningLength(raw)).toBeNull();
  });
  it('allows an explicit zero bottom without inventing a zero width or height', () => {
    expect(parseSourceOpeningLength('0′0″', true)).toBe(0);
    expect(parseSourceOpeningLength('0 cm', true)).toBe(0);
    expect(parseSourceOpeningLength('0', true)).toBeNull();
  });
  it('shows source text, unknown fields and conflicts with no auto-apply action', () => {
    const result = sizes([text('Door D1: width 900 mm'), text('Door D1: width 1000 mm', { id: 'other' })]);
    const markup = renderToStaticMarkup(createElement(SourceOpeningSizeCard, { sizes: result, onUse: vi.fn() }));
    expect(markup).toContain('Conflicting source values');
    expect(markup).toContain('Unknown');
    expect(markup).toContain('Page 1');
    expect(markup).toContain('width 1000 mm');
    expect(markup).toContain('disabled');
  });
});
