import type { Room } from '../domain/floorPlan';

export const FLOOR_FINISH_DESIGNS = [
  { id: 'oak-plank', label: 'Oak plank', color: '#9a7655', roughness: 0.64 },
  { id: 'travertine-tile', label: 'Travertine tile', color: '#b9ad94', roughness: 0.8 },
  { id: 'charcoal-stone', label: 'Charcoal stone', color: '#48504d', roughness: 0.72 },
  { id: 'warm-carpet', label: 'Warm carpet', color: '#8a715e', roughness: 1 },
  { id: 'terrazzo', label: 'Terrazzo', color: '#c9c1b6', roughness: 0.75 },
] as const;

export type FloorFinishId = (typeof FLOOR_FINISH_DESIGNS)[number]['id'];

export interface FloorFinishAssignment {
  readonly finishId: FloorFinishId;
  readonly roomId: string;
}

export interface FloorFinishState {
  readonly assignments: readonly FloorFinishAssignment[];
}

export const EMPTY_FLOOR_FINISH_STATE: FloorFinishState = { assignments: [] };

export function getFloorFinishDesign(id: FloorFinishId) {
  return FLOOR_FINISH_DESIGNS.find((design) => design.id === id) ?? FLOOR_FINISH_DESIGNS[0];
}

export function assignFloorFinish(
  state: FloorFinishState,
  roomId: string,
  finishId: FloorFinishId,
): FloorFinishState {
  return {
    assignments: [
      ...state.assignments.filter((assignment) => assignment.roomId !== roomId),
      { roomId, finishId },
    ].sort((left, right) => left.roomId.localeCompare(right.roomId)),
  };
}

export function validateFloorFinishState(value: unknown, rooms: readonly Room[]): FloorFinishState {
  if (!value || typeof value !== 'object' || !Array.isArray((value as { assignments?: unknown }).assignments)) {
    return EMPTY_FLOOR_FINISH_STATE;
  }
  const roomIds = new Set(rooms.map((room) => room.id));
  const finishIds = new Set<string>(FLOOR_FINISH_DESIGNS.map((finish) => finish.id));
  const latest = new Map<string, FloorFinishAssignment>();
  for (const item of (value as { assignments: unknown[] }).assignments) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (typeof record.roomId === 'string' && typeof record.finishId === 'string' && roomIds.has(record.roomId) && finishIds.has(record.finishId)) {
      latest.set(record.roomId, { roomId: record.roomId, finishId: record.finishId as FloorFinishId });
    }
  }
  return { assignments: [...latest.values()].sort((left, right) => left.roomId.localeCompare(right.roomId)) };
}
