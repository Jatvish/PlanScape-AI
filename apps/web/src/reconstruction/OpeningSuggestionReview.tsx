import { useState } from 'react';
import type { FloorPlan } from '../domain/floorPlan';
import { openingLabel, openingPlacementError, openingSuggestionName } from './blueprintOpeningReview';
import type { OpeningPlacementRequest, ReviewedOpeningKind } from './graphicalOpeningPlacement';
import type { ProposalOpening, ProposalRoom, ReviewedOpeningAddition } from './reconstructionTypes';
import { parseArchitecturalLengthInput } from './spatialReview';
import type { OpeningCoverage } from './openingCoverage';
import type { ArchitecturalEvidence, OpeningEvidence } from '../evidence/evidenceTypes';
import { sourceOpeningSizes } from './sourceOpeningSizes';
import { SourceOpeningSizeCard } from './SourceOpeningSizeCard';
import { OpeningScheduleReviewPanel } from './OpeningScheduleReviewPanel';
import { combineOpeningSizes, scheduleLinkError, scheduleRowSizes, type OpeningScheduleReview } from './openingScheduleReview';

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
  readonly openingEvidence?: readonly OpeningEvidence[];
  readonly textEvidence?: Pick<ArchitecturalEvidence, 'annotations' | 'dimensions'>;
  readonly pageIndex?: number;
  readonly sourcePages?: readonly { readonly pageIndex: number }[];
  readonly scheduleReview?: OpeningScheduleReview;
  readonly scheduleRestoreWarning?: string;
  readonly onScheduleChange?: (review: OpeningScheduleReview) => void;
}

