import { useMemo, useState } from 'react';

import type { FloorPlan } from '../domain/floorPlan';
import type { ReviewedOpeningAddition } from './reconstructionTypes';
import {
  formatMillimetresAsFeetAndInches,
  nextDeterministicReviewId,
  parseArchitecturalLengthInput,
} from './spatialReview';

interface ReviewedOpeningEditorProps {
  readonly floorPlan: FloorPlan | null;
  readonly onOpeningsChange: (
    openings: readonly ReviewedOpeningAddition[],
  ) => void;
  readonly openings: readonly ReviewedOpeningAddition[];
}

type OpeningKind = ReviewedOpeningAddition['kind'];

function wallLength(wall: FloorPlan['walls'][number]): number {
  return Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
}

function parseLength(value: string, allowZero = false): number | null {
  if (allowZero && /^0(?:\.0+)?\s*(?:mm)?$/iu.test(value.trim())) return 0;
  return parseArchitecturalLengthInput(value);
}

export function ReviewedOpeningEditor({
  floorPlan,
  onOpeningsChange,
  openings,
}: ReviewedOpeningEditorProps) {
  const [kind, setKind] = useState<OpeningKind>('door');
  const [wallId, setWallId] = useState('');
  const [code, setCode] = useState('');
  const [offset, setOffset] = useState('');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [sillHeight, setSillHeight] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const walls = useMemo(() => floorPlan?.walls ?? [], [floorPlan]);

  const addOpening = () => {
    const offsetMm = parseLength(offset, true);
    const widthMm = parseLength(width);
    const heightMm = parseLength(height);
    const sillHeightMm = parseLength(sillHeight, true);
    if (!floorPlan || !walls.some((wall) => wall.id === wallId)) {
      setError('Choose a wall from the reviewed preview.');
      return;
    }
    if (
      offsetMm === null ||
      widthMm === null ||
      heightMm === null ||
      sillHeightMm === null
    ) {
      setError('Enter each measurement as feet/inches (3′0″) or millimetres (900 mm).');
      return;
    }
    const existingIds = new Set(openings.map((opening) => opening.id));
    onOpeningsChange([
      ...openings,
      {
        id: nextDeterministicReviewId('manual-opening', existingIds),
        kind,
        code: code.trim() || null,
        wallId,
        offsetMm,
        widthMm,
        heightMm,
        sillHeightMm,
      },
    ]);
    setCode('');
    setOffset('');
    setWidth('');
    setHeight('');
    setSillHeight(kind === 'window' || kind === 'vent' ? '' : '0');
    setError(null);
  };

  return (
    <section className="reviewed-opening-editor" aria-labelledby="reviewed-opening-title">
      <div>
        <div className="eyebrow">Human structural opening review</div>
        <h3 id="reviewed-opening-title">Add doors, windows, and vents</h3>
        <p>
          Generate the reviewed 3D preview after room placement to obtain its
          deterministic walls. Then select a wall and enter the measured opening.
          Offset is measured from that wall’s listed start point toward its end.
        </p>
      </div>
      {!floorPlan ? (
        <p className="evidence-message">
          Open the reviewed 3D preview first. This prevents an opening from being
          attached to a guessed or stale wall.
        </p>
      ) : (
        <div className="reviewed-opening-form">
          <label>
            Type
            <select
              onChange={(event) => {
                const next = event.target.value as OpeningKind;
                setKind(next);
                if (next === 'door' || next === 'sliding_door') setSillHeight('0');
              }}
              value={kind}
            >
              <option value="door">Door</option>
              <option value="sliding_door">Sliding door</option>
              <option value="window">Window</option>
              <option value="vent">Vent</option>
            </select>
          </label>
          <label>
            Wall
            <select onChange={(event) => setWallId(event.target.value)} value={wallId}>
              <option value="">Choose wall…</option>
              {walls.map((wall) => (
                <option key={wall.id} value={wall.id}>
                  {wall.id} · ({wall.start[0].toFixed(0)}, {wall.start[1].toFixed(0)}) → ({wall.end[0].toFixed(0)}, {wall.end[1].toFixed(0)}) · {formatMillimetresAsFeetAndInches(wallLength(wall))}
                </option>
              ))}
            </select>
          </label>
          <label>
            Code (optional)
            <input onChange={(event) => setCode(event.target.value)} value={code} />
          </label>
          <label>
            Offset from wall start
            <input
              onChange={(event) => setOffset(event.target.value)}
              placeholder="Example: 2′6″"
              value={offset}
            />
          </label>
          <label>
            Width
            <input
              onChange={(event) => setWidth(event.target.value)}
              placeholder="Example: 3′0″"
              value={width}
            />
          </label>
          <label>
            Height
            <input
              onChange={(event) => setHeight(event.target.value)}
              placeholder="Example: 7′0″"
              value={height}
            />
          </label>
          <label>
            Sill height
            <input
              onChange={(event) => setSillHeight(event.target.value)}
              placeholder={kind === 'window' || kind === 'vent' ? 'Example: 3′0″' : '0'}
              value={sillHeight}
            />
          </label>
          <button onClick={addOpening} type="button">Add reviewed opening</button>
        </div>
      )}
      {error && <p className="evidence-message evidence-message--error">{error}</p>}
      {openings.length > 0 && (
        <div className="reviewed-opening-list">
          {openings.map((opening) => (
            <div key={opening.id}>
              <span>
                <strong>{opening.kind.replace('_', ' ')}</strong> on {opening.wallId}
                {' · '}offset {formatMillimetresAsFeetAndInches(opening.offsetMm)}
                {' · '}{formatMillimetresAsFeetAndInches(opening.widthMm)} wide
                {' · '}{formatMillimetresAsFeetAndInches(opening.heightMm)} high
                {' · '}sill {formatMillimetresAsFeetAndInches(opening.sillHeightMm)}
              </span>
              <button
                onClick={() => onOpeningsChange(
                  openings.filter((candidate) => candidate.id !== opening.id),
                )}
                type="button"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
      {openings.some((opening) =>
        opening.kind === 'door' || opening.kind === 'sliding_door',
      ) && (
        <p className="spatial-review-warning">
          Candidate first-person mode is enabled only after this reviewed door is
          validated and promoted. A start point must still pass floor and wall
          clearance checks.
        </p>
      )}
    </section>
  );
}
