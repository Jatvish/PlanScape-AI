// Offline original recliner mesh; uses the same detailed-model loading adapter.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Box3, CatmullRomCurve3, CylinderGeometry, Group, Mesh, MeshPhysicalMaterial, TubeGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PREMIUM_RECLINERS } from '../src/interiors/premiumRecliners.ts';

const root=fileURLToPath(new URL('../public/assets/realism/',import.meta.url));
globalThis.FileReader=class {
  readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();});}
  readAsDataURL(blob){blob.arrayBuffer().then(value=>{this.result=`data:application/octet-stream;base64,${Buffer.from(value).toString('base64')}`;this.onloadend?.();});}
};
const materials={
  leather:new MeshPhysicalMaterial({name:'espresso_grained_leather',color:'#5b4b3e',metalness:0,roughness:.53,clearcoat:.12,clearcoatRoughness:.48}),
  welt:new MeshPhysicalMaterial({name:'tonal_leather_welt',color:'#665345',metalness:0,roughness:.62}),
  metal:new MeshPhysicalMaterial({name:'blackened_steel_mechanism',color:'#202322',metalness:.8,roughness:.35}),
  control:new MeshPhysicalMaterial({name:'brushed_nickel_controls',color:'#a0a7ac',metalness:.95,roughness:.28}),
  rubber:new MeshPhysicalMaterial({name:'rubber_floor_glides',color:'#22221f',metalness:0,roughness:.85}),
};
function mesh(g,name,geometry,material,position=[0,0,0],rotation=[0,0,0]) {
  const item=new Mesh(geometry,materials[material]);item.name=name;item.position.set(...position);item.rotation.set(...rotation);g.add(item);return item;
}
function box(g,name,w,h,d,position,material,r=.02,rotation=[0,0,0]) {
  return mesh(g,name,mergeVertices(new RoundedBoxGeometry(w,h,d,3,Math.min(r,h*.45,w*.45,d*.45))),material,position,rotation);
}
function pipe(g,name,points,r,material,closed=false) {
  return mesh(g,name,new TubeGeometry(new CatmullRomCurve3(points.map(p=>new Vector3(...p)),closed),64,r,6,closed),material);
}
function upholstery(g,name,w,h,d,position,rotation=[0,0,0],radius=.065) {
  const panel=new Group();panel.name=name;panel.position.set(...position);panel.rotation.set(...rotation);g.add(panel);
  const geometry=new RoundedBoxGeometry(w,h,d,4,Math.min(radius,w*.4,h*.4,d*.4));
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const edge=Math.max(Math.abs(x)/(w/2),Math.abs(y)/(h/2));
    const front=Math.max(0,-z/(d/2));
    const wrinkle=.0017*Math.sin(x*76+y*22)*Math.sin(y*35)*edge**6;
    p.setZ(i,z-front*(.012*Math.sin(Math.PI*x/w+Math.PI/2)*Math.sin(Math.PI*y/h+Math.PI/2)+wrinkle));
  }
  geometry.computeVertexNormals();mesh(panel,`${name}_leather`,mergeVertices(geometry),'leather');
  const points=[],r=Math.min(.035,h*.18,w*.18);
  for(const [cx,cy,start] of [[w/2-r,h/2-r,0],[-w/2+r,h/2-r,Math.PI/2],[-w/2+r,-h/2+r,Math.PI],[w/2-r,-h/2+r,3*Math.PI/2]]) {
    for(let i=0;i<=6;i++){const a=start+i*Math.PI/12;points.push([cx+r*Math.cos(a),cy+r*Math.sin(a),-d/2+.014]);}
  }
  pipe(panel,`${name}_tailored_welt`,points,.002,'welt',true);return panel;
}
const asset=PREMIUM_RECLINERS[0],g=new Group();g.name=asset.label;
box(g,'upholstered_lower_body',.91,.23,.84,[0,.255,.03],'leather',.06);
for(const x of [-.365,.365])for(const z of [-.29,.34]) {
  box(g,'concealed_steel_foot',.056,.135,.066,[x,.0675,z],'metal',.006);
  box(g,'protective_floor_glide',.054,.009,.064,[x,.0045,z],'rubber',.004);
}
upholstery(g,'deep_seat_cushion',.67,.72,.165,[0,.473,-.07],[Math.PI/2,0,0],.065);
// Independent lumbar, back and head cushions follow one continuous reclining frame.
upholstery(g,'reclining_back_frame',.72,.70,.17,[0,.735,.38],[.21,0,0],.065);
upholstery(g,'lumbar_roll',.655,.21,.18,[0,.615,.235],[.21,0,0],.07);
upholstery(g,'upper_back_cushion',.66,.32,.20,[0,.842,.312],[.21,0,0],.065);
upholstery(g,'padded_headrest',.66,.17,.21,[0,1.012,.386],[.21,0,0],.06);
for(const x of [-.413,.413]) {
  upholstery(g,'padded_arm_body',.184,.34,.82,[x,.45,.035],[0,0,0],.065);
  upholstery(g,'soft_arm_cap',.184,.105,.80,[x,.652,.015],[0,0,0],.045);
  pipe(g,'arm_side_seam',[[x+Math.sign(x)*.078,.35,-.335],[x+Math.sign(x)*.085,.52,-.31],[x+Math.sign(x)*.083,.58,.26]],.002,'welt');
}
upholstery(g,'raised_footrest',.67,.47,.11,[0,.444,-.705],[Math.PI/2+.16,0,0],.035);
upholstery(g,'footrest_lower_return',.66,.16,.085,[0,.382,-.895],[Math.PI/2+.38,0,0],.03);
for(const x of [-.26,.26]) {
  pipe(g,'recliner_linkage',[[x,.27,-.26],[x,.32,-.55],[x,.398,-.78]],.014,'metal');
  pipe(g,'secondary_linkage',[[x,.26,-.45],[x,.36,-.63],[x,.391,-.77]],.009,'metal');
  const pin=mesh(g,'hinge_pin',new CylinderGeometry(.014,.014,.026,20),'control',[x,.32,-.55],[0,0,Math.PI/2]);pin.name='visible_hinge_pin';
}
// Right-side switch panel faces outward, with two independent rocker buttons.
box(g,'recessed_control_panel',.009,.048,.10,[.507,.49,-.15],'metal',.004);
for(const z of [-.178,-.123])box(g,'recline_control_switch',.012,.027,.038,[.512,.49,z],'control',.004);

