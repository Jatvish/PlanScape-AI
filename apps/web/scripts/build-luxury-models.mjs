// Offline authoring only. Produces local glTF assets consumed by the existing
// interior adapter; this code never participates in floor-plan reconstruction.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Box3, BufferGeometry, Float32BufferAttribute, CatmullRomCurve3, Curve, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group,
  LatheGeometry, Mesh, MeshPhysicalMaterial, Shape, SphereGeometry, TorusGeometry,
  TubeGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LUXURY_COLLECTION } from '../src/interiors/luxuryCollection.ts';
import { SEATING_OFFICE_COLLECTION } from '../src/interiors/seatingOfficeCollection.ts';
import { REFINED_SEATING_BEDS } from '../src/interiors/refinedSeatingBeds.ts';
import { loadHeritageLinen } from './bed-linen-source.mjs';
import { drapedBedTextile } from './draped-bed-textile.mjs';

const root = fileURLToPath(new URL('../public/assets/realism/', import.meta.url));
const heritageLinen = await loadHeritageLinen(root);
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(value => { this.result = value; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(value => { this.result = `data:application/octet-stream;base64,${Buffer.from(value).toString('base64')}`; this.onloadend?.(); }); }
};
const palette = {
  fabric: ['#c7c0b4', 0, 0.95, 'denim_fabric_05'], linen: ['#f2e9db', 0, 0.9, 'leather_white'],
  leather: ['#685448', 0, 0.56, 'leather_white'], seam: ['#b5a995', 0, 0.85, null],
  walnut: ['#87664b', 0, 0.45, 'fine_grained_wood'], oak: ['#c0a47b', 0, 0.5, 'fine_grained_wood'],
  stone: ['#e8dfcf', 0, 0.28, 'marble_01'], bronze: ['#aa8d58', 0.9, 0.3, null],
  steel: ['#a9adb0', 0.92, 0.27, null], dark: ['#18201f', 0.25, 0.32, null],
  ceramic: ['#f1efe9', 0, 0.18, null], glass: ['#a1bbb9', 0, 0.08, null], mirror: ['#e3e5e5', 1, 0.045, null],
  screen: ['#08171b', 0.2, 0.19, null], light: ['#fff4d2', 0, 0.5, null],
  lacquer: ['#fffdf8', 0, 0.23, null], heritage_linen: ['#ffffff', 0, 0.92, null],
};
let materials;
function mesh(parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const item = new Mesh(geometry, materials[material]);
  item.name = `${material}_${parent.children.length}`;
  item.position.set(...position); item.rotation.set(...rotation); parent.add(item); return item;
}
function box(g, w, h, d, x, y, z, mat, r = 0.018) {
  return mesh(g, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)), mat, [x, y, z]);
}
function cylinder(g, r, h, x, y, z, mat, top = r) { return mesh(g, new CylinderGeometry(top, r, h, 40), mat, [x,y,z]); }
function sphere(g, w, h, d, x, y, z, mat) { const m=mesh(g,new SphereGeometry(1,40,20),mat,[x,y,z]);m.scale.set(w/2,h/2,d/2);return m; }
function pipe(g, points, radius, mat, closed = false, resolution) {
  return mesh(g, new TubeGeometry(new CatmullRomCurve3(points.map(p=>new Vector3(...p)),closed), resolution?.[0]??Math.max(24,points.length*8),radius,resolution?.[1]??8,closed), mat);
}
function ring(g, radius, tube, x, y, z, mat, axis = 'horizontal') {
  return mesh(g,new TorusGeometry(radius,tube,8,56),mat,[x,y,z],axis==='horizontal'?[-Math.PI/2,0,0]:[0,0,0]);
}
function roundedOutline(g,w,d,y,x,z,mat='seam',r=0.055) {
  const points=[];
  for(const [cx,cz,start] of [[w/2-r,d/2-r,0],[-w/2+r,d/2-r,Math.PI/2],[-w/2+r,-d/2+r,Math.PI],[w/2-r,-d/2+r,3*Math.PI/2]]) {
    for(let i=0;i<=7;i++){const a=start+i*Math.PI/14;points.push([x+cx+r*Math.cos(a),y,z+cz+r*Math.sin(a)]);}
  }
  pipe(g,points,.0035,mat,true);
}
function cushion(g,w,h,d,x,y,z,mat='linen',tuft=false,segments=5) {
  const local=new Group();local.position.set(x,y,z);g.add(local);
  const geometry = new RoundedBoxGeometry(w,h,d,segments,Math.min(h*.4,.11));
  const p=geometry.attributes.position;
  const buttons=[];
  if(tuft) for(let ix=-1;ix<=1;ix++) for(let iz=-1;iz<=1;iz++) buttons.push([ix*w*.25,iz*d*.25]);
  for(let i=0;i<p.count;i++) {
    const px=p.getX(i), py=p.getY(i), pz=p.getZ(i);
    const top=Math.max(0,py/(h/2));
    const edge=Math.max(Math.abs(px)/(w/2),Math.abs(pz)/(d/2));
    let dy=top*.005*Math.sin(px*45+pz*17)*Math.sin(pz*34-px*5)*edge**4;
    for(const [bx,bz] of buttons) dy-=top*.023*Math.exp(-((px-bx)**2+(pz-bz)**2)/.007);
    p.setY(i,py+dy);
  }
  geometry.computeVertexNormals();
  mesh(local,geometry,mat);
  roundedOutline(local,w-.025,d-.025,h*.28,0,0,mat,.065);
  for(const [bx,bz] of buttons) sphere(local,.016,.009,.016,bx,h/2-.022,bz,'seam');
  return local;
}
function text(g,value,size,x,y,z,mat='light') {
  const alphabet={0:['111','101','101','101','111'],1:['010','110','010','010','111'],2:['111','001','111','100','111'],3:['111','001','111','001','111'],4:['101','101','111','001','001'],5:['111','100','111','001','111'],6:['111','100','111','101','111'],7:['111','001','010','010','010'],8:['111','101','111','101','111'],9:['111','101','111','001','111'],':':['000','010','000','010','000'],C:['111','100','100','100','111'],S:['111','100','111','001','111'],T:['111','010','010','010','010'],E:['111','100','110','100','111'],A:['010','101','111','101','101'],M:['101','111','111','101','101']};
  const shapes=[],pixel=size/5;
  [...value].forEach((character,index)=>{const glyph=alphabet[character]??[];glyph.forEach((row,iy)=>[...row].forEach((bit,ix)=>{if(bit==='1')shapes.push(new RoundedBoxGeometry(pixel*.7,pixel*.7,.0005,1,.0001).translate(x-(index*4+ix)*pixel,y+(4-iy)*pixel,z));}));});
  if(shapes.length)return mesh(g,mergeGeometries(shapes),mat);
}
function lathe(g,points,x,y,z,mat,sx=1,sz=1) {
  const m=mesh(g,new LatheGeometry(points.map(p=>new Vector2(...p)),64),mat,[x,y,z]);m.scale.set(sx,1,sz);return m;
}
function bowl(g,w,d,h,x,y,z,mat='ceramic') {
  // Continuous outer wall, rolled rim and inner bowl: actual hollow volume.
  const r=w/2;
  return lathe(g,[[.03,0],[r*.5,.015],[r*.83,h*.2],[r*.97,h*.7],[r,h*.95],
    [r*.99,h],[r*.91,h],[r*.85,h*.76],[r*.65,h*.3],[r*.25,h*.14],[.015,h*.14]],x,y,z,mat,1,d/w);
}
function legs(g,w,d,height,mat='bronze') {
  for(const x of [-w/2+.1,w/2-.1]) for(const z of [-d/2+.1,d/2-.1]) cylinder(g,.019,height,x,height/2,z,mat,.013);
}
function arcVolume(g,outer,inner,halfAngle,height,y,mat) {
  const shape=new Shape();
  for(let i=0;i<=56;i++){const a=-halfAngle+i*2*halfAngle/56; const p=[Math.sin(a)*outer,-(Math.cos(a)*outer-outer*.75)]; i?shape.lineTo(...p):shape.moveTo(...p);}
  for(let i=56;i>=0;i--){const a=-halfAngle+i*2*halfAngle/56;shape.lineTo(Math.sin(a)*inner,-(Math.cos(a)*inner-outer*.75));}
  shape.closePath();
  return mesh(g,new ExtrudeGeometry(shape,{depth:height,bevelEnabled:true,bevelSegments:4,steps:1,bevelSize:.045,bevelThickness:.04,curveSegments:24}),mat,[0,y,0],[-Math.PI/2,0,0]);
}
function bedding(g,w,d,platform=.28) {
  cushion(g,w-.08,.21,d-.05,0,platform+.11,-.02,'linen');
  // Subdivided draped cover with edge folds and physically separate rolled layer.
  const geometry=new RoundedBoxGeometry(w-.04,.12,d*.72,8,.055);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++) { const x=p.getX(i),z=p.getZ(i),yy=p.getY(i);
    const edge=(Math.abs(x)/((w-.04)/2))**5;
    p.setY(i,yy+.011*Math.sin(x*15+z*7)+.014*edge*Math.sin(z*26));
  }
  geometry.computeVertexNormals();mesh(g,geometry,'fabric',[0,platform+.265,-d*.11]);
  cushion(g,w-.1,.12,.32,0,platform+.33,d*.18,'fabric');
  for(const x of [-w*.23,w*.23]) {
    const pillow=cushion(g,w*.4,.15,.45,x,platform+.39,d*.29,'linen');pillow.rotation.x=.08;
  }
}
function bed(g,kind) {
  if(kind!=='luxury_cloud_bed') {replacementBed(g,kind);return;}
  const w=1.92,d=2.14;
  box(g,w+.14,.25,d+.13,0,.205,0,'linen',.10);legs(g,w,d,.11,'walnut');bedding(g,w,d,.33);
  cushion(g,w+.22,.83,.22,0,.76,d/2+.02,'linen');
}
function crownedPanelOutline(w,h,curved=true,bottom=.43) {
  const shape=new Shape();shape.moveTo(-w/2,bottom);shape.lineTo(w/2,bottom);shape.lineTo(w/2,h-.16);
  if(curved)shape.bezierCurveTo(w*.3,h-.03,w*.22,h+.025,0,h);
  else shape.lineTo(0,h);
  if(curved)shape.bezierCurveTo(-w*.22,h+.025,-w*.3,h-.03,-w/2,h-.16);
  else shape.lineTo(-w/2,h-.16);
  shape.closePath();
  return shape;
}
function crownedPanel(g,w,h,z,mat,curved=true) {
  const shape=crownedPanelOutline(w,h,curved);
  return mesh(g,new ExtrudeGeometry(shape,{depth:.06,bevelEnabled:true,bevelSegments:4,bevelSize:.015,bevelThickness:.012,curveSegments:32}),mat,[0,0,z]);
}
function rosette(g,x,y,z) {
  ring(g,.054,.008,x,y,z,'walnut','vertical');
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4,points=[];
    for(let j=0;j<=8;j++) {const t=j*Math.PI/4,r=.023+.02*Math.sin(t/2);points.push([x+r*Math.cos(a)+.012*Math.cos(t),y+r*Math.sin(a)+.012*Math.sin(t),z-.008]);}
    pipe(g,points,.005,'walnut',true);
  }
  sphere(g,.04,.04,.02,x,y,z-.015,'walnut');
}
function tuftedFront(g,w,h,x,y,z,mat) {
  const positions=[],uv=[],indices=[];const nx=48,ny=24;
  for(let iy=0;iy<=ny;iy++)for(let ix=0;ix<=nx;ix++) {
    const px=(ix/nx-.5)*w,py=(iy/ny-.5)*h;
    let bulge=.035*Math.sin(Math.PI*ix/nx)*Math.sin(Math.PI*iy/ny);
    for(let bx=-2;bx<=2;bx++)for(let by=-1;by<=1;by++){
      const distance=(px-bx*w/5.5)**2+(py-by*h/3.5)**2;
      bulge-=.027*Math.exp(-distance/.002);
    }
    positions.push(px,py,-bulge);uv.push(ix/nx,iy/ny);
    if(ix<nx&&iy<ny){const a=iy*(nx+1)+ix,b=a+nx+1;indices.push(a,b,a+1,a+1,b,b+1);}
  }
  const geo=new BufferGeometry();geo.setAttribute('position',new Float32BufferAttribute(positions,3));geo.setAttribute('uv',new Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();mesh(g,geo,mat,[x,y,z]);
  for(let bx=-2;bx<=2;bx++)for(let by=-1;by<=1;by++)sphere(g,.016,.016,.008,x+bx*w/5.5,y+by*h/3.5,z-.008,mat);
}
function replacementBed(g,kind) {
  const sleigh=kind==='luxury_arch_bed',crown=kind==='luxury_canopy_bed',panelled=kind==='luxury_cane_bed';
  const frameMat=sleigh?'linen':'walnut';
  box(g,2.04,.27,2.22,0,.27,0,frameMat,.045);
  // Keep the support below the source duvet (~0.44 m before translation).
  box(g,1.88,.12,2.02,0,.365,0,'linen',.035);
  const linen=mesh(g,heritageLinen.clone(),'heritage_linen');
  linen.scale.set(1.32,1,1.06);linen.position.set(.047,.045,-.03);
  for(const x of [-.91,.91])for(const z of [-1.02,1.02])lathe(g,[[.043,0],[.058,.025],[.032,.075],[.044,.125],[.05,.16]],x,0,z,sleigh?'bronze':'walnut');
  if(panelled) {
    box(g,2.08,.91,.1,0,.945,1.14,'walnut',.024);
    for(const x of [-.66,0,.66]) {
      box(g,.60,.72,.025,x,.96,1.071,'oak',.01);
      for(const dx of [-.285,.285])box(g,.022,.72,.035,x+dx,.96,1.05,'walnut',.008);
      for(const yy of [.61,1.31])box(g,.60,.024,.04,x,yy,1.047,'walnut',.008);
      box(g,.53,.61,.018,x,.96,1.035,'walnut',.01);
    }
    box(g,2.13,.045,.16,0,1.42,1.13,'oak',.012);
    return;
  }
  if(sleigh) {
    for(const [z,height] of [[1.14,1.19],[-1.16,.65]]) {
      const end=crownedPanel(g,2.03,height,z,'linen');end.rotation.x=z>0?.10:-.12;
      end.name='sleigh_upholstered_end';
      const roll=cylinder(g,.066,2.02,0,height,z,'linen');roll.rotation.z=Math.PI/2;
      const outline=crownedPanelOutline(1.94,height-.035,true,.465);
      const path=new class extends Curve {
        getPoint(t,target=new Vector3()) { const point=outline.getPoint(t);return target.set(point.x,point.y,-.0135); }
      };
      const seam=mesh(g,new TubeGeometry(path,160,.002,6,true),'seam');
      seam.name='attached_sleigh_end_seam';
      // The panel leans. Its seam must share that pose, rather than remaining
      // upright in world coordinates and floating ahead of the upholstery.
      seam.position.copy(end.position);seam.rotation.copy(end.rotation);
    }
    return;
  }
  const height=crown?1.46:1.35;
  crownedPanel(g,2.08,height,1.11,'walnut');
  crownedPanel(g,1.94,height-.065,1.074,crown?'oak':'linen');
  if(!crown)tuftedFront(g,1.77,.68,0,.93,1.04,'linen');
  else {
    for(const x of [-.72,0,.72]) {
      box(g,.56,.72,.022,x,.94,1.042,'walnut',.017);
      rosette(g,x,1.22,1.015);
    }
    crownedPanel(g,2.08,.72,-1.18,'walnut');crownedPanel(g,1.93,.665,-1.20,'oak');
    for(const x of [-.69,0,.69])rosette(g,x,.55,-1.218);
  }
  const line=[];for(let i=0;i<=40;i++){const x=-1.02+i*2.04/40;line.push([x,height-.155+.155*Math.cos(x*Math.PI/2.04),1.054]);}
  pipe(g,line,.012,'oak');
}
function refinedBed(g,kind) {
  const oak=kind==='refined_oak_platform_bed';
  const divan=kind==='refined_upholstered_divan_bed';
  const walnut=kind==='refined_low_walnut_bed';
  const w=oak?2.42:divan?2.18:walnut?2.12:2.24,d=oak?2.36:divan?2.30:walnut?2.26:2.34;
  if(oak) {
    // Wide exposed platform, floating recessed pedestal, mitred edge/groove.
    box(g,1.78,.17,1.88,0,.085,0,'dark',.02);
    box(g,w,.12,d,0,.23,0,'oak',.016);
    for(const x of [-1,1])box(g,.016,.006,d-.04,x*(w/2-.025),.245,0,'walnut',.001);
    for(const z of [-1,1])box(g,w-.032,.006,.016,0,.245,z*(d/2-.025),'walnut',.001);
    roundedOutline(g,w-.004,d-.004,.288,0,0,'oak',.018);
  } else if(divan) {
    // Soft continuous upholstered pedestal with a curved perimeter and two
    // inset storage panels, rather than the oak platform's broad hard ledge.
    cushion(g,w,.29,d,0,.235,0,'linen',false,10);
    for(const x of [-1,1])for(const z of [-.55,.55]) {
      box(g,.017,.18,.98,x*(w/2+.002),.225,z,'linen',.024);
      pipe(g,[[x*(w/2+.014),.26,z-.07],[x*(w/2+.025),.253,z],[x*(w/2+.014),.26,z+.07]],.0035,'bronze');
    }
    for(const x of [-.84,.84])for(const z of [-.90,.90])cylinder(g,.029,.09,x,.045,z,'bronze');
  } else if(walnut) {
    // Slim timber rails and exposed tapered legs with a genuinely open slat
    // headboard. The upper slats stop at 860 mm; no footboard.
    for(const x of [-1,1])box(g,.072,.18,d,x*(w/2-.036),.235,0,'walnut',.009);
    for(const z of [-1,1])box(g,w-.14,.18,.066,0,.235,z*(d/2-.033),'walnut',.009);
    for(const x of [-w/2+.055,w/2-.055])for(const z of [-d/2+.07,d/2-.07]) {
      const leg=mesh(g,new CylinderGeometry(.024,.015,.19,20),'walnut',[x,.095,z]);leg.rotation.z=x>0?-.07:.07;
      cylinder(g,.019,.016,x,.008,z,'bronze');
    }
    for(const x of [-.94,0,.94])box(g,.052,.66,.065,x,.52,d/2+.01,'walnut',.007);
    for(let i=0;i<5;i++)box(g,w,.055,.065,0,.52+i*.077,d/2+.025,'walnut',.01);
  } else {
    // Rounded floating upholstered hull, curved low crest and forward-wrapped
    // ends create a different silhouette from the two square timber frames.
    cushion(g,w,.25,d,0,.205,0,'linen',false,12);
    box(g,w-.34,.08,d-.30,0,.04,0,'dark',.023);
    const outline=new Shape();outline.moveTo(-w/2,.31);outline.lineTo(w/2,.31);
    outline.lineTo(w/2,.70);outline.bezierCurveTo(w/2,.85,w*.25,.93,0,.93);
    outline.bezierCurveTo(-w*.25,.93,-w/2,.85,-w/2,.70);outline.closePath();
    const head=mesh(g,new ExtrudeGeometry(outline,{depth:.115,bevelEnabled:true,bevelSize:.032,bevelThickness:.025,bevelSegments:6,curveSegments:40}),'linen',[0,0,d/2-.02]);
    head.name='low_curved_headboard';
    for(const x of [-1,1]) {
      const wing=cushion(g,.15,.44,.25,x*(w/2-.045),.56,d/2-.055,'linen',false,6);
      wing.rotation.y=x*.14;
    }
    pipe(g,[[-w/2+.035,.35,d/2-.04],[-w/2+.035,.72,d/2-.04],[-w*.25,.879,d/2-.04],[0,.916,d/2-.04],[w*.25,.879,d/2-.04],[w/2-.035,.72,d/2-.04],[w/2-.035,.35,d/2-.04]],.003,'seam');
  }
  // Source duvet's central surface is 486–518 mm after placement. A support
  // topping out at 445 mm cannot cut through it (the previous one was 510 mm).
  const mattress=cushion(g,1.88,.14,2.02,0,.375,-.02,'linen',false,8);
  mattress.name='mattress_support';
  // Five complete textile components: duvet, two pillows, two mattress ends.
  const textile=heritageLinen.clone(),positions=textile.attributes.position,normals=textile.attributes.normal;
  // Give the two source pillows an identifiable bed-pillow profile above the
  // folded duvet. Resizing retains every face and its UV; normals follow the
  // inverse scale, and both sides receive the identical transformation.
  for(const range of textile.userData.pillowRanges)for(let i=range.start;i<range.start+range.count;i++) {
    positions.setY(i,positions.getY(i)+.065);
    positions.setZ(i,range.centerZ+(positions.getZ(i)-range.centerZ)*1.5-.035);
    const normal=new Vector3(normals.getX(i),normals.getY(i),normals.getZ(i)/1.5).normalize();
    normals.setXYZ(i,normal.x,normal.y,normal.z);
  }
  const linen=mesh(g,textile,'heritage_linen');
  linen.name='complete_source_bedding';linen.scale.set(1.45,1,1.065);linen.position.set(.05,.055,-.025);
  if(divan) {
    const quilt=drapedBedTextile(linen,{width:2.0,depth:.73,centerZ:-.53,thickness:.008});
    mesh(g,quilt.geometry,'fabric').name='woven_foot_quilt';
    for(let row=0;row<4;row++) {
      const z=-.80+row*.18;
      const points=Array.from({length:65},(_,i)=>quilt.topPoint(-.97+i*1.94/64,z));
      pipe(g,points,.0006,'fabric',false,[128,4]);
    }
  } else if(walnut) {
    const runner=drapedBedTextile(linen,{width:1.96,depth:.38,centerZ:-.60,thickness:.005});
    mesh(g,runner.geometry,'fabric').name='folded_woven_runner';
    const points=Array.from({length:65},(_,i)=>runner.topPoint(-.95+i*1.9/64,-.46));
    pipe(g,points,.0006,'seam',false,[128,4]);
  }
}
function sofa(g,kind) {
  if(kind==='luxury_equal_sectional') {
    const step=1.016;
    const seats=[[-step,step],[0,step],[step,step],[step,0],[step,-step]];
    for(const [x,z] of seats) {
      box(g,step,.28,step,x,.22,z,'fabric',.08);cushion(g,.97,.22,.97,x,.47,z,'linen');
      if(z===step) {box(g,step,.42,.17,x,.74,z+.4,'linen',.06);cushion(g,.95,.17,.15,x,.975,z+.4,'fabric');}
      else {box(g,.17,.42,step,x+.4,.74,z,'linen',.06);const head=cushion(g,.95,.17,.15,x+.4,.975,z,'fabric');head.rotation.y=Math.PI/2;}
    }
    box(g,.14,.33,.95,-step-.43,.68,step,'linen',.06);
    box(g,.95,.33,.14,step,.68,-step-.43,'linen',.06);
    return;
  }
  if(kind==='luxury_crescent_sofa') {
    arcVolume(g,1.63,.92,.94,.24,.15,'fabric');arcVolume(g,1.53,1.34,.94,.6,.4,'linen');
    arcVolume(g,1.36,.94,.91,.18,.42,'linen');
    const points=[];for(let i=0;i<=36;i++){const a=-.9+i*.05;points.push([Math.sin(a)*1.32,.60,Math.cos(a)*1.32-1.63*.75]);}pipe(g,points,.004,'seam');
    for(const x of [-.9,0,.9]) cylinder(g,.025,.14,x,.07,0,'bronze');return;
  }
  const chaise=kind==='luxury_chaise_sofa',tuxedo=kind==='luxury_tuxedo_sofa';
  const w=chaise?2.7:tuxedo?2.38:2.64,depth=chaise?1.55:1.02;
  box(g,w,.24,depth,0,.22,chaise?-.18:0,'fabric',.09);legs(g,w,depth,.13);
  const seatMat=tuxedo?'leather':'linen';
  for(let i=0;i<3;i++){const x=(i-1)*(w-.3)/3,sd=chaise&&i===2?1.43:.82,sz=chaise&&i===2?-.22:.04;
    cushion(g,(w-.31)/3,.22,sd,x,.46,sz,seatMat);
    const back=cushion(g,(w-.3)/3,.48,.22,x,.755,.42,seatMat);back.rotation.x=-.12;
  }
  for(const x of [-w/2+.10,w/2-.10]) box(g,.21,tuxedo?.62:.38,depth-.06,x,tuxedo?.57:.52,chaise?-.18:0,seatMat,.09);
  if(tuxedo) for(let i=0;i<15;i++) cushion(g,.14,.46,.13,(i-7)*.142,.76,.49,'leather');
}
function seating(g,kind) {
  const corner=kind.endsWith('_corner'),leather=kind.includes('leather')||kind.includes('club'),low=kind.includes('low'),track=kind.includes('track');
  const mat=leather?'leather':'linen';
  if(corner) {
    const step=low?1.0333:1.016;
    for(const [x,z] of [[-step,step],[0,step],[step,step],[step,0],[step,-step]]) {
      box(g,step,.25,step,x,.205,z,mat,.08);
      cushion(g,step-.046,.22,step-.046,x,.465,z,mat);
      const backHeight=low?.28:.43,backY=low?.68:.76;
      if(z===step) {
        cushion(g,step-.018,backHeight,.20,x,backY,z+.397,mat);
        if(leather)for(let j=0;j<5;j++)box(g,.17,backHeight,.10,x+(j-2)*.175,backY,z+.36,mat,.043);
      } else {
        const back=cushion(g,step-.018,backHeight,.20,x+.397,backY,z,mat);back.rotation.y=Math.PI/2;
        if(leather)for(let j=0;j<5;j++){const channel=box(g,.17,backHeight,.10,x+.36,backY,z+(j-2)*.175,mat,.043);channel.rotation.y=Math.PI/2;}
      }
      for(const [dx,dz] of [[-.31,-.31],[.31,.31]])cylinder(g,.026,.09,x+dx,.045,z+dz,low?'dark':leather?'bronze':'walnut');
    }
    // Corner's adjoining back stays connected without a duplicate headrest.
    box(g,.18,low?.28:.42,step-.15,step+.40,low?.68:.75,step-.03,mat,.065);
    for(const [x,z,side] of [[-step-.42,step,true],[step,-step-.42,false]]) {
      const arm=box(g,.17,low?.24:.37,.93,x,low?.61:.66,z,mat,.07);if(!side)arm.rotation.y=Math.PI/2;
      if(!leather&&!low){const roll=cylinder(g,.093,.89,x,.82,z,mat);roll.rotation.x=side?Math.PI/2:0;if(!side)roll.rotation.z=Math.PI/2;}
    }
    return;
  }
  const seats=kind.includes('two_seat')?2:3,width=seats===2?1.84:track?2.52:2.5,depth=track?1.05:1.0;
  box(g,width-.04,.24,depth-.08,0,.23,0,leather?'leather':'walnut',.055);
  const seatWidth=(width-.4)/seats;
  for(let i=0;i<seats;i++) {
    const x=(i-(seats-1)/2)*seatWidth;
    cushion(g,seatWidth-.018,.22,.80,x,.47,-.045,mat);
    if(!leather){const back=cushion(g,seatWidth-.01,.45,.19,x,.775,.39,mat);back.rotation.x=-.10;}
  }
  if(leather) {
    box(g,width-.15,.53,.16,0,.76,.415,mat,.07);
    tuftedFront(g,width-.4,.42,0,.77,.315,mat);
  }
  for(const x of [-width/2+.11,width/2-.11]) {
    box(g,track?.25:.19,track?.46:.37,depth-.04,x,track?.66:.62,0,mat,.06);
    if(!track){const roll=cylinder(g,.11,depth-.08,x,.81,0,mat);roll.rotation.x=Math.PI/2;}
  }
  for(const x of [-width/2+.16,width/2-.16])for(const z of [-.35,.35])lathe(g,[[.024,0],[.036,.025],[.022,.085],[.03,.115]],x,0,z,leather?'bronze':'walnut');
  if(track)for(let i=0;i<12;i++)box(g,.17,.39,.095,(i-5.5)*.174,.76,.40,mat,.04);
}
function office(g,kind) {
  if(kind==='luxury_white_study_desk') {
    box(g,1.7,.052,.75,0,.748,0,'lacquer',.011);
    box(g,.43,.67,.65,.60,.367,0,'lacquer',.013);
    for(let i=0;i<3;i++) {
      box(g,.404,.208,.026,.60,.173+i*.217,-.337,'lacquer',.008);
      pipe(g,[[.48,.205+i*.217,-.352],[.48,.205+i*.217,-.376],[.72,.205+i*.217,-.376],[.72,.205+i*.217,-.352]],.006,'steel');
    }
    for(const z of [-.30,.30])box(g,.035,.69,.035,-.735,.37,z,'steel',.005);
    box(g,.035,.03,.66,-.735,.06,0,'steel',.005);
    box(g,1.22,.055,.018,-.09,.65,.29,'steel',.004);
    cylinder(g,.026,.004,-.40,.777,.255,'dark');ring(g,.03,.002,-.40,.78,.255,'steel');
    for(const x of [.44,.76])for(const z of [-.23,.23])box(g,.018,.031,.018,x,.017,z,'steel',.003);
    return;
  }
  const baseY=.11;
  cylinder(g,.038,.34,0,.28,0,'steel');cylinder(g,.067,.12,0,.415,0,'dark');
  for(let i=0;i<5;i++) {
    const angle=i*2*Math.PI/5;
    const spoke=new Group();spoke.rotation.y=angle;g.add(spoke);
    pipe(spoke,[[0,baseY,0],[.14,.12,0],[.31,.07,0]],.023,'steel');
    for(const z of [-.026,.026]) {const wheel=cylinder(spoke,.042,.022,.31,.046,z,'dark');wheel.rotation.x=Math.PI/2;}
    cylinder(spoke,.014,.047,.31,.091,0,'steel');
  }
  cushion(g,.51,.12,.48,0,.505,-.02,'dark',false,3);
  for(const x of [-.286,.286]) {
    pipe(g,[[x,.46,.11],[x,.62,.10],[x,.72,-.035]],.021,'dark');
    box(g,.082,.035,.30,x,.738,-.025,'dark',.015);
  }
  // Curved mesh shell, with actual open gaps between fine lattice strands.
  const backZ=y=>.20+.08*((y-.9)/.34)**2;
  for(const x of [-.235,.235])pipe(g,[[x,.55,backZ(.55)],[x,.70,backZ(.70)],[x,1.08,backZ(1.08)],[x*.8,1.16,backZ(1.16)]],.018,'dark');
  pipe(g,[[-.19,1.16,.25],[0,1.19,.25],[.19,1.16,.25]],.018,'dark');
  pipe(g,[[-.23,.59,backZ(.59)],[0,.57,backZ(.57)],[.23,.59,backZ(.59)]],.018,'dark');
  for(let y=.62;y<1.15;y+=.024)pipe(g,[[-.217,y,backZ(y)],[0,y,backZ(y)-.015],[.217,y,backZ(y)]],.0018,'dark',false,[8,4]);
  for(let x=-.21;x<=.211;x+=.021)pipe(g,[[x,.60,backZ(.60)],[x,.83,backZ(.83)-.008],[x,1.13,backZ(1.13)]],.0018,'dark',false,[8,4]);
  cushion(g,.35,.095,.11,0,.72,.19,'dark',false,3);
  pipe(g,[[0,.54,.28],[0,.92,.33],[0,1.12,.29]],.020,'dark');
  box(g,.042,.12,.04,0,1.21,.27,'dark',.009);
  const rest=cushion(g,.32,.15,.09,0,1.285,.23,'dark',false,3);rest.rotation.x=-.16;
  pipe(g,[[.1,.43,-.03],[.20,.43,-.03],[.25,.43,-.15]],.007,'steel');box(g,.06,.02,.033,.25,.43,-.15,'dark',.007);
}
function tap(g,x,y,z,high=.32) {
  cylinder(g,.027,high,x,y+high/2,z,'bronze');
  pipe(g,[[x,y+high*.65,z],[x,y+high,z],[x,y+high+.025,z-.11],[x,y+high-.07,z-.18]],.017,'bronze');
  box(g,.018,.008,.085,x+.036,y+high*.75,z-.02,'bronze',.004);
}
function reedDoors(g,w,h,z,y=0) {
  for(let x=-w/2+.03;x<w/2;x+=.035) cylinder(g,.015,h,x,y+h/2,z,'oak');
}
function storage(g,kind) {
  if(kind==='luxury_smoked_wardrobe') {
    const w=2.8,h=2.44,d=.68;
    box(g,w,.09,d,0,.055,0,'walnut');box(g,w,.06,d,0,h-.03,0,'walnut');
    box(g,w,h,.035,0,h/2,d/2-.018,'walnut');
    for(const x of [-w/2+.035,-w/6,w/6,w/2-.035]) box(g,.045,h,d,x,h/2,0,'walnut');
    for(let bay=0;bay<3;bay++) {
      const x=(bay-1)*w/3;
      for(const y of [.38,.67,2.03]) box(g,.86,.035,.61,x,y,0,'oak');
      cylinder(g,.012,.79,x,1.88,0,'bronze').rotation.z=Math.PI/2;
      for(let i=0;i<2;i++){box(g,.84,.22,.53,x,.18+i*.26,-.02,'walnut');box(g,.39,.02,.023,x,.2+i*.26,-.3,'bronze',.006);}
      box(g,.88,2.24,.006,x,1.29,-.345,'glass',.001);
      for(const ex of [-.435,.435]) box(g,.018,2.27,.023,x+ex,1.29,-.354,'bronze',.004);
      for(const yy of [.155,2.425]) box(g,.88,.018,.023,x,yy,-.354,'bronze',.004);
      box(g,.012,.35,.045,x+.37,1.15,-.383,'bronze',.004);
    }
  } else {
    const w=2.2,h=.73,d=.56;
    box(g,w,h,d,0,.45,0,'walnut',.08);box(g,w+.035,.065,d+.04,0,.85,0,'stone',.022);
    reedDoors(g,w-.12,.63,-d/2-.014,.13);
    for(const x of [-.55,0,.55]) box(g,.011,.66,.018,x,.47,-d/2-.033,'dark',.002);
    for(const x of [-.73,.73]) box(g,.12,.18,.36,x,.09,0,'bronze',.01);
    for(const x of [-.7,0,.7]) box(g,.16,.012,.028,x,.70,-d/2-.04,'bronze',.003);
  }
}
function dial(g,x,y,z,r=.028) {
  const knob=cylinder(g,r,.018,x,y,z,'steel');knob.rotation.x=Math.PI/2;
  box(g,.004,r*.55,.005,x,y+r*.28,z-.012,'dark',.001);
  ring(g,r*1.15,.0015,x,y,z+.006,'bronze','vertical');
}
function burner(g,x,y,z,r) { ring(g,r,.0018,x,y,z,'steel');ring(g,r*.83,.0012,x,y+.0005,z,'steel');box(g,.055,.001,.002,x,y+.001,z,'steel',.0002); }
function ovenDoor(g,w,h,y,z) {
  box(g,w,h,.02,0,y,z,'dark',.02);box(g,w*.8,h*.67,.009,0,y-.015,z-.013,'glass',.01);
  pipe(g,[[-w*.37,y+h*.33,z-.035],[-w*.33,y+h*.33,z-.075],[w*.33,y+h*.33,z-.075],[w*.37,y+h*.33,z-.035]],.012,'steel');
}
function appliance(g,kind) {
  if(kind==='luxury_column_fridge') {
    box(g,.92,1.82,.7,0,.92,.02,'steel',.025);
    for(const x of [-.229,.229]) {box(g,.449,1.1,.045,x,1.235,-.356,'steel',.021);box(g,.018,.61,.047,x<0?-.04:.04,1.22,-.395,'bronze',.008);}
    box(g,.9,.53,.05,0,.41,-.36,'steel',.018);box(g,.65,.024,.06,0,.59,-.404,'steel',.008);
    box(g,.22,.28,.035,-.235,1.22,-.387,'dark',.02);box(g,.18,.045,.07,-.235,1.075,-.425,'steel',.008);
    for(let i=0;i<18;i++) box(g,.034,.004,.018,(i-8.5)*.046,.078,-.359,'dark',.001);
    text(g,'4 C',.022,-.25,1.40,-.384);return;
  }
  if(kind==='luxury_coffee_station') {
    box(g,.47,.4,.4,0,.27,0,'steel',.04);box(g,.47,.08,.43,0,.065,-.04,'dark',.018);
    box(g,.44,.31,.022,0,.285,-.205,'bronze',.018);
    box(g,.40,.03,.18,0,.13,-.25,'steel',.009);
    for(let i=0;i<12;i++) box(g,.008,.004,.13,(i-5.5)*.032,.148,-.25,'dark',.002);
    const gauge=cylinder(g,.047,.012,0,.43,-.225,'ceramic');gauge.rotation.x=Math.PI/2;ring(g,.049,.005,0,.43,-.235,'bronze','vertical');
    text(g,'0  9',.015,.027,.407,-.238,'dark');pipe(g,[[0,.43,-.245],[.025,.455,-.245]],.0015,'dark');
    cylinder(g,.044,.05,0,.31,-.24,'steel');pipe(g,[[0,.28,-.24],[0,.28,-.37],[.08,.28,-.41]],.012,'dark');
    pipe(g,[[.18,.33,-.23],[.22,.3,-.25],[.23,.16,-.29]],.008,'steel');
    for(const x of [-.13,.13]) dial(g,x,.41,-.237);
    cylinder(g,.09,.12,0,.5,.09,'dark');return;
  }
  if(kind==='luxury_downdraft_island') {
    box(g,1.69,.8,.86,0,.43,0,'walnut',.02);reedDoors(g,1.64,.67,-.446,.13);
    for(const x of [-.872,.872]) box(g,.055,.88,.95,x,.44,0,'stone',.012);
    box(g,1.8,.06,.95,0,.87,0,'stone',.015);box(g,.92,.008,.52,0,.905,0,'dark',.012);
    for(const x of [-.28,.28]) for(const z of [-.14,.14]) burner(g,x,.911,z,.102);
    for(let i=0;i<13;i++) box(g,.10,.003,.004,0,.913,(i-6)*.025,'steel',.001);return;
  }
  const range=kind==='luxury_induction_range';const w=range?.9:.6,h=range?.92:.45,d=range?.65:.55;
  box(g,w,h,d,0,h/2,0,'steel',.016);box(g,w-.07,h*.67,d*.77,0,h*.43,-.07,'dark',.01);
  for(let y=h*.2;y<h*.6;y+=h*.19){for(let i=0;i<8;i++)pipe(g,[[(-.5+i/7)*(w-.13),y,-d*.35],[(-.5+i/7)*(w-.13),y,d*.32]],.003,'steel');}
  ovenDoor(g,w-.04,h*.69,h*.41,-d/2-.018);
  box(g,w-.035,h*.19,.012,0,h*.87,-d/2-.017,'dark',.01);
  text(g,range?'180':'12:00',.027,w*.05,h*.87,-d/2-.027);
  if(range) {
    for(const x of [-.31,-.19,.19,.31])dial(g,x,h*.87,-d/2-.04,.025);
    box(g,w-.03,.013,d-.02,0,h+.006,0,'screen',.012);
    for(const x of [-.23,.23])for(const z of [-.16,.16])burner(g,x,h+.014,z,.104);
  } else {
    for(let i=0;i<4;i++)dial(g,-.2+i*.041,h*.87,-d/2-.03,.009);
    cylinder(g,.17,.008,0,h*.2,0,'glass');
    text(g,'STEAM',.009,-.12,h*.80,-d/2-.027);
  }
}
function bathroom(g,kind) {
  if(kind==='luxury_oval_bath') {
    bowl(g,1.62,.8,.58,-.06,.03,0,'stone');cylinder(g,.035,.006,-.06,.113,0,'steel');tap(g,.83,0,.18,.72);return;
  }
  if(kind==='luxury_pedestal_bowl') {
    lathe(g,[[.2,0],[.25,.03],[.19,.65],[.22,.72]],0,0,0,'stone');
    bowl(g,.64,.59,.21,0,.71,0,'stone');cylinder(g,.022,.004,0,.74,0,'bronze');tap(g,0,.73,.19,.33);return;
  }
  if(kind==='luxury_fluted_vanity') {
    box(g,1.7,.54,.56,0,.43,0,'walnut',.025);reedDoors(g,1.65,.5,-.286,.18);
    box(g,1.72,.06,.58,0,.74,0,'stone',.012);
    for(const x of [-.44,.44]){bowl(g,.52,.36,.14,x,.77,-.055);cylinder(g,.018,.004,x,.795,-.055,'bronze');tap(g,x,.77,.17,.23);}
    for(const x of [-.58,.58])box(g,.07,.19,.38,x,.095,.02,'bronze',.015);return;
  }
  if(kind==='luxury_walkin_shower') {
    box(g,1.2,.06,1,0,.03,0,'stone',.01);
    for(const x of [-.58,.58])box(g,.009,2.1,.96,x,1.11,0,'glass',.001);
    box(g,1.16,2.1,.009,0,1.11,.48,'glass',.001);
    cylinder(g,.014,1.65,0,1.23,.4,'bronze');pipe(g,[[0,1.96,.4],[0,2.1,.4],[0,2.12,.1]],.014,'bronze');
    cylinder(g,.20,.028,0,2.09,.08,'bronze');
    for(let ix=-4;ix<=4;ix++)for(let iz=-4;iz<=4;iz++)if(ix*ix+iz*iz<20)sphere(g,.005,.004,.005,ix*.032,2.073,.08+iz*.032,'dark');
    dial(g,-.10,1.05,.386,.03);dial(g,.1,1.05,.386,.03);
    pipe(g,[[.21,1.4,.38],[.27,.85,.36],[.12,.65,.38],[.08,1.05,.39]],.009,'steel');
    cylinder(g,.026,.18,.21,1.4,.38,'bronze');
    for(let i=0;i<25;i++)box(g,.013,.003,.05,(i-12)*.028,.063,-.41,'dark',.001);return;
  }
  // Closed lid smart toilet; bowl/body remain independently sculpted forms.
  lathe(g,[[.13,0],[.18,.02],[.18,.14],[.22,.28],[.20,.38],[.13,.41]],0,0,.02,'ceramic',1,1.4);
  bowl(g,.44,.64,.18,0,.28,-.035,'ceramic');
  sphere(g,.445,.045,.66,0,.475,-.035,'ceramic');
  ring(g,.17,.005,0,.463,-.01,'dark').scale.z=1.5;
  box(g,.05,.20,.12,.2,.3,.15,'ceramic',.016);
  for(let i=0;i<3;i++)sphere(g,.012,.012,.012,.228,.27+i*.035,.14,'steel');
}
function misc(g,kind) {
  if(kind==='luxury_end_bench') {
    cushion(g,1.55,.18,.48,0,.43,0,'leather',true);
    for(const x of [-.55,.55]){box(g,.10,.29,.41,x,.17,0,'walnut',.02);box(g,.25,.045,.44,x,.045,0,'walnut');}return;
  }
  if(kind==='luxury_round_pouf') {
    lathe(g,[[.25,0],[.31,.035],[.35,.11],[.35,.33],[.31,.42],[.2,.455],[0,.455]],0,0,0,'leather');
    for(let i=0;i<10;i++){const a=i*Math.PI/5;pipe(g,[[.12*Math.sin(a),.455,.12*Math.cos(a)],[.28*Math.sin(a),.43,.28*Math.cos(a)],[.35*Math.sin(a),.31,.35*Math.cos(a)],[.34*Math.sin(a),.12,.34*Math.cos(a)]],.002,'seam');}
    ring(g,.335,.003,0,.08,0,'seam');sphere(g,.027,.01,.027,0,.46,0,'leather');return;
  }
  if(kind==='luxury_bar_trolley') {
    for(const y of [.18,.64]){box(g,.8,.035,.46,0,y,0,'stone');roundedOutline(g,.77,.43,y+.025,0,0,'bronze',.05);}
    for(const x of [-.35,.35])for(const z of [-.18,.18]){
      pipe(g,[[x,.1,z],[x,.68,z],[x,.85,z]],.014,'bronze');const wheel=cylinder(g,.043,.03,x,.044,z,'dark');wheel.rotation.z=Math.PI/2;
    }
    pipe(g,[[.35,.72,-.18],[.35,.88,-.18],[.35,.9,.18],[.35,.72,.18]],.016,'bronze');
    for(const x of [-.24,-.10,.04])ring(g,.049,.004,x,.34,.06,'bronze');return;
  }
  if(kind==='luxury_dressing_mirror') {
    const s=new Shape();s.moveTo(-.35,0);s.lineTo(.35,0);s.lineTo(.35,1.40);s.absarc(0,1.40,.35,0,Math.PI,false);s.lineTo(-.35,0);
    const body=mesh(g,new ExtrudeGeometry(s,{depth:.022,bevelEnabled:true,bevelSize:.012,bevelThickness:.005,bevelSegments:3}),'bronze',[0,.09,0]);
    const glass=body.clone();glass.geometry=body.geometry.clone();glass.material=materials.mirror;glass.scale.set(.94,.97,.12);glass.position.z=-.014;g.add(glass);
    pipe(g,[[-.28,.04,.37],[-.28,1.35,.02],[.28,1.35,.02],[.28,.04,.37]],.012,'bronze');return;
  }
  if(kind==='luxury_coat_tree') {
    cylinder(g,.30,.04,0,.02,0,'stone');cylinder(g,.035,1.60,0,.84,0,'walnut',.024);
    for(let i=0;i<7;i++){const a=i*2.4,y=.82+i*.125;pipe(g,[[0,y,0],[.17*Math.sin(a),y+.14,.17*Math.cos(a)],[.26*Math.sin(a),y+.19,.26*Math.cos(a)]],.025,'walnut');sphere(g,.065,.065,.065,.26*Math.sin(a),y+.19,.26*Math.cos(a),'walnut');}return;
  }
}
function special(g,kind) {
  if(kind==='luxury_boucle_swivel') {
    const shell=arcVolume(g,.5,.36,1.85,.64,.24,'linen');
    const positions=shell.geometry.attributes.position;
    // Lower the arms toward the open front while keeping the back high.
    for(let i=0;i<positions.count;i++) {
      const angle=Math.abs(Math.atan2(positions.getX(i),.5*.75-positions.getY(i)));
      const taper=1-.40*Math.min(1,angle/1.85)**2;
      positions.setZ(i,positions.getZ(i)*taper);
    }
    shell.geometry.computeVertexNormals();
    cushion(g,.72,.20,.70,0,.46,-.07,'linen');
    cylinder(g,.30,.045,0,.06,0,'bronze');cylinder(g,.08,.19,0,.17,0,'dark');return;
  }
  if(kind==='luxury_arc_lamp') {
    pipe(g,[[-.15,.1,0],[-.15,.32,0],[-.1,.43,0],[.1,.43,0],[.15,.32,0],[.15,.1,0]],.065,'stone');
    box(g,.37,.04,.28,0,.02,0,'stone',.035);cylinder(g,.015,.13,0,.48,0,'bronze');
    lathe(g,[[.17,0],[.165,.02],[.13,.21],[.125,.22],[.119,.22],[.157,.02],[.163,0]],0,.45,0,'linen');
    for(let i=0;i<40;i++){const a=i*Math.PI/20;pipe(g,[[.163*Math.sin(a),.455,.163*Math.cos(a)],[.125*Math.sin(a),.668,.125*Math.cos(a)]],.0015,'seam');}
    sphere(g,.055,.075,.055,0,.54,0,'light');
  }
}

const lock=JSON.parse(await readFile(path.join(root,'asset-lock.json'),'utf8'));
const authoredAssets=[...LUXURY_COLLECTION,...SEATING_OFFICE_COLLECTION,...REFINED_SEATING_BEDS].filter(asset=>asset.provider==='authored');
const requestedKinds=process.argv.find(argument=>argument.startsWith('--asset='))?.slice(8).split(',');
if(requestedKinds?.some(kind=>!authoredAssets.some(asset=>asset.kind===kind)))throw new Error('Unknown authored asset requested');
for(const asset of authoredAssets.filter(asset=>(!requestedKinds||requestedKinds.includes(asset.kind))&&(!process.argv.includes('--refined-only')||asset.kind.startsWith('refined_'))&&(!process.argv.includes('--beds-only')||(asset.family==='Beds'&&asset.kind!=='luxury_cloud_bed')))) {
  materials=Object.fromEntries(Object.entries(palette).map(([name,[color,metalness,roughness]])=>[name,new MeshPhysicalMaterial({name,color,metalness,roughness,
    ...(name==='glass'?{transmission:.75,transparent:true,opacity:.65,thickness:.008,ior:1.45,side:DoubleSide}:{}),
    ...(name==='light'?{emissive:color,emissiveIntensity:.7}:{}),
  })]));
  const group=new Group();group.name=asset.label;
  if(asset.kind.startsWith('refined_'))refinedBed(group,asset.kind);
  else if(SEATING_OFFICE_COLLECTION.some(entry=>entry.kind===asset.kind)) {
    if(asset.family==='Sofas')seating(group,asset.kind);else office(group,asset.kind);
  }
  else if(asset.family==='Beds')bed(group,asset.kind);
  else if(asset.family==='Sofas')sofa(group,asset.kind);
  else if(asset.family==='Storage')storage(group,asset.kind);
  else if(asset.family==='Appliances')appliance(group,asset.kind);
  else if(asset.family==='Bathroom fixtures')bathroom(group,asset.kind);
  else if(asset.family==='Miscellaneous')misc(group,asset.kind);
  else special(group,asset.kind);
  if(!group.children.length)throw new Error(`Empty model ${asset.kind}`);
  const native=new Box3().setFromObject(group,true);const size=native.getSize(new Vector3());
  // The model is authored in metres with Y up and front toward -Z.
  const document=await new GLTFExporter().parseAsync(group,{binary:false,onlyVisible:true});
  const directory=path.join(root,asset.assetId);await mkdir(directory,{recursive:true});
  const bytes=Buffer.from(document.buffers[0].uri.split(',')[1],'base64');
  document.buffers[0].uri=`${asset.assetId}.bin`;
  document.images=[];document.textures=[];document.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
  const imageIndex=new Map();
  function texture(source,channel) {
    const uri=`../materials/${source}/${channel}.jpg`;
    if(imageIndex.has(uri))return imageIndex.get(uri);
    const index=document.images.length;document.images.push({uri});document.textures.push({source:index,sampler:0});imageIndex.set(uri,index);return index;
  }
  for(const material of document.materials) {
    if(material.name==='heritage_linen') {
      const base='../GothicBed_01/textures/GothicBed_01_';
      const sourceTexture=channel=>{const index=document.images.length;document.images.push({uri:`${base}${channel}_1k.jpg`});document.textures.push({source:index,sampler:0});return index;};
      material.pbrMetallicRoughness.baseColorTexture={index:sourceTexture('diff')};
      material.pbrMetallicRoughness.metallicRoughnessTexture={index:sourceTexture('arm')};
      material.normalTexture={index:sourceTexture('nor_gl'),scale:.8};
      continue;
    }
    const source=palette[material.name]?.[3];
    if(!source)continue;
    material.pbrMetallicRoughness.baseColorTexture={index:texture(source,'diffuse')};
    material.pbrMetallicRoughness.metallicRoughnessTexture={index:texture(source,'arm')};
    material.normalTexture={index:texture(source,'normal'),scale:material.name==='stone'?.16:.32};
    material.occlusionTexture={index:texture(source,'arm'),strength:.5};
  }
  const derivedFrom=asset.family==='Beds'&&asset.kind!=='luxury_cloud_bed'?{source:'https://polyhaven.com/a/GothicBed_01',author:'Kirill Sannikov',component:'Folded linen geometry and UV textures',license:'CC0-1.0'}:undefined;
  const headboard=asset.kind.startsWith('refined_')?{headboard:asset.kind.includes('_low_')?'low':'none',footboard:'none'}:{};
  const bedding=derivedFrom?{bedding:{selection:heritageLinen.userData.selection,componentTriangleCounts:heritageLinen.userData.componentTriangleCounts,triangleCount:heritageLinen.attributes.position.count/3}}:{};
  const metadata={author:'PlanScape',collection:'Luxury collection v2',nativeBoundsMm:{width:Math.round(size.x*1000),depth:Math.round(size.z*1000),height:Math.round(size.y*1000)},front:'-Z',license:'CC0-1.0',...headboard,...bedding,...(derivedFrom?{derivedFrom}:{})};
  document.asset.extras=metadata;
  await writeFile(path.join(directory,`${asset.assetId}.bin`),bytes);
  const json=Buffer.from(JSON.stringify(document));await writeFile(path.join(directory,`${asset.assetId}_1k.gltf`),json);
  const files=[[`${asset.assetId}/${asset.assetId}.bin`,bytes],[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([relative,data])=>({path:relative,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));
  const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original mesh authoring',...(derivedFrom?{'Kirill Sannikov':'Source folded linen'}:{})},...(derivedFrom?{derivedFrom}:{}),files};
  const index=lock.assets.findIndex(saved=>saved.id===asset.assetId);if(index<0)lock.assets.push(record);else lock.assets[index]=record;
  console.log(`${asset.family}: ${asset.label} — ${bytes.length} bytes; native ${JSON.stringify(metadata.nativeBoundsMm)}`);
}
await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');
