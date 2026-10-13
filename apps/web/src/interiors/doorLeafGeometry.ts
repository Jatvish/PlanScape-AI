import type { DoorDesignId } from './doorDesignTypes';
import { BoxGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface DoorDetailBox {
  readonly id: string;
  readonly dimensions: [number, number, number];
  readonly position: [number, number, number];
  readonly material: 'leaf' | 'hardware' | 'recess';
}

/** Batch each material's details; keep front/back grain in leaf-local UV space. */
export function createDoorDetailMesh(parts: readonly DoorDetailBox[], material: DoorDetailBox['material'], width: number, height: number) {
  const geometries = parts.filter(part => part.material === material).map(part => {
    const geometry = new BoxGeometry(...part.dimensions);
    geometry.translate(...part.position);
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) if (Math.abs(normal.getZ(i)) > 0.9) {
      uv.setXY(i, (position.getX(i) + width / 2) / width, (position.getY(i) + height / 2) / height);
    }
    return geometry;
  });
  if (!geometries.length) return null;
  const merged = mergeGeometries(geometries);
  geometries.forEach(geometry => geometry.dispose());
  return merged;
}

/** Decorative, leaf-local details; never structural apertures or colliders. */
export function createDoorLeafDetails(dimensions: readonly [number, number, number], designId: DoorDesignId | null): readonly DoorDetailBox[] {
  const [w, h, d] = dimensions;
  if (dimensions.some(v => !Number.isFinite(v) || v <= 0)) throw new RangeError('Door leaf dimensions must be positive and finite.');
  const details: DoorDetailBox[] = [];
  const add = (id: string, size: [number, number, number], position: [number, number, number], material: DoorDetailBox['material']) => {
    details.push({ id, dimensions: size, position, material });
  };
  const margin = Math.min(0.09, w * 0.12), trim = Math.min(0.014, w * 0.02);
  for (const side of [-1, 1]) {
    const face = side * (d / 2 + 0.002);
    if (designId === 'walnut-panel') {
      for (const [index, centre] of [-h * 0.23, h * 0.23].entries()) {
        const pw = w - 2 * margin, ph = h * 0.38;
        add(`panel:${side}:${index}`, [pw, ph, 0.003], [0, centre, face], 'recess');
        for (const edge of [-1, 1]) {
          add(`stile:${side}:${index}:${edge}`, [trim, ph, 0.006], [edge * pw / 2, centre, face], 'leaf');
          add(`rail:${side}:${index}:${edge}`, [pw, trim, 0.006], [0, centre + edge * ph / 2, face], 'leaf');
        }
      }
    } else if (designId === 'oak-slat') {
      const count = Math.max(3, Math.min(18, Math.round(w / 0.055)));
      const span = w - 2 * margin, pitch = span / count;
      for (let i = 0; i < count; i++) add(`flute:${side}:${i}`, [pitch * 0.82, h * 0.88, 0.006],
        [-span / 2 + (i + 0.5) * pitch, 0, face], 'leaf');
    } else if (designId === 'charcoal-modern') {
      for (const [i, y] of [-0.25, 0, 0.25].entries()) add(`groove:${side}:${i}`, [w * 0.8, Math.min(0.004, h * 0.004), 0.002], [0, y * h, face], 'recess');
    } else if (designId === 'ivory-lacquer') {
      const pw = w * 0.72, ph = h * 0.82;
      for (const edge of [-1, 1]) {
        add(`border-v:${side}:${edge}`, [trim, ph, 0.004], [edge * pw / 2, 0, face], 'leaf');
        add(`border-h:${side}:${edge}`, [pw, trim, 0.004], [0, edge * ph / 2, face], 'leaf');
      }
    }
    // One consistent handle set on each face; both share the same latch height.
    const hx = w / 2 - Math.min(0.07, w * 0.16), hy = Math.min(0, 1 - h / 2);
    const rose = Math.min(0.046, w * 0.1, h * 0.1);
    add(`rose:${side}`, [rose, rose, 0.008], [hx, hy, side * (d / 2 + 0.004)], 'hardware');
    // Seat the rose on the leaf and connect it to the lever; both were floating.
    add(`handle-neck:${side}`, [rose * 0.28, rose * 0.28, 0.030], [hx, hy, side * (d / 2 + 0.022)], 'hardware');
    const length = Math.min(0.11, w * 0.24);
    add(`lever:${side}`, [length, rose * 0.24, 0.015], [hx - length / 2 + rose * 0.2, hy, side * (d / 2 + 0.035)], 'hardware');
    for (const [i, y] of [-0.32, 0.32].entries()) add(`hinge:${side}:${i}`,
      [Math.min(0.013, w * 0.03), h * 0.035, 0.012], [-w / 2 + 0.003, y * h, side * d / 2], 'hardware');
  }
  return details;
}
