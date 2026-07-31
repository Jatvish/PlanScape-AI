import { describe, expect, it } from 'vitest';

import { sampleApartment, samplePlayerSpawn } from '../fixtures/sampleApartment';
import { validatePlayerSpawn } from './playerSpawn';

describe('validatePlayerSpawn', () => {
  it('accepts the fixture spawn with capsule clearance inside the living room', () => {
    expect(validatePlayerSpawn(sampleApartment, samplePlayerSpawn, 350)).toEqual({
      headingRadians: Math.PI,
      worldFloorPosition: [3, 0, 3.5],
    });
  });

  it('rejects a spawn outside its referenced room', () => {
    expect(() =>
      validatePlayerSpawn(
        sampleApartment,
        { ...samplePlayerSpawn, point: [3000, 6000] },
        350,
      ),
    ).toThrow(/strictly inside/);
  });

  it('rejects a spawn without sufficient wall clearance', () => {
    expect(() =>
      validatePlayerSpawn(
        sampleApartment,
        { ...samplePlayerSpawn, point: [300, 300] },
        350,
      ),
    ).toThrow(/wall clearance/);
  });
});
