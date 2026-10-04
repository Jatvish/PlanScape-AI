import type { FloorPlan } from '../domain/floorPlan';
import { segmentFloorPlanWalls } from '../geometry/wallSegmentation';

/** Explicit user design decisions, separate from source evidence and finishes. */
export interface DoorOpeningEdit {
  readonly doorId: string;
  readonly widthMm: number;
  readonly heightMm: number;
}
export interface DoorOpeningEditState { readonly assignments: readonly DoorOpeningEdit[] }
export const EMPTY_DOOR_OPENING_EDITS: DoorOpeningEditState = { assignments: [] };

export function parseDoorOpeningEdits(value: unknown): DoorOpeningEditState {
  if (value === undefined) return EMPTY_DOOR_OPENING_EDITS;
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray((value as { assignments?: unknown }).assignments)) {
    throw new TypeError('Door opening edits must contain an assignments array.');
  }
  const ids = new Set<string>();
  const assignments = (value as { assignments: unknown[] }).assignments.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new TypeError('Invalid door opening edit.');
    const record = item as Record<string, unknown>;
    if (typeof record.doorId !== 'string' || !record.doorId || ids.has(record.doorId)) throw new TypeError('Door opening edit IDs must be non-empty and unique.');
    if (typeof record.widthMm !== 'number' || !Number.isFinite(record.widthMm) || record.widthMm <= 0 ||
      typeof record.heightMm !== 'number' || !Number.isFinite(record.heightMm) || record.heightMm <= 0) {
      throw new RangeError('Door opening width and height must be positive finite millimetres.');
    }
    ids.add(record.doorId);
    return { doorId: record.doorId, widthMm: record.widthMm, heightMm: record.heightMm };
  });
  return { assignments: assignments.sort((a, b) => a.doorId.localeCompare(b.doorId)) };
}

/** Validated effective normalized plan feeds BOTH renderer and structural physics. */
export function applyDoorOpeningEdits(plan: FloorPlan, state: DoorOpeningEditState): FloorPlan {
  if (!state.assignments.length) return plan;
  const knownIds = new Set(plan.doors.map(door => door.id));
  for (const edit of state.assignments) if (!knownIds.has(edit.doorId)) throw new RangeError(`Door opening edit references unknown door "${edit.doorId}".`);
  const edits = new Map(state.assignments.map(edit => [edit.doorId, edit]));
  const effective = { ...plan, doors: plan.doors.map(door => {
    const edit = edits.get(door.id);
    return edit ? { ...door, width: edit.widthMm, height: edit.heightMm } : door;
  }) };
  segmentFloorPlanWalls(effective); // shared bounds, height, reference and ALL aperture-overlap guards
  return effective;
}

export function resizeDoorOpening(plan: FloorPlan, state: DoorOpeningEditState, doorId: string, widthMm: number, heightMm: number): DoorOpeningEditState {
  const next = parseDoorOpeningEdits({ assignments: [...state.assignments.filter(edit => edit.doorId !== doorId), { doorId, widthMm, heightMm }] });
  applyDoorOpeningEdits(plan, next);
  return next;
}

export function resetDoorOpening(plan: FloorPlan, state: DoorOpeningEditState, doorId: string): DoorOpeningEditState {
  const next = { assignments: state.assignments.filter(edit => edit.doorId !== doorId) };
  applyDoorOpeningEdits(plan, next);
  return next;
}
