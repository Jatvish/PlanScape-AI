/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Box3, Group, Mesh, Raycaster, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DINING_LOUNGE_COLLECTION } from './diningLoungeCollection';
import { AVAILABLE_FURNITURE_CATALOG, createFurnitureItem, parseFurnitureItems, type FurnitureItem } from './interiorTypes';
import { normalizeInteriorAsset } from './assetNormalization';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';
import lock from '../../public/assets/realism/asset-lock.json';

const root = fileURLToPath(new URL('../../public/assets/realism/', import.meta.url));
const documentFor = (kind: string) => JSON.parse(readFileSync(`${root}${kind}/${kind}_1k.gltf`, 'utf8'));
const scenes = new Map<string, Group>();
type Part = { name: string; min: [number, number, number]; max: [number, number, number] };
const parts = (kind: string) => documentFor(kind).asset.extras.components as Part[];
const bounds = (p: Part) => new Box3(new Vector3(...p.min), new Vector3(...p.max));
const hits = (kind: string, p: [number, number, number], d: [number, number, number]) => new Raycaster(new Vector3(...p), new Vector3(...d)).intersectObject(scenes.get(kind)!, true);
vi.stubGlobal('ProgressEvent', class { constructor(readonly type: string) {} });
afterAll(() => vi.unstubAllGlobals());
beforeAll(async () => {
  for (const a of DINING_LOUNGE_COLLECTION) {
    const doc = documentFor(a.kind);
    for (const b of doc.buffers) b.uri = `data:application/octet-stream;base64,${readFileSync(`${root}${a.kind}/${b.uri}`).toString('base64')}`;
    const loader = new GLTFLoader(); loader.register(() => ({ name: 'CPU_DINING_TEXTURES', loadTexture: async () => new Texture() }));
    const { scene } = await loader.parseAsync(JSON.stringify(doc), ''); scene.updateMatrixWorld(true); scenes.set(a.kind, scene);
  }
}, 20_000);

