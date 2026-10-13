import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import type { Point2D } from '../domain/floorPlan';
import type { ValidatedPlayerSpawn } from '../geometry/playerSpawn';
import { LazyInteriorsPanel as InteriorsPanel } from '../interiors/LazyInteriorsPanel';
import { createFurnitureItem, type FurnitureItem, type FurnitureKind, type InteriorDesignId } from '../interiors/interiorTypes';
import { addCeilingFixture, addCeilingFixtureAtPoint, updateCeilingFixtureAtPoint } from '../interiors/ceilingEditing';
import type { CeilingFeature } from '../interiors/ceilingTypes';
import type { CeilingScenePlacement } from '../interiors/ceilingScenePlacement';
import { assignFloorFinish } from '../interiors/floorFinishTypes';
import { addWallDivider, addWallFinishArea, fillVisibleWallBay, moveWallDivider, undoLastWallFinishAction, type WallFinishId, type WallFinishTool } from '../interiors/wallFinishTypes';
import { copyInteriorSelection, pasteInteriorClipboard, type InteriorClipboard } from '../interiors/interiorClipboard';
import type { InteriorSelection } from '../interiors/interiorHistory';
import type { InteriorCommand } from '../interiors/interiorShortcuts';
import { createFixtureRoomLights, FIXTURE_LIGHT_LIMITS } from '../scene/fixtureLighting';
import type { BuildingModel, Storey } from './buildingModel';
import { EMPTY_STOREY_INTERIORS, type StoreyInteriors } from './storeyInteriors';
import { BuildingScene, type StoreyEditing } from './BuildingScene';

interface Props {
  readonly building: BuildingModel; readonly storey: Storey; readonly all: boolean; readonly topView: boolean;
  readonly spawn: ValidatedPlayerSpawn | null; readonly onPick?: (point: Point2D) => void;
  readonly onElevation: (height: number) => void; readonly editing: boolean; readonly onClose: () => void;
  readonly onChange: (id: string, interiors: StoreyInteriors) => string | null;
  readonly onBegin: () => void; readonly onEnd: () => void;
  readonly onUndo: (redo?: boolean) => void; readonly canUndo: boolean; readonly canRedo: boolean;
}

