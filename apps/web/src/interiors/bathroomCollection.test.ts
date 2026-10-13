/// <reference types="node" />
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {Box3,Group,Mesh,Raycaster,Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {BATHROOM_COLLECTION} from './bathroomCollection';
import {AVAILABLE_FURNITURE_CATALOG,createFurnitureItem,furnitureFamilyLabel,parseFurnitureItems} from './interiorTypes';
import {normalizeInteriorAsset} from './assetNormalization';
import {exampleBuilding,parseBuildingModel} from '../building/buildingModel';
import {EMPTY_STOREY_INTERIORS} from '../building/storeyInteriors';
import lock from '../../public/assets/realism/asset-lock.json';

const root=fileURLToPath(new URL('../../public/assets/realism/',import.meta.url));
const scenes=new Map<string,Group>();
const docFor=(kind:string)=>JSON.parse(readFileSync(path.join(root,kind,`${kind}_1k.gltf`),'utf8'));
type Part={name:string;min:[number,number,number];max:[number,number,number]};
const parts=(kind:string)=>docFor(kind).asset.extras.components as Part[];
const boxFor=(p:Part)=>new Box3(new Vector3(...p.min),new Vector3(...p.max));
const hits=(kind:string,p:[number,number,number],d:[number,number,number])=>new Raycaster(new Vector3(...p),new Vector3(...d)).intersectObject(scenes.get(kind)!,true);
const mat=(hit:ReturnType<typeof hits>[number])=>((hit.object as Mesh).material as {name:string}).name;
vi.stubGlobal('ProgressEvent',class {constructor(readonly type:string){}});
afterAll(()=>vi.unstubAllGlobals());
beforeAll(async()=>{
  for(const a of BATHROOM_COLLECTION){const doc=docFor(a.kind);for(const b of doc.buffers)b.uri=`data:application/octet-stream;base64,${readFileSync(path.join(root,a.kind,b.uri)).toString('base64')}`;
    const loader=new GLTFLoader();loader.register(()=>({name:'CPU_BATHROOM_TEXTURES',loadTexture:async()=>new Texture()}));const{scene}=await loader.parseAsync(JSON.stringify(doc),'');scene.updateMatrixWorld(true);scenes.set(a.kind,scene);}
},20_000);

describe('Bathroom catalogue and original fixtures',()=>{
  it('shows Bathroom with all 22 new types and older fixtures, keeping the internal group key stable',()=>{
    expect(furnitureFamilyLabel('Bathroom fixtures')).toBe('Bathroom');expect(furnitureFamilyLabel('Storage')).toBe('Storage');
    expect(BATHROOM_COLLECTION).toHaveLength(22);expect(new Set(BATHROOM_COLLECTION.map(a=>a.kind)).size).toBe(22);
    const group=AVAILABLE_FURNITURE_CATALOG.filter(a=>a.category==='furniture'&&a.family==='Bathroom fixtures');expect(group).toHaveLength(38);
    for(const a of BATHROOM_COLLECTION)expect(group.some(b=>b.kind===a.kind&&b.finishMode==='fixed')).toBe(true);
    for(const kind of['smart_wc','wall_hung_wc','pedestal_basin','vanity_basin','rainfall_shower','glass_shower_enclosure','freestanding_bathtub','bathroom_mirror_cabinet','residential_powder_vanity','residential_wall_hung_wc','water_heater'])expect(group.some(a=>a.kind===kind)).toBe(true);
    expect([...new Set(AVAILABLE_FURNITURE_CATALOG.filter(a=>a.category==='furniture').map(a=>a.family))]).toEqual(['Beds','Storage','Tables','Chairs','Sofas','Appliances','Bathroom fixtures','Miscellaneous','Stairs & lifts','Kitchen']);
    const files=lock.assets.filter(a=>BATHROOM_COLLECTION.some(b=>a.id===b.assetId)).flatMap(a=>a.files);expect(files).toHaveLength(44);expect(files.reduce((n,f)=>n+f.bytes,0)).toBeLessThan(10*1024*1024);
  });
  it.each(BATHROOM_COLLECTION)('measures the full $kind pose, ground anchor and bounded normalized mesh',a=>{
    const scene=scenes.get(a.kind)!,b=new Box3().setFromObject(scene,true),s=b.getSize(new Vector3());
    expect({width:Math.round(s.x*1000),depth:Math.round(s.z*1000),height:Math.round(s.y*1000)}).toEqual({width:a.width,depth:a.depth,height:a.height});expect(Math.abs(b.min.y)).toBeLessThan(.00001);
    let draws=0,triangles=0;scene.traverse(m=>{if(m instanceof Mesh){draws++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;expect(m.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);}});expect(draws).toBeLessThanOrEqual(8);expect(triangles).toBeLessThan(80_000);
    expect(docFor(a.kind).asset.extras.staticPose).toBe(true);
    const normalized=normalizeInteriorAsset(scene,0,true);normalized.scale.multiply(new Vector3(a.width/1000,a.height/1000,a.depth/1000));normalized.position.multiply(new Vector3(a.width/1000,a.height/1000,a.depth/1000));const n=new Box3().setFromObject(normalized,true);
    expect(n.min.y).toBeCloseTo(0,5);expect(n.getSize(new Vector3()).x).toBeCloseTo(a.width/1000,5);
  });
  it('keeps saved water-heater bounds/elevation unchanged when moving its catalogue group',()=>{
    const item={...createFurnitureItem('water_heater',[1000,1000],[]),elevation:1300};expect(item.bounds).toEqual({width:500,depth:500,height:850});expect(createFurnitureItem('water_heater',[1000,1000],[]).elevation).toBe(0);
    expect(parseFurnitureItems(JSON.parse(JSON.stringify([item])))).toEqual([item]);
  });
  it('offers editable fixture mount heights and preserves explicit saved overrides',()=>{
    for(const a of BATHROOM_COLLECTION){const item=createFurnitureItem(a.kind,[2000,2000],[]);expect(item.elevation).toBe('elevation' in a?a.elevation:0);const edit={...item,elevation:780};expect(parseFurnitureItems(JSON.parse(JSON.stringify([edit])))).toEqual([edit]);}
  });
  it('leaves the open WC and bidet bowls physically hollow below their seat/rim',()=>{
    const wc=hits('bath_floor_wc',[.08,2,-.13],[0,-1,0])[0];expect(mat(wc)).toBe('ceramic');expect(wc.point.y).toBeLessThan(.39);
    const bidet=hits('bath_bidet',[.075,2,-.06],[0,-1,0])[0];expect(mat(bidet)).toBe('ceramic');expect(bidet.point.y).toBeLessThan(.31);
  });
  it('cuts the inset counter and cabinet support away from the actual sink cavity',()=>{
    const hit=hits('bath_single_vanity',[.075,2,-.04],[0,-1,0])[0];expect(mat(hit)).toBe('ceramic');expect(hit.point.y).toBeLessThan(.74);
    expect(hits('bath_single_vanity',[.39,2,0],[0,-1,0])[0].point.y).toBeCloseTo(.854,2);
  });
  it('keeps both vessel basins and the pedestal basin open to their inner floors',()=>{
    for(const x of[-.394,.394]){const h=hits('bath_double_vanity',[x+.05,2,-.04],[0,-1,0])[0];expect(mat(h)).toBe('ceramic');expect(h.point.y).toBeLessThan(.46);}
    const h=hits('bath_pedestal_basin',[.075,2,-.04],[0,-1,0])[0];expect(mat(h)).toBe('stone');expect(h.point.y).toBeLessThan(.76);
  });
  it('models real hollow bath interiors and a recessed shower-tray floor',()=>{
    for(const kind of['bath_clawfoot_tub','bath_fluted_tub'])expect(hits(kind,[.08,2,.05],[0,-1,0])[0].point.y).toBeLessThan(.20);
    expect(hits('bath_shower_enclosure',[.12,3,.12],[0,-1,0])[0].point.y).toBeCloseTo(.038,3);
    const d=docFor('bath_shower_enclosure');expect(d.materials.find((m:{name:string})=>m.name==='glass').alphaMode).toBe('BLEND');
  });
  it('joins long pulls to two standoffs and supports linen on shelves',()=>{
    for(const a of BATHROOM_COLLECTION){const p=parts(a.kind),stand=p.filter(x=>x.name==='attached_pull_standoff');for(const h of p.filter(x=>x.name==='connected_bathroom_pull'))expect(stand.filter(x=>boxFor(x).intersectsBox(boxFor(h))).length).toBeGreaterThanOrEqual(2);}
    const p=parts('bath_storage_tower'),shelves=p.filter(x=>x.name==='supported_linen_tower_shelf'),towels=p.filter(x=>x.name==='folded_cotton_towel');expect(towels).toHaveLength(6);
    for(const t of towels)expect([...shelves,...towels.filter(x=>x!==t)].some(s=>Math.abs(s.max[1]-t.min[1])<.001&&s.min[0]<t.max[0]&&s.max[0]>t.min[0])).toBe(true);
  });
  it('connects the toilet-brush lid to the holder and leaves space around the paper axle in its hollow core',()=>{
    const p=parts('bath_brush_holder');expect(boxFor(p.find(a=>a.name==='open_brush_holder')!).intersectsBox(boxFor(p.find(a=>a.name==='fitted_brush_holder_cover')!))).toBe(true);
    // Above the 7 mm axle and below the 12 mm cardboard inner radius.
    const core=parts('bath_paper_holder').find(a=>a.name==='hollow_paper_cardboard_core')!,centerY=(core.min[1]+core.max[1])/2;
    expect(hits('bath_paper_holder',[-1,centerY+.011,-.05],[1,0,0])).toHaveLength(0);
  });
  it('uses four open woven hamper sides with joined corner/rim supports and raised cotton ribs',()=>{
    const p=parts('bath_woven_hamper');expect(p.filter(a=>a.name==='interlaced_vertical_hamper_weave').length).toBeGreaterThan(60);expect(p.filter(a=>a.name==='attached_hamper_corner')).toHaveLength(4);
    expect(hits('bath_woven_hamper',[0,.291,-1],[0,0,1])).toHaveLength(0);
    const ribs=parts('bath_cotton_mat').filter(a=>a.name==='attached_raised_mat_rib');expect(ribs).toHaveLength(30);for(const r of ribs)expect(r.min[1]).toBeLessThan(.017);
  });
  it('round-trips edited bathroom types on a rotated upper floor',()=>{
    const b=exampleBuilding();for(const a of BATHROOM_COLLECTION){const item={...createFurnitureItem(a.kind,[4500,4500],[]),bounds:{width:a.width+20,depth:a.depth,height:a.height},elevation:('elevation' in a?a.elevation:0)+20,rotationDegrees:90 as const};const input={...b,stairs:[],storeys:[b.storeys[0],{...b.storeys[1],alignment:{offsetMm:[300,500],rotationDegrees:90},interiors:{...EMPTY_STOREY_INTERIORS,furnitureItems:[item]}}]};expect(parseBuildingModel(JSON.parse(JSON.stringify(input))).storeys[1].interiors?.furnitureItems).toEqual([item]);}
  });
});
