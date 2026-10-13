// Offline decorative cloth authoring. Sample the actual source duvet so an
// added quilt follows its folds instead of hovering as a rigid cushion.
import { Box3, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';

export function drapedBedTextile(support, { width, depth, centerZ, thickness }) {
  support.updateWorldMatrix(true, false);
  const probe = new Mesh(support.geometry, new MeshBasicMaterial({ side: DoubleSide }));
  probe.matrixAutoUpdate = false;
  probe.matrix.copy(support.matrixWorld);
  probe.updateMatrixWorld(true);
  const ray = new Raycaster(), ceiling = new Box3().setFromObject(probe).max.y + 1;
  function surfaceY(x, z) {
    ray.set(new Vector3(x, ceiling, z), new Vector3(0, -1, 0));
    const hit = ray.intersectObject(probe)[0];
    if (!hit) throw new Error(`Quilt extends outside source duvet at ${x}, ${z}`);
    return hit.point.y;
  }
  function topPoint(x, z) {
    const ripple = .0015 * Math.sin(x * 21 + z * 13) * Math.sin(z * 27);
    return [x, surfaceY(x, z) + .0015 + thickness + ripple, z];
  }
  const columns = 64, rows = 24, count = (columns + 1) * (rows + 1);
  const positions = [], uvs = [], indices = [];
  for (let layer = 0; layer < 2; layer++) for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
    const x = -width / 2 + width * column / columns, z = centerZ - depth / 2 + depth * row / rows;
    const top = topPoint(x, z);
    positions.push(x, layer === 0 ? top[1] : surfaceY(x, z) + .0015, z);
    // Metre-based UVs retain similar woven texture scale on both designs.
    uvs.push(x * 3, z * 3);
  }
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const a = row * (columns + 1) + column, b = a + 1, c = a + columns + 1, d = c + 1;
    indices.push(a, c, b, b, c, d, a + count, b + count, c + count, b + count, d + count, c + count);
  }
  const perimeter = [];
  for (let column = 0; column <= columns; column++) perimeter.push(column);
  for (let row = 1; row <= rows; row++) perimeter.push(row * (columns + 1) + columns);
  for (let column = columns - 1; column >= 0; column--) perimeter.push(rows * (columns + 1) + column);
  for (let row = rows - 1; row > 0; row--) perimeter.push(row * (columns + 1));
  for (let i = 0; i < perimeter.length; i++) {
    const a = perimeter[i], b = perimeter[(i + 1) % perimeter.length];
    indices.push(a, b, a + count, b, b + count, a + count);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  probe.material.dispose();
  return { geometry, topPoint };
}
