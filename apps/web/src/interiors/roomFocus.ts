import type { Point2D, Room } from '../domain/floorPlan';
import { getRoomBounds, type PlanBounds } from '../geometry/planBounds';
import { isPointStrictlyInsideRoom } from '../geometry/playerSpawn';

export interface RoomFocusBounds extends PlanBounds {
  readonly centreX: number;
  readonly centreY: number;
}

export function getRoomFocusBounds(room: Room): RoomFocusBounds {
  const bounds = getRoomBounds(room);
  return {
    ...bounds,
    centreX: (bounds.minX + bounds.maxX) / 2,
    centreY: (bounds.minY + bounds.maxY) / 2,
  };
}

export function isRoomFocusedPlacementAllowed(
  point: Point2D,
  focusedRoom: Room | null,
): boolean {
  return focusedRoom === null || isPointStrictlyInsideRoom(point, focusedRoom);
}
