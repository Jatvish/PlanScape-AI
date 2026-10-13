/// <reference types="node" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Raycaster, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DETAILED_ASSETS, detailedAssetCredit, detailedAssetUrl, getDetailedAsset } from './detailedAssets';
import { LUXURY_COLLECTION } from './luxuryCollection';
import { SEATING_OFFICE_COLLECTION } from './seatingOfficeCollection';
import { REFINED_SEATING_BEDS } from './refinedSeatingBeds';
import { REFERENCE_SOFAS } from './referenceSofas';
import { PREMIUM_TABLES } from './premiumTables';
import { PREMIUM_RECLINERS } from './premiumRecliners';
import { RESIDENTIAL_COLLECTION } from './residentialCollection';
import { DINING_LOUNGE_COLLECTION } from './diningLoungeCollection';
import { normalizeInteriorAsset } from './assetNormalization';
import { AVAILABLE_FURNITURE_CATALOG, createFurnitureItem, FURNITURE_CATALOG, parseFurnitureItems } from './interiorTypes';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';
import lock from '../../public/assets/realism/asset-lock.json';
import audit from '../../public/assets/realism/geometry-audit.json';
import flooringLock from '../../public/assets/flooring/asset-lock.json';

const assetRoot = fileURLToPath(new URL('../../public/assets/realism/', import.meta.url));
interface AssetDocument {
  buffers: { uri: string }[];
  images: { uri: string }[];
  materials: { normalTexture?: unknown; pbrMetallicRoughness?: { baseColorTexture?: unknown; metallicRoughnessTexture?: unknown; roughnessFactor?: number; metallicFactor?: number } }[];
}
vi.stubGlobal('ProgressEvent', class { constructor(readonly type: string) {} });
afterAll(() => vi.unstubAllGlobals());

