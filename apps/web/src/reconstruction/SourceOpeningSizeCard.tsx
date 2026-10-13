import type { SourceOpeningSizes } from './sourceOpeningSizes';

export function SourceOpeningSizeCard({ sizes, onUse }: {
  readonly sizes: SourceOpeningSizes;
  readonly onUse?: () => void;
}) {
  const fields = [['widthMm', 'Width'], ['heightMm', 'Opening height'], ['sillHeightMm', 'Bottom above floor']] as const;
  const canUse = fields.some(([key]) => sizes[key].status === 'suggested');
  const sources = [...new Map(fields.flatMap(([key]) => sizes[key].sources).map((source) => [`${source.evidenceId}-${source.rawText}`, source])).values()];
  return <section className="opening-source-sizes" aria-label="Source size suggestions">
    <strong>Sizes found in your drawing</strong>
    <p>Check that these source sizes describe the wall opening, including any frame allowance. Missing or conflicting values need your measurements.</p>
    <dl>{fields.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>
      {sizes[key].status === 'conflict' ? 'Conflicting source values — check drawing' : sizes[key].valueMm === null ? 'Unknown' : `${Number(sizes[key].valueMm.toFixed(3))} mm`}
    </dd></div>)}</dl>
    {sizes.reason && <p>{sizes.reason}</p>}
    {sources.length === 0 && !sizes.reason && <p>No compatible labelled size text was found for this code, type and source page. A symbol marker does not provide its width.</p>}
    {sources.length > 0 && <details><summary>Show source text and warnings</summary>{sources.map((source) => <div key={`${source.evidenceId}-${source.rawText}`}>
      <p>Page {source.pageIndex + 1} · {source.evidenceId}</p><blockquote>{source.rawText}</blockquote>
      {source.warnings.map((warning) => <p key={warning}>{warning}</p>)}
    </div>)}</details>}
    {onUse && <button disabled={!canUse} type="button" onClick={onUse}>Copy available sizes to fields</button>}
  </section>;
}
