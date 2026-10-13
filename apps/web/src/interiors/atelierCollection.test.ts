/// <reference types="node" />
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest';
import {Box3,Group,Mesh,Raycaster,Texture,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {ATELIER_COLLECTION} from './atelierCollection';
import {RESIDENTIAL_COLLECTION} from './residentialCollection';
import {AVAILABLE_FURNITURE_CATALOG,createFurnitureItem,parseFurnitureItems} from './interiorTypes';
import {detailedAssetCredit,getDetailedAsset} from './detailedAssets';
import {exampleBuilding,parseBuildingModel} from '../building/buildingModel';
import {EMPTY_STOREY_INTERIORS} from '../building/storeyInteriors';
import lock from '../../public/assets/realism/asset-lock.json';

const root=fileURLToPath(new URL('../../public/assets/realism/',import.meta.url));
const scenes=new Map<string,Group>();
const documentFor=(kind:string)=>JSON.parse(readFileSync(path.join(root,kind,`${kind}_1k.gltf`),'utf8'));
vi.stubGlobal('ProgressEvent',class {constructor(readonly type:string){}});
afterAll(()=>vi.unstubAllGlobals());
beforeAll(async()=>{
  for(const asset of ATELIER_COLLECTION){
    const doc=documentFor(asset.kind);
    for(const buffer of doc.buffers)buffer.uri=`data:application/octet-stream;base64,${readFileSync(path.join(root,asset.assetId,buffer.uri)).toString('base64')}`;
    const loader=new GLTFLoader();loader.register(()=>({name:'CPU_ATELIER_TEXTURES',loadTexture:async()=>new Texture()}));
    const {scene}=await loader.parseAsync(JSON.stringify(doc),'');scene.updateMatrixWorld(true);scenes.set(asset.kind,scene);
  }
},20_000);
function hits(kind:string,point:readonly[number,number,number],direction:readonly[number,number,number]){
  return new Raycaster(new Vector3(...point),new Vector3(...direction)).intersectObject(scenes.get(kind)!,true);
}
function materialName(hit:ReturnType<typeof hits>[number]){return ((hit.object as Mesh).material as {name:string}).name;}

describe('separate Atelier furniture designs',()=>{
  it('adds eight distinct selectable meshes while retaining every residential design',()=>{
    expect(ATELIER_COLLECTION).toHaveLength(8);
    expect(ATELIER_COLLECTION.filter(a=>a.family==='Beds')).toHaveLength(3);
    expect(ATELIER_COLLECTION.filter(a=>a.family==='Storage')).toHaveLength(5);
    const hashes=new Set<string>();let bytes=0;
    for(const asset of ATELIER_COLLECTION){
      expect(AVAILABLE_FURNITURE_CATALOG.some(a=>a.kind===asset.kind&&a.finishMode==='fixed')).toBe(true);
      const record=lock.assets.find(a=>a.id===asset.assetId)!;
      bytes+=record.files.reduce((sum,f)=>sum+f.bytes,0);
      hashes.add(createHash('sha256').update(readFileSync(path.join(root,asset.assetId,`${asset.assetId}.bin`))).digest('hex'));
    }
    expect(hashes.size).toBe(8);expect(bytes).toBeLessThan(10*1024*1024);
    for(const asset of RESIDENTIAL_COLLECTION)expect(AVAILABLE_FURNITURE_CATALOG.some(a=>a.kind===asset.kind)).toBe(true);
  });
  it.each(ATELIER_COLLECTION)('uses measured geometry and bounded render cost for $kind',asset=>{
    const scene=scenes.get(asset.kind)!,bounds=new Box3().setFromObject(scene,true),size=bounds.getSize(new Vector3());
    expect({width:Math.round(size.x*1000),depth:Math.round(size.z*1000),height:Math.round(size.y*1000)}).toEqual({width:asset.width,depth:asset.depth,height:asset.height});
    expect(bounds.min.y).toBeGreaterThanOrEqual(-.00001);
    let draws=0,triangles=0;scene.traverse(m=>{if(m instanceof Mesh){draws++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});
    expect(draws).toBeLessThanOrEqual(7);expect(triangles).toBeLessThan(80_000);
    const doc=documentFor(asset.kind);expect(doc.materials.some((m:{normalTexture?:unknown})=>m.normalTexture)).toBe(true);
    if(asset.family==='Beds'){
      expect(doc.asset.extras.bedding.componentTriangleCounts).toEqual([86,84,1809,220,220]);
      expect(detailedAssetCredit(getDetailedAsset(asset.kind)!).label).toContain('Kirill Sannikov');
    }
  });
  it('keeps each woven throw close to actual folded linen, above its support',()=>{
    for(const [kind,mat] of [['atelier_wrap_bed','olive'],['atelier_petalled_bed','rust'],['atelier_saddle_bed','charcoal']]){
      for(const x of [-.60,0,.60])for(const z of [-.66,-.45,-.26]){
        const surfaces=hits(kind,[x,1.8,z],[0,-1,0]);
        const top=surfaces[0],linen=surfaces.find(hit=>materialName(hit)==='heritage_linen')!;
        expect(materialName(top)).toBe(mat);expect(linen).toBeDefined();
        expect(top.point.y-linen.point.y).toBeGreaterThan(.001);
        expect(top.point.y-linen.point.y).toBeLessThan(.010);
      }
    }
  });
  it('builds rounded crowns and continuous wrap curvature rather than box heads',()=>{
    const centre=hits('atelier_petalled_bed',[0,2,1.125],[0,-1,0])[0];
    const shoulder=hits('atelier_petalled_bed',[.125,2,1.125],[0,-1,0])[0];
    expect(centre.point.y-shoulder.point.y).toBeGreaterThan(.04);
    const middle=hits('atelier_wrap_bed',[0,1.10,0],[0,0,1])[0];
    const wing=hits('atelier_wrap_bed',[1.0,1.10,0],[0,0,1])[0];
    expect(middle.point.z-wing.point.z).toBeGreaterThan(.12);
  });
  it('curves all six dresser fronts and keeps the gallery bays genuinely open',()=>{
    for(const y of [.30,.51,.73]){
      const inner=hits('atelier_bow_dresser',[.15,y,-1],[0,0,1])[0];
      const outer=hits('atelier_bow_dresser',[.65,y,-1],[0,0,1])[0];
      expect(outer.point.z-inner.point.z).toBeGreaterThan(.025);
    }
    expect(hits('atelier_step_bookcase',[.67,1.69,-1],[0,0,1])).toHaveLength(0);
    const shelf=hits('atelier_step_bookcase',[.67,1.79,0],[0,-1,0])[0];
    expect(shelf.point.y).toBeCloseTo(1.25,2);
  });
  it('uses transparent vitrine glazing and actual hollow ceramics',()=>{
    const doc=documentFor('atelier_glass_vitrine'),glass=doc.materials.find((m:{name:string})=>m.name==='glass');
    expect(glass.alphaMode).toBe('BLEND');expect(glass.pbrMetallicRoughness.baseColorFactor[3]).toBeLessThan(.20);
    const surface=hits('atelier_glass_vitrine',[-.21,.84,.025],[0,-1,0]).find(hit=>materialName(hit)==='ceramic')!;
    expect(surface.point.y).toBeLessThan(.60); // The ray enters the open vessel, not an opaque cap.
  });
  it('fits stone display shelves inside bays with ledges attached to real dividers',()=>{
    type Component={name:string;min:[number,number,number];max:[number,number,number]};
    const parts=documentFor('atelier_step_bookcase').asset.extras.components as Component[];
    const boxFor=(part:Component)=>new Box3(new Vector3(...part.min),new Vector3(...part.max));
    const dividers=parts.filter(p=>['staggered_open_bay_divider','gallery_outer_upright'].includes(p.name));
    const shelves=parts.filter(p=>p.name==='inset_stone_display_shelf');
    const ledges=parts.filter(p=>p.name==='stone_shelf_support_ledge');
    for(const shelf of shelves){
      for(const divider of dividers)expect(boxFor(shelf).intersectsBox(boxFor(divider))).toBe(false);
      const attached=ledges.filter(p=>Math.abs(p.max[1]-shelf.min[1])<.0001&&p.min[0]<shelf.max[0]&&p.max[0]>shelf.min[0]);
      expect(attached).toHaveLength(2);
      for(const ledge of attached)expect(dividers.some(p=>boxFor(p).intersectsBox(boxFor(ledge)))).toBe(true);
    }
  });
  it('round-trips all new kinds and editable bounds on raised rotated floors',()=>{
    const b=exampleBuilding(),alignment={offsetMm:[300,500] as const,rotationDegrees:90 as const};
    for(const asset of ATELIER_COLLECTION){
      const item={...createFurnitureItem(asset.kind,[5000,4500],[]),rotationDegrees:90 as const,elevation:80};
      expect(parseFurnitureItems(JSON.parse(JSON.stringify([item])))).toEqual([item]);
      const input={...b,stairs:[],storeys:[{...b.storeys[0],alignment},{...b.storeys[1],alignment,interiors:{...EMPTY_STOREY_INTERIORS,furnitureItems:[item]}}]};
      expect(parseBuildingModel(JSON.parse(JSON.stringify(input))).storeys[1].interiors?.furnitureItems).toEqual([item]);
    }
  });
});
