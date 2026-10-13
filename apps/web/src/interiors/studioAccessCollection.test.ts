/// <reference types="node" />
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {Box3,Group,Mesh,Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {STUDIO_ACCESS_COLLECTION} from './studioAccessCollection';
import {DETAILED_ASSETS} from './detailedAssets';
import {applyBeddingContrast} from './beddingContrast';
import {normalizeInteriorAsset} from './assetNormalization';
import {createFurnitureItem,parseFurnitureItems} from './interiorTypes';
import lock from '../../public/assets/realism/asset-lock.json';

const root=fileURLToPath(new URL('../../public/assets/realism/',import.meta.url));
const scenes=new Map<string,Group>();
const beds=DETAILED_ASSETS.filter(a=>a.family==='Beds');
vi.stubGlobal('ProgressEvent',class {constructor(readonly type:string){}});
afterAll(()=>vi.unstubAllGlobals());
beforeAll(async()=>{
  for(const a of [...STUDIO_ACCESS_COLLECTION,...beds]){
    const doc=JSON.parse(readFileSync(path.join(root,a.assetId,`${a.assetId}_1k.gltf`),'utf8'));
    for(const b of doc.buffers)b.uri=`data:application/octet-stream;base64,${readFileSync(path.join(root,a.assetId,b.uri)).toString('base64')}`;
    const loader=new GLTFLoader();loader.register(()=>({name:'CPU_STUDIO_TEXTURES',loadTexture:async()=>new Texture()}));
    scenes.set(a.kind,(await loader.parseAsync(JSON.stringify(doc),'')).scene);
  }
},20_000);

describe('Apartment stairs/lifts and L-shaped seating',()=>{
  it.each(STUDIO_ACCESS_COLLECTION)('bounds the complete $kind pose and saves existing furniture edits',a=>{
    const scene=scenes.get(a.kind)!,b=new Box3().setFromObject(scene,true),size=b.getSize(new Vector3());
    expect({width:Math.round(size.x*1000),depth:Math.round(size.z*1000),height:Math.round(size.y*1000)}).toEqual({width:a.width,depth:a.depth,height:a.height});
    expect(Math.abs(b.min.y)).toBeLessThan(.00001);
    let draws=0,triangles=0;scene.traverse(m=>{if(m instanceof Mesh){draws++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;expect(m.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);}});
    expect(draws).toBeLessThanOrEqual(5);expect(triangles).toBeLessThan(40_000);
    const item={...createFurnitureItem(a.kind,[2000,3000],[]),rotationDegrees:90 as const,elevation:120};
    expect(item.playerCollision).toBe(false);expect(parseFurnitureItems(JSON.parse(JSON.stringify([item])))).toEqual([item]);
  });
  it('keeps the two L sofa chaise sides distinct and the stair/lift packages bounded',()=>{
    const components=(kind:string)=>JSON.parse(readFileSync(path.join(root,kind,`${kind}_1k.gltf`),'utf8')).asset.extras.components as {name:string;min:number[];max:number[]}[];
    const left=components('studio_l_sofa_left').find(p=>p.name==='extended_chaise_base')!;
    const right=components('studio_l_sofa_right').find(p=>p.name==='extended_chaise_base')!;
    expect(left.max[0]).toBeLessThan(0);expect(right.min[0]).toBeGreaterThan(0);
    expect(components('studio_walnut_stair').filter(p=>p.name==='separate_walnut_tread')).toHaveLength(12);
    expect(components('studio_spiral_stair').filter(p=>p.name==='radial_walnut_tread')).toHaveLength(14);
    expect(components('studio_stone_turn_stair').some(p=>p.name==='continuous_quarter_turn_landing')).toBe(true);
    const files=lock.assets.filter(a=>STUDIO_ACCESS_COLLECTION.some(b=>b.assetId===a.id)).flatMap(a=>a.files);
    expect(files).toHaveLength(14);expect(files.reduce((n,f)=>n+f.bytes,0)).toBeLessThan(4*1024*1024);
  });
});

describe('Source bed blankets and pillows',()=>{
  it.each(beds)('subtly cools $kind duvet while preserving source data, pillows and physical bounds',a=>{
    const source=scenes.get(a.kind)!,model=normalizeInteriorAsset(source,a.yaw,true),before=new Box3().setFromObject(model,true);
    const originals:Mesh[]=[];source.traverse(m=>{if(m instanceof Mesh)originals.push(m);});
    const positions=originals.map(m=>m.geometry.attributes.position.array.slice());
    applyBeddingContrast(model,a.kind);
    let tinted=0,white=0;model.traverse(m=>{if(!(m instanceof Mesh)||!m.geometry.attributes.color)return;const c=m.geometry.attributes.color;
      for(let i=0;i<c.count;i++){if(c.getX(i)<.99){tinted++;expect(c.getX(i)).toBeCloseTo(.84);expect(c.getZ(i)).toBeCloseTo(.87);}else white++;}});
    expect(tinted).toBeGreaterThan(100);expect(white).toBeGreaterThan(100);
    const after=new Box3().setFromObject(model,true);expect(after.min).toEqual(before.min);expect(after.max).toEqual(before.max);
    originals.forEach((m,i)=>{expect(m.geometry.attributes.position.array).toEqual(positions[i]);expect(m.geometry.attributes.color).toBeUndefined();});
    const another=normalizeInteriorAsset(source,a.yaw,false);applyBeddingContrast(another,a.kind);
    const derived:Mesh[]=[];model.traverse(m=>{if(m instanceof Mesh)derived.push(m);});
    let i=0;another.traverse(m=>{if(m instanceof Mesh){expect(m.geometry).toBe(derived[i].geometry);expect(m.material).toBe(derived[i].material);i++;}});
  });
});
