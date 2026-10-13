/// <reference types="node" />
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {Box3,Group,Mesh,Raycaster,Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {KITCHEN_CABINETRY_COLLECTION} from './kitchenCabinetryCollection';
import {AVAILABLE_FURNITURE_CATALOG,createFurnitureItem,parseFurnitureItems} from './interiorTypes';
import {normalizeInteriorAsset} from './assetNormalization';
import {createCatalogPlanProject,parsePlanScapeProject} from '../app/projectFile';
import lock from '../../public/assets/realism/asset-lock.json';

const root=fileURLToPath(new URL('../../public/assets/realism/',import.meta.url));
const scenes=new Map<string,Group>();
const documentFor=(kind:string)=>JSON.parse(readFileSync(path.join(root,kind,`${kind}_1k.gltf`),'utf8'));
type Part={name:string;min:[number,number,number];max:[number,number,number]};
const parts=(kind:string)=>documentFor(kind).asset.extras.components as Part[];
const bounds=(p:Part)=>new Box3(new Vector3(...p.min),new Vector3(...p.max));
const hits=(kind:string,p:[number,number,number],d:[number,number,number])=>new Raycaster(new Vector3(...p),new Vector3(...d)).intersectObject(scenes.get(kind)!,true);
vi.stubGlobal('ProgressEvent',class {constructor(readonly type:string){}});
afterAll(()=>vi.unstubAllGlobals());
beforeAll(async()=>{
  for(const a of KITCHEN_CABINETRY_COLLECTION){const doc=documentFor(a.kind);for(const b of doc.buffers)b.uri=`data:application/octet-stream;base64,${readFileSync(path.join(root,a.kind,b.uri)).toString('base64')}`;
    const loader=new GLTFLoader();loader.register(()=>({name:'CPU_CABINET_TEXTURES',loadTexture:async()=>new Texture()}));const{scene}=await loader.parseAsync(JSON.stringify(doc),'');scene.updateMatrixWorld(true);scenes.set(a.kind,scene);}
},20_000);

describe('kitchen cabinetry, worktops and sinks',()=>{
  it('adds 21 distinct fixed-material Kitchen choices while preserving older IDs/defaults',()=>{
    expect(KITCHEN_CABINETRY_COLLECTION).toHaveLength(21);expect(new Set(KITCHEN_CABINETRY_COLLECTION.map(a=>a.kind)).size).toBe(21);
    for(const a of KITCHEN_CABINETRY_COLLECTION)expect(AVAILABLE_FURNITURE_CATALOG.find(b=>b.kind===a.kind)).toMatchObject({family:'Kitchen',finishMode:'fixed'});
    for(const kind of['cabinet','kitchen_sink','microwave','kitchen_open_oven','crafted_pantry','bath_single_vanity','studio_walnut_stair'])expect(AVAILABLE_FURNITURE_CATALOG.some(a=>a.kind===kind)).toBe(true);
    expect(createFurnitureItem('kitchen_open_oven',[0,0],[]).elevation).toBe(120);
    const files=lock.assets.filter(a=>KITCHEN_CABINETRY_COLLECTION.some(b=>b.assetId===a.id)).flatMap(a=>a.files);
    expect(files).toHaveLength(42);expect(files.reduce((n,f)=>n+f.bytes,0)).toBeLessThan(9*1024*1024);
  });
  it.each(KITCHEN_CABINETRY_COLLECTION)('bounds and normalizes the complete $kind mesh including open doors and hardware',a=>{
    const scene=scenes.get(a.kind)!,b=new Box3().setFromObject(scene,true),s=b.getSize(new Vector3());
    expect({width:Math.round(s.x*1000),depth:Math.round(s.z*1000),height:Math.round(s.y*1000)}).toEqual({width:a.width,depth:a.depth,height:a.height});expect(Math.abs(b.min.y)).toBeLessThan(.00001);
    let draws=0,triangles=0;scene.traverse(m=>{if(m instanceof Mesh){draws++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;expect(m.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);expect(m.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);expect(m.geometry.attributes.uv.array.every(Number.isFinite)).toBe(true);}});
    expect(draws).toBeLessThanOrEqual(8);expect(triangles).toBeLessThan(80_000);expect(documentFor(a.kind).asset.extras.staticPose).toBe(true);
    const n=normalizeInteriorAsset(scene,0,true),scale=new Vector3(a.width/1000,a.height/1000,a.depth/1000);n.scale.multiply(scale);n.position.multiply(scale);const normalized=new Box3().setFromObject(n,true);
    expect(normalized.min.y).toBeCloseTo(0,5);expect(normalized.getSize(new Vector3()).toArray()).toEqual(expect.arrayContaining([expect.closeTo(a.width/1000,5),expect.closeTo(a.height/1000,5),expect.closeTo(a.depth/1000,5)]));
  });
  it('sets editable starting heights without discarding saved elevations',()=>{
    expect(createFurnitureItem('cabinet_wall_shaker',[0,0],[]).elevation).toBe(1450);
    expect(createFurnitureItem('cabinet_stone_worktop',[0,0],[]).elevation+40).toBe(900);
    expect(createFurnitureItem('cabinet_oak_worktop',[0,0],[]).elevation+50).toBe(900);
    for(const a of KITCHEN_CABINETRY_COLLECTION){const item={...createFurnitureItem(a.kind,[2000,2500],[]),elevation:1030,rotationDegrees:90 as const,bounds:{width:a.width+20,depth:a.depth+10,height:a.height}};expect(item.playerCollision).toBe(false);expect(parseFurnitureItems(JSON.parse(JSON.stringify([item])))).toEqual([item]);}
  });
  it('leaves all three basin interiors open through the rim down to their actual drain/bowl floors',()=>{
    for(const[kind,xs]of[['cabinet_steel_sink',[0]],['cabinet_farmhouse_sink',[0]],['cabinet_double_sink',[-.355,.025]]] as const){for(const x of xs){const h=hits(kind,[x,1,-.06],[0,-1,0])[0];expect(h).toBeDefined();expect(h.point.y).toBeLessThan(.08);}}
    expect(parts('cabinet_double_sink').filter(a=>a.name==='hollow_sink_shell')).toHaveLength(2);
    expect(parts('cabinet_double_sink').filter(a=>a.name==='attached_drainboard_rib')).toHaveLength(9);
  });
  it('fits a real opening around the integrated sink, with no counter blocking its basin',()=>{
    const h=hits('cabinet_sink_base',[0,1.5,-.06],[0,-1,0])[0];expect(h.point.y).toBeGreaterThan(.65);expect(h.point.y).toBeLessThan(.75);
    expect(parts('cabinet_sink_base').some(a=>a.name==='counter_with_fitted_sink_opening')).toBe(true);
  });
  it('has open tap outlets instead of hidden solid cylinder caps',()=>{
    for(const[kind,z,y,r,clear]of[['cabinet_pull_down_tap',-.20,.15,.017,.29],['cabinet_bridge_tap',-.19,.20,.0115,.33]] as const){expect(hits(kind,[0,y,z],[0,1,0]).every(h=>h.point.y>clear)).toBe(true);expect(hits(kind,[r,y,z],[0,1,0]).some(h=>h.point.y<clear)).toBe(true);}
  });
  it('recesses shaker panels behind their actual surrounding timber frames',()=>{
    const panel=hits('cabinet_walnut_shaker',[0,.45,-2],[0,0,1])[0],frame=hits('cabinet_walnut_shaker',[.278,.45,-2],[0,0,1])[0];
    expect(panel.point.z-frame.point.z).toBeGreaterThan(.01);
    // Corner shelves/back panels must stay behind its recessed front doors.
    const cornerPanel=hits('cabinet_corner_base',[-.30,.50,-2],[0,0,1])[0];expect(cornerPanel.point.z).toBeGreaterThan(-.61);expect(cornerPanel.point.z).toBeLessThan(-.59);
    const left=hits('cabinet_corner_worktop',[-.4,1,.4],[0,-1,0]);expect(left.length).toBeGreaterThan(0);
    expect(hits('cabinet_corner_worktop',[.4,1,.4],[0,-1,0])).toHaveLength(0);
  });
  it('supports the open drawer and every long handle through joined geometry',()=>{
    for(const a of KITCHEN_CABINETRY_COLLECTION){const p=parts(a.kind),pulls=p.filter(x=>x.name==='connected_kitchen_pull'),standoffs=p.filter(x=>x.name==='attached_pull_standoff');for(const handle of pulls)expect(standoffs.filter(x=>bounds(x).intersectsBox(bounds(handle))).length).toBeGreaterThanOrEqual(2);}
    const p=parts('cabinet_open_drawer'),floor=bounds(p.find(a=>a.name==='open_drawer_floor')!);for(const utensil of p.filter(a=>a.name==='supported_cutlery'))expect(floor.distanceToPoint(new Vector3((utensil.min[0]+utensil.max[0])/2,utensil.min[1],(utensil.min[2]+utensil.max[2])/2))).toBeLessThan(.015);
    for(const slide of p.filter(a=>a.name==='joined_drawer_slide'))expect(p.filter(a=>a.name==='rebated_case_side').some(side=>bounds(side).intersectsBox(bounds(slide)))).toBe(true);
  });
  it('keeps the oven bay empty and the two waterfall panels attached to the island top',()=>{
    const h=hits('cabinet_oven_tower',[0,1.18,-2],[0,0,1])[0];expect(h.point.z).toBeGreaterThan(.25);
    const p=parts('cabinet_fluted_island'),top=bounds(p.find(a=>a.name==='bevelled_worktop')!);for(const end of p.filter(a=>a.name==='joined_waterfall_end_panel'))expect(bounds(end).intersectsBox(top)).toBe(true);
  });
  it('saves and reopens a complete edited new kitchen alongside earlier appliances',()=>{
    const items=KITCHEN_CABINETRY_COLLECTION.map((a,i)=>({...createFurnitureItem(a.kind,[2000+i*100,3000],[]),id:`qa-${i}`,rotationDegrees:90 as const,elevation:('elevation' in a?a.elevation:0)+10}));
    items.push({...createFurnitureItem('kitchen_bean_espresso',[1000,1000],[]),id:'qa-espresso',rotationDegrees:90,elevation:900});
    const restored=parsePlanScapeProject(JSON.parse(JSON.stringify(createCatalogPlanProject('golden',items))));expect(restored.interiors).toEqual(items);
  });
});
