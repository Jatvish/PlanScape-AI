// CPU-only geometry audit; no browser, GPU, or network required.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Box3, PerspectiveCamera, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const root = fileURLToPath(new URL('../public/assets/realism/', import.meta.url));
const lock = JSON.parse(await readFile(path.join(root, 'asset-lock.json'), 'utf8'));
// FileLoader's data-URI progress notifications need this in Node.
globalThis.ProgressEvent ??= class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
const report = [];
const snapshots = [];
for (const asset of lock.assets) {
  const model = asset.files.find(file => file.path.endsWith('.gltf'));
  if (!model) continue;
  const document = JSON.parse(await readFile(path.join(root, model.path), 'utf8'));
  for (const buffer of document.buffers) {
    const bytes = await readFile(path.resolve(root, path.dirname(model.path), buffer.uri));
    buffer.uri = `data:application/octet-stream;base64,${bytes.toString('base64')}`;
  }
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'CPU_AUDIT', loadTexture: () => Promise.resolve(new Texture()) }));
  const gltf = await loader.parseAsync(JSON.stringify(document), '');
  const box = new Box3().setFromObject(gltf.scene, true);
  const size = box.getSize(new Vector3());
  let triangles = 0;
  let upperZ = 0;
  let upperCount = 0;
  gltf.scene.traverse(node => {
    if (node.isMesh) {
      triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
      const vertices = node.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        const point = new Vector3().fromBufferAttribute(vertices, i).applyMatrix4(node.matrixWorld);
        if (point.y > box.min.y + size.y * 0.8) { upperZ += point.z; upperCount++; }
      }
    }
  });
  report.push({ id: asset.id, min: box.min.toArray(), max: box.max.toArray(),
    boundsMm: { width: Math.round(size.x * 1000), depth: Math.round(size.z * 1000), height: Math.round(size.y * 1000) },
    triangles, upperMeanZ: upperZ / upperCount, materials: document.materials.map(material => material.name) });
  if (process.argv.includes('--snapshots')) {
    const centre = box.getCenter(new Vector3());
    const largest = Math.max(size.x, size.y, size.z);
    const yaw = ['GothicBed_01', 'sofa_02', 'sofa_03', 'GlamVelvetSofa', 'Sofa_01', 'modern_arm_chair_01', 'modern_wooden_cabinet', 'mid_century_lounge_chair', 'ArmChair_01', 'dining_chair_02', 'chinese_console_table', 'chinese_cabinet', 'chinese_commode', 'ClassicNightstand_01', 'ornate_mirror_01'].includes(asset.id) ? Math.PI
      : asset.id === 'modern_coffee_table_01' ? Math.PI / 2 : 0;
    const camera = new PerspectiveCamera(32, 1.4, 0.1, 20);
    camera.position.set(0.72, 0.78, -3.35);
    camera.lookAt(0, 0.08, 0);
    camera.updateMatrixWorld();
    const light = new Vector3(-2, 4, -3).normalize();
    const faces = [];
    gltf.scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      const geometry = mesh.geometry;
      const vertices = geometry.attributes.position;
      const index = geometry.index;
      for (let i = 0; i < (index?.count ?? vertices.count); i += 3) {
        const points = [0, 1, 2].map(j => new Vector3().fromBufferAttribute(vertices, index ? index.getX(i + j) : i + j)
          .applyMatrix4(mesh.matrixWorld).sub(centre).applyAxisAngle(new Vector3(0, 1, 0), yaw).multiplyScalar(1.45 / largest));
        const normal = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();
        const shade = Math.round(100 + 120 * Math.abs(normal.dot(light)));
        const projected = points.map(point => point.project(camera));
        faces.push({ z: projected.reduce((sum, p) => sum + p.z, 0), svg: `<polygon points="${projected.map(p => `${(p.x * 190 + 210).toFixed(1)},${(-p.y * 135 + 160).toFixed(1)}`).join(' ')}" fill="rgb(${shade},${shade},${shade})"/>` });
      }
    });
    snapshots.push(`<g transform="translate(${(snapshots.length % 3) * 420},${Math.floor(snapshots.length / 3) * 320})"><rect width="420" height="320" fill="#26332f"/>${faces.sort((a, b) => b.z - a.z).map(face => face.svg).join('')}<text x="12" y="300" fill="white" font-size="16">${asset.id}</text></g>`);
  }
}
await writeFile(path.join(root, 'geometry-audit.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (snapshots.length) {
  const output = fileURLToPath(new URL('../../../.tmp/asset-review/', import.meta.url));
  await mkdir(output, { recursive: true });
  await writeFile(path.join(output, 'geometry-contact-sheet.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="1260" height="${Math.ceil(snapshots.length / 3) * 320}">${snapshots.join('')}</svg>`);
}
