import type { Door } from '../domain/floorPlan';

export const DOOR_DESIGNS = [
  { id: 'walnut-panel', label: 'Walnut panel', color: '#6b442d' },
  { id: 'oak-slat', label: 'Oak slat', color: '#9b7047' },
  { id: 'charcoal-modern', label: 'Charcoal modern', color: '#303837' },
  { id: 'ivory-lacquer', label: 'Ivory lacquer', color: '#ded8ca' },
] as const;
export type DoorDesignId = (typeof DOOR_DESIGNS)[number]['id'];
export interface DoorDesignAssignment { readonly doorId: string; readonly designId: DoorDesignId; }
export interface DoorDesignState { readonly assignments: readonly DoorDesignAssignment[]; }
export const EMPTY_DOOR_DESIGN_STATE: DoorDesignState = { assignments: [] };
export function getDoorDesign(id: DoorDesignId) { return DOOR_DESIGNS.find((item) => item.id === id) ?? DOOR_DESIGNS[0]; }
export function assignDoorDesign(state: DoorDesignState, doorId: string, designId: DoorDesignId): DoorDesignState { return { assignments: [...state.assignments.filter((item) => item.doorId !== doorId), { doorId, designId }].sort((a, b) => a.doorId.localeCompare(b.doorId)) }; }
export function validateDoorDesignState(value: unknown, doors: readonly Door[]): DoorDesignState { if (!value || typeof value !== 'object' || !Array.isArray((value as { assignments?: unknown }).assignments)) return EMPTY_DOOR_DESIGN_STATE; const doorIds = new Set(doors.map((door) => door.id)); const ids = new Set<string>(DOOR_DESIGNS.map((item) => item.id)); const latest = new Map<string, DoorDesignAssignment>(); for (const item of (value as { assignments: unknown[] }).assignments) { if (!item || typeof item !== 'object') continue; const record = item as Record<string, unknown>; if (typeof record.doorId === 'string' && typeof record.designId === 'string' && doorIds.has(record.doorId) && ids.has(record.designId)) latest.set(record.doorId, { doorId: record.doorId, designId: record.designId as DoorDesignId }); } return { assignments: [...latest.values()].sort((a, b) => a.doorId.localeCompare(b.doorId)) }; }
