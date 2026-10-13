import { useEffect, useState } from 'react';
import type { ArchitecturalEvidence, OpeningEvidence } from '../evidence/evidenceTypes';
import type { ProposalOpening } from './reconstructionTypes';
import { SourceOpeningSizeCard } from './SourceOpeningSizeCard';
import { scheduleLinkError, scheduleRowSizes, type OpeningScheduleReview, type OpeningScheduleRow, type ScheduleKind, type ScheduleUnit } from './openingScheduleReview';

interface Props {
  readonly review: OpeningScheduleReview;
  readonly onChange: (review: OpeningScheduleReview) => void;
  readonly pages: readonly { readonly pageIndex: number }[];
  readonly selected: ProposalOpening | undefined;
  readonly openingEvidence: readonly OpeningEvidence[];
  readonly textEvidence?: Pick<ArchitecturalEvidence, 'annotations' | 'dimensions'>;
}
const blankRow = (pageIndex: number): OpeningScheduleRow => ({ id: '', pageIndex, sheetLabel: '', kind: 'door', code: '', widthRaw: '', heightRaw: '', sillRaw: '', unit: 'unknown', sizeMeaning: 'unknown', notes: '' });

export function OpeningScheduleReviewPanel({ review, onChange, pages, selected, openingEvidence, textEvidence }: Props) {
  const [editing, setEditing] = useState<OpeningScheduleRow | null>(null);
  const [rowId, setRowId] = useState('');
  const [linkContext, setLinkContext] = useState({ key: '', confirmed: false });
  const [message, setMessage] = useState<string | null>(null);
  const [imageSource, setImageSource] = useState<{ pageIndex: number; file: File; url: string } | null>(null);
  const [imageZoom, setImageZoom] = useState(100);
  const row = review.rows.find((item) => item.id === rowId);
  const linked = review.links.find((item) => item.openingId === selected?.id);
  const problem = row && selected ? scheduleLinkError(row, selected, openingEvidence) : null;
  const shownPage = editing?.pageIndex ?? row?.pageIndex;
  useEffect(() => {
    if (!imageSource) return;
    return () => URL.revokeObjectURL(imageSource.url);
  }, [imageSource]);
  // A new selection always needs its own deliberate choice/confirmation.
  const contextKey = JSON.stringify([selected?.id, rowId]);
  if (linkContext.key !== contextKey) { setLinkContext({ key: contextKey, confirmed: false }); setMessage(null); }
  const confirmed = linkContext.key === contextKey && linkContext.confirmed;
  const setConfirmed = (value: boolean) => setLinkContext({ key: contextKey, confirmed: value });
  const update = <K extends keyof OpeningScheduleRow>(field: K, value: OpeningScheduleRow[K]) => { if (editing) setEditing({ ...editing, [field]: value }); };
  const save = () => {
    if (!editing || !editing.code.trim()) { setMessage('Enter the exact code or mark printed in the schedule.'); return; }
    let id = editing.id;
    if (!id) { let index = 1; while (review.rows.some((item) => item.id === `schedule-row-${index}`)) index += 1; id = `schedule-row-${index}`; }
    const next = { ...editing, id, code: editing.code.trim() };
    onChange({ ...review, rows: [...review.rows.filter((item) => item.id !== id), next], links: review.links.filter((item) => item.rowId !== id) });
    setRowId(id); setEditing(null); setConfirmed(false);
    setMessage('Row saved as your transcription. Edited rows need linking again; placed geometry stays as reviewed.');
  };
  const remove = () => {
    if (!row) return;
    onChange({ ...review, rows: review.rows.filter((item) => item.id !== row.id), links: review.links.filter((item) => item.rowId !== row.id) });
    setRowId(''); setEditing(null); setMessage('Row and its links removed. Placed openings keep their reviewed measurements.');
  };
  const visibleText = [...(textEvidence?.annotations ?? []), ...(textEvidence?.dimensions ?? [])].filter((item): item is { id: string; pageIndex: number; rawText: string } =>
    typeof item === 'object' && item !== null && 'rawText' in item && typeof item.rawText === 'string' && 'pageIndex' in item && item.pageIndex === (editing?.pageIndex ?? row?.pageIndex) && 'id' in item && typeof item.id === 'string'
    && 'evidenceBasis' in item && Array.isArray(item.evidenceBasis) && item.evidenceBasis.includes('VISIBLE_TEXT'));

  return <details className="opening-schedule-review" open={review.rows.length > 0 || undefined}>
    <summary>Door / window schedule on another page</summary>
    <p>Source: {review.sourceFilename}. Copy a labelled row from a schedule in this drawing set. Choose its page and retain the printed units. Then link it to one selected plan opening; repeated marks need separate links.</p>
    <div className="proposal-actions"><button type="button" disabled={review.rows.length >= 1000} onClick={() => { setEditing(blankRow(pages[0]?.pageIndex ?? 0)); setMessage(null); }}>Add a schedule row</button></div>
    {editing && <div className="opening-schedule-form">
      <label>Schedule page<select value={editing.pageIndex} onChange={(event) => update('pageIndex', Number(event.target.value))}>{pages.map((page) => <option key={page.pageIndex} value={page.pageIndex}>Page {page.pageIndex + 1}</option>)}</select></label>
      <label>Sheet / schedule title<input maxLength={4000} value={editing.sheetLabel} placeholder="Example: A-601, ground floor doors" onChange={(event) => update('sheetLabel', event.target.value)} /></label>
      <label>Opening type<select value={editing.kind} onChange={(event) => update('kind', event.target.value as ScheduleKind)}><option value="door">Door</option><option value="sliding_door">Sliding / pocket door</option><option value="window">Window</option><option value="vent">Vent</option></select></label>
      <label>Printed code / mark<input maxLength={4000} value={editing.code} onChange={(event) => update('code', event.target.value)} placeholder="Example: D1 or A" /></label>
      <label>Column units<select value={editing.unit} onChange={(event) => update('unit', event.target.value as ScheduleUnit)}><option value="unknown">Not stated — keep unknown</option><option value="mm">Millimetres (mm)</option><option value="cm">Centimetres (cm)</option><option value="m">Metres (m)</option><option value="ft_in">Feet / inches (retain ′ and ″)</option></select></label>
      <label>What do the sizes describe?<select value={editing.sizeMeaning} onChange={(event) => update('sizeMeaning', event.target.value as OpeningScheduleRow['sizeMeaning'])}><option value="unknown">Not clear yet</option><option value="nominal">Door / window product or nominal size</option><option value="aperture">Structural wall opening, incl. allowance</option></select></label>
      {([['widthRaw', 'Printed width'], ['heightRaw', 'Printed height'], ['sillRaw', 'Printed sill / bottom above floor']] as const).map(([key, label]) => <label key={key}>{label}<input maxLength={4000} value={editing[key]} onChange={(event) => update(key, event.target.value)} placeholder="Leave blank if not printed" /></label>)}
      <label>Source notes / uncertainty<textarea maxLength={4000} value={editing.notes} onChange={(event) => update('notes', event.target.value)} placeholder="Frame allowance, scope, conflicting entries…" /></label>
      <p>A size such as 3′-0″ must retain its unit marks. Blank sills remain unknown, including for doors. Do not use product sizes as aperture sizes without checking the construction details.</p>
      {visibleText.length > 0 && <details><summary>Extracted text from this page — compare original</summary>{visibleText.map((item) => <blockquote key={item.id}>{item.rawText}</blockquote>)}</details>}
      <div className="proposal-actions"><button type="button" onClick={save}>Save schedule row</button><button type="button" onClick={() => setEditing(null)}>Cancel row edit</button></div>
    </div>}
    {review.rows.length > 0 && <>
      <label>Schedule row<select value={rowId} onChange={(event) => setRowId(event.target.value)}><option value="">Choose a row</option>{review.rows.map((item) => <option key={item.id} value={item.id}>Page {item.pageIndex + 1} · {item.sheetLabel || 'Schedule'} · {item.kind.replace('_', ' ')} {item.code}</option>)}</select></label>
      {row && <>
        <p>Page {row.pageIndex + 1} · {row.sheetLabel || 'Schedule'} · Human transcription · {row.sizeMeaning === 'aperture' ? 'Wall opening size' : row.sizeMeaning === 'nominal' ? 'Product / nominal size' : 'Size meaning unconfirmed'}</p>
        <SourceOpeningSizeCard sizes={scheduleRowSizes(row, review.rows)} />
        <div className="proposal-actions"><button type="button" onClick={() => { setEditing(row); setMessage(null); }}>Edit this row</button><button type="button" onClick={remove}>Remove this row</button></div>
        {selected ? <>
          <p>Link target: {selected.kind.replace('_', ' ')} {selected.code || '(no code)'} · source page {openingEvidence.find((item) => selected.provenance.sourceEvidenceIds.includes(item.id))?.pageIndex !== undefined ? openingEvidence.find((item) => selected.provenance.sourceEvidenceIds.includes(item.id))!.pageIndex + 1 : 'unknown'}. Check the level and schedule scope for this occurrence.</p>
          {problem && <p role="status">{problem}</p>}
          <label className="schedule-confirmation"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> I checked the scope and these sizes describe this wall opening, including frame allowance.</label>
          <button type="button" disabled={!!problem || !confirmed || !!editing || (!linked && review.links.length >= 1000)} onClick={() => {
            onChange({ ...review, links: [...review.links.filter((item) => item.openingId !== selected.id), { openingId: selected.id, rowId: row.id, apertureConfirmed: true }] });
            setConfirmed(false); setMessage('Linked to this opening. Use “Copy available sizes to fields” below; placement still needs your confirmation.');
          }}>Link row to selected opening</button>
        </> : <p>Select an opening from the drawing list to link this row.</p>}
      </>}
    </>}
    {linked && <p>Selected opening linked to {review.rows.find((item) => item.id === linked.rowId)?.code} on page {(review.rows.find((item) => item.id === linked.rowId)?.pageIndex ?? 0) + 1}. <button type="button" onClick={() => { onChange({ ...review, links: review.links.filter((item) => item !== linked) }); setMessage('Link removed. Placed measurements stay unchanged.'); }}>Unlink schedule row</button></p>}
    {shownPage !== undefined && <div className="schedule-source-image">
      <label>Compare schedule page {shownPage + 1} (optional image)<input type="file" accept="image/png,image/jpeg" onChange={(event) => {
        const file = event.target.files?.[0];
        if (file && ['image/png', 'image/jpeg'].includes(file.type)) { setImageSource({ pageIndex: shownPage, file, url: URL.createObjectURL(file) }); setImageZoom(100); }
        else if (file) setMessage('Attach a PNG or JPEG of this schedule page.');
      }} /></label>
      {imageSource?.pageIndex === shownPage && <details><summary>View attached schedule image</summary>
        <label>Schedule image zoom ({imageZoom}%)<input type="range" min="100" max="500" step="25" value={imageZoom} onChange={(event) => setImageZoom(Number(event.target.value))} /></label>
        <div className="proposal-actions"><button type="button" onClick={() => setImageZoom(100)}>Fit schedule page</button><button type="button" onClick={() => setImageZoom(300)}>Enlarge schedule text</button></div>
        <div className="schedule-source-image__viewport"><img style={{ width: `${imageZoom}%` }} src={imageSource.url} alt={`Attached schedule source page ${shownPage + 1}`} onError={() => setMessage('This image could not be read. Attach a valid PNG or JPEG.')} /></div></details>}
      <small>The image stays in this session. Page selection here does not change your calibrated plan drawing. Reattach it after reopening a project.</small>
    </div>}
    {message && <p role="status">{message}</p>}
  </details>;
}
