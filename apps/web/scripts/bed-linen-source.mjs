// Retain complete source cloth components, including their original UVs/normals.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Mesh, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { selectLinenComponents } from './bed-linen-components.mjs';

export async function loadHeritageLinen(root) {
  globalThis.ProgressEvent ??= class { constructor(type) { this.type = type; } };
  const directory = path.join(root, 'GothicBed_01');
  const document = JSON.parse(await readFile(path.join(directory, 'GothicBed_01_1k.gltf'), 'utf8'));
  for (const buffer of document.buffers) buffer.uri = `data:application/octet-stream;base64,${(await readFile(path.join(directory, buffer.uri))).toString('base64')}`;
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'OFFLINE_GEOMETRY_ONLY', loadTexture: async () => new Texture() }));
  const { scene } = await loader.parseAsync(JSON.stringify(document), '');
  const source = [];
  scene.updateMatrixWorld(true);
  scene.traverse(node => {
    if (!(node instanceof Mesh)) return;
    source.push(node.geometry.clone().applyMatrix4(node.matrixWorld));
  });
  if (source.length !== 1) throw new Error('Source bedding mesh layout changed');
  return selectLinenComponents(source[0]);
}
