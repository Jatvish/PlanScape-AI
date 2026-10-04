// Offline upholstery authoring. No changes to floor-plan generation or runtime
// geometry. Reference-inspired originals, not scanned manufacturer products.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Box3, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry,
  ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshPhysicalMaterial,
  Shape, TubeGeometry, Vector3 } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { REFERENCE_SOFAS } from '../src/interiors/referenceSofas.ts';

const root = fileURLToPath(new URL('../public/assets/realism/', import.meta.url));
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(value => { this.result = value; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(value => { this.result = `data:application/octet-stream;base64,${Buffer.from(value).toString('base64')}`; this.onloadend?.(); }); }
};

/** Six continuous parametric faces: rounded shoulders, inflated panels and
 * small edge-local cloth folds. Indexed topology avoids expensive triangle soup. */
function upholsteredGeometry(w, h, d, radius, loft = .018, folded = true) {
  const sizes = [w, h, d], positions = [], uvs = [], indices = [];
  const inner = sizes.map(size => size / 2 - radius);
  for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    const na = Math.max(10, Math.ceil(sizes[a] * 22)), nb = Math.max(10, Math.ceil(sizes[b] * 22));
    const first = positions.length / 3;
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const p = [0, 0, 0]; p[axis] = sign * sizes[axis] / 2;
      p[a] = (i / na - .5) * sizes[a]; p[b] = (j / nb - .5) * sizes[b];
      const core = p.map((v, k) => Math.max(-inner[k], Math.min(inner[k], v)));
      const offset = p.map((v, k) => v - core[k]), length = Math.hypot(...offset);
      const rounded = core.map((v, k) => v + offset[k] / length * radius);
      const x = rounded[0], z = rounded[2];
      const fx = Math.max(0, 1 - (2 * x / w) ** 2), fz = Math.max(0, 1 - (2 * z / d) ** 2);
      // Inflate broad cushion faces, retaining a subtly pinched sewn edge.
      const top = rounded[1] / (h / 2);
      rounded[1] += top * loft * fx * fz;
      if (folded) {
        const edgeX = Math.exp(-(((Math.abs(x) - w * .39) / .065) ** 2));
        const edgeZ = Math.exp(-(((Math.abs(z) - d * .39) / .06) ** 2));
        rounded[1] += Math.abs(top) * .0038 * (edgeX * Math.sin(z * 63) + edgeZ * Math.sin(x * 57)) * Math.min(1, fx + fz);
        // Short fan folds near the stitched corners, fading into the centre.
        const corner=Math.exp(-(((Math.abs(x)-w*.37)/.10)**2+((Math.abs(z)-d*.37)/.10)**2));
        rounded[1] += Math.abs(top)*.005*corner*Math.sin((Math.abs(x)+Math.abs(z))*95);
      }
      positions.push(...rounded);
      // Physical repeat: one scan tile per 0.18 m of cloth, not one per object.
      uvs.push(p[a] / .18, p[b] / .18);
      if (i < na && j < nb) {
        const q = first + j * (na + 1) + i, next = q + na + 1;
        if (sign > 0) indices.push(q, q + 1, next, q + 1, next + 1, next);
        else indices.push(q, next, q + 1, q + 1, next, next + 1);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2)); geo.setIndex(indices); geo.computeVertexNormals();
  // Analytic rounded normals on panel joins remove seams in the six-face mesh.
  const normals = geo.attributes.normal;
  for (let i = 0; i < normals.count; i++) {
    const p = positions.slice(i * 3, i * 3 + 3);
    const n = new Vector3(...p.map((v, k) => v - Math.max(-inner[k], Math.min(inner[k], v)))).normalize();
    const outside = p.filter((v, k) => Math.abs(v) > inner[k] + .0001).length;
    if (outside > 1) normals.setXYZ(i, n.x, n.y, n.z);
  }
  return geo;
}
function add(parent, geometry, material, name, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const mesh = new Mesh(geometry, material); mesh.name = name;
  mesh.position.set(...position); mesh.rotation.set(...rotation); parent.add(mesh); return mesh;
}
function welt(parent, w, d, y, material, name, radius = .055) {
  const points = [];
  // Ordered quadrants around the rectangle; no crossing diagonal seams.
  for (const [cx, cz, start] of [[w/2-radius,d/2-radius,0],[-w/2+radius,d/2-radius,Math.PI/2],[-w/2+radius,-d/2+radius,Math.PI],[w/2-radius,-d/2+radius,3*Math.PI/2]]) {
    for (let i=0;i<=8;i++) {const a=start+i*Math.PI/16;points.push(new Vector3(cx+radius*Math.cos(a),y,cz+radius*Math.sin(a)));}
  }
  add(parent,new TubeGeometry(new CatmullRomCurve3(points,true),104,.0022,5,true),material,name);
}
function cushion(parent, w, h, d, position, material, name, { back=false, yaw=0, radius=.075, loft=.025, piping=true }={}) {
  const group = new Group(); group.name=name; group.position.set(...position);
  group.rotation.order='YXZ';
  group.rotation.set(back?1.37:0,yaw,0); parent.add(group);
  add(group,upholsteredGeometry(w,h,d,Math.min(radius,h*.45),loft),material,`${name}_cloth`);
  if(piping)welt(group,w+.003,d+.003,0,material,`${name}_piping`,Math.min(radius,w*.22,d*.22));
  return group;
}
function roundedPolygon(points,radius) {
  const shape=new Shape(),entry=[],exit=[];
  for(let i=0;i<points.length;i++) {
    const p=points[i],prev=points[(i+points.length-1)%points.length],next=points[(i+1)%points.length];
    const before=new Vector3(prev[0]-p[0],prev[1]-p[1],0).normalize().multiplyScalar(radius);
    const after=new Vector3(next[0]-p[0],next[1]-p[1],0).normalize().multiplyScalar(radius);
    entry.push([p[0]+before.x,p[1]+before.y]);exit.push([p[0]+after.x,p[1]+after.y]);
  }
  shape.moveTo(...entry[0]);
  for(let i=0;i<points.length;i++){shape.quadraticCurveTo(...points[i],...exit[i]);shape.lineTo(...entry[(i+1)%points.length]);}
  shape.closePath();return shape;
}
function connectedBase(parent, span, depth, y, h, material, soft) {
  // Exterior L perimeter, one single extrusion, open fourth quadrant.
  const correct=[[0,-span],[span,-span],[span,0],[span-depth,0],[span-depth,-(span-depth)],[0,-(span-depth)]];
  const shape=roundedPolygon(correct,soft?.23:.035);
  const geo=new ExtrudeGeometry(shape,{depth:h,bevelEnabled:true,bevelSegments:4,bevelSize:soft?.026:.009,bevelThickness:soft?.026:.009,curveSegments:12});
  const uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/.18,uv.getY(i)/.18);
  add(parent,geo,material,'continuous_L_upholstered_frame',[0,y,0],[-Math.PI/2,0,0]);
}
function feet(parent,points,material) {
  for(const [i,[x,z]] of points.entries())add(parent,new CylinderGeometry(.033,.025,.135,12),material,`black_timber_foot_${i}`,[x,.0675,z]);
}
function arm(parent, position, yaw, material, soft, name) {
  const group=new Group();group.position.set(...position);group.rotation.y=yaw;parent.add(group);
  add(group,upholsteredGeometry(soft?.34:.205,.49,1.01,soft?.16:.086,soft?.032:.009,false),material,name,[0,.55,0]);
  // Subtle fabric welt down both front arm shoulders, not a contrasting band.
  for(const side of [-1,1]){
    const points=[new Vector3(side*.06,.36,-.503),new Vector3(side*.07,.60,-.504),new Vector3(side*.025,.78,-.46)];
    add(group,new TubeGeometry(new CatmullRomCurve3(points),24,.0018,5),material,`${name}_bound_edge_${side}`);
  }
}
function throwPillow(parent, position, yaw, material, name) {
  const pillow=cushion(parent,.43,.15,.44,position,material,name,{back:true,yaw,radius:.064,loft:.074});
  pillow.rotation.z=.07*(position[0]<1?1:-1);
}
function build(asset) {
  const soft=asset.kind==='atelier_ivory_corner', corner=asset.kind.endsWith('_corner');
  const finish=asset.kind==='atelier_brown_corner'
    ? {name:'mayfair_dark_beige_weave',cloth:'#a18d75',sheen:'#c1ae94',pillow:'#c1ae94',pillowSheen:'#d6c8b2'}
    : asset.kind==='atelier_navy_corner'
      ? {name:'mayfair_midnight_weave',cloth:'#253341',sheen:'#626e78',pillow:'#626e78',pillowSheen:'#929da4'}
      : {name:soft?'ivory_woven_linen':'mayfair_grey_weave',cloth:soft?'#e4ddcf':'#939696',sheen:soft?'#f1e8d8':'#b8bbba',pillow:'#e9e3d7',pillowSheen:'#fff7e9'};
  const cloth=new MeshPhysicalMaterial({name:finish.name,color:finish.cloth,roughness:.92,metalness:0,sheen:.8,sheenColor:new Color(finish.sheen),sheenRoughness:.85});
  const pillowMat=new MeshPhysicalMaterial({name:'matching_warm_white_pillows',color:finish.pillow,roughness:.95,sheen:.6,sheenColor:new Color(finish.pillowSheen),sheenRoughness:.95});
  const timber=new MeshPhysicalMaterial({name:'black_stained_timber',color:'#171b1a',roughness:.57,metalness:0});
  const g=new Group();g.name=asset.label;
  const span=soft?3.10:3.06,depth=1.06,seat=.905,seatY=soft?.37:.42;
  const frameBottom=soft?.045:.135,frameHeight=soft?.22:.18;
  if(corner) {
    connectedBase(g,span,depth,frameBottom,frameHeight,cloth,soft);
    // Continuous support backs with a shared corner, not disconnected boxes.
    add(g,upholsteredGeometry(span-.22,.46,.23,.10,.004,false),cloth,'rear_upholstered_support', [span/2,.555,span-.12]);
    add(g,upholsteredGeometry(.23,.46,span-.34,.10,.004,false),cloth,'return_upholstered_support',[span-.12,.555,(span-.34)/2]);
    const c=span-.58,first=.64,second=(first+c)/2;
    for(const [i,x] of [first,second].entries()) {
      cushion(g,seat,.21,.83,[x,seatY,c-.02],cloth,`seat_rear_${i}`,{loft:soft?.034:.022});
      cushion(g,seat-.015,soft?.25:.21,.57,[x,.684,span-.275],cloth,`loose_back_rear_${i}`,{back:true,loft:soft?.065:.047});
    }
    cushion(g,.91,.21,.91,[c,seatY,c],cloth,'shared_corner_seat',{loft:.032});
    // Two perpendicular corner back cushions close the corner without a
    // duplicated headrest or overlapping full-size seat.
    cushion(g,.91,soft?.25:.21,.57,[c,.684,span-.275],cloth,'corner_back_rear',{back:true,loft:soft?.065:.047});
    cushion(g,.70,soft?.25:.21,.57,[span-.275,.684,c-.12],cloth,'corner_back_return',{back:true,yaw:Math.PI/2,loft:soft?.065:.047});
    for(const [i,z] of [first,second].entries()) {
      cushion(g,seat,.21,.83,[c-.02,seatY,z],cloth,`seat_return_${i}`,{yaw:Math.PI/2,loft:soft?.034:.022});
      cushion(g,seat-.015,soft?.25:.21,.57,[span-.275,.684,z],cloth,`loose_back_return_${i}`,{back:true,yaw:Math.PI/2,loft:soft?.065:.047});
    }
    arm(g,[.125,0,c-.02],0,cloth,soft,'left_end_arm');
    arm(g,[c-.02,0,.125],Math.PI/2,cloth,soft,'return_end_arm');
    throwPillow(g,[.43,.669,span-.48],-.17,pillowMat,'left_scatter_pillow');
    throwPillow(g,[span-.48,.669,.43],Math.PI/2+.17,pillowMat,'right_scatter_pillow');
    throwPillow(g,[c-.14,.69,c-.12],Math.PI/4,pillowMat,'corner_scatter_pillow');
    if(!soft)feet(g,[[.22,span-.22],[.22,span-.88],[span-.88,.22],[span-.22,.22],[span-.22,span-.22],[span-.90,span-.90]],timber);
  } else {
    const count=asset.kind.includes('two_seat')?2:3,w=count*.93+.28;
    add(g,upholsteredGeometry(w,.18,depth,.055,.004,false),cloth,'continuous_Mayfair_frame',[w/2,frameBottom+.09,depth/2]);
    add(g,upholsteredGeometry(w-.08,.46,.23,.10,.004,false),cloth,'rear_upholstered_support',[w/2,.555,depth-.12]);
    for(let i=0;i<count;i++) {
      const x=.14+.465+i*.93;
      cushion(g,seat,.21,.83,[x,seatY,.48],cloth,`seat_${i}`,{loft:.022});
      cushion(g,seat-.015,.21,.57,[x,.684,depth-.275],cloth,`loose_back_${i}`,{back:true,loft:.047});
    }
    arm(g,[.105,0,.50],0,cloth,false,'left_end_arm');arm(g,[w-.105,0,.50],0,cloth,false,'right_end_arm');
    throwPillow(g,[.39,.669,depth-.48],-.17,pillowMat,'left_scatter_pillow');
    throwPillow(g,[w-.39,.669,depth-.48],.17,pillowMat,'right_scatter_pillow');
    feet(g,[[.20,.18],[w-.20,.18],[.20,depth-.18],[w-.20,depth-.18]],timber);
  }
  g.userData={seating:{collection:soft?'Serene':'Mayfair',layout:corner?'L':'straight',seats:corner?5:asset.kind.includes('two_seat')?2:3,connectedBase:true,seatWidthMm:905,seatDepthMm:830,seatTopMm:Math.round((seatY+.105+.025)*1000),fabricRepeatMm:180,sharedSet:!soft?'Mayfair':undefined}};
  return g;
}
const lock=JSON.parse(await readFile(path.join(root,'asset-lock.json'),'utf8'));
const variants=['atelier_brown_corner','atelier_navy_corner'];
for(const asset of REFERENCE_SOFAS.filter(asset=>!process.argv.includes('--variants-only')||variants.includes(asset.kind))) {
  const group=build(asset),bounds=new Box3().setFromObject(group,true),size=bounds.getSize(new Vector3());
  const doc=await new GLTFExporter().parseAsync(group,{binary:false,onlyVisible:true});
  const binary=Buffer.from(doc.buffers[0].uri.split(',')[1],'base64');
  const sharedGeometry=variants.includes(asset.kind);
  if(sharedGeometry) {
    const grey=await readFile(path.join(root,'atelier_grey_corner/atelier_grey_corner.bin'));
    if(!binary.equals(grey))throw new Error(`Mayfair variant ${asset.kind} geometry differs from the grey original; rebuild the full collection first.`);
  }
  doc.buffers[0].uri=sharedGeometry?'../atelier_grey_corner/atelier_grey_corner.bin':`${asset.assetId}.bin`;
  doc.images=[];doc.textures=[];doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
  for(const channel of ['normal','arm']){const index=doc.images.length;doc.images.push({uri:`../materials/denim_fabric_05/${channel}.jpg`});doc.textures.push({source:index,sampler:0});}
  // Neutral cloth uses the source's weave normal/roughness, not its tinted
  // diffuse. Constant dye colour preserves the reference's coherent finish.
  for(const material of doc.materials)if(material.name!=='black_stained_timber') {
    material.normalTexture={index:0,scale:.52};material.pbrMetallicRoughness.metallicRoughnessTexture={index:1};
    // ARM blue carries incidental source metallic pixels; cloth is dielectric.
    material.pbrMetallicRoughness.metallicFactor=0;
  }
  doc.asset.extras={author:'PlanScape',collection:'Reference upholstery',license:'CC0-1.0',front:'-Z',nativeBoundsMm:{width:Math.round(size.x*1000),depth:Math.round(size.z*1000),height:Math.round(size.y*1000)},...group.userData};
  const json=Buffer.from(JSON.stringify(doc)),directory=path.join(root,asset.assetId);await mkdir(directory,{recursive:true});
  if(!sharedGeometry)await writeFile(path.join(directory,`${asset.assetId}.bin`),binary);
  await writeFile(path.join(directory,`${asset.assetId}_1k.gltf`),json);
  const files=[...(!sharedGeometry?[[`${asset.assetId}/${asset.assetId}.bin`,binary]]:[]),[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([relative,data])=>({path:relative,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));
  const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original reference-inspired upholstery'},files};
  const old=lock.assets.findIndex(row=>row.id===asset.assetId);if(old<0)lock.assets.push(record);else lock.assets[old]=record;
  console.log(asset.label,binary.length,doc.asset.extras.nativeBoundsMm);
}
await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');
