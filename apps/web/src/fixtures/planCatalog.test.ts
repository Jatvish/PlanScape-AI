import { describe, expect, it } from 'vitest';

import { goldenApartment } from './goldenApartment';
import { DEFAULT_PLAN_ID, PLAN_CATALOG } from './planCatalog';
import { sampleApartment } from './sampleApartment';

describe('plan catalog', () => {
  it('defaults to the validated golden plan', () => {
    expect(DEFAULT_PLAN_ID).toBe('golden');
    expect(PLAN_CATALOG[DEFAULT_PLAN_ID].floorPlan).toBe(goldenApartment);
  });

  it('keeps sample and golden plans as independent normalized inputs', () => {
    expect(PLAN_CATALOG.sample.floorPlan).toBe(sampleApartment);
    expect(PLAN_CATALOG.golden.floorPlan).toBe(goldenApartment);
    expect(PLAN_CATALOG.sample.floorPlan).not.toBe(
      PLAN_CATALOG.golden.floorPlan,
    );
  });

  it('provides finite positive bounds for both selectable plans', () => {
    for (const entry of Object.values(PLAN_CATALOG)) {
      expect(entry.bounds.width).toBeGreaterThan(0);
      expect(entry.bounds.depth).toBeGreaterThan(0);
      expect(Number.isFinite(entry.bounds.width)).toBe(true);
      expect(Number.isFinite(entry.bounds.depth)).toBe(true);
    }
  });

  it('attaches non-authoritative ground only to Golden without changing rooms', () => {
    expect(PLAN_CATALOG.sample.environmentGround).toBeNull();
    expect(PLAN_CATALOG.golden.environmentGround).toMatchObject({
      classification: 'NON_AUTHORITATIVE_ENVIRONMENT_GROUND',
      marginMm: 10000,
      spawnAllowed: false,
    });
    expect(
      PLAN_CATALOG.golden.floorPlan.rooms.some(
        (room) => room.id === PLAN_CATALOG.golden.environmentGround?.id,
      ),
    ).toBe(false);
  });
});