/** Reuses apartment tools without mounting the apartment's project/autosave lifecycle. */
export function BuildingInteriorEditor(props: Props) {
  const { building, storey, editing, spawn, onChange } = props;
  const state = storey.interiors ?? EMPTY_STOREY_INTERIORS, plan = storey.plan;
  const [focusedRoomId, setFocusedRoomId] = useState<string | null>(null);
  const [selection, setSelection] = useState<InteriorSelection>(null);
  const [pendingKind, setPendingKind] = useState<FurnitureKind | null>(null);
  const [pendingDesign, setPendingDesign] = useState<InteriorDesignId | null>(null);
  const [pendingCeiling, setPendingCeiling] = useState<CeilingScenePlacement | null>(null);
  const [clipboard, setClipboard] = useState<InteriorClipboard | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(Boolean(document.pointerLockElement));
  const [wallEditing, setWallEditing] = useState(false);
  const [wallTool, setWallTool] = useState<WallFinishTool>('navigate');
  const [wallFinish, setWallFinish] = useState<WallFinishId>('warm_ivory_paint');
  useEffect(() => {
    const change = () => setLocked(Boolean(document.pointerLockElement));
    document.addEventListener('pointerlockchange', change);
    return () => document.removeEventListener('pointerlockchange', change);
  }, []);
  const [sessionFloor, setSessionFloor] = useState(storey.id);
  if (sessionFloor !== storey.id) {
    setSessionFloor(storey.id); setFocusedRoomId(null); setSelection(null); setPendingKind(null); setPendingDesign(null);
    setPendingCeiling(null); setClipboard(null); setBusy(false); setWallEditing(false); setFeedback(null);
  }
  const active = editing && !locked && !props.onPick;
  const selected = selection?.kind === 'furniture' ? state.furnitureItems.find(i => i.id === selection.id) : null;
  const selectedCeiling = selection?.kind === 'ceiling' ? state.ceilings.features.find(i => i.id === selection.id) : null;
  const snapshot = { furnitureItems: state.furnitureItems, ceilingState: state.ceilings, selection };
  const lights = createFixtureRoomLights(plan, state.ceilings, { quality: 'editing', selectedId: selectedCeiling?.id });
  function change(next: StoreyInteriors): string | null { const error = onChange(storey.id, next); setFeedback(error); return error; }
  function attempt(make: () => StoreyInteriors): string | null {
    try { return change(make()); } catch (e) { const error = e instanceof Error ? e.message : String(e); setFeedback(error); return error; }
  }
  function begin() { props.onBegin(); setBusy(true); }
  function end() { props.onEnd(); setBusy(false); }
  function update(item: FurnitureItem) { change({ ...state, furnitureItems: state.furnitureItems.map(i => i.id === item.id ? item : i) }); }
  function updateCeiling(feature: CeilingFeature) { return attempt(() => ({ ...state, ceilings: updateCeilingFixtureAtPoint(state.ceilings, feature, plan.rooms) })); }
  function remove(id: string, ceiling = false) {
    if (!change(ceiling ? { ...state, ceilings: { features: state.ceilings.features.filter(i => i.id !== id) } } : { ...state, furnitureItems: state.furnitureItems.filter(i => i.id !== id) })) setSelection(null);
  }
  function paste(source: InteriorClipboard) {
    try {
      const result = pasteInteriorClipboard(snapshot, source, plan.rooms);
      const error = change({ ...state, furnitureItems: result.document.furnitureItems, ceilings: result.document.ceilingState });
      if (!error) { setSelection(result.selection); setClipboard(result.clipboard); } return error;
    } catch (e) { const error = e instanceof Error ? e.message : String(e); setFeedback(error); return error; }
  }
  function duplicate(id: string, ceiling = false) {
    const source = copyInteriorSelection({ ...snapshot, selection: { kind: ceiling ? 'ceiling' : 'furniture', id } }, plan.rooms);
    return source ? paste(source) : 'Choose a movable object.';
  }
  function command(value: InteriorCommand): boolean {
    if (!active || busy) return false;
    if (value === 'undo' || value === 'redo') {
      if (!(value === 'undo' ? props.canUndo : props.canRedo)) return false;
      props.onUndo(value === 'redo'); setPendingKind(null); setPendingCeiling(null); setSelection(null); return true;
    }
    if (value === 'copy') { const source = copyInteriorSelection(snapshot, plan.rooms); if (!source) return false; setClipboard(source); setFeedback('Copied. Paste creates a separate object on this floor.'); return true; }
    if (value === 'paste') { if (!clipboard) return false; paste(clipboard); return true; }
    if (value === 'delete') { if (!selected && !selectedCeiling) return false; remove(selection!.id, selection!.kind === 'ceiling'); return true; }
    return false;
  }
  const tools: StoreyEditing = {
    id: storey.id, focusedRoomId, enabled: active, busy: busy || wallEditing && wallTool !== 'navigate',
    furniture: { selectedId: selected?.id ?? null, pendingKind, pendingDesignId: pendingDesign,
      onSelect: id => { setSelection({ kind: 'furniture', id }); setPendingCeiling(null); }, onDragStart: begin, onDragEnd: end,
      onMove: (id, position) => { const item = state.furnitureItems.find(i => i.id === id); if (item) update({ ...item, position }); },
      onAdd: (kind, designId, position) => { const item = createFurnitureItem(kind, position, state.furnitureItems, designId); if (!change({ ...state, furnitureItems: [...state.furnitureItems, item] })) { setSelection({ kind: 'furniture', id: item.id }); setPendingKind(null); } } },
    ceiling: { enabled: active && !wallEditing, selectedId: selectedCeiling?.id ?? null,
      onSelect: id => setSelection({ kind: 'ceiling', id }), onDragStart: begin, onDragEnd: end,
      onMove: (id, position) => { const feature = state.ceilings.features.find(i => i.id === id); if (feature) updateCeiling({ ...feature, position }); },
      placement: pendingCeiling, placementSurface: spawn ? 'ceiling' : 'floor',
      onPlace: point => {
        if (!pendingCeiling) return;
        try {
          const ceilings = addCeilingFixtureAtPoint(state.ceilings, plan.rooms, pendingCeiling.featureId, pendingCeiling.dropMm, point);
          if (!change({ ...state, ceilings })) { const feature = ceilings.features.find(f => !state.ceilings.features.some(old => old.id === f.id))!; setSelection({ kind: 'ceiling', id: feature.id }); setPendingCeiling(null); }
        } catch (e) { setFeedback(e instanceof Error ? e.message : String(e)); }
      } },
    wall: { editing: active && wallEditing, tool: wallTool,
      onFill: e => attempt(() => ({ ...state, wallFinishes: fillVisibleWallBay(state.wallFinishes, e.wall, e.side, e.uMm, e.vMm, wallFinish, e.surfaceBounds) })),
      onArea: (e, point) => attempt(() => ({ ...state, wallFinishes: addWallFinishArea(state.wallFinishes, e.wall, e.side, [e.uMm, e.vMm], point, wallFinish) })),
      onDividerAdd: (e, direction) => attempt(() => ({ ...state, wallFinishes: addWallDivider(state.wallFinishes, e.wall, e.side, direction, direction === 'vertical' ? e.uMm : e.vMm) })),
      onDividerMove: (wall, id, offset) => attempt(() => ({ ...state, wallFinishes: moveWallDivider(state.wallFinishes, wall, id, offset) })) },
  };
  return <>
    <Canvas shadows="percentage" camera={{ position: [15, 15, 15], fov: 48, near: 0.05, far: 400 }} dpr={[1, 1.5]}>
      <Suspense fallback={null}><BuildingScene building={building} level={storey.id} all={props.all} topView={props.topView} spawn={spawn} onPick={props.onPick} onElevation={props.onElevation} editing={tools} /></Suspense>
    </Canvas>
    {editing && locked && <p className="building-interior-hint">Press Esc to edit interiors on {storey.name}.</p>}
    {active && <div className="building-interiors" aria-label={`Interiors for ${storey.name}`}>
      <div className="building-interior-floor"><strong>Editing {storey.name} · changes save with this building</strong>{focusedRoomId && <button onClick={() => setFocusedRoomId(null)}>Show whole floor</button>}</div>
      <InteriorsPanel includeDoors={false} editingTools={{ undoLabel: props.canUndo ? 'Building edit' : null, redoLabel: props.canRedo ? 'Building edit' : null, busy, canCopy: Boolean(selected || selectedCeiling), canPaste: Boolean(clipboard), canDelete: Boolean(selected || selectedCeiling), status: selected ? `${selected.kind} selected on ${storey.name}` : selectedCeiling ? `Ceiling fixture selected on ${storey.name}` : `Select an object on ${storey.name}, or choose a design to place.`, feedback, onCommand: command }}
        onBeginObjectEdit={begin} onEndObjectEdit={end} ceilingState={state.ceilings} pendingCeilingPlacement={pendingCeiling}
        onPlaceCeilingInScene={placement => { setPendingKind(null); setSelection(null); setPendingCeiling(placement); }} onCancelCeilingPlacement={() => setPendingCeiling(null)} onSelectCeilingFixture={id => setSelection(id ? { kind: 'ceiling', id } : null)}
        activeLightIds={lights.map(l => l.id)} lightLimit={FIXTURE_LIGHT_LIMITS.editing} doorDesignState={{ assignments: [] }} doorsOpen={false} onDoorsOpenChange={() => undefined}
        floorFinishState={state.floorFinishes} floorPlan={plan} focusedRoomId={focusedRoomId} onViewFloorRoom={setFocusedRoomId} firstPerson={Boolean(spawn)} items={state.furnitureItems}
        onAddKind={(kind, designId) => { setPendingKind(kind); setPendingDesign(designId ?? null); setPendingCeiling(null); setSelection(null); }}
        onAddCeilingFeature={(roomId, featureId, dropMm, point) => attempt(() => ({ ...state, ceilings: addCeilingFixture(state.ceilings, plan.rooms.find(r => r.id === roomId)!, featureId, dropMm, point) }))}
        onUpdateCeilingFeature={updateCeiling} onDuplicateCeilingFeature={id => duplicate(id, true)} onDeleteCeilingFeature={id => remove(id, true)} selectedCeilingId={selectedCeiling?.id ?? null} onClearCeilingSelection={() => setSelection(null)}
        onAssignDoorDesign={() => undefined} onResizeDoor={() => 'Door edits remain in the apartment workspace.'} onResetDoorSize={() => null}
        onAssignFloorFinish={(roomId, finishId, config) => attempt(() => ({ ...state, floorFinishes: assignFloorFinish(state.floorFinishes, roomId, finishId, config) }))}
        onClose={() => { end(); setPendingKind(null); setPendingCeiling(null); props.onClose(); }} onDelete={id => remove(id)} onDuplicate={id => duplicate(id)} onUpdate={update} pendingKind={pendingKind} pendingDesignId={pendingDesign} selectedId={selected?.id ?? null}
        wallFinishEditing={wallEditing} wallFinishId={wallFinish} wallFinishState={state.wallFinishes} wallFinishTool={wallTool} onClearWallFinishes={() => change({ ...state, wallFinishes: EMPTY_STOREY_INTERIORS.wallFinishes })} onUndoWallFinish={() => change({ ...state, wallFinishes: undoLastWallFinishAction(state.wallFinishes) })}
        onWallFinishEditingChange={setWallEditing} onWallFinishIdChange={setWallFinish} onWallFinishToolChange={setWallTool} />
    </div>}
  </>;
}
