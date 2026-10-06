import type { FurnitureItem } from './interiorTypes';
import { EMPTY_CEILING_STATE, type CeilingState } from './ceilingTypes';

export const INTERIOR_HISTORY_LIMIT = 50;
export type InteriorSelection = { readonly kind: 'furniture' | 'ceiling'; readonly id: string } | null;
export interface InteriorDocument {
  readonly furnitureItems: readonly FurnitureItem[];
  readonly ceilingState: CeilingState;
}
export interface InteriorSnapshot extends InteriorDocument {
  readonly selection: InteriorSelection;
}
export interface InteriorChange {
  readonly label: string;
  readonly before: InteriorSnapshot;
  readonly after: InteriorSnapshot;
}
export interface InteriorHistory {
  readonly present: InteriorSnapshot;
  readonly past: readonly InteriorChange[];
  readonly future: readonly InteriorChange[];
  readonly transaction: { readonly before: InteriorSnapshot; readonly label: string } | null;
}
type Update<T> = T | ((current: T) => T);
export type InteriorHistoryAction =
  | { readonly type: 'reset'; readonly document: InteriorDocument }
  | { readonly type: 'clear' }
  | { readonly type: 'select'; readonly kind: 'furniture' | 'ceiling'; readonly id: Update<string | null> }
  | { readonly type: 'furniture'; readonly update: Update<readonly FurnitureItem[]>; readonly label: string; readonly selection?: InteriorSelection }
  | { readonly type: 'ceiling'; readonly update: Update<CeilingState>; readonly label: string; readonly selection?: InteriorSelection }
  | { readonly type: 'begin'; readonly label: string }
  | { readonly type: 'end' }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' };

export function createInteriorHistory(document: InteriorDocument = { furnitureItems: [], ceilingState: EMPTY_CEILING_STATE }): InteriorHistory {
  return { present: { ...document, selection: null }, past: [], future: [], transaction: null };
}
function sameDocument(a: InteriorDocument, b: InteriorDocument): boolean {
  return (a.furnitureItems === b.furnitureItems && a.ceilingState === b.ceilingState) ||
    JSON.stringify([a.furnitureItems, a.ceilingState]) === JSON.stringify([b.furnitureItems, b.ceilingState]);
}
function validSelection(snapshot: InteriorSnapshot): InteriorSnapshot {
  const selected = snapshot.selection;
  const exists = !selected || (selected.kind === 'furniture' ? snapshot.furnitureItems.some(item => item.id === selected.id)
    : snapshot.ceilingState.features.some(item => item.id === selected.id));
  return exists ? snapshot : { ...snapshot, selection: null };
}
function appendChange(state: InteriorHistory, before: InteriorSnapshot, after: InteriorSnapshot, label: string): InteriorHistory {
  if (sameDocument(before, after)) return { ...state, present: after, transaction: null };
  return { present: after, past: [...state.past, { before, after, label }].slice(-INTERIOR_HISTORY_LIMIT), future: [], transaction: null };
}
function finish(state: InteriorHistory): InteriorHistory {
  return state.transaction ? appendChange(state, state.transaction.before, state.present, state.transaction.label) : state;
}

/** Session-only history for the decorative object layers. Canonical plan and
 * other finish layers never enter a history snapshot or project-file format. */
export function interiorHistoryReducer(state: InteriorHistory, action: InteriorHistoryAction): InteriorHistory {
  if (action.type === 'reset') return createInteriorHistory(action.document);
  if (action.type === 'clear') return createInteriorHistory(state.present);
  if (action.type === 'select') {
    const currentId = state.present.selection?.kind === action.kind ? state.present.selection.id : null;
    const id = typeof action.id === 'function' ? action.id(currentId) : action.id;
    const selection = id ? { kind: action.kind, id } : state.present.selection?.kind === action.kind ? null : state.present.selection;
    if (selection?.kind === state.present.selection?.kind && selection?.id === state.present.selection?.id) return state;
    return { ...state, present: validSelection({ ...state.present, selection }) };
  }
  if (action.type === 'begin') {
    const completed = finish(state);
    return { ...completed, transaction: { before: completed.present, label: action.label } };
  }
  if (action.type === 'end') return finish(state);
  if (action.type === 'undo' || action.type === 'redo') {
    const completed = finish(state);
    const change = (action.type === 'undo' ? completed.past : completed.future).at(-1);
    if (!change) return completed;
    return action.type === 'undo'
      ? { present: validSelection(change.before), past: completed.past.slice(0, -1), future: [...completed.future, change], transaction: null }
      : { present: validSelection(change.after), past: [...completed.past, change].slice(-INTERIOR_HISTORY_LIMIT), future: completed.future.slice(0, -1), transaction: null };
  }
  const present = state.present;
  const next = validSelection({ ...present, selection: action.selection === undefined ? present.selection : action.selection,
    ...(action.type === 'furniture'
      ? { furnitureItems: typeof action.update === 'function' ? action.update(present.furnitureItems) : action.update }
      : { ceilingState: typeof action.update === 'function' ? action.update(present.ceilingState) : action.update }) });
  if (sameDocument(present, next)) return { ...state, present: next };
  return state.transaction ? { ...state, present: next } : appendChange(state, present, next, action.label);
}
