/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Box3, Group, Matrix3, Mesh, Raycaster, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';
import { detailedAssetUrl } from './detailedAssets';
import { AVAILABLE_FURNITURE_CATALOG, createFurnitureItem } from './interiorTypes';
import { PREMIUM_RECLINERS } from './premiumRecliners';

const asset = PREMIUM_RECLINERS[0];
const directory = fileURLToPath(new URL(`../../public/assets/realism/${asset.assetId}/`, import.meta.url));
let scene: Group;
vi.stubGlobal('ProgressEvent', class { constructor(readonly type: string) {} });
beforeAll(async () => {
  const document = JSON.parse(readFileSync(path.join(directory, `${asset.assetId}_1k.gltf`), 'utf8'));
  for (const buffer of document.buffers) buffer.uri = `data:application/octet-stream;base64,${readFileSync(path.join(directory, buffer.uri)).toString('base64')}`;
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'CPU_RECLINER_TEXTURES', loadTexture: async () => new Texture() }));
  scene = (await loader.parseAsync(JSON.stringify(document), '')).scene;
  scene.updateMatrixWorld(true);
});
afterAll(() => vi.unstubAllGlobals());

describe('cinema recliner replacement', () => {
  it('preserves the saved kind, physical bounds and custom placement across project reopen', () => {
    const entry = AVAILABLE_FURNITURE_CATALOG.find(item => item.kind === 'premium_espresso_recliner')!;
    expect(entry.label).toBe('Premiere cinema recliner');
    expect(entry.defaultBounds).toEqual({ width: 1010, depth: 1420, height: 1080 });
    expect(entry.finishMode).toBe('fixed');
    const oldPlacement = { ...createFurnitureItem('premium_espresso_recliner', [1700, 2800], []),
      elevation: 140, rotationDegrees: 90 as const, bounds: { width: 1150, depth: 1530, height: 1180 } };
    const project = createCatalogPlanProject('golden', [oldPlacement], '2026-10-05T00:00:00Z');
    expect(parsePlanScapeProject(JSON.parse(JSON.stringify(project))).interiors).toEqual([oldPlacement]);
    expect(detailedAssetUrl(asset)).toContain('?v=cinema2');
    const bounds = new Box3().setFromObject(scene, true), size = bounds.getSize(new Vector3());
    expect(size.toArray()).toEqual([expect.closeTo(1.01, 5), expect.closeTo(1.08, 5), expect.closeTo(1.42, 5)]);
    expect(bounds.min.y).toBeCloseTo(0, 5);
  });

  it('keeps every welt attached to its actual curved cushion, including transformed corners', () => {
    let seams = 0;
    scene.traverse(node => {
      if (!(node instanceof Mesh) || !node.name.endsWith('_attached_welt')) return;
      seams++;
      const cushion = scene.getObjectByName(node.userData.surfaceOwner)!;
      const normalMatrix = new Matrix3().getNormalMatrix(node.matrixWorld);
      for (const sample of node.userData.attachmentSamples as { point: number[]; normal: number[] }[]) {
        const centre = new Vector3(...sample.point).applyMatrix4(node.matrixWorld);
        const outward = new Vector3(...sample.normal).applyMatrix3(normalMatrix).normalize();
        const ray = new Raycaster(centre.clone().addScaledVector(outward, .012), outward.clone().negate(), 0, .02);
        const hit = ray.intersectObject(cushion, false)[0];
        expect(hit, `${node.name}: detached welt at ${sample.point}`).toBeDefined();
        // The tube radius is 1.45 mm. Its centre must remain within the tube's
        // radius of the actual exported cloth, allowing 0.3 mm triangulation.
        expect(Math.abs(hit.distance - .012), node.name).toBeLessThan(.00175);
      }
    });
    expect(seams).toBeGreaterThanOrEqual(9);
  });

  it('has two genuinely open cup recesses, with bottoms below the arm surface', () => {
    for (const side of ['left', 'right']) {
      const bottom = scene.getObjectByName(`${side}_cup_bottom_insert`)!;
      const rim = scene.getObjectByName(`${side}_cup_rim`)!;
      const centre = bottom.getWorldPosition(new Vector3());
      const rimHeight = rim.getWorldPosition(new Vector3()).y;
      const ray = new Raycaster(new Vector3(centre.x, rimHeight + .2, centre.z), new Vector3(0, -1, 0));
      const hit = ray.intersectObject(scene, true)[0];
      expect(hit.object).toBe(bottom);
      expect(rimHeight - hit.point.y).toBeGreaterThan(.075);
      // Interior off-centre rays must also see into the cavity rather than a
      // flat painted circle or an uncut upholstered arm deck.
      ray.ray.origin.x += .02;
      expect(ray.intersectObject(scene, true)[0].point.y).toBeLessThan(rimHeight - .075);
    }
  });

  it('exports closed cushion surfaces within the existing detailed-asset triangle budget', () => {
    let triangles = 0;
    scene.traverse(node => {
      if (!(node instanceof Mesh)) return;
      const positions = node.geometry.attributes.position, indices = node.geometry.index;
      triangles += (indices?.count ?? positions.count) / 3;
      if (!node.name.endsWith('_leather')) return;
      const ids = new Map<string, number>(), vertices: number[] = [], edges = new Map<string, number>();
      for (let i = 0; i < positions.count; i++) {
        const key = [positions.getX(i), positions.getY(i), positions.getZ(i)].map(n => Math.round(n * 1e6)).join(':');
        if (!ids.has(key)) ids.set(key, ids.size);
        vertices.push(ids.get(key)!);
      }
      for (let i = 0; i < indices!.count; i += 3) {
        const triangle = [0, 1, 2].map(offset => vertices[indices!.getX(i + offset)]);
        for (let edge = 0; edge < 3; edge++) {
          const a = triangle[edge], b = triangle[(edge + 1) % 3], key = a < b ? `${a}:${b}` : `${b}:${a}`;
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
      expect([...edges.values()].every(count => count === 2), node.name).toBe(true);
    });
    expect(triangles).toBeLessThan(80_000);
  });
});
