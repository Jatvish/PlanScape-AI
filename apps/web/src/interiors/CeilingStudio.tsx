import { useState, type ReactNode } from 'react';
import type { FloorPlan, Point2D } from '../domain/floorPlan';
import { CEILING_FEATURES, getCeilingFeatureDesign, type CeilingFeature, type CeilingFeatureId, type CeilingState } from './ceilingTypes';
import type { FurnitureItem } from './interiorTypes';
import { type InteriorMeasurementUnit, formatInteriorMeasurement, interiorMeasurementUnitLabel } from './interiorMeasurements';
import { CeilingPlanView } from './CeilingPlanView';
import { ceilingFixtureWarnings, getCeilingFeaturePlanPosition, resolveCeilingFixtureRoom } from './ceilingEditing';
import { isCeilingMountInsideRoom } from './ceilingFootprint';
import { getRoomFocusBounds } from './roomFocus';
import { FixtureLightControls } from './FixtureLightControls';
import type { CeilingScenePlacement } from './ceilingScenePlacement';
import { isRectangularRoom } from '../geometry/roomInteriorPoint';

const GROUPS = { 'False ceilings': 'false_ceiling', Fans: 'fan', Chandeliers: 'chandelier' } as const;
export interface CeilingMeasurementProps {
  readonly label: string; readonly value: number; readonly onCommit: (value: number) => void;
  readonly allowNegative?: boolean; readonly allowZero?: boolean;
}

