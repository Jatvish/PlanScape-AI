import { describe, expect, it } from 'vitest';

import { sampleApartment } from '../fixtures/sampleApartment';
import {
  createDoorThresholdTransforms,
  createRoomFloorColliderMesh,
} from './physicsGeometry';
import { segmentFloorPlanWalls } from './wallSegmentation';

describe('physics geometry descriptors', () => {
  it('triangulates a room floor with plan x/y mapped to world X/Z', () => {
    const livingRoom = sampleApartment.rooms[0];
    const collider = createRoomFloorColliderMesh(livingRoom);

    expect(collider.vertices).toEqual([
      0.125, 0, 0.125,
      5.925, 0, 0.125,
      5.925, 0, 4.925,
      0.125, 0, 4.925,
    ]);
    expect(collider.indices).toHaveLength(6);
  });

  it('derives a flush doorway threshold from the segmented doorway transform', () => {
    const layout = segmentFloorPlanWalls(sampleApartment);
    const thresholds = createDoorThresholdTransforms(layout.doorways);

    expect(thresholds).toHaveLength(1);
    expect(thresholds[0]).toMatchObject({
      dimensions: [0.9, 0.04, 0.15],
      doorId: 'door_living_to_kitchen',
      id: 'door_living_to_kitchen:threshold',
      position: [3, -0.02, 5],
    });
    expect(thresholds[0].rotationY).toBeCloseTo(0);
  });
});
