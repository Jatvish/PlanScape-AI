import {BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,type Object3D} from 'three';

const geometries=new WeakMap<BufferGeometry,BufferGeometry>();
const covers=new WeakMap<BufferGeometry,BufferGeometry>();
const materials=new WeakMap<MeshStandardMaterial,MeshStandardMaterial>();
const blanketColour=[.84,.85,.87] as const;

/** Derive shared immutable vertex colours without changing loaded source assets. */
function contrastingGeometry(source: BufferGeometry, wholeCover: boolean): BufferGeometry {
  const cache=wholeCover?covers:geometries;
  const cached=cache.get(source);
  if(cached)return cached;
  const p=source.attributes.position,index=source.index;
  const colours=new Float32Array(p.count*3).fill(1);
  if(wholeCover){
    for(let i=0;i<p.count;i++)colours.set(blanketColour,i*3);
  } else {
    const parents=Array.from({length:p.count},(_,i)=>i);
    const welded=new Map<string,number>();
    const root=(i:number):number=>{
      while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}
      return i;
    };
    const join=(a:number,b:number)=>{a=root(a);b=root(b);if(a!==b)parents[b]=a;};
    for(let i=0;i<p.count;i++){
      const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e5)).join(',');
      const old=welded.get(key);
      if(old===undefined)welded.set(key,i);else join(i,old);
    }
    const faces:number[][]=[];
    for(let i=0;i<(index?.count??p.count);i+=3){
      const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);
      join(ids[0],ids[1]);join(ids[0],ids[2]);faces.push(ids);
    }
    const counts=new Map<number,number>();
    for(const ids of faces){const key=root(ids[0]);counts.set(key,(counts.get(key)??0)+1);}
    // The credited GothicBed source has one complete 1809-triangle duvet and
    // separate 220-triangle pillows. Tint whole components, preserving UV seams.
    for(let i=0;i<p.count;i++)if(counts.get(root(i))===1809)colours.set(blanketColour,i*3);
  }
  const geometry=source.clone();
  geometry.setAttribute('color',new Float32BufferAttribute(colours,3));
  cache.set(source,geometry);
  return geometry;
}

export function applyBeddingContrast(instance: Object3D, kind?: string): void {
  instance.traverse(node=>{
    if(!(node instanceof Mesh)||!(node.material instanceof MeshStandardMaterial))return;
    const cloud=kind==='luxury_cloud_bed';
    if(!['heritage_linen','GothicBed_01'].includes(node.material.name) &&
        !(cloud && ['fabric','linen'].includes(node.material.name)))return;
    node.geometry=contrastingGeometry(node.geometry,cloud && node.material.name==='fabric');
    let material=materials.get(node.material);
    if(!material){material=node.material.clone();material.vertexColors=true;materials.set(node.material,material);}
    node.material=material;
  });
}
