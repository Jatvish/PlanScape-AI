import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';

import {
  AVAILABLE_FURNITURE_CATALOG,
  getTelevisionBounds,
  getInteriorDesign,
  getFurnitureCatalogEntry,
  furnitureFamilyLabel,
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
import { FurnitureThumbnail } from './FurnitureThumbnail';
import { detailedAssetCredit, getDetailedAsset } from './detailedAssets';
import { MaterialEnvironment } from '../scene/MaterialEnvironment';
import { wallSurfaceRecipe } from './wallSurfaceRecipe';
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
  type WallFinishDesign,
  type WallFinishState,
  type WallFinishTool,
} from './wallFinishTypes';
import type { FloorPlan } from '../domain/floorPlan';
import { getCeilingFeatureDesign, type CeilingFeature, type CeilingFeatureId, type CeilingState } from './ceilingTypes';
import { CeilingStudio } from './CeilingStudio';
import type { CeilingScenePlacement } from './ceilingScenePlacement';
import { CeilingFeatureModel } from './CeilingLayer';
import { isDetailedCeiling } from './premiumCeilingGeometry';
import { type FlooringConfig, type FloorFinishId, type FloorFinishState } from './floorFinishTypes';
import { FlooringStudio } from './FlooringStudio';
import { type DoorDesignId, type DoorDesignState } from './doorDesignTypes';
import { DoorStudio } from './DoorStudio';
import { InteriorEditToolbar, type InteriorEditToolbarProps } from './InteriorEditToolbar';
import { interiorCommandForKey, isInteriorTypingTarget } from './interiorShortcuts';

import { usePanelFocus } from '../ui/usePanelFocus';
import { handleChoiceNavigation } from '../ui/choiceNavigation';

type InteriorCategory = 'ceiling' | 'decor' | 'furniture' | 'wall_finishes' | 'flooring' | 'doors' | 'stairs';
type WallFinishWorkspaceMode = 'catalog' | 'paint' | 'view';

function wallFinishPreviewStyle(finish: WallFinishDesign): CSSProperties {
  const recipe = wallSurfaceRecipe(finish.id);
  return { '--finish-primary': finish.primary, '--finish-secondary': finish.secondary,
    ...(recipe.texture ? { backgroundImage: `url("${import.meta.env.BASE_URL}assets/flooring/${recipe.texture}/color.jpg")`, backgroundSize: 'cover' } : {}) } as CSSProperties;
}

const CATEGORY_OPTIONS: readonly {
  readonly description: string;
  readonly id: InteriorCategory;
  readonly label: string;
}[] = [
  { id: 'furniture', label: 'Furniture', description: 'Furniture and appliances' },
  { id: 'wall_finishes', label: 'Wall finishes', description: 'Paint and wall designs' },
  { id: 'flooring', label: 'Flooring', description: 'Room surfaces, natural materials and physical layouts' },
  { id: 'stairs', label: 'Stairs / lifts', description: 'Visual stair and lift designs' },
  { id: 'doors', label: 'Doors', description: 'Interior door finishes' },
  { id: 'decor', label: 'Decor', description: 'Plants and decorative objects' },
  { id: 'ceiling', label: 'Ceiling', description: 'Ceiling features and lighting' },
];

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
  const premiumTable = kind.startsWith('premium_') && getFurnitureCatalogEntry(kind).family === 'Tables';
  const previewSize = premiumTable && kind.endsWith('_dining') && !compact ? 1.9 : 1.45;
  const scale: [number, number, number] = [
    previewSize * bounds.width / largestDimension,
    previewSize * bounds.height / largestDimension,
    previewSize * bounds.depth / largestDimension,
  ];
  const referenceCorner = kind.startsWith('atelier_') && kind.endsWith('_corner');
  const referenceModel = kind.startsWith('atelier_');
  const target: [number, number, number] = [0, referenceModel || premiumTable ? -0.48 + scale[1] / 2 : 0.08, 0];
  return (
    <div className={`live-furniture-preview${compact ? ' live-furniture-preview--compact' : ''}`}>
      <Canvas
        frameloop="demand"
        key={referenceCorner ? 'reference-corner' : referenceModel ? 'reference-straight' : 'standard'}
        camera={{ fov: 32, position: referenceCorner ? [-1.1, 0.85, -3.35] : [0.72, 0.78, -3.35] }}
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ camera }) => camera.lookAt(...target)}
        shadows="percentage"
      >
        <ambientLight intensity={0.35} />
        <MaterialEnvironment intensity={0.85} />
        <directionalLight castShadow intensity={2.5} position={[-2.8, 4.2, -3.2]}
          shadow-mapSize={[1024, 1024]} shadow-bias={-0.0002} shadow-normalBias={0.01}
          shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={2} shadow-camera-bottom={-2} />
        <directionalLight intensity={0.5} position={[3, 1, 2]} />
        <group position={[0, -0.48, 0]} scale={scale}>
          <FurnitureShape designId={designId} kind={kind} shadowsEnabled />
        </group>
        <mesh receiveShadow position={[0, -0.482, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4, 4]} /><shadowMaterial transparent opacity={0.22} />
        </mesh>
        {!compact && <OrbitControls enablePan={false} minDistance={2} maxDistance={6} target={target} />}
      </Canvas>
    </div>
  );
}