describe('dining and lounge construction', () => {
  it('adds sixteen distinct shapes in existing groups and preserves earlier choices', () => {
    expect(DINING_LOUNGE_COLLECTION).toHaveLength(16);
    for (const a of DINING_LOUNGE_COLLECTION) expect(AVAILABLE_FURNITURE_CATALOG.find(b => b.kind === a.kind)).toMatchObject({ family: a.family, finishMode: 'fixed' });
    for (const kind of ['dining_chair', 'asset_heritage_sofa', 'premium_espresso_recliner', 'atelier_ivory_corner', 'cabinet_sink_base']) expect(AVAILABLE_FURNITURE_CATALOG.some(a => a.kind === kind)).toBe(true);
    const files = lock.assets.filter(a => DINING_LOUNGE_COLLECTION.some(b => b.assetId === a.id)).flatMap(a => a.files);
    expect(files).toHaveLength(32); expect(files.reduce((n, f) => n + f.bytes, 0)).toBeLessThan(6 * 1024 * 1024);
    expect(new Set(files.filter(f => f.path.endsWith('.bin')).map(f => f.sha256)).size).toBe(16);
  });
  it.each(DINING_LOUNGE_COLLECTION)('measures and normalizes the complete $kind mesh and keeps rendering bounded', a => {
    const scene = scenes.get(a.kind)!, b = new Box3().setFromObject(scene, true), s = b.getSize(new Vector3());
    expect({ width: Math.round(s.x * 1000), depth: Math.round(s.z * 1000), height: Math.round(s.y * 1000) }).toEqual({ width: a.width, depth: a.depth, height: a.height });
    expect(Math.abs(b.min.y)).toBeLessThan(.00001);
    let draws = 0, triangles = 0;
    scene.traverse(m => { if (m instanceof Mesh) { draws++; triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; for (const key of ['position', 'normal', 'uv']) expect(m.geometry.attributes[key].array.every(Number.isFinite)).toBe(true); } });
    expect(draws).toBeLessThanOrEqual(5); expect(triangles).toBeLessThan(25_000);
    const normalized = normalizeInteriorAsset(scene, 0, true), scale = new Vector3(a.width / 1000, a.height / 1000, a.depth / 1000);
    normalized.scale.multiply(scale); normalized.position.multiply(scale);
    const n = new Box3().setFromObject(normalized, true);
    expect(n.min.y).toBeCloseTo(0, 5); expect(n.getSize(new Vector3()).toArray()).toEqual([expect.closeTo(a.width / 1000, 5), expect.closeTo(a.height / 1000, 5), expect.closeTo(a.depth / 1000, 5)]);
  });
  it('has an actual open woven back instead of a solid cane-coloured panel', () => {
    const p = parts('dining_cane_chair'); expect(p.filter(a => a.name === 'open_vertical_cane_strand')).toHaveLength(29);
    expect(p.filter(a => a.name === 'open_horizontal_cane_strand')).toHaveLength(18);
    expect(hits('dining_cane_chair', [.007, .628, -1], [0, 0, 1])).toHaveLength(0);
    expect(hits('dining_cane_chair', [0, .628, -1], [0, 0, 1]).length).toBeGreaterThan(0);
  });
  it('joins all splayed legs to a seat/frame and attaches the stool footrest', () => {
    for (const kind of ['dining_wrap_chair', 'dining_oak_chair', 'dining_channel_chair', 'dining_cane_chair', 'dining_counter_stool']) {
      const p = parts(kind), seatParts = p.filter(a => /seat_(support|frame|cushion)/.test(a.name));
      for (const leg of p.filter(a => a.name === 'joined_splayed_leg')) expect(seatParts.some(s => bounds(s).intersectsBox(bounds(leg)))).toBe(true);
    }
    const p = parts('dining_counter_stool'), front = bounds(p.find(a => a.name === 'joined_front_footrest')!);
    expect(p.filter(a => a.name === 'joined_footrest_side').every(a => bounds(a).intersectsBox(front))).toBe(true);
  });
  it('supports each nested top separately and attaches the dining trestles and pegs', () => {
    const p = parts('lounge_nested_tables');
    for (const prefix of ['high', 'low']) {
      const top = bounds(p.find(a => a.name === (prefix === 'high' ? 'high_stone_nesting_top' : 'low_walnut_nesting_top'))!);
      expect(p.filter(a => a.name === `joined_${prefix}_nesting_leg`)).toHaveLength(3);
      expect(p.filter(a => a.name === `joined_${prefix}_nesting_leg`).every(a => bounds(a).intersectsBox(top))).toBe(true);
    }
    const t = parts('dining_trestle_table'), stretcher = bounds(t.find(a => a.name === 'pegged_through_stretcher')!);
    expect(t.filter(a => a.name === 'attached_stretcher_peg').every(a => bounds(a).intersectsBox(stretcher))).toBe(true);
  });
  it('preserves separate cloud seats/back cushions and a daybed mattress above its frame', () => {
    const p = parts('lounge_cloud_sofa'); expect(p.filter(a => a.name === 'sculpted_cloud_seat')).toHaveLength(3); expect(p.filter(a => a.name === 'loose_cloud_back_cushion')).toHaveLength(3);
    const d = parts('lounge_daybed'); expect(d.find(a => a.name === 'sculpted_daybed_mattress')!.min[1]).toBeGreaterThan(d.find(a => a.name === 'exposed_daybed_frame')!.max[1]);
    expect(d.filter(a => a.name === 'attached_bolster_retaining_strap')).toHaveLength(2);
  });
  it('round-trips edited new furniture with older furniture without altering its project', () => {
    const items: FurnitureItem[] = DINING_LOUNGE_COLLECTION.map((a, i) => ({ ...createFurnitureItem(a.kind, [2000 + i * 100, 3000], []), id: `dining-${i}`, elevation: 20, rotationDegrees: 90 as const, bounds: { width: a.width + 30, depth: a.depth, height: a.height } }));
    items.push({ ...createFurnitureItem('dining_chair', [1000, 1000], []), id: 'older-chair', elevation: 20, rotationDegrees: 90 });
    expect(parseFurnitureItems(JSON.parse(JSON.stringify(items)))).toEqual(items);
    expect(parsePlanScapeProject(JSON.parse(JSON.stringify(createCatalogPlanProject('golden', items)))).interiors).toEqual(items);
  });
});
