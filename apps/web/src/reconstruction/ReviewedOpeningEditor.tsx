import { useMemo, useState } from 'react';

import type { FloorPlan } from '../domain/floorPlan';
import {
  defaultOpeningVerticalExtent,
  type OpeningPlacementRequest,
  type BlueprintStructuralKind,
  type ReviewedOpeningKind,
} from './graphicalOpeningPlacement';
import type { ReviewedOpeningAddition } from './reconstructionTypes';
import {
  formatMillimetresAsFeetAndInches,
  parseArchitecturalLengthInput,
} from './spatialReview';

interface ReviewedOpeningEditorProps {
  readonly activePlacement: OpeningPlacementRequest | null;
  readonly floorPlan: FloorPlan | null;
  readonly generatingWalls: boolean;
  readonly onBeginPlacement: (request: OpeningPlacementRequest) => void;
  readonly onCancelPlacement: () => void;
  readonly onGenerateWalls: () => void;
  readonly onOpeningsChange: (
    openings: readonly ReviewedOpeningAddition[],
  ) => void;
  readonly onOpenPreview: () => void;
  readonly openings: readonly ReviewedOpeningAddition[];
  readonly previewError: string | null;
}

function wallLength(wall: FloorPlan['walls'][number]): number {
  return Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
}

function parseLength(value: string, allowZero = false): number | null {
  if (allowZero && /^0(?:\.0+)?\s*(?:mm)?$/iu.test(value.trim())) return 0;
  return parseArchitecturalLengthInput(value);
}

function openingKindLabel(kind: BlueprintStructuralKind): string {
  if (kind === 'balcony_railing') return 'Balcony railing';
  return kind === 'wall_opening'
    ? 'Wall opening'
    : kind[0].toUpperCase() + kind.slice(1);
}