function CeilingPreviewCamera({ targetY }: { readonly targetY: number }) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => { camera.lookAt(0, targetY, 0); invalidate(); }, [camera, targetY, invalidate]);
  return null;
}

function LiveCeilingPreview({ featureId }: { readonly featureId: CeilingFeatureId }) {
  const design = getCeilingFeatureDesign(featureId);
  const family = design.family;
  const targetY = family === 'chandelier' && isDetailedCeiling(featureId) ? -design.defaultDropMm / 1000 * 1.45 / 2 : -0.16;
  return (
    <span className="live-ceiling-preview">
      <Canvas
        frameloop="demand"
        camera={{ fov: 34, position: family === 'false_ceiling' ? [2.5, -2.1, 3.4] : [2.1, -1.6, 3.2] }}
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ camera }) => camera.lookAt(0, targetY, 0)}
        shadows="percentage"
      >
        <CeilingPreviewCamera targetY={targetY} />
        <ambientLight intensity={0.25} />
        <MaterialEnvironment intensity={0.65} />
        <directionalLight castShadow intensity={1.8} position={[2.5, -3, 3]}
          shadow-mapSize={[512, 512]} shadow-bias={-0.0001} shadow-normalBias={0.002}
          shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3} />
        <directionalLight intensity={0.5} position={[-3, -1, -2]} />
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
  readonly selected: boolean;
}

