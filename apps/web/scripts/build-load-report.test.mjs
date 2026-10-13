import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyseBuild, OPTIONAL_FEATURES, staticClosure } from './build-load-report.mjs';

function fixture() {
  const manifest = { 'index.html': { file: 'assets/app.js', imports: ['shared'], dynamicImports: OPTIONAL_FEATURES },
    shared: { file: 'assets/shared.js', imports: ['index.html'] } };
  OPTIONAL_FEATURES.forEach((key, index) => { manifest[key] = { file: `assets/feature-${index}.js`, isDynamicEntry: true, imports: ['shared'] }; });
  return manifest;
}

test('shared imports and cycles count once; dynamic entries stay deferred', () => {
  assert.deepEqual(staticClosure(fixture(), 'index.html'), ['index.html', 'shared']);
  const report = analyseBuild(fixture(), () => Buffer.from('1234'));
  assert.equal(report.initialJavaScript.bytes, 8);
  assert.equal(report.features[0].additionalJavaScript.bytes, 4);
});
test('missing references fail rather than under-counting loading', () => {
  assert.throws(() => staticClosure({ app: { imports: ['missing'] } }, 'app'), /Missing manifest/);
});
test('eager feature imports fail the audit', () => {
  const manifest = fixture(); manifest['index.html'].imports.push(OPTIONAL_FEATURES[0]);
  assert.throws(() => analyseBuild(manifest, () => Buffer.from('ok')), /eagerly loaded/);
});
test('physics in a shared initial chunk fails the audit', () => {
  const manifest = fixture(); manifest.rapier = { file: 'assets/rapier.js' }; manifest.shared.imports.push('rapier');
  assert.throws(() => analyseBuild(manifest, () => Buffer.from('ok')), /Physics/);
});
test('path traversal is rejected before reading assets', () => {
  const manifest = fixture(); manifest.shared.file = '../secret.js';
  assert.throws(() => analyseBuild(manifest, () => Buffer.from('ok')), /Unsafe asset path/);
});
test('startup budget includes every shared chunk', () => {
  assert.throws(() => analyseBuild(fixture(), () => Buffer.alloc(901_000)), /startup budget/);
});
