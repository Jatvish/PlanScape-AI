import { Canvas } from '@react-three/fiber';
import { useMemo, useState, type CSSProperties } from 'react';

import {
  FURNITURE_CATALOG,
  getTelevisionBounds,
  getInteriorDesign,
  getFurnitureCatalogEntry,
  isTelevisionKind,
  type FurnitureCatalogEntry,
  type FurnitureItem,
  type FurnitureKind,
  type InteriorDesignId,
  INTERIOR_DESIGNS,
  type FurnitureRotation,
  TELEVISION_SCREEN_SIZES_INCHES,
  type TelevisionScreenSizeInches,
} from './interiorTypes';
import { FurnitureShape } from './FurnitureLayer';
import {
  formatInteriorMeasurement,
  interiorMeasurementUnitLabel,
  parseInteriorMeasurement,
  type InteriorMeasurementUnit,
} from './interiorMeasurements';
import {
  WALL_FINISH_DESIGNS,
  getWallFinishDesign,
  type WallFinishId,
  type WallFinishState,
  type WallFinishTool,
} from './wallFinishTypes';
import type { FloorPlan } from '../domain/floorPlan';
import { CEILING_FEATURES, getCeilingFeatureDesign, type CeilingFeatureFamily, type CeilingFeatureId, type CeilingState } from './ceilingTypes';
import { CeilingFeatureModel } from './CeilingLayer';
import { FLOOR_FINISH_DESIGNS, type FloorFinishId, type FloorFinishState } from './floorFinishTypes';
import { DOOR_DESIGNS, type DoorDesignId, type DoorDesignState } from './doorDesignTypes';

type InteriorCategory = 'ceiling' | 'decor' | 'furniture' | 'wall_finishes';
type WallFinishWorkspaceMode = 'catalog' | 'paint' | 'view';

const CATEGORY_OPTIONS: readonly {
  readonly description: string;
  readonly id: InteriorCategory;
  readonly label: string;
}[] = [
  { id: 'furniture', label: 'Furniture', description: 'Furniture and appliances' },
  { id: 'wall_finishes', label: 'Wall finishes', description: 'Paint and wall designs' },
  { id: 'decor', label: 'Decor', description: 'Plants and decorative objects' },
  { id: 'ceiling', label: 'Ceiling', description: 'Ceiling features and lighting' },
];

const CEILING_GROUPS = {
  'False ceilings': 'false_ceiling',
  Fans: 'fan',
  Chandeliers: 'chandelier',
} as const satisfies Readonly<Record<string, CeilingFeatureFamily>>;

interface MeasurementFieldProps {
  readonly allowNegative?: boolean;
  readonly allowZero?: boolean;
  readonly label: string;
  readonly onCommit: (value: number) => void;
  readonly unit: InteriorMeasurementUnit;
  readonly value: number;
}

function MeasurementField({
  allowNegative = false,
  allowZero = false,
  label,
  onCommit,
  unit,
  value,
}: MeasurementFieldProps) {
  const commit = (input: HTMLInputElement) => {
    const parsed = parseInteriorMeasurement(input.value, unit, {
      allowNegative,
      allowZero: allowNegative || allowZero,
    });
    if (parsed !== null) onCommit(parsed);
    else input.value = formatInteriorMeasurement(value, unit);
  };
  return (
    <label>
      {label}
      <span className="interior-measurement-input">
        <input
          defaultValue={formatInteriorMeasurement(value, unit)}
          inputMode="decimal"
          key={`${unit}:${value}`}
          onBlur={(event) => commit(event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
        <small>{interiorMeasurementUnitLabel(unit)}</small>
      </span>
    </label>
  );
}

/** Renders the same component used on the floor, rather than an approximation. */
function LiveFurniturePreview({
  compact = false,
  designId,
  kind,
}: {
  readonly compact?: boolean;
  readonly designId: InteriorDesignId;
  readonly kind: FurnitureKind;
}) {
  const bounds = getFurnitureCatalogEntry(kind).defaultBounds;
  const largestDimension = Math.max(bounds.width, bounds.depth, bounds.height);
  const previewSize = 1.45;
  const scale: [number, number, number] = [
    previewSize * bounds.width / largestDimension,
    previewSize * bounds.height / largestDimension,
    previewSize * bounds.depth / largestDimension,
  ];
  return (
    <div className={`live-furniture-preview${compact ? ' live-furniture-preview--compact' : ''}`}>
      <Canvas
        camera={{ fov: 32, position: [0.72, 0.78, -3.35] }}
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ camera }) => camera.lookAt(0, 0.08, 0)}
      >
        <ambientLight intensity={1.35} />
        <directionalLight intensity={1.75} position={[2.8, 4.2, 3.2]} />
        <group position={[0, -0.48, 0]} scale={scale}>
          <FurnitureShape designId={designId} kind={kind} shadowsEnabled={false} />
        </group>
      </Canvas>
    </div>
  );
}

