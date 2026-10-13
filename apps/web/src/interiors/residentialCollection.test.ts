/// <reference types="node" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Box3, Group, Mesh, Raycaster, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RESIDENTIAL_COLLECTION } from './residentialCollection';
import { AVAILABLE_FURNITURE_CATALOG, createFurnitureItem, parseFurnitureItems } from './interiorTypes';
import { detailedAssetCredit, getDetailedAsset } from './detailedAssets';
import { exampleBuilding, parseBuildingModel } from '../building/buildingModel';
import { EMPTY_STOREY_INTERIORS } from '../building/storeyInteriors';
import lock from '../../public/assets/realism/asset-lock.json';

const root=fileURLToPath(new URL('../../public/assets/realism/',import.meta.url));
const scenes=new Map<string,Group>();
vi.stubGlobal('ProgressEvent',class { constructor(readonly type:string) {} });
afterAll(()=>vi.unstubAllGlobals());
beforeAll(async()=>{
  for(const asset of RESIDENTIAL_COLLECTION) {
    const directory=path.join(root,asset.assetId);
    const doc=JSON.parse(readFileSync(path.join(directory,`${asset.assetId}_1k.gltf`),'utf8'));
    for(const buffer of doc.buffers)buffer.uri=`data:application/octet-stream;base64,${readFileSync(path.join(directory,buffer.uri)).toString('base64')}`;
    const loader=new GLTFLoader();loader.register(()=>({name:'CPU_RESIDENTIAL_TEXTURES',loadTexture:async()=>new Texture()}));
    const {scene}=await loader.parseAsync(JSON.stringify(doc),'');scene.updateMatrixWorld(true);scenes.set(asset.kind,scene);
  }
},20_000);
function firstSurface(kind:string,point:readonly[number,number,number],direction:readonly[number,number,number]) {
  return new Raycaster(new Vector3(...point),new Vector3(...direction)).intersectObject(scenes.get(kind)!,true)[0];
}
describe('residential detailed furniture',()=>{
  it('offers new functions across all eight furniture families without duplicate buffers',()=>{
    expect(RESIDENTIAL_COLLECTION).toHaveLength(26);
    const counts=Object.fromEntries(['Beds','Storage','Tables','Chairs','Sofas','Appliances','Bathroom fixtures','Miscellaneous'].map(family=>[family,RESIDENTIAL_COLLECTION.filter(a=>a.family===family).length]));
    expect(counts).toEqual({Beds:6,Storage:8,Tables:3,Chairs:2,Sofas:1,Appliances:2,'Bathroom fixtures':2,Miscellaneous:2});
    const hashes=new Set<string>();let bytes=0;
    for(const asset of RESIDENTIAL_COLLECTION) {
      expect(AVAILABLE_FURNITURE_CATALOG.some(a=>a.kind===asset.kind&&a.finishMode==='fixed')).toBe(true);
      const record=lock.assets.find(a=>a.id===asset.assetId)!;
      bytes+=record.files.reduce((sum,f)=>sum+f.bytes,0);
      hashes.add(createHash('sha256').update(readFileSync(path.join(root,asset.assetId,`${asset.assetId}.bin`))).digest('hex'));
    }
    expect(hashes.size).toBe(26);expect(bytes).toBeLessThan(16*1024*1024);
  });
  it.each(RESIDENTIAL_COLLECTION)('measures $kind from actual geometry and bounds its render cost',asset=>{
    const scene=scenes.get(asset.kind)!;
    const size=new Box3().setFromObject(scene,true).getSize(new Vector3());
    expect({width:Math.round(size.x*1000),depth:Math.round(size.z*1000),height:Math.round(size.y*1000)}).toEqual({width:asset.width,depth:asset.depth,height:asset.height});
    let draws=0,triangles=0;
    scene.traverse(node=>{if(node instanceof Mesh){draws++;triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;}});
    expect(draws).toBeLessThanOrEqual(8);expect(triangles).toBeLessThan(80_000);
    const doc=JSON.parse(readFileSync(path.join(root,asset.assetId,`${asset.assetId}_1k.gltf`),'utf8'));
    expect(doc.materials.some((m:{normalTexture?:unknown})=>m.normalTexture)).toBe(true);
    if(asset.family==='Beds') {
      expect(doc.asset.extras.bedding.componentTriangleCounts).toEqual([86,84,1809,220,220]);
      expect(detailedAssetCredit(getDetailedAsset(asset.kind)!).label).toContain('Kirill Sannikov');
    }
  });
  it('keeps open storage cavities, the loft work area and real woven holes',()=>{
    const openBay=firstSurface('residential_tambour_console',[0,.52,-1],[0,0,1]);
    expect(openBay.point.z).toBeGreaterThan(.20);
    const cavity=firstSurface('residential_lift_coffee_table',[0,.59,.21],[0,-1,0]);
    expect(cavity.point.y).toBeCloseTo(.195,3); // Real lower display shelf.
    const desk=firstSurface('residential_loft_study_bed',[0,1.25,.25],[0,-1,0]);
    expect(desk.point.y).toBeCloseTo(.775,2);
    expect(firstSurface('residential_woven_bed',[.0155,1.0545,-2],[0,0,1])).toBeUndefined();
    expect(firstSurface('residential_woven_bed',[.004,1.0545,-2],[0,0,1])).toBeDefined();
  });
  it('supports linen without exposing support through the top of the duvet',()=>{
    for(const [kind,y] of [['residential_drawer_bed',.45],['residential_woven_bed',.39],['residential_wall_bed',.36],['residential_family_bunk',1.29],['residential_loft_study_bed',1.49]] as const) {
      for(const z of [-.55,0,.35]) {
        const adjustedZ=kind==='residential_wall_bed'?z-.32:z;
        const hit=firstSurface(kind,[0,y+1,adjustedZ],[0,-1,0]);
        expect((hit.object as Mesh).material).toMatchObject({name:'heritage_linen'});
        expect(hit.point.y).toBeGreaterThan(y+.42);
      }
    }
  });
  it('uses an editable floating elevation only for the wall vanity and preserves saved overrides',()=>{
    const item=createFurnitureItem('residential_powder_vanity',[6000,4000],[]);
    expect(item.elevation).toBe(365);
    expect(item.elevation+item.bounds.height).toBe(1832);
    expect(parseFurnitureItems([{...item,elevation:720}])[0].elevation).toBe(720);
    expect(createFurnitureItem('single_bed',[6000,4000],[]).elevation).toBe(0);
  });
  it('leaves both laundry apertures open into the actual hollow drums',()=>{
    for(const y of [.456,1.322]) {
      const hit=firstSurface('residential_laundry_stack',[.06,y,-.34],[0,0,1]);
      expect(hit.point.z).toBeGreaterThan(-.12);
      expect(hit.point.z).toBeLessThan(-.05);
      expect((hit.object as Mesh).material).toMatchObject({name:'steel'});
    }
  });
  it('round-trips every new type on raised/rotated floors using the existing save boundary',()=>{
    const b=exampleBuilding(),s=b.storeys[1];
    for(const asset of RESIDENTIAL_COLLECTION) {
      const item=createFurnitureItem(asset.kind,[6000,4000],[]);
      const alignment={offsetMm:[100,200] as const,rotationDegrees:90 as const};
      const input={...b,stairs:[],storeys:[{...b.storeys[0],alignment},{...s,alignment,interiors:{...EMPTY_STOREY_INTERIORS,furnitureItems:[item]}}]};
      expect(parseBuildingModel(JSON.parse(JSON.stringify(input))).storeys[1].interiors?.furnitureItems).toEqual([item]);
    }
  });
});
