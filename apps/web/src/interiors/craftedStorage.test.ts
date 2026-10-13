/// <reference types="node" />
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {Box3,Group,Mesh,Raycaster,Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {CRAFTED_STORAGE} from './craftedStorage';
import {ATELIER_COLLECTION} from './atelierCollection';
import {RESIDENTIAL_COLLECTION} from './residentialCollection';
import {AVAILABLE_FURNITURE_CATALOG,createFurnitureItem,parseFurnitureItems} from './interiorTypes';
import {exampleBuilding,parseBuildingModel} from '../building/buildingModel';
import {EMPTY_STOREY_INTERIORS} from '../building/storeyInteriors';
import lock from '../../public/assets/realism/asset-lock.json';

const root=fileURLToPath(new URL('../../public/assets/realism/',import.meta.url));
const scenes=new Map<string,Group>();
const documentFor=(kind:string)=>JSON.parse(readFileSync(path.join(root,kind,`${kind}_1k.gltf`),'utf8'));
type Component={name:string;min:[number,number,number];max:[number,number,number]};
const components=(kind:string)=>documentFor(kind).asset.extras.components as Component[];
const boxFor=(part:Component)=>new Box3(new Vector3(...part.min),new Vector3(...part.max));
vi.stubGlobal('ProgressEvent',class {constructor(readonly type:string){}});
afterAll(()=>vi.unstubAllGlobals());
beforeAll(async()=>{
  for(const asset of CRAFTED_STORAGE){
    const doc=documentFor(asset.kind);
    for(const buffer of doc.buffers)buffer.uri=`data:application/octet-stream;base64,${readFileSync(path.join(root,asset.assetId,buffer.uri)).toString('base64')}`;
    const loader=new GLTFLoader();loader.register(()=>({name:'CPU_CRAFTED_STORAGE_TEXTURES',loadTexture:async()=>new Texture()}));
    const {scene}=await loader.parseAsync(JSON.stringify(doc),'');scene.updateMatrixWorld(true);scenes.set(asset.kind,scene);
  }
},20_000);
function hits(kind:string,point:readonly[number,number,number],direction:readonly[number,number,number]){
  return new Raycaster(new Vector3(...point),new Vector3(...direction)).intersectObject(scenes.get(kind)!,true);
}
function materialName(hit:ReturnType<typeof hits>[number]){return ((hit.object as Mesh).material as {name:string}).name;}

describe('additional crafted storage furniture',()=>{
  it('adds eight separate fixed-material designs and preserves both earlier collections',()=>{
    expect(CRAFTED_STORAGE).toHaveLength(8);
    const hashes=new Set<string>();let bytes=0;
    for(const asset of CRAFTED_STORAGE){
      expect(AVAILABLE_FURNITURE_CATALOG.some(a=>a.kind===asset.kind&&a.family==='Storage'&&a.finishMode==='fixed')).toBe(true);
      const record=lock.assets.find(a=>a.id===asset.assetId)!;
      bytes+=record.files.reduce((sum,f)=>sum+f.bytes,0);
      hashes.add(createHash('sha256').update(readFileSync(path.join(root,asset.assetId,`${asset.assetId}.bin`))).digest('hex'));
    }
    expect(hashes.size).toBe(8);expect(bytes).toBeLessThan(7*1024*1024);
    for(const a of [...ATELIER_COLLECTION,...RESIDENTIAL_COLLECTION])expect(AVAILABLE_FURNITURE_CATALOG.some(b=>b.kind===a.kind)).toBe(true);
  });
  it.each(CRAFTED_STORAGE)('measures the complete static pose and bounds rendering cost for $kind',asset=>{
    const scene=scenes.get(asset.kind)!,bounds=new Box3().setFromObject(scene,true),size=bounds.getSize(new Vector3());
    expect({width:Math.round(size.x*1000),depth:Math.round(size.z*1000),height:Math.round(size.y*1000)}).toEqual({width:asset.width,depth:asset.depth,height:asset.height});
    expect(bounds.min.y).toBeGreaterThanOrEqual(-.00001);
    let draws=0,triangles=0;scene.traverse(m=>{if(m instanceof Mesh){draws++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});
    expect(draws).toBeLessThanOrEqual(8);expect(triangles).toBeLessThan(80_000);
    const doc=documentFor(asset.kind);expect(doc.materials.some((m:{normalTexture?:unknown})=>m.normalTexture)).toBe(true);
    expect(doc.asset.extras.staticPose).toBe(true);
    expect(doc.images.every((image:{uri:string})=>image.uri.startsWith('../materials/')||image.uri.startsWith('../table-surfaces/'))).toBe(true);
  });
  it('leaves a real open lined bench cavity and attaches the raised lid to support links',()=>{
    for(const x of [-.3,0,.3]){
      const floor=hits('crafted_lift_bench',[x,.48,-.1],[0,-1,0])[0];
      expect(materialName(floor)).toBe('linen');expect(floor.point.y).toBeCloseTo(.163,3);
    }
    const parts=components('crafted_lift_bench'),lid=parts.find(p=>p.name==='separate_hinged_lid')!;
    expect(parts.some(p=>p.name==='rebated_case_top')).toBe(false);
    expect(lid.max[1]-lid.min[1]).toBeGreaterThan(.45);
    for(const link of parts.filter(p=>p.name==='connected_lid_support_link'))expect(boxFor(link).intersectsBox(boxFor(lid))).toBe(true);
  });
  it('opens both drinks doors outside the cabinet and retains shaped hollow stemware',()=>{
    const parts=components('crafted_drinks_cabinet');
    for(const door of parts.filter(p=>p.name==='open_fitted_drinks_door')){
      expect(door.max[2]).toBeLessThan(-.23);expect(door.min[2]).toBeLessThan(-.70);
    }
    expect(parts.filter(p=>p.name==='hollow_stemware_bowl')).toHaveLength(4);
    const doc=documentFor('crafted_drinks_cabinet'),glass=doc.materials.find((m:{name:string})=>m.name==='glass');
    expect(glass.alphaMode).toBe('BLEND');expect(glass.pbrMetallicRoughness.baseColorFactor[3]).toBeLessThan(.20);
    const inside=hits('crafted_drinks_cabinet',[-.32,.85,-.075],[0,-1,0]).find(h=>materialName(h)==='glass')!;
    expect(inside.point.y).toBeLessThan(.72); // Enters the bowl rather than hitting an opaque rim cap.
    expect(documentFor('crafted_drinks_cabinet').images.some((i:{uri:string})=>i.uri.includes('Marble021'))).toBe(true);
  });
  it('supports the writing flap and leaves the leather writing surface clear',()=>{
    const parts=components('crafted_secretary_bureau'),flap=parts.find(p=>p.name==='deployed_writing_flap')!;
    for(const link of parts.filter(p=>p.name==='connected_flap_support_arm'))expect(boxFor(link).intersectsBox(boxFor(flap))).toBe(true);
    const top=hits('crafted_secretary_bureau',[0,1.1,-.5],[0,-1,0])[0];
    expect(materialName(top)).toBe('leather');expect(top.point.y).toBeCloseTo(.777,3);
  });
  it('fits separate drawer labels and metal pulls to all 24 apothecary fronts',()=>{
    const parts=components('crafted_apothecary_chest');
    expect(parts.filter(p=>p.name==='independent_apothecary_drawer')).toHaveLength(24);
    expect(parts.filter(p=>p.name==='inset_drawer_label_card')).toHaveLength(24);
    expect(parts.filter(p=>p.name==='attached_bronze_cup_pull')).toHaveLength(24);
    const fronts=parts.filter(p=>p.name==='independent_apothecary_drawer');
    for(const pull of parts.filter(p=>p.name==='attached_bronze_cup_pull'))expect(fronts.some(p=>boxFor(p).intersectsBox(boxFor(pull)))).toBe(true);
  });
  it('keeps real cane openings and shoe shelves behind the woven doors',()=>{
    const parts=components('crafted_cane_shoe_cabinet');
    expect(parts.filter(p=>p.name==='internal_shoe_shelf')).toHaveLength(4);
    expect(parts.filter(p=>p.name==='interlaced_vertical_cane').length).toBeGreaterThan(20);
    const throughHole=hits('crafted_cane_shoe_cabinet',[.0765,.4785,-1],[0,0,1]);
    expect(throughHole.some(h=>materialName(h)==='cane')).toBe(false);
    expect(throughHole[0].point.z).toBeGreaterThan(0); // A hole, not a painted cane texture over an opaque door.
  });
  it('connects tower dividers to shelves and leaves all four sides open',()=>{
    const parts=components('crafted_rotating_book_tower'),shelves=parts.filter(p=>p.name==='continuous_four_sided_tower_shelf');
    expect(shelves).toHaveLength(5);
    for(const divider of parts.filter(p=>p.name==='crossed_central_tower_divider'))for(const shelf of shelves)expect(boxFor(divider).intersectsBox(boxFor(shelf))).toBe(true);
    for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      const start=new Vector3(.17,.48,-1).applyAxisAngle(new Vector3(0,1,0),angle);
      const dir=new Vector3(0,0,1).applyAxisAngle(new Vector3(0,1,0),angle);
      const entry=new Raycaster(start,dir).intersectObject(scenes.get('crafted_rotating_book_tower')!,true)[0];
      expect(entry.distance).toBeGreaterThan(.98); // Reaches the internal crossed divider without an enclosing front panel.
    }
  });
  it('round-trips all new kinds with edited bounds on an aligned upper floor',()=>{
    const b=exampleBuilding(),alignment={offsetMm:[300,500] as const,rotationDegrees:90 as const};
    for(const a of CRAFTED_STORAGE){
      const item={...createFurnitureItem(a.kind,[5000,4500],[]),bounds:{width:a.width+100,depth:a.depth,height:a.height},rotationDegrees:180 as const,elevation:60};
      expect(parseFurnitureItems(JSON.parse(JSON.stringify([item])))).toEqual([item]);
      const input={...b,stairs:[],storeys:[{...b.storeys[0],alignment},{...b.storeys[1],alignment,interiors:{...EMPTY_STOREY_INTERIORS,furnitureItems:[item]}}]};
      expect(parseBuildingModel(JSON.parse(JSON.stringify(input))).storeys[1].interiors?.furnitureItems).toEqual([item]);
    }
  });
});
