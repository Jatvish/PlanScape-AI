import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { Door, FloorPlan } from '../domain/floorPlan';
import { createArchitecturalAssemblyLayout } from '../geometry/architecturalAssemblies';
import { ArchitecturalAssemblies } from '../scene/ArchitecturalAssemblies';
import { MaterialEnvironment } from '../scene/MaterialEnvironment';
import { DOOR_DESIGNS, supportsDoorFinish, type DoorDesignId, type DoorDesignState } from './doorDesignTypes';
import { formatInteriorMeasurement, parseInteriorMeasurement, type InteriorMeasurementUnit } from './interiorMeasurements';

interface Props {
  readonly floorPlan: FloorPlan;
  readonly state: DoorDesignState;
  readonly doorsOpen: boolean;
  readonly onDoorsOpenChange: (open: boolean) => void;
  readonly onAssign: (doorId: string, designId: DoorDesignId | null) => void;
  readonly onResize: (doorId: string, widthMm: number, heightMm: number) => string | null;
  readonly onResetSize: (doorId: string) => string | null;
  readonly compact: boolean;
  readonly onToggleView: () => void;
}

function DoorSizeControls({ door, unit, onResize, onResetSize }: Pick<Props, 'onResize' | 'onResetSize'> & { readonly door: Door; readonly unit: InteriorMeasurementUnit }) {
  const [width, setWidth] = useState(formatInteriorMeasurement(door.width, unit));
  const [height, setHeight] = useState(formatInteriorMeasurement(door.height, unit));
  const [widthEdited, setWidthEdited] = useState(false), [heightEdited, setHeightEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return <form className="door-size-controls" aria-label="Door opening size" onSubmit={event => {
    event.preventDefault();
    // Untouched imperial fields retain exact mm, rather than their rounded display.
    const widthMm = widthEdited ? parseInteriorMeasurement(width, unit) : door.width;
    const heightMm = heightEdited ? parseInteriorMeasurement(height, unit) : door.height;
    if (widthMm === null || heightMm === null) { setError('Enter positive dimensions, for example 900 mm or 3\u20320\u2033.'); return; }
    setError(onResize(door.id, widthMm, heightMm));
  }}>
    <strong>Door / opening size</strong>
    <div className="door-size-fields">
      <label>Width ({unit === 'mm' ? 'mm' : 'ft/in'})<input aria-label="Door opening width" value={width} onChange={event => { setWidth(event.target.value); setWidthEdited(true); }} /></label>
      <label>Height ({unit === 'mm' ? 'mm' : 'ft/in'})<input aria-label="Door opening height" value={height} onChange={event => { setHeight(event.target.value); setHeightEdited(true); }} /></label>
    </div>
    <small>Resizes the wall opening and fitted door together. Start position stays fixed; width grows toward the wall end. These are your design edits, not new blueprint measurements. The visible leaf is slightly smaller to fit its frame.</small>
    {error && <p className="door-size-error" role="alert">{error}</p>}
    <div className="interior-option-strip"><button type="submit">Apply door size</button><button type="button" onClick={() => setError(onResetSize(door.id))}>Restore source size</button></div>
  </form>;
}

export function DoorStudio({ floorPlan, state, doorsOpen, onDoorsOpenChange, onAssign, onResize, onResetSize, compact, onToggleView }: Props) {
  const [selectedId, setSelectedId] = useState(floorPlan.doors[0]?.id ?? '');
  const [unit, setUnit] = useState<InteriorMeasurementUnit>('mm');
  const [previewOpen, setPreviewOpen] = useState(false);
  const door = floorPlan.doors.find(d => d.id === selectedId) ?? floorPlan.doors[0];
  const wall = floorPlan.walls.find(w => w.id === door?.wallId);
  const designId = state.assignments.find(a => a.doorId === door?.id)?.designId;
  const preview = useMemo(() => door && wall ? createArchitecturalAssemblyLayout([{
    kind: 'door', openingId: door.id, wallId: wall.id, code: door.code,
    dimensions: [door.width / 1000, door.height / 1000, wall.thickness / 1000], position: [0, 0, 0], rotationY: 0,
  }], { doorsOpen: previewOpen }).boxes : [], [door, wall, previewOpen]);
  const designs = useMemo(() => new Map(designId && door ? [[door.id, designId]] : []), [designId, door]);
  if (!door || !wall) return <p>No validated structural doors are available. Add them in Upload Plan first.</p>;
  return <section className="door-studio" aria-label="Door design editor">
    <div className="door-studio-target">
      <label>Target door<select aria-label="Target door" value={door.id} onChange={event => setSelectedId(event.target.value)}>
        {floorPlan.doors.map(d => <option key={d.id} value={d.id}>{d.code ? `${d.code} · ` : ''}{d.id.replace(/^door_/, '').replaceAll('_', ' ')}</option>)}
      </select></label>
      <label>Display units<select aria-label="Door display units" value={unit} onChange={event => setUnit(event.target.value as InteriorMeasurementUnit)}>
        <option value="mm">Millimetres (mm)</option><option value="ft_in">Feet and inches</option>
      </select></label>
      <button type="button" onClick={onToggleView}>{compact ? 'Return to door designs' : 'View doors in 3D'}</button>
    </div>
    {!compact && door.code !== 'OPEN' && <section className="live-furniture-preview-stage" aria-label="Selected door preview">
      <div className="door-live-preview">
        <Canvas frameloop="demand" camera={{ fov: 34, position: [0.65, 0.25, 4] }} dpr={[1, 1.5]} gl={{ alpha: true, antialias: true }}>
          <ambientLight intensity={0.5} /><MaterialEnvironment intensity={0.7} />
          <directionalLight intensity={2.1} position={[3, 4, 4]} /><directionalLight intensity={0.6} position={[-2, 1, -2]} />
          <group scale={2 / Math.max(door.height / 1000, door.width / 1000)}>
            <ArchitecturalAssemblies openingBoxes={preview} safetyBoxes={[]} doorDesigns={designs} shadowsEnabled={false} />
          </group>
          <OrbitControls enablePan={false} enableZoom={false} maxPolarAngle={Math.PI * 0.75} minPolarAngle={Math.PI * 0.2} />
        </Canvas>
      </div>
      <div><span className="eyebrow">Live 3D preview</span><strong>{door.code?.startsWith('SLD') ? 'Glazed sliding door' : DOOR_DESIGNS.find(d => d.id === designId)?.label ?? 'Default finish'}</strong>
        <small>Shared door assembly and hardware geometry with the apartment. Drag to inspect.</small>
        <div className="interior-option-strip" role="group" aria-label="Door preview position">
          <button type="button" aria-pressed={!previewOpen} onClick={() => setPreviewOpen(false)}>Preview closed</button>
          <button type="button" aria-pressed={previewOpen} onClick={() => setPreviewOpen(true)}>Preview open</button>
        </div>
        <small>Preview position does not change the apartment.</small>
      </div>
    </section>}
    <div className="door-studio-summary"><strong>{door.id}</strong><span>
      Structural opening: {formatInteriorMeasurement(door.width, unit)} × {formatInteriorMeasurement(door.height, unit)} {unit === 'mm' ? 'mm' : '(ft/in)'}
    </span><small>Wall: {door.wallId}. Resize below; the existing wall attachment and hinge convention are retained.</small></div>
    <DoorSizeControls key={`${door.id}:${door.width}:${door.height}:${unit}`} door={door} unit={unit} onResize={onResize} onResetSize={onResetSize} />
    {supportsDoorFinish(door) ? <div className="door-finish-choices" role="group" aria-label="Door finishes">
      <button type="button" aria-pressed={!designId} onClick={() => onAssign(door.id, null)}><span className="door-finish-swatch" style={{ background: door.code === 'MDG' ? '#5b3021' : '#9b6842' }} />Default finish</button>
      {DOOR_DESIGNS.map(design => <button key={design.id} type="button" aria-pressed={designId === design.id} onClick={() => onAssign(door.id, design.id)}>
        <span className="door-finish-swatch" style={{ background: design.color }} />{design.label}
      </button>)}
    </div> : <p className="door-studio-note">{door.code === 'OPEN' ? 'This is an open pass-through, so it has no door leaf to finish.' : 'This is a glazed sliding door. Solid-leaf finishes do not apply; its original glass and frame are preserved.'}</p>}
    <label className="door-open-control"><input type="checkbox" checked={doorsOpen} onChange={event => onDoorsOpenChange(event.target.checked)} />Open all apartment doors</label>
    <small className="door-studio-note">Changes apply to the selected door immediately and are included in Save project and local recovery. Open/closed is visual-only; closed leaves do not block the player. In first person, press Esc to use this editor.</small>
  </section>;
}
