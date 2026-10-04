import { Color } from 'three';
import { getWallFinishDesign, type WallFinishId } from './wallFinishTypes';

export interface WallSurfaceRecipe {
  readonly texture: string | null;
  readonly sizeMm: readonly [number, number];
  readonly tint: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly normalStrength: number;
}

export function wallSurfaceRecipe(id: WallFinishId): WallSurfaceRecipe {
  const design = getWallFinishDesign(id);
  const wood = design.pattern === 'wood' || design.pattern === 'fluted';
  const texture = wood ? (/walnut|smoked|charred|teak/.test(id) ? 'Wood048' : 'Wood049')
    : id === 'travertine_slab' || id === 'terracotta_texture' ? 'Travertine001'
    : design.pattern === 'marble' ? (id === 'black_marble' ? 'Marble021' : id === 'white_marble' ? 'Marble006' : 'Marble012')
    : id === 'polished_concrete' ? 'Concrete034' : null;
  return { texture, sizeMm: wood ? [550, 1600] : design.pattern === 'solid' ? [600, 600] : [1800, 1800],
    tint: wood ? id === 'charred_timber_relief' ? '#535854' : id === 'smoked_oak_panels' ? '#b89e86' : '#ffffff'
      : texture ? id === 'black_marble' || id === 'white_marble' || id === 'travertine_slab'
      ? '#ffffff' : design.primary : '#ffffff',
    roughness: design.pattern === 'marble' ? 0.24 : design.pattern === 'metal' ? 0.34 : wood ? 0.57 : design.pattern === 'solid' ? 0.77 : 0.85,
    metalness: design.pattern === 'metal' ? 0.8 : 0,
    normalStrength: design.pattern === 'solid' ? 0.12 : design.pattern === 'linen' ? 0.3 : wood ? 0.18 : 0.12 };
}

/** Wall-local UVs retain real pattern size and continuity across clipped apertures. */
export function wallSurfaceUV(width: number, height: number, uStartMm: number, vStartMm: number, sizeMm: readonly [number, number]) {
  return { repeat: [width * 1000 / sizeMm[0], height * 1000 / sizeMm[1]] as const,
    offset: [uStartMm / sizeMm[0], vStartMm / sizeMm[1]] as const };
}

function hash(x: number, y: number) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Original deterministic surface maps. Paint has microtexture, not drawn veins. */
export function createProceduralWallMaps(id: WallFinishId, size = 128) {
  const d = getWallFinishDesign(id);
  const primary = new Color(d.primary).getRGB({ r: 0, g: 0, b: 0 }, 'srgb');
  const secondary = new Color(d.secondary).getRGB({ r: 0, g: 0, b: 0 }, 'srgb');
  const color = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4), roughness = new Uint8Array(size * size * 4);
  const heightAt = (x: number, y: number) => {
    const u = ((x + size) % size) / size, v = ((y + size) % size) / size;
    if (d.pattern === 'linen') return (Math.sin(u * Math.PI * 64) + Math.sin(v * Math.PI * 64)) * 0.24 + hash(x, y) * 0.12;
    return hash((x + size) % size, (y + size) % size) * (d.pattern === 'plaster' ? 0.32 : 0.15);
  };
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const i = (y * size + x) * 4, u = x / size, v = y / size, noise = hash(x, y);
    let blend = 0;
    if (d.pattern === 'plaster') blend = 0.12 + Math.sin(u * Math.PI * 2) * Math.cos(v * Math.PI * 2) * 0.07 + noise * 0.06;
    if (d.pattern === 'geometric') blend = Math.abs(((u + v) * 4) % 1 - 0.5) < 0.025 ? 1 : 0;
    if (d.pattern === 'quilted') blend = Math.min(Math.abs(((u + v) * 4) % 1 - 0.5), Math.abs(((u - v + 2) * 4) % 1 - 0.5)) < 0.015 ? 0.8 : 0;
    if (d.pattern === 'botanical') blend = Math.pow(Math.sin(u * Math.PI * 4 + Math.sin(v * Math.PI * 2)), 12) * Math.pow(Math.cos(v * Math.PI * 6), 2) * 0.6;
    if (d.pattern === 'metal') blend = 0.2 + noise * 0.04;
    const variation = d.pattern === 'solid' ? 0.987 + noise * 0.02 : 0.98 + noise * 0.04;
    color[i] = Math.round((primary.r * (1 - blend) + secondary.r * blend) * variation * 255);
    color[i + 1] = Math.round((primary.g * (1 - blend) + secondary.g * blend) * variation * 255);
    color[i + 2] = Math.round((primary.b * (1 - blend) + secondary.b * blend) * variation * 255);
    const nx = (heightAt(x - 1, y) - heightAt(x + 1, y)) * 0.6;
    const ny = (heightAt(x, y - 1) - heightAt(x, y + 1)) * 0.6;
    const length = Math.hypot(nx, ny, 1);
    normal[i] = Math.round((nx / length * 0.5 + 0.5) * 255);
    normal[i + 1] = Math.round((ny / length * 0.5 + 0.5) * 255);
    normal[i + 2] = Math.round((1 / length * 0.5 + 0.5) * 255);
    roughness[i] = roughness[i + 1] = roughness[i + 2] = Math.round(190 + noise * 45);
    color[i + 3] = normal[i + 3] = roughness[i + 3] = 255;
  }
  return { color, normal, roughness, size };
}
