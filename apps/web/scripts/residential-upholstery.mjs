// Offline deterministic cloth panels, using the existing authored upholstery construction.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

export function upholsteredGeometry(w, h, d, radius, loft = .018, folded = true) {
  const sizes = [w, h, d], positions = [], uvs = [], indices = [];
  const inner = sizes.map(size => size / 2 - radius);
  for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    const na = Math.max(10, Math.ceil(sizes[a] * 22)), nb = Math.max(10, Math.ceil(sizes[b] * 22));
    const first = positions.length / 3;
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const p = [0, 0, 0]; p[axis] = sign * sizes[axis] / 2;
      p[a] = (i / na - .5) * sizes[a]; p[b] = (j / nb - .5) * sizes[b];
      const core = p.map((v, k) => Math.max(-inner[k], Math.min(inner[k], v)));
      const offset = p.map((v, k) => v - core[k]), length = Math.hypot(...offset);
      const rounded = core.map((v, k) => v + offset[k] / length * radius);
      const x = rounded[0], z = rounded[2];
      const fx = Math.max(0, 1 - (2 * x / w) ** 2), fz = Math.max(0, 1 - (2 * z / d) ** 2);
      // Inflate broad cushion faces, retaining a subtly pinched sewn edge.
      const top = rounded[1] / (h / 2);
      rounded[1] += top * loft * fx * fz;
      if (folded) {
        const edgeX = Math.exp(-(((Math.abs(x) - w * .39) / .065) ** 2));
        const edgeZ = Math.exp(-(((Math.abs(z) - d * .39) / .06) ** 2));
        rounded[1] += Math.abs(top) * .0038 * (edgeX * Math.sin(z * 63) + edgeZ * Math.sin(x * 57)) * Math.min(1, fx + fz);
        // Short fan folds near the stitched corners, fading into the centre.
        const corner=Math.exp(-(((Math.abs(x)-w*.37)/.10)**2+((Math.abs(z)-d*.37)/.10)**2));
        rounded[1] += Math.abs(top)*.005*corner*Math.sin((Math.abs(x)+Math.abs(z))*95);
      }
      positions.push(...rounded);
      // Physical repeat: one scan tile per 0.18 m of cloth, not one per object.
      uvs.push(p[a] / .18, p[b] / .18);
      if (i < na && j < nb) {
        const q = first + j * (na + 1) + i, next = q + na + 1;
        if (sign > 0) indices.push(q, q + 1, next, q + 1, next + 1, next);
        else indices.push(q, next, q + 1, q + 1, next, next + 1);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2)); geo.setIndex(indices); geo.computeVertexNormals();
  // Analytic rounded normals on panel joins remove seams in the six-face mesh.
  const normals = geo.attributes.normal;
  for (let i = 0; i < normals.count; i++) {
    const p = positions.slice(i * 3, i * 3 + 3);
    const n = new Vector3(...p.map((v, k) => v - Math.max(-inner[k], Math.min(inner[k], v)))).normalize();
    const outside = p.filter((v, k) => Math.abs(v) > inner[k] + .0001).length;
    if (outside > 1) normals.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}
