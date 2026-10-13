import type { FloorPlan } from '../domain/floorPlan';
import { openingPlacementError } from './blueprintOpeningReview';
import type { ReviewedOpeningAddition } from './reconstructionTypes';
import { openingWithReferenceWidth } from './graphicalOpeningPlacement';

export function OpeningPlacementDraftReview({ drawn, referenceWidthMm, useReference, plan, others, onWidthChoice, onConfirm, onRedraw, onCancel }: {
  readonly drawn: ReviewedOpeningAddition;
  readonly referenceWidthMm?: number;
  readonly useReference: boolean;
  readonly plan: FloorPlan;
  readonly others: readonly ReviewedOpeningAddition[];
  readonly onWidthChoice: (useReference: boolean) => void;
  readonly onConfirm: (opening: ReviewedOpeningAddition) => void;
  readonly onRedraw: () => void;
  readonly onCancel: () => void;
}) {
  const selected = useReference && referenceWidthMm !== undefined ? openingWithReferenceWidth(drawn, referenceWidthMm) : drawn;
  const error = openingPlacementError(selected, plan, others);
  const format = (value: number) => `${Number(value.toFixed(3))} mm`;
  return <section className="opening-placement-draft" id="opening-placement-draft" aria-label="Confirm opening placement">
    <strong>Review this placement before adding it</strong>
    <p>Drawing span: {format(drawn.widthMm)} · Opening height: {format(drawn.heightMm)} · Bottom: {format(drawn.sillHeightMm)}</p>
    {referenceWidthMm !== undefined && <>
      <p>Reference width: {format(referenceWidthMm)}. Difference from drawing: {format(Math.abs(drawn.widthMm - referenceWidthMm))}. Check the jambs and source text if these disagree.</p>
      <div className="proposal-actions" aria-label="Choose opening width">
        <button type="button" aria-pressed={!useReference} onClick={() => onWidthChoice(false)}>Use drawn width</button>
        <button type="button" aria-pressed={useReference} onClick={() => onWidthChoice(true)}>Use reference width</button>
      </div>
      {useReference && <p>The reference width is centred between your two clicks. Check its highlighted edges before confirming.</p>}
    </>}
    <p>The highlighted span is a draft. Its wall and position come from your calibrated clicks.</p>
    {error && <p className="evidence-message evidence-message--error" role="alert">{error}</p>}
    <div className="proposal-actions">
      <button disabled={error !== null} type="button" onClick={() => { if (!error) onConfirm(selected); }}>Confirm placement</button>
      <button type="button" onClick={onRedraw}>Redraw edges</button>
      <button type="button" onClick={onCancel}>Discard draft</button>
    </div>
  </section>;
}
