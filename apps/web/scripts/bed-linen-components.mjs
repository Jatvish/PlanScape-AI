// Select whole connected textile components. Atlas edges/antialiasing must not
// remove individual faces and punch holes in a duvet or pillow.
import { Box3, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { LINEN_MASK } from './bed-linen-mask.mjs';

export function selectLinenComponents(geometry) {
  const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv,index=geometry.index;
  if(!p||!n||!uv)throw new Error('Source bedding needs positions, normals and UVs');
  const parents=Array.from({length:p.count},(_,i)=>i),welded=new Map();
  function root(i){while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;}
  function join(a,b){a=root(a);b=root(b);if(a!==b)parents[b]=a;}
  // Weld seams for connectivity only; original positions, UVs and normals stay.
  for(let i=0;i<p.count;i++) {
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(value=>Math.round(value*1e5)).join(',');
    if(welded.has(key))join(i,welded.get(key));else welded.set(key,i);
  }
  const faces=[];
  for(let i=0;i<(index?.count??p.count);i+=3) {
    const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);
    join(ids[0],ids[1]);join(ids[0],ids[2]);faces.push(ids);
  }
  const components=new Map();
  for(const ids of faces) {
    const key=root(ids[0]);
    if(!components.has(key))components.set(key,{faces:[],bounds:new Box3(),linenFaces:0});
    const component=components.get(key);component.faces.push(ids);
    for(const i of ids)component.bounds.expandByPoint(new Vector3(p.getX(i),p.getY(i),p.getZ(i)));
    const u=ids.reduce((sum,i)=>sum+uv.getX(i),0)/3,v=ids.reduce((sum,i)=>sum+uv.getY(i),0)/3;
    const x=Math.min(127,Math.max(0,Math.floor(u*128))),y=Math.min(127,Math.max(0,Math.floor(v*128)));
    if(LINEN_MASK[y*128+x]==='1')component.linenFaces++;
  }
  const retained=[...components.values()].filter(component=>
    component.linenFaces/component.faces.length>=.90 && component.bounds.max.y<.95);
  if(retained.length!==5)throw new Error(`Source bedding changed: expected duvet, two pillows and two mattress ends; got ${retained.length}`);
  const position=[],normal=[],tex=[],pillowRanges=[];
  for(const component of retained) {
    if(component.faces.length===220)pillowRanges.push({start:position.length/3,count:660,centerZ:-component.bounds.getCenter(new Vector3()).z});
    for(const ids of component.faces)for(const i of ids) {
      position.push(p.getX(i),p.getY(i),p.getZ(i));
      normal.push(n.getX(i),n.getY(i),n.getZ(i));tex.push(uv.getX(i),uv.getY(i));
    }
  }
  const result=new BufferGeometry();
  result.setAttribute('position',new Float32BufferAttribute(position,3));
  result.setAttribute('normal',new Float32BufferAttribute(normal,3));
  result.setAttribute('uv',new Float32BufferAttribute(tex,2));
  result.userData={selection:'complete-connected-components-v2',componentTriangleCounts:retained.map(component=>component.faces.length),pillowRanges};
  result.rotateY(Math.PI);result.computeBoundingBox();return result;
}