function LiveCeilingPreview({ featureId }: { readonly featureId: CeilingFeatureId }) {
  const family = getCeilingFeatureDesign(featureId).family;
  return (
    <span className="live-ceiling-preview">
      <Canvas
        camera={{ fov: 34, position: family === 'false_ceiling' ? [2.5, -2.1, 3.4] : [2.1, -1.6, 3.2] }}
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ camera }) => camera.lookAt(0, family === 'chandelier' ? -0.15 : 0, 0)}
      >
        <ambientLight intensity={1.25} />
        <hemisphereLight args={['#fff4dd', '#26312e', 1.4]} />
        <directionalLight intensity={2.2} position={[2.5, -1, 3]} />
        <group rotation={[0, -0.22, 0]} scale={family === 'false_ceiling' ? 0.72 : 1.45}>
          <CeilingFeatureModel featureId={featureId} />
        </group>
      </Canvas>
    </span>
  );
}

interface CatalogCardProps {
  readonly entry: FurnitureCatalogEntry;
  readonly measurementUnit: InteriorMeasurementUnit;
  readonly onSelect: (kind: FurnitureKind) => void;
}

function CatalogCard({ entry, measurementUnit, onSelect }: CatalogCardProps) {
  const design = getInteriorDesign(INTERIOR_DESIGNS[0].id);
  return (
    <button
      className="furniture-catalog-card"
      onClick={() => onSelect(entry.kind)}
      type="button"
    >
      <span className="furniture-catalog-card__copy">
        {entry.finishMode === 'fixed' ? (
          <span className="fixed-finish-card-banner">Authored fixed finish</span>
        ) : (
          <span className="furniture-design-swatch" style={{ background: `linear-gradient(90deg, ${design.primary}, ${design.secondary}, ${design.accent})` }} />
        )}
        <strong>{entry.label}</strong>
        <small>
          {formatInteriorMeasurement(entry.defaultBounds.width, measurementUnit)} ×{' '}
          {formatInteriorMeasurement(entry.defaultBounds.depth, measurementUnit)} ×{' '}
          {formatInteriorMeasurement(entry.defaultBounds.height, measurementUnit)}{' '}
          {interiorMeasurementUnitLabel(measurementUnit)}
        </small>
        <span>{entry.finishMode === 'fixed' ? 'Place item' : 'Choose design'}</span>
      </span>
    </button>
  );
}

interface InteriorsPanelProps {
  readonly ceilingState: CeilingState;
  readonly doorDesignState: DoorDesignState;
  readonly floorFinishState: FloorFinishState;
  readonly floorPlan: FloorPlan;
  readonly firstPerson: boolean;
  readonly items: readonly FurnitureItem[];
  readonly onAddKind: (kind: FurnitureKind | null, designId?: InteriorDesignId) => void;
  readonly onAddCeilingFeature: (roomId: string, featureId: CeilingFeatureId, dropMm: number) => void;
  readonly onAssignDoorDesign: (doorId: string, designId: DoorDesignId) => void;
  readonly onAssignFloorFinish: (roomId: string, finishId: FloorFinishId) => void;
  readonly onClose: () => void;
  readonly onDelete: (id: string) => void;
  readonly onDuplicate: (id: string) => void;
  readonly onUpdate: (item: FurnitureItem) => void;
  readonly pendingKind: FurnitureKind | null;
  readonly pendingDesignId: InteriorDesignId | null;
  readonly selectedId: string | null;
  readonly wallFinishEditing: boolean;
  readonly wallFinishId: WallFinishId;
  readonly wallFinishState: WallFinishState;
  readonly wallFinishTool: WallFinishTool;
  readonly onClearWallFinishes: () => void;
  readonly onUndoWallFinish: () => void;
  readonly onWallFinishEditingChange: (editing: boolean) => void;
  readonly onWallFinishIdChange: (finishId: WallFinishId) => void;
  readonly onWallFinishToolChange: (tool: WallFinishTool) => void;
}

