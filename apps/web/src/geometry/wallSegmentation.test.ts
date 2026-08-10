import { describe, expect, it } from 'vitest';

import type { Door, FloorPlan, Wall } from '../domain/floorPlan';
import { sampleApartment } from '../fixtures/sampleApartment';
import { getWallTransform } from './wallTransform';
import {
  segmentFloorPlanWalls,
  segmentWall,
  type WallOpeningDescriptor,
} from './wallSegmentation';

const horizontalWall: Wall = {
  id: 'wall_test',
  start: [0, 0],
  end: [10000, 0],
  thickness: 200,
  height: 3000,
};

function door(overrides: Partial<Door> = {}): Door {
  return {
    id: 'door_test',
    wallId: horizontalWall.id,
    offset: 4550,
    width: 900,
    height: 2100,
    sillHeight: 0,
    ...overrides,
  };
}

function windowOpening(
  overrides: Partial<WallOpeningDescriptor> = {},
): WallOpeningDescriptor {
  return {
    id: 'window_test',
    kind: 'window',
    wallId: horizontalWall.id,
    offset: 4550,
    width: 900,
    height: 1200,
    sillHeight: 900,
    ...overrides,
  };
}

describe('segmentWall', () => {
  it('preserves the existing full-wall transform when there are no openings', () => {
    const result = segmentWall(horizontalWall, []);
    const original = getWallTransform(horizontalWall);

    expect(result.doorways).toEqual([]);
    expect(result.openings).toEqual([]);
    expect(result.solids).toEqual([
      {
        ...original,
        id: 'wall_test:full',
        kind: 'full',
        wallId: 'wall_test',
      },
    ]);
  });

  it('creates left, right, and header solids for a centered door', () => {
    const result = segmentWall(horizontalWall, [door()]);

    expect(result.solids).toHaveLength(3);
    expect(result.solids[0]).toMatchObject({
      dimensions: [4.55, 3, 0.2],
      position: [2.275, 1.5, 0],
      kind: 'side',
    });
    expect(result.solids[1]).toMatchObject({
      dimensions: [0.9, 0.9, 0.2],
      position: [5, 2.55, 0],
      kind: 'header',
      sourceDoorId: 'door_test',
    });
    expect(result.solids[2]).toMatchObject({
      dimensions: [4.55, 3, 0.2],
      position: [7.725, 1.5, 0],
      kind: 'side',
    });
    expect(result.doorways[0]).toMatchObject({
      dimensions: [0.9, 2.1, 0.2],
      position: [5, 1.05, 0],
    });
  });

  it('omits zero-length side solids for a door at the wall edge', () => {
    const result = segmentWall(horizontalWall, [door({ offset: 0 })]);

    expect(result.solids).toHaveLength(2);
    expect(result.solids.map((solid) => solid.dimensions[0])).toEqual([0.9, 9.1]);
    expect(result.solids.every((solid) => solid.dimensions[0] > 0)).toBe(true);
  });

  it('preserves orientation and local offsets on a diagonal wall', () => {
    const diagonalWall: Wall = {
      ...horizontalWall,
      id: 'wall_diagonal',
      end: [3000, 4000],
    };
    const result = segmentWall(diagonalWall, [
      door({ wallId: diagonalWall.id, offset: 2000, width: 1000 }),
    ]);

    expect(result.solids.map((solid) => solid.rotationY)).toEqual([
      -Math.atan2(4, 3),
      -Math.atan2(4, 3),
      -Math.atan2(4, 3),
    ]);
    expect(result.solids[0].position).toEqual([0.6, 1.5, 0.8]);
    expect(result.solids[2].position).toEqual([2.4, 1.5, 3.2]);
    expect(result.doorways[0].position).toEqual([1.5, 1.05, 2]);
  });

  it('rejects doors outside wall bounds', () => {
    expect(() => segmentWall(horizontalWall, [door({ offset: -1 })])).toThrow(
      /must not be negative/,
    );
    expect(() => segmentWall(horizontalWall, [door({ offset: 9500 })])).toThrow(
      /outside wall/,
    );
  });

  it('rejects non-positive door dimensions', () => {
    expect(() => segmentWall(horizontalWall, [door({ width: 0 })])).toThrow(
      /width must be positive/,
    );
    expect(() => segmentWall(horizontalWall, [door({ height: 0 })])).toThrow(
      /height must be positive/,
    );
  });

  it('rejects overlapping doors', () => {
    expect(() =>
      segmentWall(horizontalWall, [
        door({ id: 'door_a', offset: 2000, width: 1000 }),
        door({ id: 'door_b', offset: 2500, width: 1000 }),
      ]),
    ).toThrow(/overlap/);
  });

  it('rejects a door taller than its wall', () => {
    expect(() => segmentWall(horizontalWall, [door({ height: 3100 })])).toThrow(
      /exceeds wall/,
    );
  });

  it('returns identical output for repeated deterministic input', () => {
    expect(segmentWall(horizontalWall, [door()])).toEqual(
      segmentWall(horizontalWall, [door()]),
    );
  });

  it('creates left, sill, header, and right solids for a centered window', () => {
    const result = segmentWall(horizontalWall, [windowOpening()]);

    expect(result.solids.map(({ kind }) => kind)).toEqual([
      'side',
      'sill',
      'header',
      'side',
    ]);
    expect(result.solids[1]).toMatchObject({
      dimensions: [0.9, 0.9, 0.2],
      position: [5, 0.45, 0],
      sourceOpeningId: 'window_test',
    });
    expect(result.solids[2]).toMatchObject({
      dimensions: [0.9, 0.9, 0.2],
      position: [5, 2.55, 0],
      sourceOpeningId: 'window_test',
    });
    expect(result.openings[0]).toMatchObject({
      dimensions: [0.9, 1.2, 0.2],
      kind: 'window',
      openingId: 'window_test',
      position: [5, 1.5, 0],
    });
    expect(result.doorways).toEqual([]);
  });

  it('creates a high-sill vent with lower and upper solids', () => {
    const result = segmentWall(horizontalWall, [
      windowOpening({
        id: 'vent_test',
        kind: 'vent',
        height: 450,
        sillHeight: 2100,
        width: 450,
        offset: 4775,
      }),
    ]);

    expect(result.solids.map(({ kind }) => kind)).toEqual([
      'side',
      'sill',
      'header',
      'side',
    ]);
    expect(result.solids[1].dimensions[1]).toBe(2.1);
    expect(result.solids[2].dimensions[1]).toBe(0.45);
    expect(result.openings[0].position[1]).toBe(2.325);
  });

  it('omits zero-size side solids for a window at a wall edge', () => {
    const result = segmentWall(horizontalWall, [
      windowOpening({ offset: 0 }),
    ]);

    expect(result.solids.map(({ kind }) => kind)).toEqual([
      'sill',
      'header',
      'side',
    ]);
    expect(
      result.solids.every(({ dimensions }) =>
        dimensions.every((dimension) => dimension > 0),
      ),
    ).toBe(true);
  });

  it('sorts and segments multiple separated openings deterministically', () => {
    const result = segmentWall(horizontalWall, [
      windowOpening({ id: 'window_b', offset: 7000 }),
      windowOpening({ id: 'window_a', offset: 1000 }),
    ]);

    expect(result.openings.map(({ openingId }) => openingId)).toEqual([
      'window_a',
      'window_b',
    ]);
    expect(result.solids.map(({ kind }) => kind)).toEqual([
      'side', 'sill', 'header', 'side', 'sill', 'header', 'side',
    ]);
  });

  it('supports a non-overlapping door and window on one wall', () => {
    const result = segmentWall(horizontalWall, [
      windowOpening({ offset: 6500 }),
      door({ offset: 1500 }),
    ]);

    expect(result.openings.map(({ kind }) => kind)).toEqual(['door', 'window']);
    expect(result.doorways).toHaveLength(1);
    expect(result.solids.filter(({ kind }) => kind === 'sill')).toHaveLength(1);
  });

  it('preserves rotation and local offset for a diagonal window', () => {
    const diagonalWall: Wall = {
      ...horizontalWall,
      id: 'wall_diagonal_window',
      end: [6000, 8000],
    };
    const result = segmentWall(diagonalWall, [
      windowOpening({ wallId: diagonalWall.id }),
    ]);

    expect(result.solids.every(({ rotationY }) =>
      rotationY === -Math.atan2(8, 6),
    )).toBe(true);
    expect(result.openings[0].rotationY).toBe(-Math.atan2(8, 6));
    expect(result.openings[0].position).toEqual([3, 1.5, 4]);
  });

  it('treats sill zero as door-style lower geometry for any opening kind', () => {
    const result = segmentWall(horizontalWall, [
      windowOpening({ sillHeight: 0 }),
    ]);

    expect(result.solids.some(({ kind }) => kind === 'sill')).toBe(false);
    expect(result.solids.map(({ kind }) => kind)).toEqual([
      'side',
      'header',
      'side',
    ]);
  });

  it('rejects invalid sill ranges and non-finite opening values', () => {
    expect(() =>
      segmentWall(horizontalWall, [windowOpening({ sillHeight: -1 })]),
    ).toThrow(/must not be negative/);
    expect(() =>
      segmentWall(horizontalWall, [windowOpening({ sillHeight: 3000 })]),
    ).toThrow(/must be below wall/);
    expect(() =>
      segmentWall(horizontalWall, [
        windowOpening({ sillHeight: 2000, height: 1100 }),
      ]),
    ).toThrow(/sill plus height exceeds wall/);
    expect(() =>
      segmentWall(horizontalWall, [windowOpening({ offset: Number.NaN })]),
    ).toThrow(/offset must be finite/);
    expect(() =>
      segmentWall(horizontalWall, [windowOpening({ width: Infinity })]),
    ).toThrow(/width must be finite/);
    expect(() =>
      segmentWall(horizontalWall, [windowOpening({ height: Number.NaN })]),
    ).toThrow(/height must be finite/);
    expect(() =>
      segmentWall(horizontalWall, [windowOpening({ sillHeight: Infinity })]),
    ).toThrow(/sillHeight must be finite/);
  });

  it('rejects non-positive dimensions, out-of-bounds openings, and overlaps', () => {
    expect(() =>
      segmentWall(horizontalWall, [windowOpening({ width: 0 })]),
    ).toThrow(/width must be positive/);
    expect(() =>
      segmentWall(horizontalWall, [windowOpening({ height: 0 })]),
    ).toThrow(/height must be positive/);
    expect(() =>
      segmentWall(horizontalWall, [windowOpening({ offset: 9500 })]),
    ).toThrow(/outside wall/);
    expect(() =>
      segmentWall(horizontalWall, [
        windowOpening({ id: 'window_low', offset: 1000 }),
        windowOpening({
          id: 'vent_high',
          kind: 'vent',
          offset: 1500,
          sillHeight: 2200,
          height: 400,
        }),
      ]),
    ).toThrow(/overlap horizontally/);
  });

  it('rejects duplicate identifiers and missing parent walls at the plan boundary', () => {
    const duplicateIdPlan: FloorPlan = {
      ...sampleApartment,
      windows: [
        {
          ...sampleApartment.doors[0],
          sillHeight: 900,
          height: 1200,
        },
      ],
    };
    expect(() => segmentFloorPlanWalls(duplicateIdPlan)).toThrow(
      /globally unique/,
    );

    const missingWallPlan: FloorPlan = {
      ...sampleApartment,
      vents: [
        {
          id: 'vent_missing_wall',
          wallId: 'wall_missing',
          offset: 0,
          width: 450,
          sillHeight: 2100,
          height: 450,
        },
      ],
    };
    expect(() => segmentFloorPlanWalls(missingWallPlan)).toThrow(
      /references missing wall/,
    );
  });

  it('returns identical generalized output for repeated input', () => {
    const openings = [
      door({ id: 'door_a', offset: 1000 }),
      windowOpening({ id: 'window_b', offset: 6000 }),
    ];
    expect(segmentWall(horizontalWall, openings)).toEqual(
      segmentWall(horizontalWall, openings),
    );
  });

  it('segments a reviewed wall opening as a real gap without creating a doorway threshold', () => {
    const result = segmentWall(horizontalWall, [
      windowOpening({
        id: 'opening-pass-through',
        kind: 'wall_opening',
        offset: 2000,
        width: 900,
        sillHeight: 0,
        height: 2100,
      }),
    ]);

    expect(result.openings[0]).toMatchObject({ kind: 'wall_opening' });
    expect(result.doorways).toEqual([]);
    expect(result.solids.map(({ kind }) => kind)).toEqual([
      'side',
      'header',
      'side',
    ]);
  });
});
