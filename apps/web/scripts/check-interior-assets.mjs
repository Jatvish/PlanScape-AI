// Local production-preview smoke check, without browser automation.
// Usage (from apps/web): node scripts/check-interior-assets.mjs http://127.0.0.1:4173/
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const base = new URL(process.argv[2] ?? 'http://127.0.0.1:4173/');
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw new Error('Use a local preview server.');
const lock = JSON.parse(await readFile(new URL('../public/assets/realism/asset-lock.json', import.meta.url), 'utf8'));
const files = lock.assets.flatMap(asset => asset.files);
let bytes = 0;
// Limit concurrency to avoid an artificial loading stress test.
for (let start = 0; start < files.length; start += 4) {
  await Promise.all(files.slice(start, start + 4).map(async file => {
    const response = await fetch(new URL(`assets/realism/${file.path}`, base));
    if (!response.ok) throw new Error(`${file.path}: HTTP ${response.status}`);
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length !== file.bytes || createHash('sha256').update(data).digest('hex') !== file.sha256) {
      throw new Error(`${file.path}: served bytes differ from the asset lock`);
    }
    bytes += data.length;
  }));
}
console.log(`PASS: ${files.length} model/texture/environment files served with matching hashes (${(bytes / 1024 / 1024).toFixed(2)} MiB).`);