export function CeilingStudio({ plan, state, items, firstPerson, unit, onUnitChange, onAdd, onUpdate, onDelete, onDuplicate,
  renderPreview, renderMeasurement, onReturn, selectedId, onSelect, onCompactChange, activeLightIds, lightLimit,
  onPlaceInScene, onBeginObjectEdit, onEndObjectEdit, initialView = 'designs', initialDraft = null, showReturnAction = true }: {
  readonly plan: FloorPlan; readonly state: CeilingState; readonly items: readonly FurnitureItem[];
  readonly firstPerson: boolean; readonly unit: InteriorMeasurementUnit;
  readonly onUnitChange: (unit: InteriorMeasurementUnit) => void;
  readonly onAdd: (roomId: string, id: CeilingFeatureId, dropMm: number, position: Point2D) => string | null;
  readonly onUpdate: (feature: CeilingFeature) => string | null;
  readonly onDelete: (id: string) => void; readonly onDuplicate: (id: string) => string | null;
  readonly renderPreview: (id: CeilingFeatureId) => ReactNode;
  readonly renderMeasurement: (props: CeilingMeasurementProps) => ReactNode;
  readonly onReturn: () => void; readonly selectedId: string | null; readonly onSelect: (id: string | null) => void;
  readonly onCompactChange: (compact: boolean) => void;
  readonly activeLightIds: readonly string[]; readonly lightLimit: number;
  readonly onPlaceInScene: (placement: CeilingScenePlacement) => void;
  readonly onBeginObjectEdit: (label: string) => void; readonly onEndObjectEdit: () => void;
  readonly initialView?: 'designs' | 'overhead' | 'scene'; readonly initialDraft?: CeilingScenePlacement | null;
  readonly showReturnAction?: boolean;
}) {
  const [roomId, setRoomId] = useState(state.features.find(feature => feature.id === selectedId)?.roomId ?? plan.rooms[0]?.id ?? '');
  const [group, setGroup] = useState<keyof typeof GROUPS>(initialDraft?.featureId && getCeilingFeatureDesign(initialDraft.featureId).family === 'fan' ? 'Fans' : 'Chandeliers');
  const [designId, setDesignId] = useState<CeilingFeatureId | null>(initialDraft?.featureId ?? null);
  const [drop, setDrop] = useState(initialDraft?.dropMm ?? 750);
  const [view, setView] = useState(initialView);
  const [placing, setPlacing] = useState(false);
  const [wholePlan, setWholePlan] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const selected = state.features.find(feature => feature.id === selectedId && getCeilingFeatureDesign(feature.featureId).family !== 'false_ceiling');
  const room = plan.rooms.find(item => item.id === (selected?.roomId ?? roomId));
  const fixtures = state.features.filter(feature => feature.roomId === room?.id && getCeilingFeatureDesign(feature.featureId).family !== 'false_ceiling');
  const mapFixtures = wholePlan ? state.features.filter(feature => getCeilingFeatureDesign(feature.featureId).family !== 'false_ceiling') : fixtures;
  const selectedPosition = selected && room ? getCeilingFeaturePlanPosition(selected, room) : null;
  const chooseRoom = (id: string) => { setRoomId(id); onSelect(null); setPlacing(false); setError(null); };
  const select = (id: string | null) => { onSelect(id); setPlacing(false); setError(null); };
  const update = (feature: CeilingFeature) => setError(onUpdate(feature));
  const place = (position: Point2D) => {
    if (!designId || !room) return;
    try {
      const destination = group === 'False ceilings' || !wholePlan ? room : resolveCeilingFixtureRoom(plan.rooms, position);
      if (!isCeilingMountInsideRoom(position, destination)) { setError('Click inside this room, away from wall boundaries.'); return; }
      const issue = onAdd(destination.id, designId, drop, position); setError(issue);
      if (!issue) { setRoomId(destination.id); setPlacing(false); }
    } catch (issue) { setError(issue instanceof Error ? issue.message : 'Choose a point inside a room.'); }
  };
  const startAbove = () => { onSelect(null); setPlacing(true); setView('overhead'); onCompactChange(true); };
  const browse = () => { setPlacing(false); setView('designs'); onSelect(null); onCompactChange(false); };
  const target = <label>{view === 'designs' && group !== 'False ceilings' ? 'Room for overhead map' : 'Target room'}<select aria-label="Ceiling target room" value={room?.id ?? roomId} onChange={event => chooseRoom(event.target.value)}>
    {plan.rooms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
  </select></label>;
  const units = <label>Measurement units<select aria-label="Ceiling measurement units" value={unit} onChange={event => onUnitChange(event.target.value as InteriorMeasurementUnit)}>
    <option value="mm">Millimetres (mm)</option><option value="ft_in">Feet and inches</option>
  </select></label>;
  const selectedEditor = selected && selectedPosition && room && <section className="selected-furniture-editor">
    <h3>{getCeilingFeatureDesign(selected.featureId).label}</h3>
    <p className="fixture-room-status" role="status">Room: <strong>{room.name}</strong> · chosen automatically from the mounting point.</p>
    <div className="interior-field-grid">
      {renderMeasurement({ label: 'Mount X', value: selectedPosition[0], allowNegative: true, onCommit: value => update({ ...selected, position: [value, selectedPosition[1]] }) })}
      {renderMeasurement({ label: 'Mount Y', value: selectedPosition[1], allowNegative: true, onCommit: value => update({ ...selected, position: [selectedPosition[0], value] }) })}
      {renderMeasurement({ label: 'Fixture drop', value: selected.dropMm, allowZero: true, onCommit: value => update({ ...selected, dropMm: value }) })}
      <label>Rotation<select aria-label="Ceiling fixture rotation" value={selected.rotationDegrees ?? 0}
        onChange={event => update({ ...selected, rotationDegrees: Number(event.target.value) as CeilingFeature['rotationDegrees'] })}>
        {[0, 90, 180, 270].map(angle => <option key={angle} value={angle}>{angle}°</option>)}
      </select></label>
    </div>
    <FixtureLightControls feature={selected} active={activeLightIds.includes(selected.id)} onUpdate={update}
      onBeginEdit={() => onBeginObjectEdit('Adjust fixture lighting')} onEndEdit={onEndObjectEdit} />
    <div className="interior-item-actions"><button onClick={() => setError(onDuplicate(selected.id))} type="button">Duplicate fixture</button>
      <button onClick={() => { onDelete(selected.id); onSelect(null); }} type="button">Delete fixture</button></div>
    <ul className="ceiling-clearance-warnings">{ceilingFixtureWarnings(selected, state, room, plan.building.defaultCeilingHeight, plan.walls).map(warning => <li key={warning}>{warning}</li>)}</ul>
  </section>;

  if (view !== 'designs' && room) return <section className="ceiling-placement-panel" aria-label={view === 'overhead' ? 'Ceiling fixture placement' : 'Ceiling fixture measurements'}>
    <header><div><span className="eyebrow">Ceiling studio</span><h2>{view === 'overhead' ? 'Edit from above' : 'Edit ceiling fixture'}</h2></div></header>
    <div className="ceiling-workspace-actions" role="group" aria-label="Ceiling editing views">
      {showReturnAction && <button className="studio-edit-shortcut" onClick={onReturn} type="button">Back to editing interiors</button>}
      <button onClick={() => { setPlacing(false); setView(view === 'overhead' ? 'scene' : 'overhead'); onCompactChange(true); }} type="button">
        {view === 'overhead' ? 'Edit in main scene' : 'Edit from above'}</button>
      <button onClick={browse} type="button">Browse ceiling designs</button>
    </div>
    {view === 'overhead' ? <>
      <div className="interior-option-strip" role="group" aria-label="Ceiling map extent">
        <button type="button" aria-pressed={wholePlan} onClick={() => setWholePlan(true)}>Whole plan</button>
        <button type="button" aria-pressed={!wholePlan} onClick={() => setWholePlan(false)}>Room detail</button>
      </div>
      {!wholePlan && target}
      <p>{wholePlan ? 'Place or drag inside any room; its room is chosen automatically.' : 'Click to place a fixture; drag its marker to move it.'} F = fan, C = chandelier. The main scene stays editable.</p>
      <CeilingPlanView room={room} rooms={wholePlan ? plan.rooms : [room]} items={items} features={mapFixtures} selectedId={selectedId} placing={placing}
        onDragStart={() => onBeginObjectEdit('Move ceiling fixture')} onDragEnd={onEndObjectEdit}
        onPlace={place} onSelect={select} onMove={(id, position) => {
          const feature = mapFixtures.find(item => item.id === id);
          if (!feature || (!wholePlan && !isCeilingMountInsideRoom(position, room))) return;
          try {
            resolveCeilingFixtureRoom(plan.rooms, position, feature.roomId);
            update({ ...feature, position });
          } catch { /* Keep the last accepted point when dragging over walls or gaps. */ }
        }} />
      {placing && designId && <p role="status">Click inside {wholePlan ? 'a room' : room.name} to place {getCeilingFeatureDesign(designId).label}.</p>}
      {!placing && designId && <button onClick={startAbove} type="button">Place another {getCeilingFeatureDesign(designId).label}</button>}
      {placing && <button onClick={() => setPlacing(false)} type="button">Cancel placement</button>}
      <label>Placed fixtures<select aria-label="Placed ceiling fixtures" value={selectedId ?? ''} onChange={event => select(event.target.value || null)}>
        <option value="">Choose a fixture</option>{mapFixtures.map(feature => <option key={feature.id} value={feature.id}>
          {getCeilingFeatureDesign(feature.featureId).label} · {wholePlan ? `${plan.rooms.find(item => item.id === feature.roomId)?.name} · ` : ''}{feature.id}
        </option>)}
      </select></label>
    </> : <p>{firstPerson ? 'With the cursor released (Esc), drag' : 'Drag'} the fixture directly in the main scene. Moving into another room automatically updates its room and mounting height. Use Edit from above for its overhead map.</p>}
    {units}{selectedEditor}
    {error && <p role="alert">{error}</p>}
    <small>The walkthrough camera stays in place while the overhead map is open. Clearance checks are advisory; inspect the actual geometry in 3D.</small>
    <small>Up to {lightLimit} fixture lights illuminate the scene at once. Focused rooms and the walkthrough room take priority. Light settings are saved with each fixture.</small>
  </section>;

  return <div className="planned-interiors-preview">
    <div className="ceiling-workspace-actions ceiling-catalogue-actions" role="group" aria-label="Ceiling placement actions">
      {group === 'False ceilings' && room && !isRectangularRoom(room) && <p role="status">Fitted false ceilings currently need a rectangular room. Fans and chandeliers can be placed inside this room outline.</p>}
      {group === 'False ceilings' ? <button disabled={!room || !designId || !isRectangularRoom(room)} type="button" onClick={() => {
        if (!room) return; const bounds = getRoomFocusBounds(room); place([bounds.centreX, bounds.centreY]);
      }}>Apply false ceiling to room</button> : <>
        <button disabled={!designId} type="button" onClick={() => { if (designId) onPlaceInScene({ featureId: designId, dropMm: drop }); }}>Place in main scene</button>
        <button disabled={!room || !designId} type="button" onClick={startAbove}>Place from above</button>
      </>}
      <button disabled={!state.features.some(feature => getCeilingFeatureDesign(feature.featureId).family !== 'false_ceiling')} type="button" onClick={() => {
        const feature = fixtures[0] ?? state.features.find(item => getCeilingFeatureDesign(item.featureId).family !== 'false_ceiling');
        if (feature) onSelect(feature.id); setPlacing(false); setView('overhead'); onCompactChange(true);
      }}>Edit placed fixtures</button>
      <small>{designId ? `Selected: ${getCeilingFeatureDesign(designId).label}` : 'Choose a design below, then choose how to place it.'}</small>
    </div>
    <div className="ceiling-placement-controls">{target}{units}
      {renderMeasurement({ label: 'Feature drop below ceiling', value: drop, allowZero: true, onCommit: setDrop })}
    </div>
    {group !== 'False ceilings' && <p>Place anywhere inside a room in the main scene; its room is chosen automatically. The overhead map uses the room above.</p>}
    <small>Minimum physical depth: detailed fans {formatInteriorMeasurement(240, unit)}, chandeliers {formatInteriorMeasurement(550, unit)}, false ceilings {formatInteriorMeasurement(90, unit)} {interiorMeasurementUnitLabel(unit)}. Fans are stationary. Light-equipped fixtures have illumination controls; false-ceiling lenses remain visual.</small>
    <div className="interior-option-strip" role="group" aria-label="Ceiling feature groups">
      {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map(name => <button key={name} type="button" aria-pressed={group === name}
        onClick={() => { setGroup(name); setDesignId(null); }}>{name}</button>)}
    </div>
    <div className="ceiling-design-grid" role="group" aria-label={`${group} designs`}>
      {CEILING_FEATURES.filter(feature => feature.family === GROUPS[group]).map((feature, index) =>
        <button key={`ceiling-preview-slot-${index}`} type="button" className="ceiling-design-card" aria-pressed={designId === feature.id}
          onClick={() => { setDesignId(feature.id); setDrop(feature.defaultDropMm); }}>
          {renderPreview(feature.id)}<div className="ceiling-design-card__copy"><strong>{feature.label}</strong><small>{feature.description}</small></div>
        </button>)}
    </div>
    {error && <p role="alert">{error}</p>}
    <p>{fixtures.length} fixture(s) in this room. False ceilings remain fitted to the room.</p>
  </div>;
}
