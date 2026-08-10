import { useEffect, useState } from 'react';

import {
  FURNITURE_CATALOG,
  getFurnitureCatalogEntry,
  type FurnitureItem,
  type FurnitureKind,
  type FurnitureRotation,
} from './interiorTypes';

interface MeasurementFieldProps {
  readonly allowNegative?: boolean;
  readonly label: string;
  readonly onCommit: (value: number) => void;
  readonly value: number;
}

function MeasurementField({ allowNegative = false, label, onCommit, value }: MeasurementFieldProps) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const parsed = Number(draft);
    if (Number.isFinite(parsed) && (allowNegative || parsed > 0)) {
      onCommit(parsed);
    } else {
      setDraft(String(value));
    }
  };
  return (
    <label>
      {label}
      <span className="interior-measurement-input">
        <input
          inputMode="decimal"
          onBlur={commit}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          value={draft}
        />
        <small>mm</small>
      </span>
    </label>
  );
}

interface InteriorsPanelProps {
  readonly items: readonly FurnitureItem[];
  readonly onAddKind: (kind: FurnitureKind | null) => void;
  readonly onClose: () => void;
  readonly onDelete: (id: string) => void;
  readonly onDuplicate: (id: string) => void;
  readonly onUpdate: (item: FurnitureItem) => void;
  readonly pendingKind: FurnitureKind | null;
  readonly selectedId: string | null;
}

export function InteriorsPanel({
  items,
  onAddKind,
  onClose,
  onDelete,
  onDuplicate,
  onUpdate,
  pendingKind,
  selectedId,
}: InteriorsPanelProps) {
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const patchSelected = (patch: Partial<FurnitureItem>) => {
    if (selected) onUpdate({ ...selected, ...patch });
  };
  const patchBounds = (key: keyof FurnitureItem['bounds'], value: number) => {
    if (selected) onUpdate({ ...selected, bounds: { ...selected.bounds, [key]: value } });
  };

  return (
    <aside className="interiors-panel" aria-label="Interior furniture editor">
      <header>
        <div>
          <div className="eyebrow">Interior editor</div>
          <h2>Place furniture</h2>
        </div>
        <button aria-label="Close interior editor" onClick={onClose} type="button">Close</button>
      </header>
      <p className="interiors-panel__help">
        Choose an item, click the floor to place it, then drag it in the overview.
        Measurements are editable bounds, not a claim that the visible model is cuboid.
      </p>

      <div className="furniture-catalog" role="group" aria-label="Furniture catalogue">
        {FURNITURE_CATALOG.map((entry) => (
          <button
            aria-pressed={pendingKind === entry.kind}
            key={entry.kind}
            onClick={() => onAddKind(pendingKind === entry.kind ? null : entry.kind)}
            type="button"
          >
            <strong>{entry.label}</strong>
            <small>{entry.defaultBounds.width} × {entry.defaultBounds.depth} × {entry.defaultBounds.height} mm</small>
          </button>
        ))}
      </div>

      {pendingKind && (
        <p className="interior-placement-status">
          Click the apartment floor to place {getFurnitureCatalogEntry(pendingKind).label.toLowerCase()}.
        </p>
      )}

      {selected ? (
        <section className="selected-furniture-editor">
          <div>
            <span className="eyebrow">Selected</span>
            <h3>{getFurnitureCatalogEntry(selected.kind).label}</h3>
            <small>{selected.id}</small>
          </div>
          <div className="interior-field-grid">
            <MeasurementField label="Width" onCommit={(value) => patchBounds('width', value)} value={selected.bounds.width} />
            <MeasurementField label="Depth" onCommit={(value) => patchBounds('depth', value)} value={selected.bounds.depth} />
            <MeasurementField label="Height" onCommit={(value) => patchBounds('height', value)} value={selected.bounds.height} />
            <MeasurementField allowNegative label="Plan X" onCommit={(value) => patchSelected({ position: [value, selected.position[1]] })} value={selected.position[0]} />
            <MeasurementField allowNegative label="Plan Y" onCommit={(value) => patchSelected({ position: [selected.position[0], value] })} value={selected.position[1]} />
            <label>
              Rotation
              <select
                onChange={(event) => patchSelected({ rotationDegrees: Number(event.target.value) as FurnitureRotation })}
                value={selected.rotationDegrees}
              >
                <option value={0}>0°</option>
                <option value={90}>90°</option>
                <option value={180}>180°</option>
                <option value={270}>270°</option>
              </select>
            </label>
          </div>
          <div className="interior-item-actions">
            <button onClick={() => onDuplicate(selected.id)} type="button">Duplicate</button>
            <button className="danger-action" onClick={() => onDelete(selected.id)} type="button">Delete</button>
          </div>
        </section>
      ) : (
        <p className="interior-empty-selection">
          {items.length === 0 ? 'No furniture placed yet.' : 'Click a placed item to edit its dimensions.'}
        </p>
      )}

      <footer>
        <strong>{items.length} item{items.length === 1 ? '' : 's'}</strong>
        <span>Player collision is off for this MVP.</span>
      </footer>
    </aside>
  );
}