export function InteriorsPanel({
  ceilingState,
  doorDesignState,
  floorFinishState,
  floorPlan,
  firstPerson,
  items,
  onAddKind,
  onAddCeilingFeature,
  onAssignDoorDesign,
  onAssignFloorFinish,
  onClose,
  onDelete,
  onDuplicate,
  onUpdate,
  pendingKind,
  pendingDesignId,
  selectedId,
  wallFinishEditing,
  wallFinishId,
  wallFinishState,
  wallFinishTool,
  onClearWallFinishes,
  onUndoWallFinish,
  onWallFinishEditingChange,
  onWallFinishIdChange,
  onWallFinishToolChange,
}: InteriorsPanelProps) {
  const [catalogOpen, setCatalogOpen] = useState(true);
  const [activeCategory, setActiveCategory] =
    useState<InteriorCategory>('furniture');
  const [measurementUnit, setMeasurementUnit] =
    useState<InteriorMeasurementUnit>('mm');
  const [selectedFurnitureFamily, setSelectedFurnitureFamily] = useState('Beds');
  const [selectedCeilingGroup, setSelectedCeilingGroup] =
    useState<keyof typeof CEILING_GROUPS>('False ceilings');
  const [selectedPlannedOption, setSelectedPlannedOption] =
    useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [ceilingDropMm, setCeilingDropMm] = useState('250');
  const [wallFinishWorkspaceMode, setWallFinishWorkspaceMode] =
    useState<WallFinishWorkspaceMode>('catalog');
  const [catalogPreview, setCatalogPreview] = useState<{
    readonly designId: InteriorDesignId;
    readonly kind: FurnitureKind;
  }>({ designId: INTERIOR_DESIGNS[0].id, kind: 'single_bed' });
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const activePlaceableKind = pendingKind ?? selected?.kind ?? null;
  const activePlaceableDesignId = pendingDesignId ?? selected?.designId;
  const furnitureEntries = useMemo(
    () => FURNITURE_CATALOG.filter((entry) => entry.category === 'furniture'),
    [],
  );
  const decorEntries = useMemo(
    () => FURNITURE_CATALOG.filter((entry) => entry.category === 'decor'),
    [],
  );
  const furnitureFamilies = useMemo(
    () => [...new Set(furnitureEntries.map((entry) => entry.family))],
    [furnitureEntries],
  );
  const visibleFurniture = furnitureEntries.filter(
    (entry) => entry.family === selectedFurnitureFamily,
  );
  const catalogPreviewEntry = getFurnitureCatalogEntry(catalogPreview.kind);
  const visibleCeilingFeatures = CEILING_FEATURES.filter(
    (feature) => feature.family === CEILING_GROUPS[selectedCeilingGroup],
  );

  const choosePlaceable = (kind: FurnitureKind, designId: InteriorDesignId) => {
    onWallFinishEditingChange(false);
    onWallFinishToolChange('navigate');
    onAddKind(kind, designId);
    setCatalogOpen(false);
  };
  const switchCategory = (category: InteriorCategory) => {
    setActiveCategory(category);
    setSelectedPlannedOption(null);
    onAddKind(null);
    onWallFinishEditingChange(false);
    if (category === 'wall_finishes') setWallFinishWorkspaceMode('catalog');
    else onWallFinishToolChange('navigate');
    const firstEntry = category === 'decor'
      ? decorEntries[0]
      : category === 'furniture'
        ? visibleFurniture[0]
        : undefined;
    if (firstEntry) {
      setCatalogPreview({ designId: INTERIOR_DESIGNS[0].id, kind: firstEntry.kind });
    }
  };
  const patchSelected = (patch: Partial<FurnitureItem>) => {
    if (selected) onUpdate({ ...selected, ...patch });
  };
  const patchBounds = (key: keyof FurnitureItem['bounds'], value: number) => {
    if (selected) {
      onUpdate({
        id: selected.id,
        kind: selected.kind,
        designId: selected.designId,
        bounds: { ...selected.bounds, [key]: value },
        elevation: selected.elevation,
        playerCollision: false,
        position: selected.position,
        rotationDegrees: selected.rotationDegrees,
      });
    }
  };

  const startWallFinishPainting = () => {
    if (wallFinishTool === 'navigate') onWallFinishToolChange('fill');
    setWallFinishWorkspaceMode('paint');
    onWallFinishEditingChange(true);
  };

  if (activeCategory === 'wall_finishes' && wallFinishWorkspaceMode === 'view') {
    return (
      <aside className="interiors-placement-panel wall-finish-view-panel" aria-label="Wall finish 3D viewing controls">
        <div>
          <span className="eyebrow">3D interior view</span>
          <strong>Wall editing is paused</strong>
          <small>Orbit and inspect the completed finishes without changing a wall.</small>
        </div>
        <button
          onClick={() => {
            setWallFinishWorkspaceMode('paint');
            onWallFinishEditingChange(true);
          }}
          type="button"
        >
          Return to wall finishes
        </button>
        <button onClick={onClose} type="button">Close interior studio</button>
      </aside>
    );
  }

  if (activeCategory === 'wall_finishes' && wallFinishWorkspaceMode === 'paint') {
    const selectedFinish = getWallFinishDesign(wallFinishId);
    return (
      <aside className="interiors-placement-panel wall-finish-3d-panel" aria-label="Paint wall finishes in 3D">
        <header>
          <div>
            <span className="eyebrow">Wall finish editor</span>
            <h2>Paint in 3D</h2>
          </div>
          <button onClick={onClose} type="button">Close</button>
        </header>

        <section className="wall-finish-3d-summary">
          <span
            data-pattern={selectedFinish.pattern}
            data-relief={selectedFinish.relief}
            style={{ '--finish-primary': selectedFinish.primary, '--finish-secondary': selectedFinish.secondary } as CSSProperties}
          />
          <div>
            <strong>{selectedFinish.label}</strong>
            <small>Selected wall finish</small>
          </div>
        </section>

        <div className="wall-finish-compact-tools" role="group" aria-label="Wall finish painting tools">
          {([
            ['navigate', 'Navigate'],
            ['fill', 'Bucket fill'],
            ['area', 'Select area'],
            ['divider_vertical', 'Vertical divider'],
            ['divider_horizontal', 'Horizontal divider'],
          ] as const).map(([tool, label]) => (
            <button
              aria-pressed={wallFinishTool === tool}
              key={tool}
              onClick={() => onWallFinishToolChange(tool)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>

        <p className="wall-finish-3d-instruction">
          {wallFinishTool === 'navigate' && 'Drag to orbit until the wall face you want is visible.'}
          {wallFinishTool === 'fill' && 'Move over a wall to highlight it, then click the visible face to paint it.'}
          {wallFinishTool === 'area' && 'Move over a wall, then drag a rectangle across the area to paint.'}
          {wallFinishTool === 'divider_vertical' && 'Hover over a wall to preview the yellow vertical divider, then click to place it.'}
          {wallFinishTool === 'divider_horizontal' && 'Hover over a wall to preview the yellow horizontal divider, then click to place it.'}
        </p>

        <div className="wall-finish-compact-palette" role="group" aria-label="Quick wall finish palette">
          {WALL_FINISH_DESIGNS.map((finish) => (
            <button
              aria-label={finish.label}
              aria-pressed={wallFinishId === finish.id}
              key={finish.id}
              onClick={() => onWallFinishIdChange(finish.id)}
              style={{ '--finish-primary': finish.primary, '--finish-secondary': finish.secondary } as CSSProperties}
              title={finish.label}
              type="button"
            />
          ))}
        </div>

        <div className="wall-finish-3d-counts">
          <strong>{wallFinishState.regions.length} painted region{wallFinishState.regions.length === 1 ? '' : 's'}</strong>
          <span>{wallFinishState.dividers.length} divider{wallFinishState.dividers.length === 1 ? '' : 's'}</span>
        </div>

        <div className="wall-finish-actions">
          <button
            onClick={() => {
              setWallFinishWorkspaceMode('catalog');
              onWallFinishEditingChange(false);
            }}
            type="button"
          >
            Choose finishes
          </button>
          <button
            onClick={() => {
              setWallFinishWorkspaceMode('view');
              onWallFinishEditingChange(false);
            }}
            type="button"
          >
            View 3D interior
          </button>
          <button disabled={wallFinishState.regions.length + wallFinishState.dividers.length === 0} onClick={onUndoWallFinish} type="button">Undo last</button>
          <button className="danger-action" disabled={wallFinishState.regions.length + wallFinishState.dividers.length === 0} onClick={onClearWallFinishes} type="button">Clear all</button>
        </div>
      </aside>
    );
  }

  if (!catalogOpen) {
    return (
      <aside className="interiors-placement-panel" aria-label="Interior placement and measurements">
        <header>
          <div>
            <div className="eyebrow">Interior editor</div>
            <h2>
              {selected
                ? `Edit ${getFurnitureCatalogEntry(selected.kind).label}`
                : activePlaceableKind
                  ? `Place ${getFurnitureCatalogEntry(activePlaceableKind).label}`
                  : 'Edit interiors'}
            </h2>
          </div>
          <button aria-label="Close interior editor" onClick={onClose} type="button">
            Close
          </button>
        </header>

        {activePlaceableKind && (
          <div className="placement-design-summary">
            <LiveFurniturePreview compact designId={activePlaceableDesignId ?? INTERIOR_DESIGNS[0].id} kind={activePlaceableKind} />
            <div>
              <strong>{getFurnitureCatalogEntry(activePlaceableKind).label}</strong>
              <small>{getFurnitureCatalogEntry(activePlaceableKind).finishMode === 'fixed'
                ? 'Authored fixed finish'
                : activePlaceableDesignId
                  ? getInteriorDesign(activePlaceableDesignId).label
                  : getFurnitureCatalogEntry(activePlaceableKind).family}</small>
            </div>
          </div>
        )}

        <button
          className="browse-interior-designs"
          onClick={() => {
            onAddKind(null);
            setCatalogOpen(true);
          }}
          type="button"
        >
          Browse other designs
        </button>

        <label className="interior-unit-picker">
          Measurement units
          <select
            aria-label="Interior measurement units"
            onChange={(event) =>
              setMeasurementUnit(event.target.value as InteriorMeasurementUnit)
            }
            value={measurementUnit}
          >
            <option value="mm">Millimetres (mm)</option>
            <option value="ft_in">Feet and inches</option>
          </select>
        </label>

        {pendingKind && (
          <p className="interior-placement-status">
            {firstPerson ? 'With the cursor released, click' : 'Click'} a visible floor surface to place this item.
          </p>
        )}

        {selected ? (
          <section className="selected-furniture-editor">
            <div>
              <span className="eyebrow">Placed item measurements</span>
              <h3>{getFurnitureCatalogEntry(selected.kind).label}</h3>
              <small>{selected.id}</small>
            </div>
            {(() => {
              const televisionKind = isTelevisionKind(selected.kind) ? selected.kind : null;
              return televisionKind && (
              <label className="television-screen-size-picker">
                TV screen size
                <select
                  aria-label="TV screen size"
                  onChange={(event) => {
                    if (event.target.value === 'custom') return;
                    const screenSizeInches = Number(event.target.value) as TelevisionScreenSizeInches;
                    onUpdate({
                      ...selected,
                      bounds: getTelevisionBounds(televisionKind, screenSizeInches),
                      screenSizeInches,
                    });
                  }}
                  value={selected.screenSizeInches ?? 'custom'}
                >
                  {selected.screenSizeInches === undefined && (
                    <option value="custom">Custom dimensions</option>
                  )}
                  {TELEVISION_SCREEN_SIZES_INCHES.map((screenSizeInches) => (
                    <option key={screenSizeInches} value={screenSizeInches}>
                      {screenSizeInches} inch
                    </option>
                  ))}
                </select>
                <small>Uses a deterministic 16:9 screen envelope. Changing the size updates width, depth, and height for this TV type.</small>
              </label>
              );
            })()}
            <div className="interior-field-grid">
              <MeasurementField label="Width" onCommit={(value) => patchBounds('width', value)} unit={measurementUnit} value={selected.bounds.width} />
              <MeasurementField label="Depth" onCommit={(value) => patchBounds('depth', value)} unit={measurementUnit} value={selected.bounds.depth} />
              <MeasurementField label="Height" onCommit={(value) => patchBounds('height', value)} unit={measurementUnit} value={selected.bounds.height} />
              <MeasurementField allowNegative label="Plan X" onCommit={(value) => patchSelected({ position: [value, selected.position[1]] })} unit={measurementUnit} value={selected.position[0]} />
              <MeasurementField allowNegative label="Plan Y" onCommit={(value) => patchSelected({ position: [selected.position[0], value] })} unit={measurementUnit} value={selected.position[1]} />
              <MeasurementField allowZero label="Elevation" onCommit={(value) => patchSelected({ elevation: value })} unit={measurementUnit} value={selected.elevation} />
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
            Measurements appear here after the item is placed. Its starting measurements come from the selected design.
          </p>
        )}

        <footer>
          <strong>{items.length} item{items.length === 1 ? '' : 's'}</strong>
          <span>Player collision is off.</span>
        </footer>
      </aside>
    );
  }

  return (
    <aside className="interiors-panel" aria-label="Interior design catalogue">
      <div className="interiors-panel__toolbar">
        <header>
          <div>
            <div className="eyebrow">Interior studio</div>
            <h2>Choose a design</h2>
          </div>
          <button aria-label="Close interior editor" onClick={onClose} type="button">
            Close
          </button>
        </header>
        <nav className="interior-category-tabs" aria-label="Interior categories">
          {CATEGORY_OPTIONS.map((category) => (
            <button
              aria-pressed={activeCategory === category.id}
              key={category.id}
              onClick={() => switchCategory(category.id)}
              title={category.description}
              type="button"
            >
              {category.label}
            </button>
          ))}
        </nav>
      </div>

      <section className="interiors-panel__catalog">
        <div className="interiors-catalog-heading">
          <div>
            <span className="eyebrow">
              {CATEGORY_OPTIONS.find((category) => category.id === activeCategory)?.description}
            </span>
            <h3>{CATEGORY_OPTIONS.find((category) => category.id === activeCategory)?.label}</h3>
            <p>{activeCategory === 'wall_finishes'
              ? 'Choose a material and tool here, then select Paint this finish in 3D to reveal the apartment.'
              : 'Preview the available designs, then choose one to return to the apartment for placement.'}</p>
          </div>
          {(activeCategory === 'furniture' || activeCategory === 'decor') && (
            <label className="interior-unit-picker">
              Display units
              <select
                aria-label="Interior catalogue units"
                onChange={(event) =>
                  setMeasurementUnit(event.target.value as InteriorMeasurementUnit)
                }
                value={measurementUnit}
              >
                <option value="mm">Millimetres (mm)</option>
                <option value="ft_in">Feet and inches</option>
              </select>
            </label>
          )}
        </div>

        {activeCategory === 'furniture' && (
          <>
            <div className="interior-option-strip" role="group" aria-label="Furniture groups">
              {furnitureFamilies.map((family) => (
                <button
                  aria-pressed={selectedFurnitureFamily === family}
                  key={family}
                  onClick={() => {
                    setSelectedFurnitureFamily(family);
                    const firstInFamily = furnitureEntries.find((entry) => entry.family === family);
                    if (firstInFamily) {
                      setCatalogPreview({ designId: INTERIOR_DESIGNS[0].id, kind: firstInFamily.kind });
                    }
                  }}
                  type="button"
                >
                  {family}
                </button>
              ))}
            </div>
            <section className="live-furniture-preview-stage" aria-label="Live furniture preview">
              <LiveFurniturePreview designId={catalogPreview.designId} kind={catalogPreview.kind} />
              <div>
                <span className="eyebrow">Live 3D preview</span>
                <strong>{catalogPreviewEntry.label}</strong>
                <small>{catalogPreviewEntry.finishMode === 'fixed'
                  ? 'Premium detailed model · Authored materials are fixed.'
                  : `${getInteriorDesign(catalogPreview.designId).label} · This is the exact model and material that will be placed.`}</small>
                <button className="place-selected-furniture" onClick={() => choosePlaceable(catalogPreview.kind, catalogPreview.designId)} type="button">
                  Place this shape
                </button>
              </div>
            </section>
            <div className="furniture-shape-grid" role="group" aria-label={`${selectedFurnitureFamily} shapes`}>
              {visibleFurniture.map((entry) => (
                <button
                  aria-pressed={catalogPreview.kind === entry.kind}
                  className="furniture-shape-card"
                  key={entry.kind}
                  onClick={() => setCatalogPreview((current) => ({ ...current, kind: entry.kind }))}
                  type="button"
                >
                  <strong>{entry.label}</strong>
                  <small>{formatInteriorMeasurement(entry.defaultBounds.width, measurementUnit)} × {formatInteriorMeasurement(entry.defaultBounds.depth, measurementUnit)} {interiorMeasurementUnitLabel(measurementUnit)}</small>
                  {entry.finishMode === 'fixed' && <span className="fixed-finish-badge">Fixed premium finish</span>}
                </button>
              ))}
            </div>
            {catalogPreviewEntry.finishMode === 'fixed' ? (
              <section className="fixed-finish-notice">
                <span className="eyebrow">Authored material</span>
                <strong>This premium model keeps its realistic fixed colours and details.</strong>
              </section>
            ) : (
              <section className="furniture-colour-picker" aria-label="Furniture colour and material">
                <div>
                  <span className="eyebrow">Colour and material</span>
                  <strong>Apply a finish to the selected shape</strong>
                </div>
                <div className="furniture-colour-picker__swatches" role="group" aria-label="Furniture finish choices">
                  {INTERIOR_DESIGNS.map((design) => (
                    <button
                      aria-label={design.label}
                      aria-pressed={catalogPreview.designId === design.id}
                      className="furniture-colour-chip"
                      key={design.id}
                      onClick={() => setCatalogPreview((current) => ({ ...current, designId: design.id }))}
                      style={{ background: `linear-gradient(135deg, ${design.primary} 0 34%, ${design.secondary} 34% 68%, ${design.accent} 68%)` }}
                      title={design.label}
                      type="button"
                    />
                  ))}
                </div>
                <small>{getInteriorDesign(catalogPreview.designId).label}</small>
              </section>
            )}
          </>
        )}

        {activeCategory === 'decor' && (
          <>
            <section className="live-furniture-preview-stage" aria-label="Live decor preview">
              <LiveFurniturePreview designId={catalogPreview.designId} kind={catalogPreview.kind} />
              <div>
                <span className="eyebrow">Live 3D preview</span>
                <strong>{catalogPreviewEntry.label}</strong>
                <small>Detailed decor model with an authored, fixed material finish.</small>
                <button className="place-selected-furniture" onClick={() => choosePlaceable(catalogPreview.kind, catalogPreview.designId)} type="button">
                  Use this item
                </button>
              </div>
            </section>
            <div className="furniture-preview-grid" role="group" aria-label="Decor designs">
              {decorEntries.map((entry) => (
                <CatalogCard
                  entry={entry}
                  key={entry.kind}
                  measurementUnit={measurementUnit}
                  onSelect={(kind) => setCatalogPreview({ designId: INTERIOR_DESIGNS[0].id, kind })}
                />
              ))}
            </div>
          </>
        )}

        {activeCategory === 'wall_finishes' && (
          <div className="wall-finish-studio">
            <section className="wall-finish-help">
              <div>
                <span className="eyebrow">Wall surface editor</span>
                <strong>{getWallFinishDesign(wallFinishId).label}</strong>
              </div>
              <p>Choose a finish and tool here, then open the unobstructed 3D painting view. Finishes are decorative wall-relative overlays; openings, geometry, and colliders remain unchanged.</p>
              <button className="start-wall-finish-painting" onClick={startWallFinishPainting} type="button">
                Paint this finish in 3D
              </button>
            </section>

            <div className="wall-finish-tool-grid" role="group" aria-label="Wall finish tools">
              {([
                ['navigate', 'Navigate', 'Orbit and inspect without changing a wall.'],
                ['fill', 'Bucket fill', 'Click a wall. With no dividers it fills the whole face; with dividers it fills only that section.'],
                ['area', 'Select area', 'Drag a rectangle across a visible wall face.'],
                ['divider_vertical', 'Vertical divider', 'Click to divide the wall into side-by-side sections.'],
                ['divider_horizontal', 'Horizontal divider', 'Click to divide the wall into stacked sections.'],
              ] as const).map(([tool, label, description]) => (
                <button
                  aria-pressed={wallFinishTool === tool}
                  key={tool}
                  onClick={() => onWallFinishToolChange(tool)}
                  type="button"
                >
                  <strong>{label}</strong>
                  <small>{description}</small>
                </button>
              ))}
            </div>

            <div className="wall-finish-design-grid" role="group" aria-label="Wall finish materials">
              {WALL_FINISH_DESIGNS.map((finish) => (
                <button
                  aria-pressed={wallFinishId === finish.id}
                  className="wall-finish-design-card"
                  key={finish.id}
                  onClick={() => onWallFinishIdChange(finish.id)}
                  type="button"
                >
                  <span
                    data-pattern={finish.pattern}
                    data-relief={finish.relief}
                    style={{ '--finish-primary': finish.primary, '--finish-secondary': finish.secondary } as CSSProperties}
                  />
                  <strong>{finish.label}</strong>
                </button>
              ))}
            </div>

            <section className="wall-finish-status">
              <div>
                <strong>{wallFinishState.regions.length} filled region{wallFinishState.regions.length === 1 ? '' : 's'}</strong>
                <span>{wallFinishState.dividers.length} movable divider{wallFinishState.dividers.length === 1 ? '' : 's'}</span>
              </div>
              <p>
                {wallFinishTool === 'navigate' && 'Choose a tool when the wall you want is visible.'}
                {wallFinishTool === 'fill' && 'Click the visible side of a wall to apply the selected finish.'}
                {wallFinishTool === 'area' && 'Drag from one corner of the desired wall area to the opposite corner.'}
                {(wallFinishTool === 'divider_vertical' || wallFinishTool === 'divider_horizontal') && 'Click to place the divider. Drag the gold guide later to reposition it.'}
              </p>
              <div className="wall-finish-actions">
                <button disabled={wallFinishState.regions.length + wallFinishState.dividers.length === 0} onClick={onUndoWallFinish} type="button">Undo last</button>
                <button className="danger-action" disabled={wallFinishState.regions.length + wallFinishState.dividers.length === 0} onClick={onClearWallFinishes} type="button">Clear wall finishes</button>
              </div>
              {!wallFinishEditing && <small>Open Wall finishes again to reactivate wall selection.</small>}
            </section>
          </div>
        )}

        {activeCategory === 'wall_finishes' && (
          <section className="interior-surface-extra">
            <h3>Floor finishes</h3>
            <p>Decorative room-floor overlays; room geometry and physics are unchanged.</p>
            <label className="interior-room-target">Room
              <select onChange={(event) => setSelectedRoomId(event.target.value)} value={selectedRoomId}>
                <option value="">Choose a room</option>
                {floorPlan.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
              </select>
            </label>
            <div className="interior-option-strip">{FLOOR_FINISH_DESIGNS.map((finish) => <button disabled={!selectedRoomId} key={finish.id} onClick={() => selectedRoomId && onAssignFloorFinish(selectedRoomId, finish.id)} style={{ background: finish.color }} type="button">{finish.label}</button>)}</div>
            <small>{floorFinishState.assignments.length} room floor finish(es) assigned.</small>
            <h3>Interior door design</h3>
            <p>Changes only the visual leaf finish of an existing validated structural door.</p>
            <div className="door-design-grid">{floorPlan.doors.map((door) => <label key={door.id}>{door.code ?? door.id}<select onChange={(event) => onAssignDoorDesign(door.id, event.target.value as DoorDesignId)} value={doorDesignState.assignments.find((assignment) => assignment.doorId === door.id)?.designId ?? ''}><option value="">Default finish</option>{DOOR_DESIGNS.map((design) => <option key={design.id} value={design.id}>{design.label}</option>)}</select></label>)}</div>
          </section>
        )}

        {activeCategory === 'ceiling' && (
          <div className="planned-interior-options">
            <label className="interior-room-target">Target room
              <select onChange={(event) => setSelectedRoomId(event.target.value)} value={selectedRoomId}>
                <option value="">Choose a room</option>
                {floorPlan.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
              </select>
            </label>
            <label className="interior-room-target">Feature drop below ceiling (mm)
              <input inputMode="decimal" min="0" onChange={(event) => setCeilingDropMm(event.target.value)} type="number" value={ceilingDropMm} />
            </label>
            <div className="interior-option-strip" role="group" aria-label="Ceiling feature groups">
              {(Object.keys(CEILING_GROUPS) as (keyof typeof CEILING_GROUPS)[]).map((group) => (
                <button
                  aria-pressed={selectedCeilingGroup === group}
                  key={group}
                  onClick={() => {
                    setSelectedCeilingGroup(group);
                    setSelectedPlannedOption(null);
                  }}
                  type="button"
                >
                  {group}
                </button>
              ))}
            </div>
            <div className="ceiling-design-grid" role="group" aria-label={`${selectedCeilingGroup} designs`}>
              {visibleCeilingFeatures.map((feature) => (
                <button
                  aria-pressed={selectedPlannedOption === feature.id}
                  className="ceiling-design-card"
                  key={feature.id}
                  onClick={() => {
                    setSelectedPlannedOption(feature.id);
                    setCeilingDropMm(String(feature.defaultDropMm));
                  }}
                  type="button"
                >
                  <LiveCeilingPreview featureId={feature.id} />
                  <div className="ceiling-design-card__copy">
                    <strong>{feature.label}</strong>
                    <small>{feature.description}</small>
                  </div>
                </button>
              ))}
            </div>
            <button
              className="ceiling-place-action"
              disabled={!selectedRoomId || !selectedPlannedOption}
              onClick={() => {
                const dropMm = Number(ceilingDropMm);
                if (selectedRoomId && selectedPlannedOption && Number.isFinite(dropMm) && dropMm >= 0) {
                  onAddCeilingFeature(selectedRoomId, selectedPlannedOption as CeilingFeatureId, dropMm);
                }
              }}
              type="button"
            >
              Apply selected ceiling design to room
            </button>
            <p>{selectedRoomId ? `${ceilingState.features.filter((feature) => feature.roomId === selectedRoomId).length} ceiling feature(s) in the selected room.` : 'Choose a room, then select a ceiling feature to place it at the room centre.'}</p>
          </div>
        )}
      </section>
    </aside>
  );
}