export function OpeningSuggestionReview(props: Props) {
  const { openings, rooms, additions, selectedId, rejectedIds, floorPlan, calibrated, onSelect, onBegin, onChange, onToggleRejected, onPrepareWalls, preparingWalls } = props;
  const [heights, setHeights] = useState<Record<string, { bottom: string; height: string; width: string }>>({});
  const [sourceDrafts, setSourceDrafts] = useState<Record<string, { bottom: string; height: string; width: string; sourceKey?: string }>>({});
  const [unknownKind, setUnknownKind] = useState<ReviewedOpeningKind>('wall_opening');
  const [error, setError] = useState<string | null>(null);
  const selected = openings.find((item) => item.id === selectedId);
  const placed = additions.find((item) => item.sourceOpeningCandidateId === selectedId || item.id === selectedId);
  const kind = placed?.kind ?? (selected?.kind === 'unknown_opening' ? unknownKind : selected?.kind ?? 'door');
  const samePageSizes = selected ? sourceOpeningSizes(selected, props.openingEvidence ?? [], props.textEvidence ?? { annotations: [], dimensions: [] }) : null;
  const scheduleLink = props.scheduleReview?.links.find((item) => item.openingId === selectedId);
  const scheduleRow = props.scheduleReview?.rows.find((item) => item.id === scheduleLink?.rowId);
  const scheduleSizes = scheduleRow && scheduleLink?.apertureConfirmed && selected && !scheduleLinkError(scheduleRow, selected, props.openingEvidence ?? [])
    ? scheduleRowSizes(scheduleRow, props.scheduleReview!.rows) : null;
  const sizes = samePageSizes && scheduleSizes ? combineOpeningSizes(samePageSizes, scheduleSizes) : samePageSizes;
  const sourceKey = JSON.stringify([sizes, scheduleLink]);
  const sourceDraft = selectedId ? sourceDrafts[selectedId] : undefined;
  const extent = sourceDraft ? (sourceDraft.sourceKey && sourceDraft.sourceKey !== sourceKey ? { bottom: '', height: '', width: '' } : sourceDraft) : heights[kind] ?? { bottom: '', height: '', width: '' };
  const sourcePages = selected ? new Set((props.openingEvidence ?? []).filter((item) => selected.provenance.sourceEvidenceIds.includes(item.id)).map((item) => item.pageIndex)) : new Set<number>();
  const wrongPage = props.pageIndex !== undefined && sourcePages.size === 1 && !sourcePages.has(props.pageIndex);
  const measuredCount = openings.filter((item) => additions.some((addition) => addition.sourceOpeningCandidateId === item.id)).length;

  const updateExtent = (field: 'bottom' | 'height' | 'width', raw: string) => {
    const next = { ...extent, [field]: raw };
    if (selectedId && (sourceDrafts[selectedId] || field === 'width')) setSourceDrafts({ ...sourceDrafts, [selectedId]: next });
    else setHeights({ ...heights, [kind]: next });
  };

  const begin = () => {
    const bottomMm = placed?.sillHeightMm ?? (/^0(?:\.0+)?\s*(?:mm)?$/iu.test(extent.bottom.trim()) ? 0 : parseArchitecturalLengthInput(extent.bottom));
    const heightMm = placed?.heightMm ?? parseArchitecturalLengthInput(extent.height);
    const referenceWidthMm = extent.width.trim() ? parseArchitecturalLengthInput(extent.width) : null;
    if (bottomMm === null || heightMm === null || heightMm <= 0) {
      setError('Enter the bottom above floor and opening height from your source or chosen measurements. Missing values remain unknown.');
      return;
    }
    if (extent.width.trim() && referenceWidthMm === null) { setError('Enter a positive reference width, or leave it blank to measure both edges.'); return; }
    setError(null);
    onBegin({ kind, code: selected?.code ?? placed?.code ?? null, bottomMm, topMm: bottomMm + heightMm,
      ...(selected ? { reviewPlacement: true } : {}),
      ...(referenceWidthMm === null ? {} : { referenceWidthMm }),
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
    <p>Dashed markers locate symbols. Review any source sizes, mark both edges on a blue wall, then confirm the placement. Heights you enter yourself are reused for the same type; copied source sizes stay with their opening.</p>
    {props.scheduleRestoreWarning && <p role="alert">{props.scheduleRestoreWarning}</p>}
    {props.scheduleReview && props.onScheduleChange && <OpeningScheduleReviewPanel review={props.scheduleReview} onChange={props.onScheduleChange} pages={props.sourcePages ?? []} selected={selected} openingEvidence={props.openingEvidence ?? []} textEvidence={props.textEvidence} />}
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
          {sizes && <SourceOpeningSizeCard sizes={sizes} onUse={placed ? undefined : () => {
            if (!selectedId) return;
            const formatted = (value: number | null, fallback: string) => value === null ? fallback : `${value} mm`;
            setSourceDrafts({ ...sourceDrafts, [selectedId]: {
              sourceKey,
              bottom: formatted(sizes.sillHeightMm.valueMm, ''),
              height: formatted(sizes.heightMm.valueMm, ''),
              width: formatted(sizes.widthMm.valueMm, ''),
            } });
            setError(null);
          }} />}
          {selected?.kind === 'unknown_opening' && !placed && <label>Opening type<select value={unknownKind} onChange={(event) => setUnknownKind(event.target.value as ReviewedOpeningKind)}><option value="door">Door</option><option value="sliding_door">Sliding door</option><option value="wall_opening">Pass-through</option><option value="window">Window</option><option value="vent">Vent</option></select></label>}
          {placed ? <div className="opening-suggestion-fields">{([
            ['offsetMm', 'Distance from wall start'], ['widthMm', 'Width'], ['heightMm', 'Opening height'], ['sillHeightMm', 'Bottom above floor'],
          ] as const).map(([field, label]) => <label key={`${placed.id}-${field}-${placed[field]}`}>{label}<input defaultValue={`${Number(placed[field].toFixed(2))} mm`} onBlur={(event) => edit(field, event.target.value)} /></label>)}</div> : <div className="opening-suggestion-fields">
            <label>Bottom above floor<input placeholder="Example: 0 mm for a door" value={extent.bottom} onChange={(event) => updateExtent('bottom', event.target.value)} /></label>
            <label>Opening height<input placeholder="From your schedule, e.g. 2100 mm" value={extent.height} onChange={(event) => updateExtent('height', event.target.value)} /></label>
            <label>Reference width (optional)<input placeholder="Leave blank to measure on drawing" value={extent.width} onChange={(event) => updateExtent('width', event.target.value)} /></label>
          </div>}
          <p>These are your reviewed measurements. Missing heights are not extracted from a top-view symbol. mm and feet/inches are supported.</p>
          <div className="proposal-actions">
            <button disabled={!floorPlan || !calibrated || wrongPage || (!!selected && rejectedIds.has(selected.id))} onClick={begin} type="button">{placed ? 'Redraw its position / width' : 'Mark its two edges on drawing'}</button>
            {placed && <button type="button" onClick={() => onChange(additions.filter((item) => item.id !== placed.id))}>Remove placement</button>}
            {selected && !selected.requiredForPromotion && !placed && <button type="button" onClick={() => onToggleRejected(selected.id)}>{rejectedIds.has(selected.id) ? 'Review this suggestion again' : 'Ignore incorrect suggestion'}</button>}
          </div>
          {(!calibrated || !floorPlan) && <p>First confirm the drawing scale, draw the rooms and prepare the walls.</p>}
          {wrongPage && <p>This opening belongs to another source page. Attach that page’s drawing and select its page number before placing it.</p>}
          {selected?.warnings.length ? <details><summary>Why this needs review</summary>{selected.warnings.map((warning) => <p key={warning}>{warning}</p>)}</details> : null}
        </>}
        {error && <p className="evidence-message evidence-message--error" role="alert">{error}</p>}
      </div>
    </div>
  </section>;
}
