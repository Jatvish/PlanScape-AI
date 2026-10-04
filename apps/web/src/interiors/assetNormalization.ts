import { Box3, Group, Mesh, Vector3, type Object3D } from 'three';

/** A private scene graph with shared immutable GPU resources. Parent furniture
 * scale supplies editable mm bounds. No source plan or cached asset is changed. */
export function normalizeInteriorAsset(source: Object3D, yaw: number, shadows: boolean): Group {
  const oriented = new Group();
  oriented.rotation.y = yaw;
  oriented.add(source.clone(true));
  const normalized = new Group();
  normalized.add(oriented);
  const bounds = new Box3().setFromObject(normalized, true);
  const size = bounds.getSize(new Vector3());
  if (![size.x, size.y, size.z].every(value => Number.isFinite(value) && value > 0.000001)) {
    throw new Error('Furniture model has invalid physical bounds.');
  }
  const centre = bounds.getCenter(new Vector3());
  normalized.scale.set(1 / size.x, 1 / size.y, 1 / size.z);
  normalized.position.set(-centre.x / size.x, -bounds.min.y / size.y, -centre.z / size.z);
  normalized.traverse(node => {
    if (node instanceof Mesh) {
      node.castShadow = shadows;
      node.receiveShadow = shadows;
    }
  });
  normalized.updateMatrixWorld(true);
  return normalized;
}