function CatalogCard({ entry, measurementUnit, onSelect, selected }: CatalogCardProps) {
  const design = getInteriorDesign(INTERIOR_DESIGNS[0].id);
  return (
    <button
      aria-pressed={selected}
      className="furniture-catalog-card"
      onClick={() => onSelect(entry.kind)}
      type="button"
    >
      <FurnitureThumbnail kind={entry.kind} />
      <span className="furniture-catalog-card__copy">
        {entry.finishMode === 'fixed' ? (
          <span className="fixed-finish-card-banner">{getDetailedAsset(entry.kind) ? 'Detailed mesh · PBR materials' : 'Authored fixed finish'}</span>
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
        <span>Inspect in 3D</span>
      </span>
    </button>
  );
}

interface InteriorsPanelProps {
  readonly includeDoors?: boolean;
  readonly editingTools: InteriorEditToolbarProps;
  readonly onBeginObjectEdit: (label: string) => void;
  readonly onEndObjectEdit: () => void;
  readonly ceilingState: CeilingState;
  readonly pendingCeilingPlacement: CeilingScenePlacement | null;
  readonly onPlaceCeilingInScene: (placement: CeilingScenePlacement) => void;
  readonly onCancelCeilingPlacement: () => void;
  readonly onSelectCeilingFixture: (id: string | null) => void;
  readonly activeLightIds: readonly string[]; readonly lightLimit: number;
  readonly doorDesignState: DoorDesignState;
  readonly doorsOpen: boolean;
  readonly onDoorsOpenChange: (open: boolean) => void;
  readonly floorFinishState: FloorFinishState;
  readonly floorPlan: FloorPlan;
  readonly focusedRoomId: string | null;
  readonly onViewFloorRoom: (roomId:string)=>void;
  readonly firstPerson: boolean;
  readonly items: readonly FurnitureItem[];
  readonly onAddKind: (kind: FurnitureKind | null, designId?: InteriorDesignId) => void;
  readonly onAddCeilingFeature: (roomId: string, featureId: CeilingFeatureId, dropMm: number, position: readonly [number, number]) => string | null;
  readonly onUpdateCeilingFeature: (feature: CeilingFeature) => string | null;
  readonly onDuplicateCeilingFeature: (id: string) => string | null;
  readonly onDeleteCeilingFeature: (id: string) => void;
  readonly selectedCeilingId: string | null;
  readonly onClearCeilingSelection: () => void;
  readonly onAssignDoorDesign: (doorId: string, designId: DoorDesignId | null) => void;
  readonly onResizeDoor: (doorId: string, widthMm: number, heightMm: number) => string | null;
  readonly onResetDoorSize: (doorId: string) => string | null;
  readonly onAssignFloorFinish: (roomId: string, finishId: FloorFinishId, config: FlooringConfig) => void;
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
  includeDoors = true,
  editingTools,
  onBeginObjectEdit,
  onEndObjectEdit,
  ceilingState,
  pendingCeilingPlacement,
  onPlaceCeilingInScene,
  onCancelCeilingPlacement,
  onSelectCeilingFixture,
  activeLightIds,
  lightLimit,
  doorDesignState,
  doorsOpen,
  onDoorsOpenChange,
  floorFinishState,
  floorPlan,
  focusedRoomId,
  onViewFloorRoom,
  firstPerson,
  items,
  onAddKind,
  onAddCeilingFeature,
  onUpdateCeilingFeature,
  onDuplicateCeilingFeature,
  onDeleteCeilingFeature,
  selectedCeilingId,
  onClearCeilingSelection,
  onAssignDoorDesign,
  onResizeDoor,
  onResetDoorSize,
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
  const [catalogOpen, setCatalogOpen] = useState(() => items.length === 0);
  const [activeCategory, setActiveCategory] =
    useState<InteriorCategory>('furniture');
  const [flooringCompact,setFlooringCompact]=useState(false);
  const [doorCompact, setDoorCompact] = useState(false);
  const [ceilingCompact, setCeilingCompact] = useState(false);
  const [ceilingDraft, setCeilingDraft] = useState<CeilingScenePlacement | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const panelFocusProps = {
    ref: panelRef, tabIndex: -1,
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing && !event.defaultPrevented &&
          !isInteriorTypingTarget(event.target) && !pendingKind && !pendingCeilingPlacement && !editingTools.busy) {
        event.preventDefault();
        onClose();
      }
    },
  };
  const catalogRef = useRef<HTMLElement>(null);
  const furniturePreviewRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (ceilingCompact && catalogRef.current) catalogRef.current.scrollTop = 0;
  }, [ceilingCompact]);
  const [measurementUnit, setMeasurementUnit] =
    useState<InteriorMeasurementUnit>('mm');
  const [selectedFurnitureFamily, setSelectedFurnitureFamily] = useState('Beds');
  const [wallFinishWorkspaceMode, setWallFinishWorkspaceMode] =
    useState<WallFinishWorkspaceMode>('catalog');
  usePanelFocus(panelRef, true, `${catalogOpen}:${wallFinishWorkspaceMode}:${flooringCompact}:${doorCompact}:${ceilingCompact}`, 'interior-studio-button');
  const [catalogPreview, setCatalogPreview] = useState<{
    readonly designId: InteriorDesignId;
    readonly kind: FurnitureKind;
  }>({ designId: INTERIOR_DESIGNS[0].id, kind: 'single_bed' });
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const objectEditingActive = !!selected || !!selectedCeilingId || !!pendingCeilingPlacement ||
    activeCategory === 'furniture' || activeCategory === 'stairs' || activeCategory === 'decor' || activeCategory === 'ceiling';
  const onCommand = editingTools.onCommand;
  useEffect(() => {
    if (!objectEditingActive) return;
    const shortcut = (event: KeyboardEvent) => {
      if (event.composedPath().some(isInteriorTypingTarget)) return;
      const command = interiorCommandForKey(event);
      if (!command || (command === 'copy' && window.getSelection()?.isCollapsed === false)) return;
      if (onCommand(command)) event.preventDefault();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [objectEditingActive, onCommand]);
  const editingToolbar = objectEditingActive ? <InteriorEditToolbar {...editingTools} /> : null;
  const activePlaceableKind = pendingKind ?? selected?.kind ?? null;
  const activePlaceableDesignId = pendingDesignId ?? selected?.designId;
  const furnitureEntries = useMemo(
    () => AVAILABLE_FURNITURE_CATALOG.filter((entry) => entry.category === 'furniture'),
    [],
  );
  const decorEntries = useMemo(
    () => AVAILABLE_FURNITURE_CATALOG.filter((entry) => entry.category === 'decor'),
    [],
  );
  const furnitureFamilies = useMemo(
    () => [...new Set(furnitureEntries.filter(entry => entry.family !== 'Stairs & lifts').map((entry) => entry.family))],
    [furnitureEntries],
  );
  const visibleFurniture = furnitureEntries.filter(
    (entry) => entry.family === (activeCategory === 'stairs' ? 'Stairs & lifts' : selectedFurnitureFamily),
  );
  const catalogPreviewEntry = getFurnitureCatalogEntry(catalogPreview.kind);
  const inspectFurniture = (kind: FurnitureKind) => {
    setCatalogPreview(current => ({ ...current, kind }));
    const catalog = catalogRef.current, preview = furniturePreviewRef.current;
    if (catalog && preview) {
      const top = catalog.scrollTop + preview.getBoundingClientRect().top - catalog.getBoundingClientRect().top - 12;
      catalog.scrollTo({ top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  };

  const choosePlaceable = (kind: FurnitureKind, designId: InteriorDesignId) => {
    onWallFinishEditingChange(false);
    onWallFinishToolChange('navigate');
    onAddKind(kind, designId);
    setCatalogOpen(false);
  };
  const editExistingObjects = () => {
    onClearCeilingSelection();
    onCancelCeilingPlacement();
    onAddKind(null);
    onWallFinishEditingChange(false);
    onWallFinishToolChange('navigate');
    setCatalogOpen(false);
    setCeilingCompact(false);
    setActiveCategory('furniture');
  };
  const switchCategory = (category: InteriorCategory) => {
    setActiveCategory(category);
    onClearCeilingSelection();
    onAddKind(null);
    onWallFinishEditingChange(false);
    if (category === 'wall_finishes') setWallFinishWorkspaceMode('catalog');
    else onWallFinishToolChange('navigate');
    const firstEntry = category === 'decor'
      ? decorEntries[0]
      : category === 'stairs'
        ? furnitureEntries.find(entry => entry.family === 'Stairs & lifts')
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

  const ceilingEditor = <CeilingStudio plan={floorPlan} state={ceilingState} items={items}
    onBeginObjectEdit={onBeginObjectEdit} onEndObjectEdit={onEndObjectEdit}
    showReturnAction={!catalogOpen || activeCategory !== 'ceiling' || !ceilingCompact}
    selectedId={selectedCeilingId} onSelect={onSelectCeilingFixture} initialDraft={ceilingDraft}
    initialView={ceilingCompact ? 'overhead' : selectedCeilingId ? 'scene' : 'designs'}
    onPlaceInScene={placement => { setCeilingDraft(placement); onPlaceCeilingInScene(placement); setCatalogOpen(false); setCeilingCompact(false); }}
    activeLightIds={activeLightIds} lightLimit={lightLimit}
    firstPerson={firstPerson} unit={measurementUnit} onUnitChange={setMeasurementUnit}
    onAdd={onAddCeilingFeature} onUpdate={onUpdateCeilingFeature} onDuplicate={onDuplicateCeilingFeature} onDelete={onDeleteCeilingFeature}
    renderPreview={featureId => <LiveCeilingPreview featureId={featureId} />}
    renderMeasurement={props => <MeasurementField {...props} unit={measurementUnit} />}
    onCompactChange={compact => {
      setCeilingCompact(compact);
      if (!compact && selectedCeilingId) {
        onClearCeilingSelection(); setCatalogOpen(true); setActiveCategory('ceiling');
      }
    }} onReturn={editExistingObjects} />;

  if (selectedCeilingId && (!catalogOpen || activeCategory !== 'ceiling' || !ceilingCompact)) return <aside {...panelFocusProps} className="interiors-placement-panel" aria-label="Edit selected ceiling fixture">
    {editingToolbar}
    {ceilingEditor}
  </aside>;

  if (pendingCeilingPlacement && !catalogOpen) return <aside {...panelFocusProps} className="interiors-placement-panel" aria-label="Place ceiling fixture in main scene">
    <header><div><span className="eyebrow">Ceiling studio</span><h2>Place in main scene</h2></div><button aria-label="Close interior editor" onClick={onClose} type="button">Close</button></header>
    {editingToolbar}
    <strong>{getCeilingFeatureDesign(pendingCeilingPlacement.featureId).label}</strong>
    <p role="status">{firstPerson ? 'With the cursor released (Esc), point upward and click the ceiling.' : 'Click the room floor below the mounting point.'} The fixture mounts to that room’s ceiling. You can then drag it directly.</p>
    <button onClick={editExistingObjects} type="button">Cancel placement</button>
    <button onClick={() => { onCancelCeilingPlacement(); setCatalogOpen(true); setActiveCategory('ceiling'); }} type="button">Browse ceiling designs</button>
    <small>{firstPerson ? 'Esc cancels placement. Close the editor and click the scene to resume mouse-look.' : 'Drag empty space to orbit without placing. Esc cancels placement.'}</small>
  </aside>;

  if (activeCategory === 'wall_finishes' && wallFinishWorkspaceMode === 'view') {
    return (
      <aside {...panelFocusProps} className="interiors-placement-panel wall-finish-view-panel" aria-label="Wall finish 3D viewing controls">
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
      <aside {...panelFocusProps} className="interiors-placement-panel wall-finish-3d-panel" aria-label="Paint wall finishes in 3D">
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
            style={wallFinishPreviewStyle(selectedFinish)}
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
              style={wallFinishPreviewStyle(finish)}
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

  if (!catalogOpen || selected) {
    return (
      <aside {...panelFocusProps} className="interiors-placement-panel" aria-label="Interior placement and measurements">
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
          <button aria-label="Close interior editor" onClick={onClose} type="button">Close</button>
        </header>

        {editingToolbar}
        {activePlaceableKind && (
          <div className="placement-design-summary">
            <LiveFurniturePreview compact designId={activePlaceableDesignId ?? INTERIOR_DESIGNS[0].id} kind={activePlaceableKind} />
            <div>
              <strong>{getFurnitureCatalogEntry(activePlaceableKind).label}</strong>
              <small>{getFurnitureCatalogEntry(activePlaceableKind).finishMode === 'fixed'
                ? 'Authored fixed finish'
                : activePlaceableDesignId
                  ? getInteriorDesign(activePlaceableDesignId).label
                  : furnitureFamilyLabel(getFurnitureCatalogEntry(activePlaceableKind).family)}</small>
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
            {pendingKind
              ? 'Place the new item to edit its measurements, or click an existing object to edit it instead.'
              : `${firstPerson ? 'With the cursor released (Esc), click' : 'Click'} furniture or a ceiling fixture to select it, then drag to move it. Its measurements appear here.`}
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
    <aside {...panelFocusProps} className={`interiors-panel ${activeCategory==='flooring'||(activeCategory==='ceiling'&&ceilingCompact)?'flooring-mode':''} ${(activeCategory==='flooring'&&flooringCompact)||(activeCategory==='doors'&&doorCompact)||(activeCategory==='ceiling'&&ceilingCompact)?'flooring-mode--compact':''}`} aria-label="Interior design catalogue">
      <div className="interiors-panel__toolbar">
        <header>
          <div>
            <div className="eyebrow">Interior studio</div>
            <h2>{activeCategory === 'ceiling' && ceilingCompact ? 'Edit ceiling fixtures' : 'Choose a design'}</h2>
          </div>
        </header>
        <button className="studio-edit-shortcut" onClick={editExistingObjects} type="button">Back to editing interiors</button>
        <button className="interiors-panel__close" aria-label="Close interior editor" onClick={onClose} type="button">
          Close
        </button>
        <nav className="interior-category-tabs" aria-label="Interior categories" onKeyDown={handleChoiceNavigation}>
          {CATEGORY_OPTIONS.filter(category => includeDoors || category.id !== 'doors').map((category) => (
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

      <section className="interiors-panel__catalog" ref={catalogRef}>
        <div className="interiors-catalog-heading">
          <div>
            <span className="eyebrow">
              {CATEGORY_OPTIONS.find((category) => category.id === activeCategory)?.description}
            </span>
            <h3>{CATEGORY_OPTIONS.find((category) => category.id === activeCategory)?.label}</h3>
            <p>{activeCategory === 'wall_finishes'
              ? 'Choose a material and tool here, then select Paint this finish in 3D to reveal the apartment.'
              : activeCategory === 'flooring' ? 'Choose a room and material, configure its physical layout, then apply it to that room.'
              : activeCategory === 'doors' ? 'Select an existing door, preview its finish, then inspect it in the apartment. No new openings are created.'
              : 'Preview the available designs, then choose one to return to the scene for placement.'}</p>
          </div>
          {(activeCategory === 'furniture' || activeCategory === 'stairs' || activeCategory === 'decor') && (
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

        {(activeCategory === 'furniture' || activeCategory === 'stairs') && (
          <>
            {activeCategory === 'furniture' && <div className="interior-option-strip" role="group" aria-label="Furniture groups" onKeyDown={handleChoiceNavigation}>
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
                  {furnitureFamilyLabel(family)}
                </button>
              ))}
            </div>}
            {activeCategory === 'stairs' && <p>Place and move these visual designs in your apartment. For stairs that connect floors, use Multi-storey Beta.</p>}
            <section className="live-furniture-preview-stage" aria-label="Live furniture preview" ref={furniturePreviewRef}>
              <LiveFurniturePreview designId={catalogPreview.designId} kind={catalogPreview.kind} />
              <div>
                <span className="eyebrow">Live 3D preview</span>
                <strong>{catalogPreviewEntry.label}</strong>
                <small>{getDetailedAsset(catalogPreview.kind)?.detail ?? (catalogPreviewEntry.finishMode === 'fixed'
                  ? 'Premium detailed model · Authored materials are fixed.'
                  : `${getInteriorDesign(catalogPreview.designId).label} · This is the exact model and material that will be placed.`)}</small>
                <small>Drag the preview to inspect. The same model is used in the scene.</small>
                {(() => {
                  const asset = getDetailedAsset(catalogPreview.kind);
                  if (!asset) return null;
                  const credit = detailedAssetCredit(asset);
                  return <small>Detailed 3D collection · fixed materials. Starting dimensions preserve model proportions, not a verified retail specification. {credit.url
                    ? <a href={credit.url} target="_blank" rel="noreferrer">{credit.label}</a>
                    : <span>{credit.label}</span>}</small>;
                })()}
                <button className="place-selected-furniture" onClick={() => choosePlaceable(catalogPreview.kind, catalogPreview.designId)} type="button">
                  Place this shape
                </button>
              </div>
            </section>
            <p className="furniture-thumbnail-help">Front views · Select an item to inspect it in 3D. Customisable items are pictured in Ivory Bouclé; change their finish in the large preview.</p>
            <div className="furniture-shape-grid" role="group" aria-label={`${activeCategory === 'stairs' ? 'Stairs and lifts' : furnitureFamilyLabel(selectedFurnitureFamily)} shapes`}>
              {visibleFurniture.map((entry) => (
                <button
                  aria-pressed={catalogPreview.kind === entry.kind}
                  className="furniture-shape-card"
                  key={entry.kind}
                  onClick={() => inspectFurniture(entry.kind)}
                  type="button"
                >
                  <FurnitureThumbnail kind={entry.kind} />
                  <strong>{entry.label}</strong>
                  <small>{formatInteriorMeasurement(entry.defaultBounds.width, measurementUnit)} × {formatInteriorMeasurement(entry.defaultBounds.depth, measurementUnit)} {interiorMeasurementUnitLabel(measurementUnit)}</small>
                  {entry.finishMode === 'fixed' && <span className="fixed-finish-badge">{getDetailedAsset(entry.kind) ? 'Detailed mesh · PBR materials' : 'Fixed premium finish'}</span>}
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
            <section className="live-furniture-preview-stage" aria-label="Live decor preview" ref={furniturePreviewRef}>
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
                  selected={catalogPreview.kind === entry.kind}
                  onSelect={inspectFurniture}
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
                    style={wallFinishPreviewStyle(finish)}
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

        {activeCategory === 'flooring' && <FlooringStudio floorPlan={floorPlan} state={floorFinishState} initialRoomId={focusedRoomId} onViewRoom={onViewFloorRoom} onApply={onAssignFloorFinish} compact={flooringCompact} onToggleView={()=>setFlooringCompact(!flooringCompact)}/>}
        {activeCategory === 'doors' && (
          <DoorStudio floorPlan={floorPlan} state={doorDesignState} doorsOpen={doorsOpen} onDoorsOpenChange={onDoorsOpenChange}
            onAssign={onAssignDoorDesign} onResize={onResizeDoor} onResetSize={onResetDoorSize} compact={doorCompact} onToggleView={() => setDoorCompact(current => !current)} />
        )}

        {activeCategory === 'ceiling' && ceilingEditor}
      </section>
    </aside>
  );
}
