import { Box3, InstancedMesh, Matrix4, Mesh, Vector3 } from 'three';
import type { Point2D, Room } from '../domain/floorPlan';
import { isRectangularRoom, roomInteriorPoint } from '../geometry/roomInteriorPoint';
import type { CeilingFeature } from './ceilingTypes';
import { buildPremiumCeiling, DETAILED_FALSE_CEILINGS, DETAILED_FANS, disposePremiumCeiling } from './premiumCeilingGeometry';

interface FanBand { radius: number; top: number }
interface Surface { bounds: Box3; vertices: Float32Array; indices: readonly number[] }
const fanCache = new Map<string, readonly FanBand[]>();
// Keep only a few fitted meshes; numeric edits must not retain unbounded room geometry.
const surfaceCache = new Map<string, readonly Surface[]>();
const BASE_DROP = 0.24;
/** A visual inspection allowance, not a manufacturer specification or safety standard. */
export const FAN_INSPECTION_GAP_MM = 20;

function fanBands(id: CeilingFeature['featureId']): readonly FanBand[] {
  const cached = fanCache.get(id);
  if (cached) return cached;
  const model = buildPremiumCeiling(id, 3, 3, BASE_DROP);
  model.updateMatrixWorld(true);
  const rotor: FanBand = { radius: 0, top: -Infinity };
  const body: FanBand = { radius: 0, top: -Infinity };
  const point = new Vector3(); const instance = new Matrix4(); const world = new Matrix4();
  model.traverse(object => {
    if (!(object instanceof Mesh) || ['ceiling-mount', 'bell-canopy', 'downrod'].includes(object.name)) return;
    let parent = object.parent;
    while (parent && parent.name !== 'rotor') parent = parent.parent;
    const band = parent ? rotor : body;
    const vertices = object.geometry.getAttribute('position');
    const count = object instanceof InstancedMesh ? object.count : 1;
    for (let i = 0; i < count; i++) {
      if (object instanceof InstancedMesh) { object.getMatrixAt(i, instance); world.multiplyMatrices(object.matrixWorld, instance); }
      else world.copy(object.matrixWorld);
      for (let j = 0; j < vertices.count; j++) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(world);
        band.radius = Math.max(band.radius, Math.hypot(point.x, point.z));
        band.top = Math.max(band.top, point.y);
      }
    }
  });
  disposePremiumCeiling(model);
  const bands = [rotor, body]; fanCache.set(id, bands); return bands;
}

function surfaces(feature: CeilingFeature, width: number, depth: number): readonly Surface[] {
  const key = `${feature.featureId}:${width}:${depth}:${feature.dropMm}:${feature.rotationDegrees ?? 0}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;
  const model = buildPremiumCeiling(feature.featureId, width, depth, feature.dropMm / 1000);
  model.rotation.y = -(feature.rotationDegrees ?? 0) * Math.PI / 180;
  model.updateMatrixWorld(true);
  const result: Surface[] = []; const point = new Vector3();
  model.traverse(object => {
    if (!(object instanceof Mesh)) return;
    const source = object.geometry.getAttribute('position');
    const vertices = new Float32Array(source.count * 3);
    for (let i = 0; i < source.count; i++) {
      point.fromBufferAttribute(source, i).applyMatrix4(object.matrixWorld);
      vertices.set([point.x, point.y, point.z], i * 3);
    }
    const index = object.geometry.index;
    const indices = Array.from({ length: index?.count ?? source.count }, (_, i) => index ? index.getX(i) : i);
    result.push({ bounds: new Box3().setFromObject(object), vertices, indices });
  });
  disposePremiumCeiling(model);
  if (surfaceCache.size >= 8) surfaceCache.delete(surfaceCache.keys().next().value!);
  surfaceCache.set(key, result); return result;
}

function segmentDistanceSquared(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax; const dz = bz - az; const squared = dx * dx + dz * dz;
  const t = squared === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / squared));
  return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2;
}

function intersectsDisk(x: number, z: number, radius: number, v: Float32Array, a: number, b: number, c: number): boolean {
  const ax = v[a]; const az = v[a + 2]; const bx = v[b]; const bz = v[b + 2]; const cx = v[c]; const cz = v[c + 2];
  const cross = (px: number, pz: number, qx: number, qz: number) => (qx - px) * (z - pz) - (qz - pz) * (x - px);
  const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  // Degenerate horizontal projections (vertical faces) are handled as segments.
  if (Math.abs(area) > 1e-12) {
    const signs = [cross(ax, az, bx, bz), cross(bx, bz, cx, cz), cross(cx, cz, ax, az)];
    if (signs.every(value => value >= 0) || signs.every(value => value <= 0)) return true;
  }
  return Math.min(segmentDistanceSquared(x, z, ax, az, bx, bz), segmentDistanceSquared(x, z, bx, bz, cx, cz),
    segmentDistanceSquared(x, z, cx, cz, ax, az)) <= radius * radius;
}

/** Conservative swept blade/body envelopes against the rendered decorative relief.
 * Excludes canopy/rod attachment, uses local mesh bounds for height, and never changes placement.
 * A missing warning is not a certified collision/safety check. Legacy ceilings return unknown. */
export function fanFalseCeilingClearance(fan: CeilingFeature, pointMm: Point2D, ceiling: CeilingFeature, fittedRoom: Room): {
  readonly gapMm: number; readonly suggestedDropMm: number;
} | null {
  if (!DETAILED_FANS.some(id => id === fan.featureId) || !DETAILED_FALSE_CEILINGS.some(id => id === ceiling.featureId)
    || !isRectangularRoom(fittedRoom)) return null;
  const xs = fittedRoom.polygon.map(p => p[0]); const zs = fittedRoom.polygon.map(p => p[1]);
  const centre = roomInteriorPoint(fittedRoom);
  const x = (pointMm[0] - centre[0]) / 1000; const z = (pointMm[1] - centre[1]) / 1000;
  const physicalDrop = Math.max(fan.dropMm / 1000, BASE_DROP);
  const relief = surfaces(ceiling, (Math.max(...xs) - Math.min(...xs)) / 1000, (Math.max(...zs) - Math.min(...zs)) / 1000);
  let gap = Infinity;
  for (const band of fanBands(fan.featureId)) {
    let underside = Infinity;
    for (const surface of relief) {
      const bounds = surface.bounds;
      if (bounds.min.y >= underside || Math.hypot(Math.max(bounds.min.x - x, 0, x - bounds.max.x),
        Math.max(bounds.min.z - z, 0, z - bounds.max.z)) > band.radius) continue;
      const { vertices: v, indices } = surface;
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] * 3; const b = indices[i + 1] * 3; const c = indices[i + 2] * 3;
        const bottom = Math.min(v[a + 1], v[b + 1], v[c + 1]);
        if (bottom < underside && intersectsDisk(x, z, band.radius, v, a, b, c)) underside = bottom;
      }
    }
    gap = Math.min(gap, underside - (band.top - physicalDrop + BASE_DROP));
  }
  if (!Number.isFinite(gap)) return null;
  const gapMm = gap * 1000;
  return { gapMm, suggestedDropMm: Math.ceil((physicalDrop * 1000 + Math.max(0, FAN_INSPECTION_GAP_MM - gapMm)) / 10) * 10 };
}