export function ReviewedOpeningEditor({
  activePlacement,
  floorPlan,
  generatingWalls,
  onBeginPlacement,
  onCancelPlacement,
  onGenerateWalls,
  onOpeningsChange,
  onOpenPreview,
  openings,
  previewError,
}: ReviewedOpeningEditorProps) {
  const initialExtent = defaultOpeningVerticalExtent('door');
  const [kind, setKind] = useState<BlueprintStructuralKind>('door');
  const [code, setCode] = useState('');
  const [bottomHeight, setBottomHeight] = useState(`${initialExtent.bottomMm} mm`);
  const [topHeight, setTopHeight] = useState(`${initialExtent.topMm} mm`);
  const [error, setError] = useState<string | null>(null);
  const walls = useMemo(() => floorPlan?.walls ?? [], [floorPlan]);

  const changeKind = (next: BlueprintStructuralKind) => {
    const extent = defaultOpeningVerticalExtent(next);
    setKind(next);
    setBottomHeight(`${extent.bottomMm} mm`);
    setTopHeight(`${extent.topMm} mm`);
    setError(null);
  };

  const beginPlacement = () => {
    const bottomMm = parseLength(bottomHeight, true);
    const topMm = parseLength(topHeight);
    if (!floorPlan) {
      setError('Generate the reviewed walls before placing an opening.');
      return;
    }
    if (bottomMm === null || topMm === null || topMm <= bottomMm || (kind === 'balcony_railing' && bottomMm <= 0)) {
      setError(kind === 'balcony_railing'
        ? 'Balcony curb height must be greater than 0 mm and below the railing top.'
        : 'Top height must be greater than the non-negative bottom height.');
      return;
    }
    setError(null);
    onBeginPlacement({
      kind,
      code: code.trim() || null,
      bottomMm,
      topMm,
    });
  };

  const updateOpening = (
    openingId: string,
    updates: Partial<ReviewedOpeningAddition>,
  ) => {
    onOpeningsChange(
      openings.map((opening) =>
        opening.id === openingId ? { ...opening, ...updates } : opening,
      ),
    );
  };

  const updateOpeningLength = (
    opening: ReviewedOpeningAddition,
    field: 'offsetMm' | 'widthMm' | 'bottomMm' | 'topMm',
    rawValue: string,
  ) => {
    const value = parseLength(
      rawValue,
      field === 'offsetMm' || field === 'bottomMm',
    );
    if (value === null) {
      setError('Enter feet/inches such as 3′0″ or millimetres such as 900 mm.');
      return;
    }
    if (field === 'bottomMm') {
      const currentTop = opening.sillHeightMm + opening.heightMm;
      if (value >= currentTop) {
        setError('Bottom height must remain below the top height.');
        return;
      }
      updateOpening(opening.id, {
        sillHeightMm: value,
        heightMm: currentTop - value,
      });
    } else if (field === 'topMm') {
      if (value <= opening.sillHeightMm) {
        setError('Top height must remain above the bottom height.');
        return;
      }
      updateOpening(opening.id, {
        heightMm: value - opening.sillHeightMm,
      });
    } else {
      updateOpening(opening.id, { [field]: value });
    }
    setError(null);
  };

  return (
    <section
      aria-labelledby="reviewed-opening-title"
      className="reviewed-opening-editor"
      id="reviewed-structural-openings"
    >
      <div>
        <div className="eyebrow">Human structural opening review</div>
        <h3 id="reviewed-opening-title">Add doors, wall openings, windows, vents, and balcony railings</h3>
        <p>
          Generated walls appear directly over the calibrated blueprint. Choose
          an opening type, then click its two endpoints on one highlighted wall.
          The saved wall-relative measurements remain editable below.
        </p>
      </div>

      <div className="reviewed-wall-actions">
        <div>
          <strong>Walls</strong>
          <span>
            {floorPlan
              ? `${floorPlan.walls.length} deterministic wall segments are ready on the blueprint.`
              : 'No current reviewed walls are prepared.'}
          </span>
        </div>
        <button disabled={generatingWalls} onClick={onGenerateWalls} type="button">
          {generatingWalls
            ? 'Generating walls…'
            : floorPlan
              ? 'Refresh walls after room changes'
              : 'Generate walls now'}
        </button>
        {floorPlan && (
          <button disabled={generatingWalls} onClick={onOpenPreview} type="button">
            Open reviewed 3D preview
          </button>
        )}
      </div>

      <p className="spatial-review-warning">
        Draw missing rooms, Utilities, and Balcony footprints in “Rooms &amp;
        spaces” above. Add balcony railings here by selecting the railing type
        and clicking two endpoints on the highlighted exterior wall.
      </p>
      {previewError && (
        <p className="evidence-message evidence-message--error">{previewError}</p>
      )}

      {!floorPlan ? (
        <p className="evidence-message">
          Click “Generate walls now”. The graphical placement controls will then
          appear here and the wall overlay will appear on the blueprint.
        </p>
      ) : (
        <div className="graphical-opening-form">
          <label>
            Opening type
            <select
              onChange={(event) => changeKind(event.target.value as BlueprintStructuralKind)}
              value={kind}
            >
              <option value="door">Door</option>
              <option value="wall_opening">Wall opening (no door)</option>
              <option value="window">Window</option>
              <option value="vent">Vent</option>
              <option value="balcony_railing">Balcony railing</option>
            </select>
          </label>
          <label>
            {kind === 'balcony_railing' ? 'Balcony / terrace name (optional)' : 'Printed plan code (optional)'}
            <input onChange={(event) => setCode(event.target.value)} value={code} />
            <small>
              {kind === 'balcony_railing'
                ? 'Used to identify this reviewed railing; for example, Master balcony.'
                : 'Only enter a label printed on the plan, such as D1, W2, or V1. Leave blank when no code is shown.'}
            </small>
          </label>
          <label>
            {kind === 'balcony_railing' ? 'Curb height' : 'Bottom height'}
            <input
              onChange={(event) => setBottomHeight(event.target.value)}
              value={bottomHeight}
            />
            <small>{kind === 'balcony_railing' ? 'Railing curb default: 150 mm.' : 'Door default: 0 mm · Window default: 900 mm.'}</small>
          </label>
          <label>
            {kind === 'balcony_railing' ? 'Railing top height' : 'Top height'}
            <input
              onChange={(event) => setTopHeight(event.target.value)}
              value={topHeight}
            />
            <small>{kind === 'balcony_railing' ? 'Railing top default: 1100 mm.' : 'Door/window default: 2100 mm.'}</small>
          </label>
          {activePlacement ? (
            <button onClick={onCancelPlacement} type="button">
              Cancel blueprint placement
            </button>
          ) : (
            <button onClick={beginPlacement} type="button">
              Place {openingKindLabel(kind).toLowerCase()} on blueprint
            </button>
          )}
        </div>
      )}
      {floorPlan && (
        <p className="spatial-review-warning">
          Vertical defaults are editable starting values for review, not
          measurements extracted from the blueprint. Confirm or replace them
          before promotion.
        </p>
      )}

      {error && <p className="evidence-message evidence-message--error">{error}</p>}

      {openings.length > 0 && (
        <div className="reviewed-opening-list">
          <h4>Saved openings — editable</h4>
          {openings.map((opening) => (
            <fieldset key={opening.id}>
              <legend>{opening.id}</legend>
              <label>
                Type
                <select
                  onChange={(event) =>
                    updateOpening(opening.id, {
                      kind: event.target.value as ReviewedOpeningKind,
                    })
                  }
                  value={opening.kind}
                >
                  <option value="door">Door</option>
                  <option value="sliding_door">Sliding door</option>
                  <option value="wall_opening">Wall opening (no door)</option>
                  <option value="window">Window</option>
                  <option value="vent">Vent</option>
                </select>
              </label>
              <label>
                Printed code
                <input
                  onChange={(event) =>
                    updateOpening(opening.id, {
                      code: event.target.value.trim() || null,
                    })
                  }
                  value={opening.code ?? ''}
                />
              </label>
              <label>
                Wall
                <select
                  onChange={(event) =>
                    updateOpening(opening.id, { wallId: event.target.value })
                  }
                  value={opening.wallId}
                >
                  {walls.map((wall) => (
                    <option key={wall.id} value={wall.id}>
                      {wall.id} · {formatMillimetresAsFeetAndInches(wallLength(wall))}
                    </option>
                  ))}
                </select>
              </label>
              {(
                [
                  ['offsetMm', 'Wall offset', opening.offsetMm],
                  ['widthMm', 'Width', opening.widthMm],
                  ['bottomMm', 'Bottom height', opening.sillHeightMm],
                  [
                    'topMm',
                    'Top height',
                    opening.sillHeightMm + opening.heightMm,
                  ],
                ] as const
              ).map(([field, label, value]) => (
                <label key={`${opening.id}-${field}-${value}`}>
                  {label}
                  <input
                    defaultValue={formatMillimetresAsFeetAndInches(value)}
                    onBlur={(event) =>
                      updateOpeningLength(opening, field, event.target.value)
                    }
                  />
                  <small>{value.toFixed(1)} mm</small>
                </label>
              ))}
              <button
                onClick={() =>
                  onOpeningsChange(
                    openings.filter((candidate) => candidate.id !== opening.id),
                  )
                }
                type="button"
              >
                Remove opening
              </button>
            </fieldset>
          ))}
        </div>
      )}

      {openings.some(
        (opening) => opening.kind === 'door' || opening.kind === 'wall_opening',
      ) && (
        <p className="spatial-review-warning">
          Candidate first-person mode is enabled after a reviewed door or wall
          opening is validated and promoted. A wall opening is a real pass-through
          gap, not a door model. The start point must still pass floor and wall
          clearance checks.
        </p>
      )}
    </section>
  );
}
