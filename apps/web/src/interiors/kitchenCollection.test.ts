/// <reference types="node" />
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {Box3,Group,Mesh,Raycaster,Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {KITCHEN_COLLECTION} from './kitchenCollection';
import {AVAILABLE_FURNITURE_CATALOG,createFurnitureItem,parseFurnitureItems} from './interiorTypes';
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
  for(const a of KITCHEN_COLLECTION){const doc=docFor(a.kind);for(const b of doc.buffers)b.uri=`data:application/octet-stream;base64,${readFileSync(path.join(root,a.kind,b.uri)).toString('base64')}`;
    const loader=new GLTFLoader();loader.register(()=>({name:'CPU_KITCHEN_TEXTURES',loadTexture:async()=>new Texture()}));const{scene}=await loader.parseAsync(JSON.stringify(doc),'');scene.updateMatrixWorld(true);scenes.set(a.kind,scene);}
},20_000);

describe('original kitchen appliance collection',()=>{
  it('adds 22 separate fixed-material choices without replacing the older appliances or changing family order',()=>{
    expect(KITCHEN_COLLECTION).toHaveLength(22);expect(new Set(KITCHEN_COLLECTION.map(a=>a.kind)).size).toBe(22);
    for(const a of KITCHEN_COLLECTION)expect(AVAILABLE_FURNITURE_CATALOG.some(b=>b.kind===a.kind&&b.family==='Appliances'&&b.finishMode==='fixed')).toBe(true);
    for(const kind of['refrigerator','microwave','oven','dishwasher','air_fryer','stand_mixer','luxury_induction_range','luxury_column_fridge','residential_dishwasher'])expect(AVAILABLE_FURNITURE_CATALOG.some(a=>a.kind===kind)).toBe(true);
    expect([...new Set(AVAILABLE_FURNITURE_CATALOG.filter(a=>a.category==='furniture').map(a=>a.family))]).toEqual(['Beds','Storage','Tables','Chairs','Sofas','Appliances','Bathroom fixtures','Miscellaneous','Stairs & lifts','Kitchen']);
    const files=lock.assets.filter(a=>KITCHEN_COLLECTION.some(b=>a.id===b.assetId)).flatMap(a=>a.files);
    expect(files).toHaveLength(44);expect(files.reduce((n,f)=>n+f.bytes,0)).toBeLessThan(10*1024*1024);
  });
  it.each(KITCHEN_COLLECTION)('measures and normalizes the complete $kind static pose within the render budget',a=>{
    const scene=scenes.get(a.kind)!,b=new Box3().setFromObject(scene,true),s=b.getSize(new Vector3());
    expect({width:Math.round(s.x*1000),depth:Math.round(s.z*1000),height:Math.round(s.y*1000)}).toEqual({width:a.width,depth:a.depth,height:a.height});expect(Math.abs(b.min.y)).toBeLessThan(.00001);
    let draws=0,triangles=0;scene.traverse(m=>{if(m instanceof Mesh){draws++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});expect(draws).toBeLessThanOrEqual(8);expect(triangles).toBeLessThan(80_000);
    const doc=docFor(a.kind);expect(doc.asset.extras.staticPose).toBe(true);expect(doc.materials.find((m:{name:string})=>m.name==='steel').normalTexture).toBeDefined();
    const normalized=normalizeInteriorAsset(scene,0,true);normalized.scale.multiply(new Vector3(a.width/1000,a.height/1000,a.depth/1000));normalized.position.multiply(new Vector3(a.width/1000,a.height/1000,a.depth/1000));const n=new Box3().setFromObject(normalized,true);
    expect(n.min.y).toBeCloseTo(0,5);expect(n.getSize(new Vector3()).x).toBeCloseTo(a.width/1000,5);
  });
  it('sets new mounting heights without changing legacy defaults or overwriting saved elevations',()=>{
    expect(createFurnitureItem('refrigerator',[1000,1000],[]).elevation).toBe(0);expect(createFurnitureItem('microwave',[1000,1000],[]).elevation).toBe(0);
    expect(createFurnitureItem('kitchen_blender',[1000,1000],[]).elevation).toBe(900);expect(createFurnitureItem('kitchen_chimney_hood',[1000,1000],[]).elevation).toBe(1600);
    expect(createFurnitureItem('kitchen_open_oven',[1000,1000],[]).elevation).toBe(120);
    for(const a of KITCHEN_COLLECTION){const item={...createFurnitureItem(a.kind,[2000,2000],[]),elevation:1020};expect(parseFurnitureItems(JSON.parse(JSON.stringify([item])))).toEqual([item]);}
  });
  it('keeps all four toaster slots physically open down to their dark chamber floors',()=>{
    for(const x of[-.111,-.037,.037,.111]){const hit=hits('kitchen_toaster',[x,1,0],[0,-1,0])[0];expect(mat(hit)).toBe('dark');expect(hit.point.y).toBeLessThan(.15);}
  });
  it('has real recessed dispensing bays instead of opaque front pads',()=>{
    const fridge=hits('kitchen_side_by_side',[-.25,1.01,-1.5],[0,0,1])[0];expect(mat(fridge)).toBe('dark');expect(fridge.point.z).toBeGreaterThan(-.395);
    const purifier=hits('kitchen_water_purifier',[0,.20,-1],[0,0,1])[0];expect(mat(purifier)).toBe('cream');expect(purifier.point.z).toBeGreaterThan(0);
  });
  it('opens the oven and dishwasher into real cavities and includes their lowered doors in the measured footprint',()=>{
    const oven=hits('kitchen_open_oven',[.09,.33,-2],[0,0,1])[0];expect(mat(oven)).toBe('dark');expect(oven.point.z).toBeGreaterThan(.15);
    const dishwasher=hits('kitchen_open_dishwasher',[.023,.45,-2],[0,0,1])[0];expect(mat(dishwasher)).toBe('dark');expect(dishwasher.point.z).toBeGreaterThan(.15);
    for(const kind of['kitchen_open_oven','kitchen_open_dishwasher'])expect(new Box3().setFromObject(scenes.get(kind)!,true).min.z).toBeLessThan(-.75);
  });
  it('rests every wine bottle on supported rack slats',()=>{
    const p=parts('kitchen_wine_cooler'),bottles=p.filter(a=>a.name==='horizontal_wine_bottle'),slats=p.filter(a=>a.name==='supported_wine_rack_slat'),supports=p.filter(a=>a.name==='wine_shelf_support');
    expect(bottles).toHaveLength(15);for(const b of bottles)expect(slats.some(s=>boxFor(s).distanceToPoint(new Vector3((b.min[0]+b.max[0])/2,b.min[1],.05))<.001)).toBe(true);
    for(const s of slats)expect(supports.some(a=>boxFor(a).intersectsBox(boxFor(s)))).toBe(true);
  });
  it('attaches every long pull to standoffs on both ends',()=>{
    for(const a of KITCHEN_COLLECTION){const p=parts(a.kind),pulls=p.filter(x=>x.name==='connected_appliance_pull'),stand=p.filter(x=>x.name==='attached_pull_standoff');for(const handle of pulls)expect(stand.filter(x=>boxFor(x).intersectsBox(boxFor(handle))).length).toBeGreaterThanOrEqual(2);}
  });
  it('keeps the clear-lid appliance fronts closed while revealing real pans/baskets from above',()=>{
    for(const kind of['kitchen_ice_maker','kitchen_bread_maker']){
      expect(mat(hits(kind,[.09,.20,-1],[0,0,1])[0])).toBe('steel');
      const fromAbove=hits(kind,[.045,1,.025],[0,-1,0]);expect(mat(fromAbove[0])).toBe('glass');expect(fromAbove.some(h=>h.point.y<.19&&mat(h)!=='glass')).toBe(true);
    }
  });
  it('mounts the rice-cooker display ahead of its shell and joins the clear juicer chamber to its motor and lid',()=>{
    expect(mat(hits('kitchen_rice_cooker',[0,.145,-1],[0,0,1])[0])).toBe('screen');
    const p=parts('kitchen_slow_juicer'),chamber=p.find(a=>a.name==='hollow_juicer_chamber')!;
    expect(boxFor(chamber).intersectsBox(boxFor(p.find(a=>a.name==='shaped_juicer_motor')!))).toBe(true);
    expect(boxFor(chamber).intersectsBox(boxFor(p.find(a=>a.name==='fitted_juicer_lid')!))).toBe(true);
  });
  it('round-trips mixed countertop/floor appliances on a rotated elevated storey',()=>{
    const b=exampleBuilding();for(const a of KITCHEN_COLLECTION){const item={...createFurnitureItem(a.kind,[4500,4500],[]),bounds:{width:a.width+40,depth:a.depth,height:a.height},elevation:('elevation' in a?a.elevation:0)+20,rotationDegrees:90 as const};
      const input={...b,stairs:[],storeys:[b.storeys[0],{...b.storeys[1],alignment:{offsetMm:[300,500],rotationDegrees:90},interiors:{...EMPTY_STOREY_INTERIORS,furnitureItems:[item]}}]};expect(parseBuildingModel(JSON.parse(JSON.stringify(input))).storeys[1].interiors?.furnitureItems).toEqual([item]);}
  });
});
