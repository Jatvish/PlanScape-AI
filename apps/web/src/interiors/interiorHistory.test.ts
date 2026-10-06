import { describe, expect, it } from 'vitest';
import { createFurnitureItem } from './interiorTypes';
import { createInteriorHistory, interiorHistoryReducer as reduce, INTERIOR_HISTORY_LIMIT } from './interiorHistory';
import { EMPTY_CEILING_STATE, type CeilingFeature } from './ceilingTypes';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';

const item = { ...createFurnitureItem('single_bed', [2000, 3000], []), elevation: 350, rotationDegrees: 90 as const };
const fixture: CeilingFeature = { id: 'lamp-1', roomId: 'living', featureId: 'alabaster-linear', dropMm: 762, position: [2000, 3000],
  rotationDegrees: 270, light: { enabled: true, brightnessPercent: 140, temperatureKelvin: 3200 } };
const initial = () => reduce(createInteriorHistory({ furnitureItems: [item], ceilingState: EMPTY_CEILING_STATE }), { type: 'select', kind: 'furniture', id: item.id });

describe('scoped interior history', () => {
  it('undoes mixed furniture and ceiling changes in chronological order and restores selection', () => {
    let state = reduce(initial(), { type: 'furniture', update: [{ ...item, position: [2600, 3600] }], label: 'Move bed' });
    state = reduce(state, { type: 'ceiling', update: { features: [fixture] }, selection: { kind: 'ceiling', id: fixture.id }, label: 'Place lamp' });
    const edited = state.present;
    state = reduce(state, { type: 'undo' });
    expect(state.present.ceilingState).toEqual(EMPTY_CEILING_STATE);
    expect(state.present.furnitureItems[0].position).toEqual([2600, 3600]);
    expect(state.present.selection).toEqual({ kind: 'furniture', id: item.id });
    state = reduce(state, { type: 'undo' });
    expect(state.present).toEqual(initial().present);
    state = reduce(reduce(state, { type: 'redo' }), { type: 'redo' });
    expect(state.present).toEqual(edited);
  });
  it('makes an entire drag one step and recovers both endpoint states', () => {
    let state = reduce(initial(), { type: 'begin', label: 'Move bed' });
    for (let x = 2100; x <= 4000; x += 100) state = reduce(state, { type: 'furniture',
      update: current => current.map(item => ({ ...item, position: [x, 3000] })), label: 'Move bed' });
    expect(state.past).toHaveLength(0);
    state = reduce(state, { type: 'end' });
    expect(state.past).toHaveLength(1);
    expect(reduce(state, { type: 'undo' }).present.furnitureItems).toEqual([item]);
    expect(reduce(reduce(state, { type: 'undo' }), { type: 'redo' }).present.furnitureItems[0].position).toEqual([4000, 3000]);
  });
  it('coalesces fixture light gestures and restores every saved light/mount property', () => {
    let state = reduce(createInteriorHistory({ furnitureItems: [item], ceilingState: { features: [fixture] } }), { type: 'select', kind: 'ceiling', id: fixture.id });
    state = reduce(state, { type: 'begin', label: 'Adjust fixture lighting' });
    for (const brightnessPercent of [145, 150, 155, 160]) state = reduce(state, { type: 'ceiling',
      update: { features: [{ ...fixture, light: { ...fixture.light!, brightnessPercent } }] }, label: 'Adjust fixture lighting' });
    state = reduce(state, { type: 'end' });
    expect(state.past).toHaveLength(1);
    expect(reduce(state, { type: 'undo' }).present.ceilingState.features).toEqual([fixture]);
    expect(reduce(reduce(state, { type: 'undo' }), { type: 'redo' }).present.ceilingState.features[0].light?.brightnessPercent).toBe(160);
  });
  it('restores a deleted item and clears invalid selections without changing other layers', () => {
    const state = reduce(initial(), { type: 'furniture', update: [], label: 'Delete bed' });
    expect(state.present.selection).toBeNull();
    const undone = reduce(state, { type: 'undo' });
    expect(undone.present.furnitureItems).toEqual([item]);
    expect(undone.present.selection?.id).toBe(item.id);
    expect(reduce(undone, { type: 'redo' }).present.furnitureItems).toEqual([]);
  });
  it('retains redo through selection, no-op updates and click-only drags', () => {
    let state = reduce(reduce(initial(), { type: 'furniture', update: [], label: 'Delete bed' }), { type: 'undo' });
    state = reduce(state, { type: 'select', kind: 'furniture', id: null });
    state = reduce(state, { type: 'furniture', update: structuredClone(state.present.furnitureItems), label: 'Unchanged bed' });
    state = reduce(reduce(state, { type: 'begin', label: 'Click bed' }), { type: 'end' });
    expect(state.past).toHaveLength(0);
    expect(state.future).toHaveLength(1);
    expect(reduce(state, { type: 'redo' }).present.furnitureItems).toEqual([]);
  });
  it('discards a redo branch only when a new edit commits', () => {
    let state = reduce(reduce(initial(), { type: 'furniture', update: [], label: 'Delete bed' }), { type: 'undo' });
    state = reduce(state, { type: 'furniture', update: [{ ...item, elevation: 800 }], label: 'Raise bed' });
    expect(state.future).toHaveLength(0);
    expect(reduce(state, { type: 'redo' })).toBe(state);
  });
  it('caps history and clears it when replacing or switching a project', () => {
    let state = initial();
    for (let i = 1; i <= 80; i++) state = reduce(state, { type: 'furniture', update: [{ ...item, elevation: i }], label: 'Raise bed' });
    expect(state.past).toHaveLength(INTERIOR_HISTORY_LIMIT);
    const cleared = reduce(state, { type: 'clear' });
    expect(cleared.present.furnitureItems).toEqual(state.present.furnitureItems);
    expect(cleared.present.selection).toBeNull();
    expect(cleared.past).toEqual([]);
    const reset = reduce(state, { type: 'reset', document: { furnitureItems: [], ceilingState: EMPTY_CEILING_STATE } });
    expect(reset).toEqual(createInteriorHistory());
  });
  it('exports the current document after undo/redo without persisting history', () => {
    const state = reduce(reduce(initial(), { type: 'furniture', update: [], label: 'Delete bed' }), { type: 'undo' });
    const project = createCatalogPlanProject('golden', state.present.furnitureItems, '2026-10-06T00:00:00Z', undefined, undefined, undefined, state.present.ceilingState);
    const restored = parsePlanScapeProject(JSON.parse(JSON.stringify(project)));
    expect(restored.interiors).toEqual([item]);
    expect(restored).not.toHaveProperty('past');
    expect(createInteriorHistory({ furnitureItems: restored.interiors, ceilingState: restored.ceilings }).past).toEqual([]);
  });
});