describe('curated interior assets', () => {
  it('offers five distinct fixed-finish table meshes with physical glass and continuous stone maps', () => {
    expect(PREMIUM_TABLES).toHaveLength(5);
    const hashes = new Set<string>();
    for (const asset of PREMIUM_TABLES) {
      expect(AVAILABLE_FURNITURE_CATALOG.find(entry => entry.kind === asset.kind)?.finishMode).toBe('fixed');
      const doc = JSON.parse(readFileSync(path.join(assetRoot, asset.assetId, `${asset.assetId}_1k.gltf`), 'utf8'));
      expect(doc.asset.extras.nativeBoundsMm).toEqual({width:asset.width,depth:asset.depth,height:asset.height});
      hashes.add(createHash('sha256').update(readFileSync(path.join(assetRoot,asset.assetId,`${asset.assetId}.bin`))).digest('hex'));
      if (asset.kind === 'premium_clear_glass_dining') {
        const glass = doc.materials.find((material:{name:string}) => material.name === 'clear_polished_glass');
        expect(glass.extensions.KHR_materials_transmission.transmissionFactor).toBe(1);
        expect(glass.extensions.KHR_materials_volume.thicknessFactor).toBe(.014);
        expect(glass.pbrMetallicRoughness.roughnessFactor).toBeLessThan(.1);
        expect(doc.nodes.some((node:{name:string}) => node.name === 'glass_isolation_pad')).toBe(true);
      } else {
        expect(doc.images.some((image:{uri:string}) => image.uri.includes('table-surfaces/Marble'))).toBe(true);
        const stone=doc.materials.find((material:{name:string}) => material.name.includes('veined_marble'));
        expect(stone.normalTexture).toBeDefined();
        expect(stone.pbrMetallicRoughness.metallicFactor).toBe(0);
      }
      if (asset.kind === 'premium_grey_marble_dining' || asset.kind === 'premium_cream_marble_dining') {
        expect(doc.nodes.filter((node:{name:string}) => /^dining_leg(?:_\d+)?$/.test(node.name))).toHaveLength(4);
        expect(doc.nodes.some((node:{name:string}) => node.name.startsWith('rectangular_'))).toBe(true);
        expect(doc.nodes.some((node:{name:string}) => node.name.includes('pedestal'))).toBe(false);
      }
    }
    expect(hashes.size).toBe(5);
  });
  it('restores every original sofa and retires only recent authored realism additions', () => {
    const sofas=AVAILABLE_FURNITURE_CATALOG.filter(entry => entry.family === 'Sofas');
    for (const kind of ['sofa','sectional_sofa','loveseat','sleeper_sofa','curved_sofa',
      'chesterfield_sofa','tuxedo_sofa','chaise_sofa','cloud_sofa','camelback_sofa',
      'lawson_sofa','cabriole_sofa','modular_island_sofa','dual_power_recliner_sofa','theatre_recliner_sofa',
      'asset_heritage_sofa','asset_leather_sofa','asset_glam_velvet_sofa','asset_carved_salon_sofa']) {
      expect(sofas.some(entry=>entry.kind===kind)).toBe(true);
    }
    expect(sofas).toHaveLength(27 + PREMIUM_RECLINERS.length + [...RESIDENTIAL_COLLECTION, ...DINING_LOUNGE_COLLECTION].filter(asset => asset.family === 'Sofas').length);
    expect(sofas.some(entry => entry.kind === 'premium_espresso_recliner')).toBe(true);
    for (const asset of REFERENCE_SOFAS) expect(sofas.some(entry=>entry.kind===asset.kind)).toBe(true);
    for (const asset of [...LUXURY_COLLECTION, ...SEATING_OFFICE_COLLECTION].filter(asset=>asset.family==='Sofas')) {
      expect(sofas.some(entry=>entry.kind===asset.kind)).toBe(false);
    }
    for (const entry of FURNITURE_CATALOG.filter(entry => entry.family === 'Sofas')) {
      const item = createFurnitureItem(entry.kind, [1200, 2300], []);
      expect(parseFurnitureItems([item])).toEqual([item]);
    }
  });

  it('adds two five-seat connected L sofas and a matching two-/three-seat set', async () => {
    expect(REFERENCE_SOFAS).toHaveLength(6);
    const scenes=new Map<string,Group>();
    const documents=new Map<string,{materials:unknown;asset:{extras:{seating:{sharedSet?:string}}}}>();
    for(const asset of REFERENCE_SOFAS) {
      const directory=path.join(assetRoot,asset.assetId);
      const doc=JSON.parse(readFileSync(path.join(directory,`${asset.assetId}_1k.gltf`),'utf8'));
      const measured=audit.find(row=>row.id===asset.assetId)!;
      expect({width:asset.width,depth:asset.depth,height:asset.height}).toEqual(measured.boundsMm);
      expect(doc.asset.extras.nativeBoundsMm).toEqual(measured.boundsMm);
      expect(doc.asset.extras.seating.fabricRepeatMm).toBe(180);
      expect(measured.triangles).toBeLessThan(85_000);
      const cloth=doc.materials.filter((material:{name:string})=>material.name!=='black_stained_timber');
      expect(cloth.every((material:{normalTexture:unknown;extensions:{KHR_materials_sheen:unknown}})=>material.normalTexture&&material.extensions.KHR_materials_sheen)).toBe(true);
      expect(doc.materials.every((material:{pbrMetallicRoughness:{metallicFactor:number}})=>material.pbrMetallicRoughness.metallicFactor===0)).toBe(true);
      documents.set(asset.kind,doc);
      for(const buffer of doc.buffers)buffer.uri=`data:application/octet-stream;base64,${readFileSync(path.join(directory,buffer.uri)).toString('base64')}`;
      const loader=new GLTFLoader();loader.register(()=>({name:'CPU_SOFA_TEXTURES',loadTexture:async()=>new Texture()}));
      const {scene}=await loader.parseAsync(JSON.stringify(doc),'');scene.updateMatrixWorld(true);scenes.set(asset.kind,scene);
      scene.traverse(node=>{
        if(!(node instanceof Mesh)||!node.name.endsWith('_cloth'))return;
        const position=node.geometry.attributes.position,index=node.geometry.index!;
        const welded=new Map<string,number>(),vertexIds:number[]=[],edges=new Map<string,number>();
        for(let i=0;i<position.count;i++) {
          const key=[position.getX(i),position.getY(i),position.getZ(i)].map(value=>Math.round(value*1e6)).join(':');
          if(!welded.has(key))welded.set(key,welded.size);
          vertexIds.push(welded.get(key)!);
        }
        for(let i=0;i<index.count;i+=3) {
          const triangle=[0,1,2].map(offset=>vertexIds[index.getX(i+offset)]);
          for(let edge=0;edge<3;edge++) {
            const a=triangle[edge],b=triangle[(edge+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`;
            edges.set(key,(edges.get(key)??0)+1);
          }
        }
        expect([...edges.values()].every(count=>count===2),`${asset.kind} ${node.name} has open cloth seams`).toBe(true);
      });
      const seats=scene.children[0].children.filter(child=>child.name.startsWith('seat_')||child.name==='shared_corner_seat');
      expect(seats).toHaveLength(asset.kind.endsWith('_corner')?5:asset.kind.includes('two_seat')?2:3);
      if(asset.kind.endsWith('_corner')) {
        expect(asset.width).toBe(asset.depth);
        const base=scene.getObjectByName('continuous_L_upholstered_frame');
        expect(base).toBeDefined();
        const ray=new Raycaster(new Vector3(.6,2,.6),new Vector3(0,-1,0));
        expect(ray.intersectObject(scene,true)).toHaveLength(0); // Open quadrant stays open.
        const span=asset.kind==='atelier_ivory_corner'?3.10:3.06;
        for(const [x,z] of [[.60,span-.55],[span-.55,.60],[span-.55,span-.55]]) {
          ray.set(new Vector3(x,2,z),new Vector3(0,-1,0));
          expect(ray.intersectObject(base!,true).length).toBeGreaterThan(0);
          expect(ray.intersectObject(scene,true)[0].point.y).toBeGreaterThan(.45);
        }
      }
    }
    const pair=['atelier_grey_two_seat','atelier_grey_three_seat'];
    expect(REFERENCE_SOFAS[2].depth).toBe(REFERENCE_SOFAS[3].depth);
    expect(REFERENCE_SOFAS[2].height).toBe(REFERENCE_SOFAS[3].height);
    expect(documents.get(pair[0])!.materials).toEqual(documents.get(pair[1])!.materials);
    expect(documents.get(pair[0])!.asset.extras.seating.sharedSet).toBe('Mayfair');
    for(const name of ['left_end_arm','right_end_arm','seat_0_cloth','loose_back_0_cloth']) {
      const a=scenes.get(pair[0])!.getObjectByName(name) as Mesh;
      const b=scenes.get(pair[1])!.getObjectByName(name) as Mesh;
      expect(a.geometry.attributes.position.array).toEqual(b.geometry.attributes.position.array);
    }
  });

  it('keeps the dark beige and midnight Mayfair variants identical in shape with fixed coherent finishes', () => {
    const original=getDetailedAsset('atelier_grey_corner')!;
    const directory=path.join(assetRoot,original.assetId);
    const grey=JSON.parse(readFileSync(path.join(directory,`${original.assetId}_1k.gltf`),'utf8'));
    for(const kind of ['atelier_brown_corner','atelier_navy_corner']) {
      const asset=getDetailedAsset(kind)!;
      const doc=JSON.parse(readFileSync(path.join(assetRoot,asset.assetId,`${asset.assetId}_1k.gltf`),'utf8'));
      expect(doc.meshes).toEqual(grey.meshes);
      expect(doc.accessors).toEqual(grey.accessors);
      expect(doc.bufferViews).toEqual(grey.bufferViews);
      expect(doc.buffers[0].uri).toBe('../atelier_grey_corner/atelier_grey_corner.bin');
      expect({width:asset.width,depth:asset.depth,height:asset.height}).toEqual({width:original.width,depth:original.depth,height:original.height});
      expect(doc.materials[0].pbrMetallicRoughness.baseColorFactor).not.toEqual(grey.materials[0].pbrMetallicRoughness.baseColorFactor);
      const pillows=doc.nodes.filter((node:{name?:string})=>node.name?.endsWith('scatter_pillow_cloth'));
      expect(pillows).toHaveLength(3);
      expect(new Set(pillows.map((node:{mesh:number})=>doc.meshes[node.mesh].primitives[0].material)).size).toBe(1);
      const entry=AVAILABLE_FURNITURE_CATALOG.find(entry=>entry.kind===kind)!;
      expect(entry.finishMode).toBe('fixed');
      expect(asset.label).toContain(kind==='atelier_brown_corner'?'dark beige':'midnight navy');
    }
  });

  it('adds exactly two headboard-free beds and two short headboards with physical linen folds', () => {
    const beds = REFINED_SEATING_BEDS.filter(asset => asset.family === 'Beds');
    expect(beds).toHaveLength(4);
    const headless = beds.filter(asset => asset.label.startsWith('Headboard-free'));
    expect(headless).toHaveLength(2);
    expect(beds.filter(asset => asset.label.startsWith('Low-headboard'))).toHaveLength(2);
    for (const asset of REFINED_SEATING_BEDS) {
      const source = audit.find(row => row.id === asset.assetId)!;
      expect({ width: asset.width, depth: asset.depth, height: asset.height }).toEqual(source.boundsMm);
    }
    for (const asset of beds) {
      const doc = JSON.parse(readFileSync(path.join(assetRoot, asset.assetId, `${asset.assetId}_1k.gltf`), 'utf8'));
      expect(doc.asset.extras.derivedFrom.source).toBe('https://polyhaven.com/a/GothicBed_01');
      expect(doc.asset.extras.headboard).toBe(asset.label.startsWith('Headboard-free') ? 'none' : 'low');
      expect(doc.asset.extras.footboard).toBe('none');
      expect(doc.materials.some((material: { name: string; normalTexture?: unknown }) => material.name === 'heritage_linen' && material.normalTexture)).toBe(true);
      expect(doc.asset.extras.bedding).toMatchObject({ selection:'complete-connected-components-v2', triangleCount:2419 });
      expect(doc.asset.extras.bedding.componentTriangleCounts.sort((a:number,b:number)=>a-b)).toEqual([84,86,220,220,1809]);
      expect(asset.height).toBeLessThan(1000);
      expect(detailedAssetUrl(getDetailedAsset(asset.kind)!)).toContain(
        ['refined_upholstered_divan_bed', 'refined_low_walnut_bed'].includes(asset.kind) ? '?v=draped3' : '?v=bedding2');
    }
    for (const asset of headless) expect(asset.height).toBeLessThan(800);
    const velvet = JSON.parse(readFileSync(path.join(assetRoot, 'GlamVelvetSofa/GlamVelvetSofa_1k.gltf'), 'utf8'));
    expect(velvet.materials.some((material: { extensions?: { KHR_materials_sheen?: unknown } }) => material.extensions?.KHR_materials_sheen)).toBe(true);
    expect(velvet.extensionsUsed).not.toContain('KHR_lights_punctual');
    const fabric = velvet.meshes.find((mesh: { name: string }) => mesh.name === 'GlamVelvetSofa_fabric');
    expect(velvet.materials[fabric.primitives[0].material].name).toBe('GlamVelvetSofa_fabric_champagne');
    expect(detailedAssetCredit(getDetailedAsset('asset_glam_velvet_sofa')!).label).toContain('CC BY 4.0');
  });
  it('keeps complete duvet faces above the support, without mattress punch-through', async () => {
    for(const asset of DETAILED_ASSETS.filter(asset=>asset.kind.startsWith('refined_')||
      ['luxury_wing_bed','luxury_cane_bed','luxury_arch_bed','luxury_canopy_bed'].includes(asset.kind))) {
      const directory=path.join(assetRoot,asset.assetId);
      const document=JSON.parse(readFileSync(path.join(directory,`${asset.assetId}_1k.gltf`),'utf8')) as AssetDocument;
      for(const buffer of document.buffers)buffer.uri=`data:application/octet-stream;base64,${readFileSync(path.join(directory,buffer.uri)).toString('base64')}`;
      const loader=new GLTFLoader();loader.register(()=>({name:'CPU_TEXTURES',loadTexture:async()=>new Texture()}));
      const {scene}=await loader.parseAsync(JSON.stringify(document),'');scene.updateMatrixWorld(true);
      const ray=new Raycaster();
      for(let x=-.65;x<=.65;x+=.13)for(let z=-.55;z<=.55;z+=.11) {
        ray.set(new Vector3(x,2,z),new Vector3(0,-1,0));
        const hit=ray.intersectObject(scene,true)[0];
        expect(hit,`${asset.kind} missing bedding at ${x}, ${z}`).toBeDefined();
        const mesh=hit.object as Mesh;
        const material=Array.isArray(mesh.material)?mesh.material[hit.face?.materialIndex??0]:mesh.material;
        expect(['heritage_linen','fabric'],`${asset.kind} support visible through duvet at ${x}, ${z}`).toContain(material.name);
      }
    }
  }, 20_000);
  it('adds fixed-finish items without replacing existing categories or kinds', () => {
    expect(new Set(FURNITURE_CATALOG.map(entry => entry.kind)).size).toBe(FURNITURE_CATALOG.length);
    for (const asset of DETAILED_ASSETS) {
      const entry = FURNITURE_CATALOG.find(item => item.kind === asset.kind);
      expect(entry).toMatchObject({ family: asset.family, finishMode: 'fixed', category: asset.category });
      expect(getDetailedAsset(asset.kind)).toBe(asset);
    }
    expect(FURNITURE_CATALOG.filter(entry => entry.family === 'Miscellaneous')).toHaveLength(7 + [...RESIDENTIAL_COLLECTION, ...DINING_LOUNGE_COLLECTION].filter(asset => asset.family === 'Miscellaneous').length);
    expect(getDetailedAsset('sofa')).toBeUndefined();
  });

  for (const [kind, overlayName, thickness] of [
    ['refined_upholstered_divan_bed', 'woven_foot_quilt', .008],
    ['refined_low_walnut_bed', 'folded_woven_runner', .005],
  ] as const) {
    it(`${kind} cloth follows the actual duvet without slab gaps or intersections`, async () => {
      const asset = getDetailedAsset(kind)!;
      const directory = path.join(assetRoot, asset.assetId);
      const document = JSON.parse(readFileSync(path.join(directory, `${asset.assetId}_1k.gltf`), 'utf8'));
      for (const buffer of document.buffers) buffer.uri = `data:application/octet-stream;base64,${readFileSync(path.join(directory, buffer.uri)).toString('base64')}`;
      const loader = new GLTFLoader();
      loader.register(() => ({ name: 'CPU_CLOTH_TEXTURES', loadTexture: async () => new Texture() }));
      const { scene } = await loader.parseAsync(JSON.stringify(document), '');
      scene.updateMatrixWorld(true);
      const cloth = scene.getObjectByName(overlayName) as Mesh;
      const duvet = scene.getObjectByName('complete_source_bedding') as Mesh;
      expect(cloth?.isMesh).toBe(true);
      expect(duvet?.isMesh).toBe(true);
      const points = cloth.geometry.attributes.position, ray = new Raycaster();
      const heights: number[] = [];
      for (let i = 0; i < points.count; i += 13) {
        const point = new Vector3().fromBufferAttribute(points, i).applyMatrix4(cloth.matrixWorld);
        ray.set(new Vector3(point.x, 2, point.z), new Vector3(0, -1, 0));
        const hit = ray.intersectObject(duvet)[0];
        expect(hit, `missing support under cloth vertex ${i}`).toBeDefined();
        const gap = point.y - hit.point.y;
        expect(gap, `cloth intersects duvet at vertex ${i}`).toBeGreaterThan(.0014);
        expect(gap, `cloth hovers above duvet at vertex ${i}`).toBeLessThan(thickness + .0031);
        heights.push(point.y);
      }
      expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(.025);
      expect(detailedAssetUrl(asset)).toContain('?v=draped3');
      expect(document.asset.extras.nativeBoundsMm).toEqual({ width: asset.width, depth: asset.depth, height: asset.height });
    });
  }

  it('attaches sleigh-bed piping to both leaning upholstered ends', async () => {
    const asset = getDetailedAsset('luxury_arch_bed')!;
    const directory = path.join(assetRoot, asset.assetId);
    const document = JSON.parse(readFileSync(path.join(directory, `${asset.assetId}_1k.gltf`), 'utf8'));
    for (const buffer of document.buffers) buffer.uri = `data:application/octet-stream;base64,${readFileSync(path.join(directory, buffer.uri)).toString('base64')}`;
    const loader = new GLTFLoader();
    loader.register(() => ({ name: 'CPU_SLEIGH_TEXTURES', loadTexture: async () => new Texture() }));
    const { scene } = await loader.parseAsync(JSON.stringify(document), '');
    scene.updateMatrixWorld(true);
    const ends: Mesh[] = [], seams: Mesh[] = [];
    scene.traverse(node => {
      if (!(node instanceof Mesh)) return;
      if (node.name.startsWith('sleigh_upholstered_end')) ends.push(node);
      if (node.name.startsWith('attached_sleigh_end_seam')) seams.push(node);
    });
    expect(ends).toHaveLength(2);
    expect(seams).toHaveLength(2);
    for (const seam of seams) {
      const end = ends.find(end => end.position.equals(seam.position))!;
      expect(seam.quaternion.toArray()).toEqual(end.quaternion.toArray());
      const outward = new Vector3(0, 0, -1).transformDirection(end.matrixWorld);
      const vertices = seam.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i += 17) {
        const point = new Vector3().fromBufferAttribute(vertices, i).applyMatrix4(seam.matrixWorld);
        const ray = new Raycaster(point.clone().addScaledVector(outward, .05), outward.clone().negate(), 0, .06);
        const hit = ray.intersectObject(end)[0];
        expect(hit, `detached ${seam.name} vertex ${i}`).toBeDefined();
        expect(Math.abs(hit.distance - .05)).toBeLessThan(.004);
      }
    }
    expect(detailedAssetUrl(asset)).toContain('?v=sleigh3');
  });

  it('adds three L shapes, two two-seaters, two three-seaters and matching office pieces', () => {
    expect(SEATING_OFFICE_COLLECTION).toHaveLength(9);
    expect(SEATING_OFFICE_COLLECTION.filter(asset => asset.kind.endsWith('_corner'))).toHaveLength(3);
    expect(SEATING_OFFICE_COLLECTION.filter(asset => asset.kind.includes('two_seat'))).toHaveLength(2);
    expect(SEATING_OFFICE_COLLECTION.filter(asset => asset.kind.includes('three_seat'))).toHaveLength(2);
    for (const asset of SEATING_OFFICE_COLLECTION) {
      const source = audit.find(row => row.id === asset.assetId)!;
      expect(asset.width / asset.height).toBeCloseTo(source.boundsMm.width / source.boundsMm.height, 2);
      expect(asset.depth / asset.height).toBeCloseTo(source.boundsMm.depth / source.boundsMm.height, 2);
      if (asset.kind.endsWith('_corner')) expect(asset.width).toBe(asset.depth);
    }
    const desk = JSON.parse(readFileSync(path.join(assetRoot, 'luxury_white_study_desk/luxury_white_study_desk_1k.gltf'), 'utf8'));
    const white = desk.materials.find((material: { name: string }) => material.name === 'lacquer');
    expect(white.pbrMetallicRoughness.baseColorFactor.slice(0, 3).every((channel: number) => channel > .93)).toBe(true);
    expect(white.pbrMetallicRoughness.baseColorTexture).toBeUndefined();
  });

  it('replaces four bed meshes without losing saved kinds or altering the retained beds', () => {
    expect(getDetailedAsset('luxury_cloud_bed')?.label).toBe('Cloud upholstered king bed');
    expect(getDetailedAsset('asset_carved_bed')?.assetId).toBe('GothicBed_01');
    for (const kind of ['luxury_wing_bed', 'luxury_cane_bed', 'luxury_arch_bed', 'luxury_canopy_bed']) {
      const asset = getDetailedAsset(kind)!;
      const doc = JSON.parse(readFileSync(path.join(assetRoot, asset.assetId, `${asset.assetId}_1k.gltf`), 'utf8'));
      expect(doc.asset.extras.derivedFrom).toMatchObject({ source: 'https://polyhaven.com/a/GothicBed_01', component: 'Folded linen geometry and UV textures' });
      expect(doc.materials.some((material: { name: string }) => material.name === 'heritage_linen')).toBe(true);
      expect(doc.images.some((image: { uri: string }) => image.uri.includes('../GothicBed_01/textures/'))).toBe(true);
      const saved = createFurnitureItem(asset.kind, [2000, 3000], []);
      expect(parseFurnitureItems([saved])).toEqual([saved]);
    }
  });

  it('adds five distinct fixed-finish designs per requested category, preserving model proportions', () => {
    expect(LUXURY_COLLECTION).toHaveLength(45);
    for (const family of ['Beds', 'Sofas', 'Chairs', 'Tables', 'Storage', 'Appliances', 'Bathroom fixtures', 'Miscellaneous']) {
      expect(LUXURY_COLLECTION.filter(asset => asset.family === family)).toHaveLength(5);
    }
    expect(LUXURY_COLLECTION.filter(asset => asset.category === 'decor')).toHaveLength(5);
    expect(new Set(LUXURY_COLLECTION.map(asset => asset.assetId)).size).toBe(45);
    for (const asset of LUXURY_COLLECTION) {
      const source = audit.find(row => row.id === asset.assetId)!;
      expect(asset.width / asset.height).toBeCloseTo(source.boundsMm.width / source.boundsMm.height, 2);
      expect(asset.depth / asset.height).toBeCloseTo(source.boundsMm.depth / source.boundsMm.height, 2);
      const sourceLinen = ['luxury_wing_bed', 'luxury_cane_bed', 'luxury_arch_bed', 'luxury_canopy_bed'].includes(asset.kind);
      expect(detailedAssetCredit(asset).url === undefined).toBe(asset.provider === 'authored' && !sourceLinen);
    }
    const sectional = LUXURY_COLLECTION.find(asset => asset.kind === 'luxury_equal_sectional')!;
    expect(sectional.width).toBe(3048);
    expect(sectional.depth).toBe(3048);
  });

  it('bundles every licensed dependency with verified hashes and a bounded download budget', () => {
    let bytes = 0;
    for (const asset of lock.assets) {
      expect(['CC0-1.0', 'CC-BY-4.0']).toContain(asset.license);
      expect(asset.source).toMatch(/^(https:\/\/polyhaven.com\/a\/|https:\/\/ambientcg.com\/a\/|planscape:authored\/|https:\/\/github.com\/KhronosGroup\/glTF-Sample-Assets\/blob\/)/);
      if (asset.license === 'CC-BY-4.0') {
        expect(asset.id).toBe('GlamVelvetSofa');
        expect(asset.files.some(file => file.path.endsWith('/LICENSE.txt'))).toBe(true);
        expect(asset.files.some(file => file.path.endsWith('/SOURCE_README.md'))).toBe(true);
      }
      for (const file of asset.files) {
        const fullPath = path.resolve(assetRoot, file.path);
        expect(path.relative(assetRoot, fullPath)).not.toMatch(/^\.\./);
        const data = readFileSync(fullPath);
        expect(data.length).toBe(file.bytes);
        expect(createHash('sha256').update(data).digest('hex')).toBe(file.sha256);
        bytes += data.length;
      }
    }
    // Includes retired meshes retained exclusively for saved-file compatibility.
    // The 26-piece residential release reuses existing textures; its own
    // geometry/package budget is checked separately in residentialCollection.
    // Eight separate Atelier types reuse the same texture packages; their
    // scoped budget and construction are checked in atelierCollection.test.
    // Eight additional storage functions add under 7 MiB of geometry/packages,
    // with no duplicate maps; their scoped budget is in craftedStorage.test.
    // The second storage batch reuses those maps and has its own <8 MiB
    // package budget in storageCollectionII.test; earlier files are retained.
    // Twenty-two distinct kitchen models reuse locked metal/wood maps and add
    // <10 MiB; their complete-pose geometry budget is in kitchenCollection.test.
    // The bathroom collection reuses locked maps; its <10 MiB scoped package
    // budget and cavities/construction are checked in bathroomCollection.test.
    // Seven new studio designs reuse those textures; their own packages stay below 4 MiB.
    // Twenty-one kitchen cabinetry/worktop/sink packages add 8.30 MiB;
    // the collection has a separate package budget and real cavity checks.
    // Sixteen dining/lounge packages reuse local maps and add 5.55 MiB.
    expect(bytes).toBeLessThan(195 * 1024 * 1024);
  });

  for (const asset of DETAILED_ASSETS) {
    it(`loads and floor-anchors the actual ${asset.kind} geometry within editable bounds`, async () => {
      const directory = path.join(assetRoot, asset.assetId);
      const document = JSON.parse(readFileSync(path.join(directory, `${asset.assetId}_1k.gltf`), 'utf8')) as AssetDocument;
      for (const dependency of [...document.buffers, ...document.images]) {
        expect(dependency.uri).not.toMatch(/^(https?:|data:|\/|[A-Za-z]:)/);
        const resolved = path.resolve(directory, dependency.uri);
        const relative = path.relative(assetRoot, resolved).replaceAll('\\', '/');
        if (relative.startsWith('../flooring/')) {
          const flooringPath = relative.slice('../flooring/'.length);
          const record = flooringLock.assets.flatMap(entry => entry.files).find(file => file.path === flooringPath);
          expect(record, `Unlicensed dependency: ${dependency.uri}`).toBeDefined();
          const data = readFileSync(resolved);
          expect(createHash('sha256').update(data).digest('hex')).toBe(record!.sha256);
        } else {
          expect(relative).not.toMatch(/^\.\./);
          expect(lock.assets.some(entry => entry.files.some(file => file.path === relative))).toBe(true);
        }
      }
      if (!('provider' in asset) || asset.provider === 'polyhaven') {
        expect(document.materials.some(material => material.normalTexture && material.pbrMetallicRoughness?.baseColorTexture)).toBe(true);
        expect(document.materials.some(material => material.pbrMetallicRoughness?.metallicRoughnessTexture)).toBe(true);
      } else {
        // A single stone slab or all-bronze tap needs only one material draw.
        expect(document.materials.length).toBeGreaterThanOrEqual(1);
        expect(document.materials.every(material => material.pbrMetallicRoughness)).toBe(true);
        for (const material of document.materials) {
          expect(material.pbrMetallicRoughness?.roughnessFactor ?? 1).toBeGreaterThanOrEqual(0);
          expect(material.pbrMetallicRoughness?.roughnessFactor ?? 1).toBeLessThanOrEqual(1);
        }
      }
      for (const buffer of document.buffers) buffer.uri = `data:application/octet-stream;base64,${readFileSync(path.join(directory, buffer.uri)).toString('base64')}`;
      const loader = new GLTFLoader();
      // CPU geometry test only. Actual texture files are checksum-tested above.
      loader.register(() => ({ name: 'CPU_TEST_TEXTURES', loadTexture: async () => new Texture() }));
      const { scene } = await loader.parseAsync(JSON.stringify(document), '');
      const original = new Box3().setFromObject(scene, true);
      const normalized = normalizeInteriorAsset(scene, asset.yaw, true);
      const unit = new Box3().setFromObject(normalized, true);
      for (const axis of ['x', 'z'] as const) {
        expect(unit.min[axis]).toBeCloseTo(-0.5, 5);
        expect(unit.max[axis]).toBeCloseTo(0.5, 5);
      }
      expect(unit.min.y).toBeCloseTo(0, 5);
      expect(unit.max.y).toBeCloseTo(1, 5);
      expect(new Box3().setFromObject(scene, true)).toEqual(original);
      const world = new Group();
      world.scale.set(asset.width / 1000, asset.height / 1000, asset.depth / 1000);
      world.position.set(3, 1.2, 5);
      world.add(normalized);
      const physical = new Box3().setFromObject(world, true);
      const dimensions = physical.getSize(new Vector3());
      expect(physical.min.y).toBeCloseTo(1.2, 5);
      expect(dimensions.x * 1000).toBeCloseTo(asset.width, 4);
      expect(dimensions.y * 1000).toBeCloseTo(asset.height, 4);
      expect(dimensions.z * 1000).toBeCloseTo(asset.depth, 4);
      let triangles = 0;
      scene.traverse(node => { if (node instanceof Mesh) triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3; });
      expect(triangles).toBeLessThan(200_000);
    });
  }

  it('round-trips mixed legacy/new items, elevation, bounds, rotation and lighting in a saved project', () => {
    const items = [createFurnitureItem('sofa', [1000, 2000], [])];
    for (const asset of DETAILED_ASSETS) items.push({ ...createFurnitureItem(asset.kind, [3000, 4000], items), elevation: 725, rotationDegrees: 90 });
    items[2] = { ...items[2], bounds: { width: 2250, depth: 1100, height: 830 } };
    expect(parseFurnitureItems(JSON.parse(JSON.stringify(items)))).toEqual(items);
    const project = createCatalogPlanProject('golden', items, '2026-09-30T00:00:00Z', undefined, { wallAndCeilingHeightMm: null, materialLighting: false });
    expect(parsePlanScapeProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  });

  it('clones instance transforms and shadow flags, while keeping cached materials immutable', () => {
    const material = new MeshStandardMaterial({ color: '#945e30' });
    const mesh = new Mesh(new BoxGeometry(2, 3, 4), material);
    mesh.position.set(4, -2, 7);
    const a = normalizeInteriorAsset(mesh, 0, true);
    const b = normalizeInteriorAsset(mesh, Math.PI / 2, false);
    expect(a).not.toBe(b);
    expect(mesh.castShadow).toBe(false);
    a.traverse(node => { if (node instanceof Mesh) { expect(node.castShadow).toBe(true); expect(node.material).toBe(material); } });
    expect(material.color.getHexString()).toBe('945e30');
    expect(mesh.position.toArray()).toEqual([4, -2, 7]);
    expect(() => normalizeInteriorAsset(new Group(), 0, false)).toThrow(/bounds/);
  });
});
