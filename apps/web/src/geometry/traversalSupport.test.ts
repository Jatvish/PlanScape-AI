import { describe, expect, it } from 'vitest';

import { goldenApartment } from '../fixtures/goldenApartment';
import { goldenTraversalSupports } from '../fixtures/goldenTraversalSupports';
import {
  createDoorThresholdTransforms,
  createRoomFloorColliderMesh,
} from './physicsGeometry';
import { getFloorPlanBounds, getRoomBounds } from './planBounds';
import { assertSupportedRoomPolygon } from './roomGeometry';
import { createRoomShape } from './roomGeometry';
import { segmentFloorPlanWalls } from './wallSegmentation';
import { removeReplacedDoorThresholds } from './traversalSupport';

describe('Golden traversal support surfaces', () => {
  it('keeps seven deterministic supports outside normalized room inventory', () => {
    const roomIds = new Set(goldenApartment.rooms.map((room) => room.id));
    expect(goldenTraversalSupports.map((support) => support.id)).toEqual([
      'floor_seam_toilet3_bed3',
      'floor_wall_seam_toilet3_dress3',
      'floor_wall_seam_bed3',
      'floor_wall_seam_drawing_service',
      'floor_wall_seam_maid_service',
      'floor_interstitial_service_junction',
      'floor_interstitial_wet_core_junction',
    ]);
    for (const support of goldenTraversalSupports) {
      expect(roomIds.has(support.id)).toBe(false);
      expect(support.spawnAllowed).toBe(false);
      expect(() => assertSupportedRoomPolygon(support)).not.toThrow();
      const collider = createRoomFloorColliderMesh(support);
      expect(collider.indices).toHaveLength(6);
      expect(collider.vertices.every(Number.isFinite)).toBe(true);
    }
  });

  it('uses exact diagnostic-backed seam bounds and collider vertices', () => {
    const drawing = goldenTraversalSupports.find(
      (support) => support.id === 'floor_wall_seam_drawing_service',
    )!;
    const maid = goldenTraversalSupports.find(
      (support) => support.id === 'floor_wall_seam_maid_service',
    )!;
    expect(getRoomBounds(drawing)).toMatchObject({
      minX: 11220,
      maxX: 13650,
      minY: 5490,
      maxY: 5520,
      width: 2430,
      depth: 30,
    });
    expect(getRoomBounds(maid)).toMatchObject({
      minX: 11370,
      maxX: 13600,
      minY: 5670,
      maxY: 5700,
      width: 2230,
      depth: 30,
    });
    expect(createRoomFloorColliderMesh(drawing).vertices).toEqual([
      11.22, 0, 5.49,
      13.65, 0, 5.49,
      13.65, 0, 5.52,
      11.22, 0, 5.52,
    ]);
  });

  it('uses the same added interstitial polygons for visual shapes and colliders', () => {
    const service = goldenTraversalSupports.find(
      (support) => support.id === 'floor_interstitial_service_junction',
    )!;
    const wetCore = goldenTraversalSupports.find(
      (support) => support.id === 'floor_interstitial_wet_core_junction',
    )!;

    expect(getRoomBounds(service)).toMatchObject({
      minX: 11220,
      maxX: 11370,
      minY: 5670,
      maxY: 5700,
      width: 150,
      depth: 30,
    });
    expect(getRoomBounds(wetCore)).toMatchObject({
      minX: 2740,
      maxX: 2890,
      minY: 10490,
      maxY: 10640,
      width: 150,
      depth: 150,
    });
    expect(createRoomShape(service, 'floor').getPoints()).toEqual([
      expect.objectContaining({ x: 11.22, y: -5.67 }),
      expect.objectContaining({ x: 11.37, y: -5.67 }),
      expect.objectContaining({ x: 11.37, y: -5.7 }),
      expect.objectContaining({ x: 11.22, y: -5.7 }),
      expect.objectContaining({ x: 11.22, y: -5.67 }),
    ]);
    expect(createRoomFloorColliderMesh(service).vertices).toEqual([
      11.22, 0, 5.67,
      11.37, 0, 5.67,
      11.37, 0, 5.7,
      11.22, 0, 5.7,
    ]);
    expect(createRoomFloorColliderMesh(wetCore).vertices).toEqual([
      2.74, 0, 10.49,
      2.89, 0, 10.49,
      2.89, 0, 10.64,
      2.74, 0, 10.64,
    ]);
  });

  it('replaces only the Toilet 3 threshold with its canonical wall-band support', () => {
    const layout = segmentFloorPlanWalls(goldenApartment);
    const thresholds = createDoorThresholdTransforms(layout.doorways);
    const filtered = removeReplacedDoorThresholds(
      thresholds,
      goldenTraversalSupports,
    );
    expect(thresholds).toHaveLength(25);
    expect(filtered).toHaveLength(24);
    expect(
      filtered.some(
        (threshold) => threshold.doorId === 'door_toilet_3_to_bed_3',
      ),
    ).toBe(false);
    expect(
      filtered.some(
        (threshold) => threshold.doorId === 'door_main_entry_external',
      ),
    ).toBe(true);
  });

  it('does not expand architectural bounds or cover documented shaft coordinates', () => {
    const architectural = getFloorPlanBounds(goldenApartment);
    const supportPoints: Array<readonly [number, number]> = [];
    for (const support of goldenTraversalSupports) {
      supportPoints.push(...support.polygon);
    }
    const withSupports = getFloorPlanBounds(
      goldenApartment,
      supportPoints,
    );
    expect(withSupports).toEqual(architectural);

    const representativeShaftPoints = [
      [6000, 3000],
      [10800, 8400],
    ] as const;
    for (const [x, y] of representativeShaftPoints) {
      expect(
        goldenTraversalSupports.some((support) => {
          const bounds = getRoomBounds(support);
          return x > bounds.minX && x < bounds.maxX && y > bounds.minY && y < bounds.maxY;
        }),
      ).toBe(false);
    }
  });
});