// Scale once during authoring so catalogue dimensions equal actual asset bounds.
const original=new Box3().setFromObject(g,true),size=original.getSize(new Vector3());
g.scale.set(asset.width/1000/size.x,asset.height/1000/size.y,asset.depth/1000/size.z);
const doc=await new GLTFExporter().parseAsync(g,{binary:false,onlyVisible:true});
const bytes=Buffer.from(doc.buffers[0].uri.split(',')[1],'base64');doc.buffers[0].uri=`${asset.assetId}.bin`;
doc.images=[];doc.textures=[];doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
for(const channel of ['diffuse','arm','normal']) {const index=doc.images.length;doc.images.push({uri:`../materials/leather_white/${channel}.jpg`});doc.textures.push({source:index,sampler:0});}
for(const material of doc.materials)if(material.name==='espresso_grained_leather') {
  material.pbrMetallicRoughness.baseColorTexture={index:0};
  material.pbrMetallicRoughness.metallicRoughnessTexture={index:1};
  material.normalTexture={index:2,scale:.38};material.occlusionTexture={index:1,strength:.3};
}
doc.asset.extras={author:'PlanScape',license:'CC0-1.0',nativeBoundsMm:{width:asset.width,depth:asset.depth,height:asset.height},front:'-Z',pose:'fixed reclining lounge position',features:asset.detail};
const dir=path.join(root,asset.assetId);await mkdir(dir,{recursive:true});await writeFile(path.join(dir,`${asset.assetId}.bin`),bytes);
const json=Buffer.from(JSON.stringify(doc));await writeFile(path.join(dir,`${asset.assetId}_1k.gltf`),json);
const lock=JSON.parse(await readFile(path.join(root,'asset-lock.json'),'utf8'));
const files=[[`${asset.assetId}/${asset.assetId}.bin`,bytes],[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([relative,data])=>({path:relative,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));
const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original recliner geometry'},files};
const index=lock.assets.findIndex(entry=>entry.id===asset.assetId);if(index<0)lock.assets.push(record);else lock.assets[index]=record;
await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');console.log(`${asset.label}: ${(bytes.length/1024).toFixed(0)} KiB`);
