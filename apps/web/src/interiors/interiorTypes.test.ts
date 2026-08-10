import { describe, expect, it } from 'vitest';

import {
  createFurnitureItem,
  getFurnitureCatalogEntry,
  nextFurnitureId,
  parseFurnitureItems,
} from './interiorTypes';

describe('interior furniture domain', () => {
  it('uses deterministic millimetre catalogue bounds', () => {
    expect(getFurnitureCatalogEntry('double_bed').defaultBounds).toEqual({
      width: 1600,
      depth: 2000,
      height: 650,
    });
  });

  it('generates stable monotonic IDs and non-colliding items', () => {
    const first = createFurnitureItem('chair', [1200, 900], []);
    const second = createFurnitureItem('table', [2000, 900], [first]);
    expect(first).toMatchObject({
      id: 'furniture-001',
      playerCollision: false,
      position: [1200, 900],
      rotationDegrees: 0,
    });
    expect(nextFurnitureId([second])).toBe('furniture-003');
  });

  it('round-trips valid furniture and rejects unsafe dimensions', () => {
    const chair = createFurnitureItem('chair', [1200, 900], []);
    expect(parseFurnitureItems(JSON.parse(JSON.stringify([chair])))).toEqual([chair]);
    expect(() => parseFurnitureItems([
      { ...chair, bounds: { ...chair.bounds, width: 0 } },
    ])).toThrow(/greater than zero/);
  });

  it('rejects duplicate IDs and future collision modes at the file boundary', () => {
    const chair = createFurnitureItem('chair', [0, 0], []);
    expect(() => parseFurnitureItems([chair, chair])).toThrow(/unique ID/);
    expect(() => parseFurnitureItems([{ ...chair, playerCollision: true }])).toThrow(/non-colliding/);
  });
});
