import { useState } from 'react';
import type { FloorPlan } from '../domain/floorPlan';
import { openingLabel, openingPlacementError, openingSuggestionName } from './blueprintOpeningReview';
import type { OpeningPlacementRequest, ReviewedOpeningKind } from './graphicalOpeningPlacement';
import type { ProposalOpening, ProposalRoom, ReviewedOpeningAddition } from './reconstructionTypes';
import { parseArchitecturalLengthInput } from './spatialReview';
import type { OpeningCoverage } from './openingCoverage';

interface Props {
  readonly coverage?: OpeningCoverage;
  readonly openings: readonly ProposalOpening[];
  readonly rooms: readonly ProposalRoom[];
  readonly additions: readonly ReviewedOpeningAddition[];
  readonly selectedId: string | null;
  readonly rejectedIds: ReadonlySet<string>;
  readonly floorPlan: FloorPlan | null;
  readonly calibrated: boolean;
  readonly onSelect: (id: string) => void;
  readonly onBegin: (request: OpeningPlacementRequest) => void;
  readonly onChange: (additions: readonly ReviewedOpeningAddition[]) => void;
  readonly onToggleRejected: (id: string) => void;
  readonly onPrepareWalls: () => void;
  readonly preparingWalls: boolean;
}

export function OpeningSuggestionReview(props: Props) {
  const { openings, rooms, additions, selectedId, rejectedIds, floorPlan, calibrated, onSelect, onBegin, onChange, onToggleRejected, onPrepareWalls, preparingWalls } = props;
  const [heights, setHeights] = useState<Record<string, { bottom: string; top: string }>>({});
  const [unknownKind, setUnknownKind] = useState<ReviewedOpeningKind>('wall_opening');
  const [error, setError] = useState<string | null>(null);
  const selected = openings.find((item) => item.id === selectedId);
  const placed = additions.find((item) => item.sourceOpeningCandidateId === selectedId || item.id === selectedId);
  const kind = placed?.kind ?? (selected?.kind === 'unknown_opening' ? unknownKind : selected?.kind ?? 'door');
  const extent = heights[kind] ?? { bottom: '', top: '' };
  const measuredCount = openings.filter((item) => additions.some((addition) => addition.sourceOpeningCandidateId === item.id)).length;

  const begin = () => {
    const bottomMm = placed?.sillHeightMm ?? (/^0(?:\.0+)?\s*(?:mm)?$/iu.test(extent.bottom.trim()) ? 0 : parseArchitecturalLengthInput(extent.bottom));
    const topMm = placed ? placed.sillHeightMm + placed.heightMm : parseArchitecturalLengthInput(extent.top);
    if (bottomMm === null || topMm === null || topMm <= bottomMm) {
      setError('Enter the bottom and top heights from your schedule, or your chosen measurements. Top must be above bottom.');
      return;
    }
    setError(null);
    onBegin({ kind, code: selected?.code ?? placed?.code ?? null, bottomMm, topMm,
      ...(placed ? { reviewedOpeningId: placed.id } : {}),
      ...(selected ? { sourceOpeningCandidateId: selected.id } : {}) });
  };

  const edit = (field: 'offsetMm' | 'widthMm' | 'sillHeightMm' | 'heightMm', raw: string) => {
    if (!placed || !floorPlan) return;
    const value = /^(?:0|0\.0+)\s*(?:mm)?$/iu.test(raw.trim()) ? 0 : parseArchitecturalLengthInput(raw);
    if (value === null) { setError('Enter millimetres or feet/inches, such as 900 mm or 3′0″.'); return; }
    const next = { ...placed, [field]: value };
    const problem = openingPlacementError(next, floorPlan, additions);
    setError(problem);
    if (!problem) onChange(additions.map((item) => item.id === placed.id ? next : item));
  };

  return <section className="opening-suggestion-review" aria-label="Review openings on the drawing">
    <div className="opening-suggestion-review__heading">
      <div><h4>Doors &amp; windows on your drawing</h4><p>{measuredCount} of {openings.length} suggestions placed. Select a suggestion or a marker on the drawing.</p></div>
      <button disabled={preparingWalls} onClick={onPrepareWalls} type="button">{preparingWalls ? 'Preparing walls…' : floorPlan ? 'Refresh drawing walls' : 'Prepare drawing walls'}</button>
    </div>
    {props.coverage && <details className="drawing-review-diagnostics" aria-label="Opening coverage">
      <summary>Opening coverage — check for missing items</summary>
      <p>Whole review: {props.coverage.placed} placed · {props.coverage.pending} pending · {props.coverage.ignored} ignored · {props.coverage.manuallyAdded} added by you.</p>
      <p>This page: {props.coverage.onPage} suggestions, {props.coverage.missingRegions} without a usable marker. {props.coverage.otherPages} on other pages{props.coverage.unknownPage ? ` · ${props.coverage.unknownPage} with an unknown source page` : ''}.</p>
      {props.coverage.requiredPending > 0 && <p>{props.coverage.requiredPending} required connection(s) still need review.</p>}
      <p>These counts cover suggestions returned by extraction. Compare every door, window and vent on your drawing; a fully placed list does not confirm that extraction found them all.</p>
    </details>}
    <p>Dashed markers show where a symbol was detected, not its measured width. Choose an opening, then mark its two edges on a blue wall. Heights you enter are reused for the same type during this review.</p>
    <div className="opening-suggestion-review__layout">
      <div className="opening-suggestion-list" aria-label="Opening suggestions">
        {openings.length === 0 && <p>No opening suggestions were returned. Use “Add a missing opening” below the drawing.</p>}
        {openings.map((item, index) => <button key={item.id} type="button" aria-pressed={selectedId === item.id} onClick={() => { onSelect(item.id); setError(null); }}>
          <strong>{index + 1}. {openingSuggestionName(item, rooms)}</strong>
          <span>{rejectedIds.has(item.id) ? 'Ignored' : additions.some((addition) => addition.sourceOpeningCandidateId === item.id) ? 'Placed — review in 3D' : 'Needs your review'}{item.requiredForPromotion ? ' · Required connection' : ''}</span>
        </button>)}
        {additions.filter((item) => !item.sourceOpeningCandidateId).map((item) => <button key={item.id} type="button" aria-pressed={selectedId === item.id} onClick={() => { onSelect(item.id); setError(null); }}><strong>{item.code ?? openingLabel(item.kind)} · Added by you</strong><span>Edit placed opening</span></button>)}
      </div>
      <div className="opening-suggestion-detail">
        {!selected && !placed ? <p>Select an opening to see its measurements and place or edit it here.</p> : <>
          <strong>{selected ? openingSuggestionName(selected, rooms) : openingLabel(kind)}</strong>
          {selected?.kind === 'unknown_opening' && !placed && <label>Opening type<select value={unknownKind} onChange={(event) => setUnknownKind(event.target.value as ReviewedOpeningKind)}><option value="door">Door</option><option value="sliding_door">Sliding door</option><option value="wall_opening">Pass-through</option><option value="window">Window</option><option value="vent">Vent</option></select></label>}
          {placed ? <div className="opening-suggestion-fields">{([
            ['offsetMm', 'Distance from wall start'], ['widthMm', 'Width'], ['heightMm', 'Opening height'], ['sillHeightMm', 'Bottom above floor'],
          ] as const).map(([field, label]) => <label key={`${placed.id}-${field}-${placed[field]}`}>{label}<input defaultValue={`${Number(placed[field].toFixed(2))} mm`} onBlur={(event) => edit(field, event.target.value)} /></label>)}</div> : <div className="opening-suggestion-fields">
            <label>Bottom above floor<input placeholder="Example: 0 mm for a door" value={extent.bottom} onChange={(event) => setHeights({ ...heights, [kind]: { ...extent, bottom: event.target.value } })} /></label>
            <label>Top above floor<input placeholder="From your schedule, e.g. 2100 mm" value={extent.top} onChange={(event) => setHeights({ ...heights, [kind]: { ...extent, top: event.target.value } })} /></label>
          </div>}
          <p>These are your reviewed measurements. Missing heights are not extracted from a top-view symbol. mm and feet/inches are supported.</p>
          <div className="proposal-actions">
            <button disabled={!floorPlan || !calibrated || (!!selected && rejectedIds.has(selected.id))} onClick={begin} type="button">{placed ? 'Redraw its position / width' : 'Mark its two edges on drawing'}</button>
            {placed && <button type="button" onClick={() => onChange(additions.filter((item) => item.id !== placed.id))}>Remove placement</button>}
            {selected && !selected.requiredForPromotion && !placed && <button type="button" onClick={() => onToggleRejected(selected.id)}>{rejectedIds.has(selected.id) ? 'Review this suggestion again' : 'Ignore incorrect suggestion'}</button>}
          </div>
          {(!calibrated || !floorPlan) && <p>First confirm the drawing scale, align the drawing and prepare its walls.</p>}
          {selected?.warnings.length ? <details><summary>Why this needs review</summary>{selected.warnings.map((warning) => <p key={warning}>{warning}</p>)}</details> : null}
        </>}
        {error && <p className="evidence-message evidence-message--error" role="alert">{error}</p>}
      </div>
    </div>
  </section>;
}
