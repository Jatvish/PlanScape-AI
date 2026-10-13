import { useRef, useState, type FormEvent } from 'react';
import type { FloorPlan, Point2D } from '../domain/floorPlan';
import { goldenApartment } from '../fixtures/goldenApartment';
import { parsePlanScapeProject } from '../app/projectFile';
import { downloadText } from '../app/textDownload';
import type { ValidatedPlayerSpawn } from '../geometry/playerSpawn';
import { buildingSpawn } from './buildingGeometry';
import { exampleBuilding, parseBuildingModel, parseStoreyPlan, rectangularStorey, type BuildingModel, type StraightStair, type Storey } from './buildingModel';
import { BuildingInteriorEditor } from './BuildingInteriorEditor';
import { buildingStructureKey, type StoreyInteriors } from './storeyInteriors';
import { BuildingAlignmentMap } from './BuildingAlignmentMap';
import './building.css';

const STORAGE_KEY = 'planscape-building-v1';
const message = (e: unknown) => e instanceof Error ? e.message : String(e);
function initialBuilding(plan: FloorPlan): { building: BuildingModel; notice: string } {
  let restoreWarning = '';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { building: parseBuildingModel(JSON.parse(saved)), notice: 'Restored your locally saved building.' };
  } catch { restoreWarning = 'The saved building could not be restored. It has not been overwritten. '; }
  try { return { building: parseBuildingModel({ format: 'PlanScapeBuilding', version: '1.0', units: 'mm', name: plan.building.name, storeys: [{ id: 'ground', name: 'Ground floor', elevationMm: 0, plan }], stairs: [] }), notice: restoreWarning + 'Building workspace uses a structural copy of your current plan. The apartment project and interiors remain available in Back to apartment. Save a building file for a portable backup.' }; }
  catch { return { building: exampleBuilding(), notice: 'The current plan cannot be used as a storey. Showing the labelled concept example; any existing saved building has not been overwritten.' }; }
}
function number(data: FormData, key: string) { const raw = data.get(key); if (typeof raw !== 'string' || !raw.trim()) throw new Error(`Enter ${key}.`); return Number(raw); }
function Numeric({ name, label, value, min, step = 'any' }: { readonly name: string; readonly label: string; readonly value?: number; readonly min?: number; readonly step?: string }) {
  return <label>{label}<input key={`${name}-${value}`} name={name} type="number" required defaultValue={value} min={min} step={step} /></label>;
}

