import { DataTexture, LinearFilter, RGBAFormat } from 'three';

/** A tiny soft ground cue avoids redrawing all apartment light-depth maps for
 * every moving bone. It is an approximate contact shadow, not a light simulation. */
export function createAvatarContactShadow(): DataTexture {
  const size = 32, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const radiusSquared = ((x + 0.5) / size * 2 - 1) ** 2 + ((y + 0.5) / size * 2 - 1) ** 2;
    data[(y * size + x) * 4 + 3] = Math.round(220 * Math.max(0, 1 - radiusSquared) ** 2);
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.magFilter = LinearFilter; texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
