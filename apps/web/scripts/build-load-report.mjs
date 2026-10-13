import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export const OPTIONAL_FEATURES = [
  'src/app/EvidenceWorkspace.tsx', 'src/building/BuildingWorkspace.tsx',
  'src/interiors/InteriorsPanel.tsx', 'src/physics/PlanWalkthrough.tsx',
  'src/controls/WalkingAvatar.tsx',
];

/** Follow static imports only; shared dependencies and cycles count once. */
export function staticClosure(manifest, entry) {
  const visited = new Set();
  function visit(key) {
    if (visited.has(key)) return;
    if (!manifest[key]) throw new Error(`Missing manifest entry: ${key}`);
    visited.add(key);
    for (const imported of manifest[key].imports ?? []) visit(imported);
  }
  visit(entry);
  return [...visited].sort();
}

export function analyseBuild(manifest, readAsset) {
  const initialKeys = staticClosure(manifest, 'index.html');
  const initialFiles = new Set(initialKeys.map(key => manifest[key].file));
  function sizes(files) {
    return [...new Set(files)].sort().map(file => {
      if (!/^assets\/[\w.-]+\.(js|css)$/.test(file)) throw new Error(`Unsafe asset path: ${file}`);
      const bytes = readAsset(file);
      return { file, bytes: bytes.length, gzipBytes: gzipSync(bytes).length };
    });
  }
  function total(files) {
    const assets = sizes(files);
    return { bytes: assets.reduce((sum, asset) => sum + asset.bytes, 0),
      gzipBytes: assets.reduce((sum, asset) => sum + asset.gzipBytes, 0), assets };
  }
  const features = OPTIONAL_FEATURES.map(entry => {
    if (!manifest[entry]?.isDynamicEntry || initialKeys.includes(entry)) throw new Error(`Feature is eagerly loaded: ${entry}`);
    const files = staticClosure(manifest, entry).map(key => manifest[key].file).filter(file => !initialFiles.has(file));
    return { entry, additionalJavaScript: total(files),
      additionalCss: total((manifest[entry].css ?? []).filter(file => !initialKeys.some(key => manifest[key].css?.includes(file)))) };
  });
  // Fail the audit if Rapier becomes reachable before a walkthrough/Beta request.
  if (initialKeys.some(key => /rapier/i.test(key))) throw new Error('Physics is in the initial import graph.');
  const initialJavaScript = total([...initialFiles]);
  if (initialJavaScript.bytes > 1_800_000 || initialJavaScript.gzipBytes > 500_000) throw new Error('Initial JavaScript exceeds the measured startup budget (1.8 MB / 500 kB gzip).');
  return { scope: 'Production static JavaScript import closure; gzip estimates, not a time-to-load/device benchmark.',
    initialJavaScript, initialCss: total(initialKeys.flatMap(key => manifest[key].css ?? [])),
    allJavaScript: total(Object.values(manifest).map(chunk => chunk.file).filter(file => file.endsWith('.js'))), features };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = resolve('dist');
  const manifest = JSON.parse(readFileSync(resolve(dist, '.vite/manifest.json'), 'utf8'));
  const report = analyseBuild(manifest, file => readFileSync(resolve(dist, file)));
  const baselineIndex = process.argv.indexOf('--baseline');
  if (baselineIndex !== -1) {
    const baseline = readFileSync(resolve(process.argv[baselineIndex + 1]));
    report.baselineJavaScript = { bytes: baseline.length, gzipBytes: gzipSync(baseline).length };
    report.reductionPercent = {
      bytes: 100 * (1 - report.initialJavaScript.bytes / baseline.length),
      gzipBytes: 100 * (1 - report.initialJavaScript.gzipBytes / gzipSync(baseline).length),
    };
  }
  const outputIndex = process.argv.indexOf('--output');
  if (outputIndex !== -1) {
    const output = resolve(process.argv[outputIndex + 1]);
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
  }
  console.log(JSON.stringify(report, null, 2));
}