function StairForm({ stair, origin, levels, onSave, onRemove }: { readonly stair?: StraightStair; readonly origin: Point2D | null; readonly levels: readonly Storey[]; readonly onSave: (event: FormEvent<HTMLFormElement>) => void; readonly onRemove: () => void }) {
  const [layout, setLayout] = useState(stair?.layout ?? 'straight');
  const lower = levels.find(s => s.id === stair?.lowerStoreyId), upper = levels.find(s => s.id === stair?.upperStoreyId);
  return <form onSubmit={onSave}>
    <label>Name<input name="name" required defaultValue={stair?.name ?? 'Main stairs'} maxLength={100} /></label>
    <label>Stair shape<select name="layout" value={layout} onChange={e => setLayout(e.target.value as typeof layout)}><option value="straight">Straight</option><option value="L">L-shaped · quarter turn</option><option value="U">U-shaped · return flight</option></select></label>
    <label>From floor<select name="lower" defaultValue={stair?.lowerStoreyId ?? levels[0].id}>{levels.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label>To floor<select name="upper" defaultValue={stair?.upperStoreyId ?? levels[1].id}>{levels.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <div className="building-fields"><Numeric name="x" label="Bottom centre X (mm)" value={origin?.[0] ?? stair?.origin[0]} /><Numeric name="y" label="Bottom centre Y (mm)" value={origin?.[1] ?? stair?.origin[1]} /><Numeric name="width" label="Width (mm)" min={900} value={stair?.widthMm} /><Numeric name="run" label={layout === 'straight' ? 'Horizontal run (mm)' : 'First flight run (mm)'} min={500} value={stair?.runMm} /><Numeric name="risers" label="Total riser count" min={2} step="1" value={stair?.risers} /></div>
    <label>First climb direction<select name="direction" defaultValue={stair?.direction ?? 0}><option value={0}>+Y</option><option value={90}>+X</option><option value={180}>−Y</option><option value={270}>−X</option></select></label>
    {layout !== 'straight' && <fieldset><legend>Intermediate landing & second flight</legend>
      <label>Turn when climbing<select name="turn" defaultValue={stair?.turn ?? 'right'}><option value="right">Right</option><option value="left">Left</option></select></label>
      <div className="building-fields"><Numeric name="firstFlightRisers" label="First flight risers" min={2} step="1" value={stair?.firstFlightRisers} /><Numeric name="secondRun" label="Second flight run (mm)" min={500} value={stair?.secondRunMm} /><Numeric name="landingDepth" label="Landing depth (mm)" min={900} value={stair?.landingDepthMm} />{layout === 'U' && <Numeric name="flightGap" label="Gap between flights (mm)" min={150} value={stair?.flightGapMm} />}</div>
      <p>The remaining risers form the second flight. Enter both runs and the landing depth from your drawing or chosen concept dimensions.</p>
    </fieldset>}
    <p>Keep 900 mm clear at the bottom and top. Stair openings and protective sides follow the whole route, including its landing.</p>
    {stair && lower && upper && <p>Rise: {((upper.elevationMm - lower.elevationMm) / stair.risers).toFixed(1)} mm · {stair.layout === 'L' || stair.layout === 'U' ? `treads: ${(stair.runMm / stair.firstFlightRisers!).toFixed(1)} / ${(stair.secondRunMm! / (stair.risers - stair.firstFlightRisers!)).toFixed(1)}` : `tread: ${(stair.runMm / stair.risers).toFixed(1)}`} mm</p>}
    <button type="submit">Apply stairs</button>{stair && <button type="button" onClick={onRemove}>Remove stairs</button>}
  </form>;
}

export function BuildingWorkspace({ sourcePlan, onClose }: { readonly sourcePlan: FloorPlan; readonly onClose: () => void }) {
  const [initial] = useState(() => initialBuilding(sourcePlan));
  const [history, setHistory] = useState<{ past: BuildingModel[]; present: BuildingModel; future: BuildingModel[] }>({ past: [], present: initial.building, future: [] });
  const building = history.present;
  const current = useRef(history);
  const gesture = useRef<BuildingModel | null>(null);
  const [editingInteriors, setEditingInteriors] = useState(false);
  const [selected, setSelected] = useState(building.storeys[0].id);
  const selectedStorey = building.storeys.find(s => s.id === selected) ?? building.storeys[0];
  const [topView, setTopView] = useState(false);
  const [all, setAll] = useState(false);
  const [notice, setNotice] = useState(initial.notice);
  const [error, setError] = useState<string | null>(null);
  const [spawn, setSpawn] = useState<ValidatedPlayerSpawn | null>(null);
  const [picking, setPicking] = useState<'walk' | 'stair' | null>(null);
  const [walkingElevation, setWalkingElevation] = useState<number | null>(null);
  const [editingStair, setEditingStair] = useState<string>('new');
  const [origin, setOrigin] = useState<Point2D | null>(null);
  const [panel, setPanel] = useState<'floors' | 'stairs'>('floors');
  const [pendingImport, setPendingImport] = useState<FloorPlan | null>(null);
  const importFile = useRef<HTMLInputElement>(null), openFile = useRef<HTMLInputElement>(null);
  const levels = [...building.storeys].sort((a, b) => a.elevationMm - b.elevationMm);
  const stair = building.stairs.find(s => s.id === editingStair);
  const activeWalkingFloor = walkingElevation === null ? selectedStorey : [...levels].reverse().find(s => walkingElevation >= s.elevationMm - 250) ?? levels[0];

  function replaceHistory(next: typeof history | ((h: typeof history) => typeof history)) {
    const value = typeof next === 'function' ? next(current.current) : next;
    current.current = value; setHistory(value);
  }
  function persist(next: BuildingModel) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setNotice('Building saved on this device. Use Save building for a portable file.'); }
    catch { setNotice('Device storage is unavailable or full. Use Save building to keep these changes.'); }
  }
  function beginInteriorEdit() { if (!gesture.current) gesture.current = current.current.present; }
  function endInteriorEdit() {
    const before = gesture.current; gesture.current = null;
    if (!before || JSON.stringify(before) === JSON.stringify(current.current.present)) return;
    const next = { ...current.current, past: [...current.current.past.slice(-29), before], future: [] };
    replaceHistory(next); persist(next.present);
  }
  function changeInteriors(id: string, interiors: StoreyInteriors): string | null {
    try {
      const h = current.current;
      const next = parseBuildingModel({ ...h.present, storeys: h.present.storeys.map(s => s.id === id ? { ...s, interiors } : s) });
      if (JSON.stringify(h.present) === JSON.stringify(next)) return null;
      const result = { past: gesture.current ? h.past : [...h.past.slice(-29), h.present], present: next, future: [] };
      replaceHistory(result); setError(null); if (!gesture.current) persist(next); return null;
    } catch (e) { return message(e); }
  }
  function apply(next: BuildingModel) {
    endInteriorEdit();
    try {
      const validated = parseBuildingModel(next);
      replaceHistory(h => ({ past: [...h.past.slice(-29), h.present], present: validated, future: [] }));
      setSpawn(null); setPicking(null); setError(null); setOrigin(null); setPendingImport(null); persist(validated);
      return true;
    } catch (e) { setError(message(e)); return false; }
  }
  function undo(redo = false, interior = false) {
    endInteriorEdit();
    const h = current.current; const from = redo ? h.future : h.past; const next = from.at(-1); if (!next) return;
    replaceHistory(redo ? { past: [...h.past, h.present], present: next, future: h.future.slice(0, -1) } : { past: h.past.slice(0, -1), present: next, future: [...h.future, h.present] });
    if (!interior || buildingStructureKey(h.present) !== buildingStructureKey(next)) setSpawn(null); setPicking(null); setOrigin(null); setPendingImport(null); setError(null); persist(next);
  }
  function addFloor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    try {
      const id = `floor-${crypto.randomUUID()}`;
      const floor = rectangularStorey(id, String(data.get('name')), number(data, 'elevation'), number(data, 'width'), number(data, 'depth'), number(data, 'height'));
      if (apply({ ...building, storeys: [...building.storeys, floor] })) setSelected(id);
    } catch (e) { setError(message(e)); }
  }
  function updateFloor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    try { apply({ ...building, storeys: building.storeys.map(s => s.id === selectedStorey.id ? { ...s, name: String(data.get('name')), elevationMm: number(data, 'elevation'), alignment: { offsetMm: [number(data, 'offsetX'), number(data, 'offsetY')], rotationDegrees: number(data, 'rotation') as 0 | 90 | 180 | 270 } } : s) }); } catch (e) { setError(message(e)); }
  }
  function saveStair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    try {
      const layout = String(data.get('layout')) as NonNullable<StraightStair['layout']>;
      const next: StraightStair = { id: stair?.id ?? `stair-${crypto.randomUUID()}`, name: String(data.get('name')), lowerStoreyId: String(data.get('lower')), upperStoreyId: String(data.get('upper')), origin: [number(data, 'x'), number(data, 'y')], direction: number(data, 'direction') as StraightStair['direction'], widthMm: number(data, 'width'), runMm: number(data, 'run'), risers: number(data, 'risers'), layout,
        ...(layout !== 'straight' ? { turn: String(data.get('turn')) as 'left' | 'right', firstFlightRisers: number(data, 'firstFlightRisers'), landingDepthMm: number(data, 'landingDepth'), secondRunMm: number(data, 'secondRun') } : {}), ...(layout === 'U' ? { flightGapMm: number(data, 'flightGap') } : {}) };
      if (apply({ ...building, stairs: [...building.stairs.filter(s => s.id !== next.id), next] })) setEditingStair(next.id);
    } catch (e) { setError(message(e)); }
  }
  async function readFile(file: File, asBuilding: boolean) {
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('Use a JSON file smaller than 15 MB.');
      const value: unknown = JSON.parse(await file.text());
      if (asBuilding) { const next = parseBuildingModel(value); if (apply(next)) setSelected(next.storeys[0].id); return; }
      let plan: FloorPlan;
      if (typeof value === 'object' && value !== null && 'format' in value && value.format === 'PlanScapeProject') {
        const project = parsePlanScapeProject(value);
        plan = parseStoreyPlan('promotion' in project ? project.promotion.candidate : goldenApartment);
      } else { plan = parseStoreyPlan(value); }
      setPendingImport(plan); setPanel('floors'); setError(null);
      setNotice('Floor structure read. Enter its floor elevation, then choose Add imported floor. No level has been added yet.');
    } catch (e) { setError(message(e)); }
  }
  function pick(point: Point2D) {
    if (picking === 'stair') { setOrigin(point.map(Math.round) as unknown as Point2D); setPicking(null); setPanel('stairs'); setNotice('Stair origin selected. Review dimensions, then Apply stairs.'); }
    else if (picking === 'walk') { try { setSpawn(buildingSpawn(building, selectedStorey.id, point)); setWalkingElevation(selectedStorey.elevationMm); setPicking(null); setError(null); } catch (e) { setError(message(e)); } }
  }
  return <main className="building-workspace">
    <header className="building-toolbar">
      <div><span className="eyebrow">Floors & stairs</span><h1>{building.name}</h1></div>
      <button onClick={onClose}>Back to apartment</button>
      <button onClick={() => { downloadText({ filename: `${building.name.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}.building.json`, content: JSON.stringify(building, null, 2), mediaType: 'application/json' }); setNotice('Building file downloaded.'); }}>Save building</button>
      <button onClick={() => openFile.current?.click()}>Open building</button>
      <button disabled={!history.past.length} onClick={() => undo()}>Undo</button><button disabled={!history.future.length} onClick={() => undo(true)}>Redo</button>
      <input hidden ref={openFile} type="file" accept=".json" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void readFile(file, true); }} />
    </header>
    <section className="building-stage">
      <div className="building-view-controls">
        <label>View floor<select aria-label="View floor" value={selectedStorey.id} disabled={Boolean(spawn)} onChange={e => { endInteriorEdit(); setEditingInteriors(false); setSelected(e.target.value); setAll(false); setPicking(null); }}>{levels.map(s => <option key={s.id} value={s.id}>{s.name} · {s.elevationMm} mm</option>)}</select></label>
        <button aria-pressed={topView} disabled={Boolean(spawn)} onClick={() => setTopView(v => !v)}>Top view</button>
        <label><input type="checkbox" checked={all} disabled={Boolean(spawn) || Boolean(picking)} onChange={e => setAll(e.target.checked)} /> Show all floors</label>
        <button onClick={() => { endInteriorEdit(); setEditingInteriors(false); if (spawn || picking === 'walk') { if (spawn) setSelected(activeWalkingFloor.id); setSpawn(null); setPicking(null); } else { setAll(false); setPicking('walk'); } }}>{spawn ? 'Exit walkthrough' : picking === 'walk' ? 'Cancel start selection' : 'Walk this floor'}</button>
        <button aria-pressed={editingInteriors} disabled={Boolean(picking)} onClick={() => { endInteriorEdit(); setAll(false); setEditingInteriors(v => !v); }}>{editingInteriors ? 'Close floor interiors' : 'Edit floor interiors'} · {(spawn ? activeWalkingFloor : selectedStorey).name}</button>
        {spawn && <span>At {activeWalkingFloor.name} · click scene to look · WASD to walk · Esc releases cursor</span>}
        {picking && <strong>{picking === 'walk' ? 'Click a clear floor area to start walking.' : 'Click the floor for the bottom of the stairs.'}</strong>}
        {error && <p className="building-error" role="alert">{error}</p>}
      </div>
      <div className="building-canvas"><BuildingInteriorEditor building={building} storey={spawn ? activeWalkingFloor : selectedStorey} topView={topView} all={all} spawn={spawn} onPick={picking ? pick : undefined} onElevation={setWalkingElevation} editing={editingInteriors} onClose={() => setEditingInteriors(false)} onChange={changeInteriors} onBegin={beginInteriorEdit} onEnd={endInteriorEdit} onUndo={redo => undo(redo, true)} canUndo={Boolean(history.past.length)} canRedo={Boolean(history.future.length)} /></div>
    </section>
    <aside className="building-editor">
      <p role="status">{notice}</p>
      <nav><button aria-pressed={panel === 'floors'} onClick={() => setPanel('floors')}>Floors ({levels.length})</button><button aria-pressed={panel === 'stairs'} onClick={() => setPanel('stairs')}>Stairs ({building.stairs.length})</button></nav>
      {spawn ? <p>Walk up or down the stairs to move between floors. Exit walkthrough to edit the building.</p> : <>
      {panel === 'floors' ? <>
        <form key={selectedStorey.id + selectedStorey.elevationMm + selectedStorey.name + JSON.stringify(selectedStorey.alignment)} onSubmit={updateFloor}>
          <h2>Selected floor</h2><label>Name<input name="name" defaultValue={selectedStorey.name} required maxLength={100} /></label><Numeric name="elevation" label="Floor elevation (mm)" value={selectedStorey.elevationMm} />
          <p>Absolute height from the building datum.</p>
          <fieldset><legend>Align this floor</legend><div className="building-fields"><Numeric name="offsetX" label="X offset (mm)" value={selectedStorey.alignment?.offsetMm[0] ?? 0} /><Numeric name="offsetY" label="Y offset (mm)" value={selectedStorey.alignment?.offsetMm[1] ?? 0} /></div>
            <label>Plan rotation<select name="rotation" defaultValue={selectedStorey.alignment?.rotationDegrees ?? 0}><option value={0}>0°</option><option value={90}>90°</option><option value={180}>180°</option><option value={270}>270°</option></select></label>
            <p>Rotate around the source plan origin, then shift X/Y. Positive 90° maps source +X to building +Y. Original dimensions and source evidence stay in the imported plan. Connected stairs stay at their building position; an alignment that breaks their clearance is rejected.</p>
          </fieldset><button type="submit">Apply floor</button>
          <button type="button" disabled={levels.length === 1 || building.stairs.some(s => [s.lowerStoreyId, s.upperStoreyId].includes(selectedStorey.id))} onClick={() => apply({ ...building, storeys: building.storeys.filter(s => s.id !== selectedStorey.id) })}>Remove floor</button>
          {building.stairs.some(s => [s.lowerStoreyId, s.upperStoreyId].includes(selectedStorey.id)) && <p>Remove connected stairs before removing this floor.</p>}
        </form>
        <BuildingAlignmentMap building={building} selectedId={selectedStorey.id} />
        <details><summary>Add a floor from dimensions</summary><form onSubmit={addFloor}><p>Enter your dimensions. This creates a simple rectangular concept floor, not an extracted plan.</p><label>Name<input name="name" required maxLength={100} placeholder="Second floor" /></label><div className="building-fields"><Numeric name="elevation" label="Elevation (mm)" /><Numeric name="height" label="Ceiling height (mm)" min={2100} /><Numeric name="width" label="Width X (mm)" min={2000} /><Numeric name="depth" label="Depth Y (mm)" min={2000} /></div><button>Add floor</button></form></details>
        <button onClick={() => importFile.current?.click()}>Import floor structure</button><input ref={importFile} hidden type="file" accept=".json" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void readFile(file, false); }} /><p>Accepts a normalized plan or saved apartment project. Import uses its original structure; interiors and presentation overrides stay in the apartment project. Enter the imported floor elevation explicitly.</p>
        {pendingImport && <form onSubmit={event => {
          event.preventDefault(); const data = new FormData(event.currentTarget);
          try { const imported: Storey = { id: `floor-${crypto.randomUUID()}`, name: String(data.get('importName')), elevationMm: number(data, 'importElevation'), plan: pendingImport };
            if (apply({ ...building, storeys: [...building.storeys, imported] })) { setSelected(imported.id); setPendingImport(null); }
          } catch (e) { setError(message(e)); }
        }}><h2>Review imported floor</h2><label>Imported floor name<input name="importName" defaultValue={pendingImport.building.name} required maxLength={100} /></label><Numeric name="importElevation" label="Imported floor elevation (mm)" /><p>Use the height from your drawing or an explicitly chosen concept height. After adding, use Align this floor to register its source coordinates with the building.</p><button>Add imported floor</button><button type="button" onClick={() => setPendingImport(null)}>Cancel import</button></form>}
      </> : <>
        <label>Edit stairs<select value={stair?.id ?? 'new'} onChange={e => { setEditingStair(e.target.value); setOrigin(null); }}>{building.stairs.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}<option value="new">Add new stairs</option></select></label>
        <button disabled={levels.length < 2} onClick={() => { setAll(false); setPicking('stair'); }}>Pick stair position in scene</button>
        {levels.length < 2 ? <p>Add a second floor to connect stairs.</p> : <StairForm key={`${stair?.id ?? 'new'}-${JSON.stringify(stair)}`} stair={stair} origin={origin} levels={levels} onSave={saveStair} onRemove={() => { if (stair && apply({ ...building, stairs: building.stairs.filter(s => s.id !== stair.id) })) setEditingStair('new'); }} />}
      </>}
      <details><summary>Try a two-floor example</summary><p>Synthetic 8 × 9 m floors at 0 and 3000 mm. Turning examples use two 2400 mm runs, a 1200 mm landing and 9 + 9 risers; the U example has a 300 mm flight gap. You can Undo to return to your building.</p>{(['straight', 'L', 'U'] as const).map(layout => <button key={layout} onClick={() => { const example = exampleBuilding(layout); if (apply(example)) { setSelected(example.storeys[0].id); setEditingStair(example.stairs[0].id); setPanel('stairs'); } }}>{layout === 'straight' ? 'Load concept example' : `Load ${layout}-stair example`}</button>)}</details>
      </>}
    </aside>
  </main>;
}
