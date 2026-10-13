/// <reference types="node" />
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {Box3,Group,Mesh,Raycaster,Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {STORAGE_COLLECTION_II} from './storageCollectionII';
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
  for(const a of STORAGE_COLLECTION_II){
    const doc=documentFor(a.kind);
    for(const buffer of doc.buffers)buffer.uri=`data:application/octet-stream;base64,${readFileSync(path.join(root,a.assetId,buffer.uri)).toString('base64')}`;
    const loader=new GLTFLoader();loader.register(()=>({name:'CPU_STORAGE_II_TEXTURES',loadTexture:async()=>new Texture()}));
    const {scene}=await loader.parseAsync(JSON.stringify(doc),'');scene.updateMatrixWorld(true);scenes.set(a.kind,scene);
  }
},20_000);
function hits(kind:string,point:readonly[number,number,number],direction:readonly[number,number,number]){
  return new Raycaster(new Vector3(...point),new Vector3(...direction)).intersectObject(scenes.get(kind)!,true);
}
function materialName(hit:ReturnType<typeof hits>[number]){return ((hit.object as Mesh).material as {name:string}).name;}

describe('additional storage collection II',()=>{
  it('registers eight distinct fixed-material storage types while preserving all earlier collections',()=>{
    const hashes=new Set<string>();let bytes=0;
    expect(STORAGE_COLLECTION_II).toHaveLength(8);
    for(const a of STORAGE_COLLECTION_II){
      expect(AVAILABLE_FURNITURE_CATALOG.some(b=>b.kind===a.kind&&b.family==='Storage'&&b.finishMode==='fixed')).toBe(true);
      const record=lock.assets.find(b=>b.id===a.assetId)!;
      bytes+=record.files.reduce((sum,f)=>sum+f.bytes,0);
      hashes.add(createHash('sha256').update(readFileSync(path.join(root,a.assetId,`${a.assetId}.bin`))).digest('hex'));
    }
    expect(hashes.size).toBe(8);expect(bytes).toBeLessThan(8*1024*1024);
    for(const a of [...CRAFTED_STORAGE,...ATELIER_COLLECTION,...RESIDENTIAL_COLLECTION])expect(AVAILABLE_FURNITURE_CATALOG.some(b=>b.kind===a.kind)).toBe(true);
  });
  it.each(STORAGE_COLLECTION_II)('anchors and measures the complete $kind pose within bounded render cost',a=>{
    const scene=scenes.get(a.kind)!,bounds=new Box3().setFromObject(scene,true),size=bounds.getSize(new Vector3());
    expect({width:Math.round(size.x*1000),depth:Math.round(size.z*1000),height:Math.round(size.y*1000)}).toEqual({width:a.width,depth:a.depth,height:a.height});
    expect(bounds.min.y).toBeGreaterThanOrEqual(-.00001);
    let draws=0,triangles=0;scene.traverse(m=>{if(m instanceof Mesh){draws++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});
    expect(draws).toBeLessThanOrEqual(8);expect(triangles).toBeLessThan(80_000);
    const doc=documentFor(a.kind);expect(doc.materials.some((m:{normalTexture?:unknown})=>m.normalTexture)).toBe(true);
    expect(doc.asset.extras.staticPose).toBe(true);
    expect(doc.images.every((i:{uri:string})=>i.uri.startsWith('../materials/')||i.uri.startsWith('../table-surfaces/'))).toBe(true);
  });
  it('connects every library ladder rung to both rails and its hooks to the track',()=>{
    const parts=components('storage2_library_ladder'),rails=parts.filter(p=>p.name==='leaning_ladder_side');
    const rungs=parts.filter(p=>p.name==='connected_ladder_rung'),track=parts.find(p=>p.name==='continuous_ladder_track')!;
    expect(rails).toHaveLength(2);expect(rungs).toHaveLength(5);
    for(const rung of rungs)for(const rail of rails)expect(boxFor(rung).intersectsBox(boxFor(rail))).toBe(true);
    for(const hook of parts.filter(p=>p.name==='fitted_ladder_track_hook'))expect(boxFor(hook).intersectsBox(boxFor(track))).toBe(true);
  });
  it('joins all circular display shelves to the continuous bronze uprights',()=>{
    const parts=components('storage2_circular_etagere'),shelves=parts.filter(p=>p.name==='continuous_circular_display_shelf');
    const posts=parts.filter(p=>p.name==='continuous_circular_display_upright');
    expect(shelves).toHaveLength(5);expect(posts).toHaveLength(4);
    for(const shelf of shelves)for(const post of posts)expect(boxFor(shelf).intersectsBox(boxFor(post))).toBe(true);
  });
  it('curves the corner glazing and contains display objects below the stone crown',()=>{
    const front=(x:number)=>hits('storage2_corner_cabinet',[x,.94,-1],[0,0,1]).find(h=>materialName(h)==='glass')!;
    expect(front(.25).point.z-front(-.25).point.z).toBeGreaterThan(.20);
    const parts=components('storage2_corner_cabinet'),top=parts.find(p=>p.name==='continuous_quarter_round_stone_crown')!;
    for(const p of parts.filter(p=>['hollow_ceramic_vessel','book_page_block'].includes(p.name)))expect(p.max[1]).toBeLessThan(top.min[1]);
    const glass=documentFor('storage2_corner_cabinet').materials.find((m:{name:string})=>m.name==='glass');expect(glass.alphaMode).toBe('BLEND');
  });
  it('seats the ring rolls on the jewellery tray and attaches hanging necklace chains',()=>{
    const parts=components('storage2_jewellery_armoire'),tray=parts.find(p=>p.name==='jewellery_tray_supported_floor')!;
    const rolls=parts.filter(p=>p.name==='padded_ring_storage_roll');expect(rolls).toHaveLength(7);
    for(const roll of rolls)expect(boxFor(roll).intersectsBox(boxFor(tray))).toBe(true);
    const hooks=parts.filter(p=>p.name==='attached_necklace_hook');
    expect(hooks).toHaveLength(3);
    for(const chain of parts.filter(p=>p.name==='hanging_necklace_chain'))expect(hooks.some(p=>boxFor(p).intersectsBox(boxFor(chain)))).toBe(true);
  });
  it('has an open laundry basket ahead of the counter with attached tilt brackets',()=>{
    const kind='storage2_laundry_sorter',parts=components(kind),door=parts.find(p=>p.name==='tilted_laundry_front')!;
    const basketFront=parts.find(p=>p.name==='laundry_basket_fabric_front_back'&&p.min[2]<-.3)!;
    for(const bracket of parts.filter(p=>p.name==='attached_hamper_front_bracket')){
      expect(boxFor(bracket).intersectsBox(boxFor(door))).toBe(true);expect(boxFor(bracket).intersectsBox(boxFor(basketFront))).toBe(true);
    }
    const inside=hits(kind,[.353,1.2,-.45],[0,-1,0])[0];
    expect(materialName(inside)).toBe('linen');expect(inside.point.y).toBeLessThan(.60);
  });
  it('supports nine horizontal wine bottles on attached paired cradles',()=>{
    const parts=components('storage2_wine_credenza'),supports=parts.filter(p=>p.name==='attached_wine_cradle_support');
    const bottles=parts.filter(p=>p.name==='hollow_shaped_bottle'&&p.max[1]-p.min[1]<.09);
    const cradles=parts.filter(p=>p.name==='fitted_horizontal_bottle_cradle');expect(bottles).toHaveLength(9);expect(cradles).toHaveLength(18);
    for(const cradle of cradles){expect(supports.some(p=>boxFor(p).intersectsBox(boxFor(cradle)))).toBe(true);expect(bottles.some(p=>boxFor(p).intersectsBox(boxFor(cradle)))).toBe(true);}
  });
  it('leaves all six cube bays open through their backs and builds woven basket faces',()=>{
    for(const x of[-.25,.25])for(const y of[.575,1.11,1.63])expect(hits('storage2_cube_divider',[x,y,-1],[0,0,1])).toHaveLength(0);
    const parts=components('storage2_cube_divider');
    expect(parts.filter(p=>p.name==='woven_basket_floor')).toHaveLength(2);
    expect(parts.filter(p=>p.name==='interlaced_vertical_cane').length).toBeGreaterThan(80);
    expect(parts.filter(p=>p.name==='attached_woven_basket_corner')).toHaveLength(8);
  });
  it('uses a curved bedside drawer and fits all flutes to its elliptical body',()=>{
    const kind='storage2_oval_bedside',parts=components(kind),body=parts.find(p=>p.name==='elliptical_fluted_cabinet_body')!;
    const flutes=parts.filter(p=>p.name==='attached_vertical_oval_flute');expect(flutes).toHaveLength(64);
    for(const flute of flutes)expect(boxFor(flute).intersectsBox(boxFor(body))).toBe(true);
    const centre=hits(kind,[0,.615,-1],[0,0,1])[0],edge=hits(kind,[.23,.615,-1],[0,0,1])[0];
    expect(edge.point.z-centre.point.z).toBeGreaterThan(.06);
  });
  it('round-trips new kinds and edited measurements on a rotated elevated storey',()=>{
    const b=exampleBuilding(),alignment={offsetMm:[300,500]as const,rotationDegrees:90 as const};
    for(const a of STORAGE_COLLECTION_II){
      const item={...createFurnitureItem(a.kind,[5000,4500],[]),bounds:{width:a.width+100,depth:a.depth,height:a.height},rotationDegrees:180 as const,elevation:60};
      expect(parseFurnitureItems(JSON.parse(JSON.stringify([item])))).toEqual([item]);
      const input={...b,stairs:[],storeys:[{...b.storeys[0],alignment},{...b.storeys[1],alignment,interiors:{...EMPTY_STOREY_INTERIORS,furnitureItems:[item]}}]};
      expect(parseBuildingModel(JSON.parse(JSON.stringify(input))).storeys[1].interiors?.furnitureItems).toEqual([item]);
    }
  });
});
