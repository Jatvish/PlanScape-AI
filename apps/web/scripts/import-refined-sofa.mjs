// Reproducible, development-only import. No asset-service request at runtime.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/assets/realism/', import.meta.url));
const id = 'GlamVelvetSofa';
const commit = 'f36bfdabd1031c3cf6689a50570b8cdf3678b49c';
const base = `https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/${commit}/Models/${id}/`;
const source = `https://github.com/KhronosGroup/glTF-Sample-Assets/blob/${commit}/Models/${id}/README.md`;
const directory = path.join(root, id);
const lock = JSON.parse(await readFile(path.join(root, 'asset-lock.json'), 'utf8'));
const files = [];
async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Asset request failed: ${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}
async function save(relative, bytes, url) {
  const target = path.resolve(directory, relative);
  if (!target.startsWith(directory + path.sep)) throw new Error('Unsafe asset path');
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
  files.push({ path: `${id}/${relative}`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), source: url });
}
const document = JSON.parse(await fetchBytes(`${base}glTF/${id}.gltf`));
const champagne = document.materials.findIndex(material => material.name === 'GlamVelvetSofa_fabric_champagne');
if (champagne < 0) throw new Error('Fixed champagne material missing');
for (const mesh of document.meshes) for (const primitive of mesh.primitives) {
  if (document.materials[primitive.material].name.startsWith('GlamVelvetSofa_fabric_')) primitive.material = champagne;
}
for (const dependency of [...document.buffers, ...document.images]) {
  if (!dependency.uri || /^(data:|https?:|\/|[A-Za-z]:)/.test(dependency.uri)) throw new Error('Unexpected dependency URI');
  await save(dependency.uri, await fetchBytes(`${base}glTF/${dependency.uri}`), `${base}glTF/${dependency.uri}`);
}
// The apartment supplies its own lighting: avoid instantiating the demo's light
// once per sofa. Keep the product geometry, UVs, AO, normal, sheen and specular.
for (const scene of document.scenes) scene.nodes = scene.nodes.filter(index => !document.nodes[index].extensions?.KHR_lights_punctual);
delete document.extensions?.KHR_lights_punctual;
document.extensionsUsed = document.extensionsUsed.filter(name => name !== 'KHR_lights_punctual');
document.asset.extras = { source, license: 'CC-BY-4.0', author: 'Wayfair, LLC / Eric Chadwick', changes: 'Demo light removed; original champagne variant selected instead of default navy; dimensions normalized per instance.' };
await save(`${id}_1k.gltf`, Buffer.from(JSON.stringify(document)), `${base}glTF/${id}.gltf`);
await save('SOURCE_README.md', await fetchBytes(`${base}README.md`), `${base}README.md`);
await save('LICENSE.txt', await fetchBytes('https://creativecommons.org/licenses/by/4.0/legalcode.txt'), 'https://creativecommons.org/licenses/by/4.0/legalcode.txt');
const record = { id, license: 'CC-BY-4.0', source, authors: { 'Wayfair, LLC': 'Copyright 2021', 'Eric Chadwick': 'Model and material authoring' }, changes: document.asset.extras.changes, files };
const index = lock.assets.findIndex(entry => entry.id === id);
if (index < 0) lock.assets.push(record); else lock.assets[index] = record;
await writeFile(path.join(root, 'asset-lock.json'), JSON.stringify(lock, null, 2) + '\n');
console.log(`Imported ${id}: ${files.reduce((sum, file) => sum + file.bytes, 0)} bytes, CC BY 4.0`);
