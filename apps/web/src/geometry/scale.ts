export const MILLIMETRES_PER_WORLD_UNIT = 1000;

/** Convert canonical domain millimetres to Three.js world units (metres). */
export function mmToWorld(millimetres: number): number {
  if (!Number.isFinite(millimetres)) {
    throw new TypeError('Millimetre values must be finite.');
  }

  return millimetres / MILLIMETRES_PER_WORLD_UNIT;
}

/** Convert a finite Three.js world coordinate back to canonical millimetres. */
export function worldToMm(worldUnits: number): number {
  if (!Number.isFinite(worldUnits)) {
    throw new TypeError('World-unit values must be finite.');
  }

  return worldUnits * MILLIMETRES_PER_WORLD_UNIT;
}
