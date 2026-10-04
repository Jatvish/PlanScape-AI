// Development-only importer. The application never contacts Poly Haven.
// Usage: node scripts/import-interior-assets.mjs (from apps/web)
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LUXURY_COLLECTION } from '../src/interiors/luxuryCollection.ts';
import { REFINED_SEATING_BEDS } from '../src/interiors/refinedSeatingBeds.ts';

const root = fileURLToPath(new URL('../public/assets/realism/', import.meta.url));
const models = [
  'GothicBed_01', 'sofa_02', 'sofa_03', 'modern_arm_chair_01',
  'modern_coffee_table_01', 'modern_wooden_cabinet', 'Ottoman_01',
  'wicker_basket_01', 'potted_plant_01',
  ...LUXURY_COLLECTION.filter(asset => asset.provider === 'polyhaven').map(asset => asset.assetId),
  ...REFINED_SEATING_BEDS.filter(asset => asset.provider === 'polyhaven').map(asset => asset.assetId),
];
const headers = { 'User-Agent': 'PlanScape-LocalAssetImport/1.0' };
async function fetchChecked(url) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return response;
}
async function download(directory, relativePath, descriptor) {
  const target = path.resolve(directory, relativePath);
  if (!target.startsWith(path.resolve(directory) + path.sep)) throw new Error('Unsafe asset path');
  const bytes = Buffer.from(await (await fetchChecked(descriptor.url)).arrayBuffer());
  if (createHash('md5').update(bytes).digest('hex') !== descriptor.md5) throw new Error(`Checksum mismatch: ${relativePath}`);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return { path: path.relative(root, target).replaceAll('\\', '/'), bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'), source: descriptor.url };
}
await mkdir(root, { recursive: true });
const previous = JSON.parse(await readFile(path.join(root, 'asset-lock.json'), 'utf8').catch(() => '{"assets":[]}'));
const assets = [...previous.assets];
async function reuse(id) {
  const saved = assets.find(asset => asset.id === id);
  if (!saved) return false;
  for (const file of saved.files) {
    const bytes = await readFile(path.join(root, file.path)).catch(() => null);
    if (!bytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256) return false;
  }
  console.log(`Verified existing ${id}`);
  return true;
}
function record(asset) {
  const index = assets.findIndex(saved => saved.id === asset.id);
  if (index < 0) assets.push(asset); else assets[index] = asset;
}
for (const id of models) {
  if (await reuse(id)) continue;
  const metadata = await (await fetchChecked(`https://api.polyhaven.com/files/${id}`)).json();
  const info = await (await fetchChecked(`https://api.polyhaven.com/info/${id}`)).json();
  const descriptor = metadata.gltf['1k'].gltf;
  const directory = path.join(root, id);
  const files = [await download(directory, `${id}_1k.gltf`, descriptor)];
  for (const [relativePath, file] of Object.entries(descriptor.include)) files.push(await download(directory, relativePath, file));
  record({ id, license: 'CC0-1.0', source: `https://polyhaven.com/a/${id}`, authors: info.authors, files });
  console.log(`Imported ${id}: ${files.reduce((sum, file) => sum + file.bytes, 0)} bytes`);
}
for (const id of ['leather_white', 'denim_fabric_05', 'fine_grained_wood', 'marble_01']) {
  if (await reuse(`material_${id}`)) continue;
  const metadata = await (await fetchChecked(`https://api.polyhaven.com/files/${id}`)).json();
  const info = await (await fetchChecked(`https://api.polyhaven.com/info/${id}`)).json();
  const directory = path.join(root, 'materials', id);
  const files = [];
  for (const [channel, keys] of Object.entries({ diffuse: ['diff', 'Diffuse'], normal: ['nor_gl'], arm: ['arm'] })) {
    const descriptor = keys.map(key => metadata[key]?.['1k']?.jpg).find(Boolean);
    if (!descriptor) throw new Error(`Missing ${channel} for ${id}`);
    files.push(await download(directory, `${channel}.jpg`, descriptor));
  }
  record({ id: `material_${id}`, license: 'CC0-1.0', source: `https://polyhaven.com/a/${id}`, authors: info.authors, files });
  console.log(`Imported PBR material ${id}`);
}
if (!await reuse('studio_small_09')) {
  const hdrMetadata = await (await fetchChecked('https://api.polyhaven.com/files/studio_small_09')).json();
  record({ id: 'studio_small_09', license: 'CC0-1.0', source: 'https://polyhaven.com/a/studio_small_09',
    files: [await download(root, 'studio_small_09_1k.hdr', hdrMetadata.hdri['1k'].hdr)] });
}
await writeFile(path.join(root, 'asset-lock.json'), JSON.stringify({ resolution: '1k', assets }, null, 2) + '\n');
