import { describe, expect, it } from 'vitest';

import {
  MILLIMETRES_PER_WORLD_UNIT,
  mmToWorld,
  worldToMm,
} from './scale';

describe('millimetre to world conversion', () => {
  it('defines one world unit as one metre', () => {
    expect(MILLIMETRES_PER_WORLD_UNIT).toBe(1000);
    expect(mmToWorld(1000)).toBe(1);
    expect(mmToWorld(5000)).toBe(5);
  });

  it('preserves valid negative elevations', () => {
    expect(mmToWorld(-250)).toBe(-0.25);
  });

  it('converts finite world clicks back to canonical millimetres', () => {
    expect(worldToMm(1)).toBe(1000);
    expect(worldToMm(-0.25)).toBe(-250);
  });

  it('rejects non-finite values', () => {
    expect(() => mmToWorld(Number.NaN)).toThrow(TypeError);
    expect(() => worldToMm(Number.POSITIVE_INFINITY)).toThrow(TypeError);
  });
});
