/// <reference types="node" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import manifest from '../../public/assets/catalogue/manifest.json';
import table from './furnitureThumbnailManifest.json';
import { AVAILABLE_FURNITURE_CATALOG, INTERIOR_DESIGNS } from './interiorTypes';

const root = fileURLToPath(new URL('../../public/assets/catalogue/', import.meta.url));
describe('static furniture front images', () => {
  it('covers every selectable furniture, decor and access item, without changing IDs', () => {
    expect(Object.keys(manifest.items).sort()).toEqual(AVAILABLE_FURNITURE_CATALOG.map(entry => entry.kind).sort());
    expect(manifest).toMatchObject({ version: 1, view: 'front', designId: INTERIOR_DESIGNS[0].id, width: 320, height: 240 });
    expect(table.items).toEqual(Object.fromEntries(Object.entries(manifest.items).map(([kind, image]) => [kind, { file: image.file }])));
  });
  it('ships valid content-hashed WebP images within the complete grid-image budget', () => {
    let bytes = 0;
    for (const [kind, image] of Object.entries(manifest.items)) {
      expect(image.file).toMatch(new RegExp(`^${kind}\\.[a-f0-9]{12}\\.webp$`));
      const data = readFileSync(root + image.file);
      expect(data.toString('ascii', 0, 4)).toBe('RIFF');
      expect(data.toString('ascii', 8, 12)).toBe('WEBP');
      expect(data.length).toBe(image.bytes);
      expect(data.length).toBeGreaterThan(200);
      expect(createHash('sha256').update(data).digest('hex')).toBe(image.sha256);
      bytes += data.length;
    }
    expect(bytes).toBeLessThan(1024 * 1024);
  });
});
