// Scoped offline decorative asset authoring. No reconstruction or runtime mesh
// changes. Existing packages are read-only, including the source folded linen.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Box3,BufferGeometry,CatmullRomCurve3,Color,CylinderGeometry,DoubleSide,ExtrudeGeometry,Float32BufferAttribute,Group,LatheGeometry,Mesh,MeshBasicMaterial,MeshPhysicalMaterial,Raycaster,Shape,TubeGeometry,Vector2,Vector3} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {ATELIER_COLLECTION} from '../src/interiors/atelierCollection.ts';
import {loadHeritageLinen} from './bed-linen-source.mjs';
import {upholsteredGeometry} from './residential-upholstery.mjs';
import {drapedBedTextile} from './draped-bed-textile.mjs';

const root=fileURLToPath(new URL('../public/assets/realism/',import.meta.url));
const sourceLinen=await loadHeritageLinen(root);
globalThis.FileReader=class {
  readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();});}
  readAsDataURL(blob){blob.arrayBuffer().then(value=>{this.result=`data:application/octet-stream;base64,${Buffer.from(value).toString('base64')}`;this.onloadend?.();});}
};
const palette={
  walnut:['#d8c4a9',0,.52,'fine_grained_wood',.90],
  linen:['#bcb4a4',0,.94,'denim_fabric_05',.18],
  velvet:['#667568',0,.90,'denim_fabric_05',.20],
  leather:['#896249',0,.48,'leather_white',.23],
  olive:['#818878',0,.97,'denim_fabric_05',.18],
  rust:['#a27661',0,.96,'denim_fabric_05',.18],
  charcoal:['#535957',0,.97,'denim_fabric_05',.18],
  stone:['#e7dfd0',0,.34,'table:Marble021',1.8],
  bronze:['#968265',.90,.34,'planscape_brushed_metal',.35],
  lacquer:['#ddd8cc',0,.38,null],
  dark:['#252824',0,.74,null],
  glass:['#e2e9e4',0,.10,null],
  ceramic:['#e5ddd0',0,.31,null],
  paper:['#d7cbb6',0,.89,null],
  binding:['#718075',0,.93,'denim_fabric_05',.18],
  heritage_linen:['#ffffff',0,.92,null],
};
let materials;
function add(g,geo,mat,name,pos=[0,0,0],rot=[0,0,0]){
  const m=new Mesh(geo,materials[mat]);m.name=name;m.position.set(...pos);m.rotation.set(...rot);g.add(m);return m;
}
function uv(geo,mat){
  const p=geo.attributes.position,n=geo.attributes.normal,t=geo.attributes.uv;
  geo.computeBoundingBox();const size=geo.boundingBox.getSize(new Vector3()).toArray(),repeat=palette[mat][4]??.9;
  for(let i=0;i<p.count;i++){
    if(mat==='stone'){
      // Continuous veining across the slab and bevels, with no source tile grout.
      t.setXY(i,.5+p.getX(i)/repeat,.5+p.getZ(i)/repeat);continue;
    }
    const normal=[Math.abs(n.getX(i)),Math.abs(n.getY(i)),Math.abs(n.getZ(i))],axis=normal.indexOf(Math.max(...normal));
    const axes=[0,1,2].filter(a=>a!==axis).sort((a,b)=>size[b]-size[a]);
    const point=[p.getX(i),p.getY(i),p.getZ(i)];
    // This scan's grain runs vertically in V. Follow the longest local face
    // dimension and keep the same physical grain scale on neighbouring parts.
    t.setXY(i,point[axes[1]]/repeat,point[axes[0]]/repeat);
  }return geo;
}
function box(g,w,h,d,x,y,z,mat,name,r=.008){return add(g,uv(new RoundedBoxGeometry(w,h,d,2,Math.min(r,w*.28,h*.28,d*.28)),mat),mat,name,[x,y,z]);}
function cyl(g,r,h,x,y,z,mat,name,top=r,rot=[0,0,0]){
  const geo=new CylinderGeometry(top,r,h,48);
  if(mat==='walnut'){
    const p=geo.attributes.position,t=geo.attributes.uv;
    for(let i=0;i<t.count;i++)t.setXY(i,x*.17+t.getX(i)*2*Math.PI*r/.90,(p.getY(i)+y)/.90);
  }
  return add(g,geo,mat,name,[x,y,z],rot);
}
function pipe(g,points,r,mat,name,closed=false,resolution){return add(g,new TubeGeometry(new CatmullRomCurve3(points.map(p=>new Vector3(...p)),closed),resolution??Math.max(20,points.length*3),r,6,closed),mat,name);}
function roundedPoints(w,h,r,inset=0){
  const pts=[];w-=2*inset;h-=2*inset;r=Math.max(.003,r-inset);
  for(const [cx,cy,a] of [[w/2-r,h/2-r,0],[-w/2+r,h/2-r,Math.PI/2],[-w/2+r,-h/2+r,Math.PI],[w/2-r,-h/2+r,Math.PI*1.5]])
    for(let j=0;j<=12;j++){const angle=a+j*Math.PI/24;pts.push([cx+r*Math.cos(angle),cy+r*Math.sin(angle)]);}
  return pts;
}
function fittedFrontSeam(g,mesh,points,mat,name,closed=true){
  // Sample the curved padded face itself: welts sit on the cloth rather than
  // on a detached rectangular border. All coordinates are mesh-local here.
  const probe=new Mesh(mesh.geometry,new MeshBasicMaterial({side:DoubleSide})),ray=new Raycaster();
  const samples=points.map(([x,y])=>{
    ray.set(new Vector3(x,y,-2),new Vector3(0,0,1));const hit=ray.intersectObject(probe)[0];
    if(!hit)throw new Error(`Seam outside cloth: ${name}, ${x}, ${y}`);
    return [x,y,hit.point.z-.0013];
  });
  probe.material.dispose();return pipe(g,samples,.0016,mat,name,closed,samples.length*2);
}
function paddedPanel(g,w,h,t,x,y,z,mat,name,bend=0){
  const local=new Group();local.position.set(x,y,z);g.add(local);
  const r=Math.min(.10,t*.40),geo=upholsteredGeometry(w,t,h,r,.018,true);geo.rotateX(Math.PI/2);
  // Broad continuous wrap, including its back and edge, not intersecting wings.
  if(bend){const p=geo.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)-bend*(Math.abs(p.getX(i))/(w/2))**6);geo.computeVertexNormals();}
  const m=add(local,geo,mat,`${name}_padded_surface`);
  fittedFrontSeam(local,m,roundedPoints(w,h,r,.012),mat,`${name}_fitted_welt`);return local;
}
function scallopPanel(g,w,h,t,x,y,z){
  const columns=28,rows=36,positions=[],uvs=[],indices=[],r=w/2;
  const lower=xx=>-h/2+.018+.018*(1-Math.sqrt(Math.max(0,1-(xx/r)**2)));
  const upper=xx=>h/2-r+Math.sqrt(Math.max(0,r*r-xx*xx));
  const count=(columns+1)*(rows+1);
  for(let side=0;side<2;side++)for(let row=0;row<=rows;row++)for(let column=0;column<=columns;column++){
    const xx=-r+w*column/columns,v=row/rows,yy=lower(xx)+v*(upper(xx)-lower(xx));
    const loft=t/2*Math.sqrt(Math.max(0,1-(xx/r)**8))*Math.sin(Math.PI*v)**.22;
    positions.push(xx,yy,(side?1:-1)*loft);uvs.push(xx/.20,yy/.20);
    if(row<rows&&column<columns){
      const a=side*count+row*(columns+1)+column,b=a+1,c=a+columns+1,d=c+1;
      if(side)indices.push(a,b,c,b,d,c);else indices.push(a,c,b,b,c,d);
    }
  }
  const geo=new BufferGeometry();geo.setAttribute('position',new Float32BufferAttribute(positions,3));geo.setAttribute('uv',new Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals();
  const local=new Group();local.position.set(x,y,z);g.add(local);const m=add(local,geo,'velvet','scalloped_headboard_petal_padded_surface');
  const seam=[],half=r-.014;
  for(let i=0;i<=32;i++){const xx=-half+2*half*i/32;seam.push([xx,upper(xx)-.014]);}
  for(let i=1;i<=20;i++)seam.push([half,upper(half)-.014+(lower(half)+.014-(upper(half)-.014))*i/20]);
  for(let i=1;i<=32;i++){const xx=half-2*half*i/32;seam.push([xx,lower(xx)+.014]);}
  for(let i=1;i<20;i++)seam.push([-half,lower(-half)+.014+(upper(-half)-.014-(lower(-half)+.014))*i/20]);
  fittedFrontSeam(local,m,seam,'velvet','scalloped_headboard_petal_fitted_welt');
}
function planShape(points){const shape=new Shape();points.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();return shape;}
function slab(g,points,h,y,mat,name,bevel=.005){
  const geo=new ExtrudeGeometry(planShape(points),{depth:h-2*bevel,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,steps:1,curveSegments:32});
  geo.rotateX(-Math.PI/2);geo.translate(0,bevel,0);return add(g,uv(geo,mat),mat,name,[0,y,0]);
}
function capsule(w,d){
  const r=d/2,pts=[];
  for(let j=0;j<=48;j++){const a=-Math.PI/2+j*Math.PI/48;pts.push([w/2-r+Math.cos(a)*r,Math.sin(a)*r]);}
  for(let j=0;j<=48;j++){const a=Math.PI/2+j*Math.PI/48;pts.push([-w/2+r+Math.cos(a)*r,Math.sin(a)*r]);}return pts;
}
function bowl(g,r,h,x,y,z,mat='ceramic',name='hollow_ceramic_vessel'){
  const points=[[0,0],[r*.60,0],[r*.86,h*.10],[r,h*.58],[r*.94,h],[r*.86,h],[r*.89,h*.58],[r*.68,h*.15],[0,h*.15]];
  return add(g,new LatheGeometry(points.map(p=>new Vector2(...p)),48),mat,name,[x,y,z]);
}
function pull(g,x,y,z,w=.16){pipe(g,[[x-w/2,y,z],[x-w/2,y,z-.028],[x+w/2,y,z-.028],[x+w/2,y,z]],.005,'bronze','connected_bronze_pull');}
function books(g,x,y,z,count=5){
  for(let i=0;i<count;i++){
    const w=.032+(i%3)*.008,h=.21+(i%4)*.024,px=x+(i-(count-1)/2)*.05;
    box(g,w-.004,h,.145,px,y+h/2,z,'paper','book_page_block',.001);
    for(const sx of [-1,1])box(g,.002,h+.008,.154,px+sx*w/2,y+h/2,z,'binding','separate_cloth_book_cover',.001);
    box(g,w+.002,h+.008,.004,px,y+h/2,z-.077,'binding','cloth_book_spine',.001);
    for(const yy of [.04,h-.035])box(g,w*.62,.002,.0007,px,y+yy,z-.08,'bronze','book_spine_foil_rule',.0001);
  }
}
function linen(g,y,throwMat){
  const geo=sourceLinen.clone(),bounds=geo.boundingBox,s=bounds.getSize(new Vector3()),c=bounds.getCenter(new Vector3());
  geo.translate(-c.x,0,-c.z);geo.scale(1.85/s.x,.82,2.05/s.z);geo.translate(0,y+.015,-.02);
  const support=add(g,geo,'heritage_linen','complete_source_linen');
  add(g,upholsteredGeometry(1.77,.320,1.90,.055,.014,true),'linen','supported_fitted_mattress',[0,y+.160,-.02]);
  const drape=drapedBedTextile(support,{width:1.68,depth:.68,centerZ:-.48,thickness:.003});
  add(g,drape.geometry,throwMat,'surface_fitted_woven_throw');
  // Real thin folded edge and stitched channels sampled along the same duvet.
  for(const edge of [-.815,.815]){
    const pts=Array.from({length:33},(_,i)=>drape.topPoint(edge,-.80+i*.64/32));
    pipe(g,pts,.0012,throwMat,'throw_edge_stitch',false,64);
  }
  for(let i=0;i<9;i++){
    const z=-.78+i*.073,pts=Array.from({length:49},(_,j)=>drape.topPoint(-.81+j*1.62/48,z));
    pipe(g,pts,.0008,throwMat,'woven_throw_quilt_channel',false,64);
  }
}
function bed(g,kind){
  const saddle=kind==='atelier_saddle_bed',petal=kind==='atelier_petalled_bed',mat=saddle?'leather':petal?'velvet':'linen';
  for(const x of [-.82,.82])for(const z of [-.84,.90]){
    cyl(g,.029,.16,x,.08,z,'walnut','recessed_tapered_bed_foot',.045);
    cyl(g,.030,.025,x,.013,z,'bronze','bed_foot_cap',.032);
  }
  // A rounded surround with a supported full linen set; no flat cover cuboid.
  for(const x of [-.9525,.9525])box(g,.115,.22,2.20,x,.27,0,mat,'tailored_upholstered_side_rail',.043);
  for(const z of [-1.0475,1.0475])box(g,1.79,.22,.105,0,.27,z,mat,'tailored_upholstered_end_rail',.038);
  box(g,1.75,.038,1.87,0,.359,-.02,'walnut','recessed_mattress_support_deck');
  const railSeam=roundedPoints(2.02,2.20,.07,.018).map(([x,z])=>[x,.32,z]);
  pipe(g,railSeam,.0018,mat,'surround_sewn_edge',true,140);
  linen(g,.38,petal?'rust':saddle?'charcoal':'olive');
  if(!petal&&!saddle){
    const head=paddedPanel(g,2.19,1.08,.18,0,.77,1.13,'linen','continuous_wrap_headboard',.32);
    // Two inset vertical tailor seams also follow the concave face.
    for(const x of [-.69,.69]){
      const pts=Array.from({length:41},(_,i)=>[x,-.47+i*.94/40]);
      fittedFrontSeam(head,head.children[0],pts,'linen','headboard_tailored_join',false);
    }
  }else if(petal){
    // Soft curved crowns, each with a different height; actual continuous
    // upholstered solids and per-panel fitted seams give a scalloped outline.
    for(let i=0;i<7;i++){
      const x=(i-3)*.291,h=1.01-.23*(Math.abs(i-3)/3)**1.7;
      scallopPanel(g,.287,h,.15,x,.41+h/2,1.14);
    }
    box(g,2.12,.34,.075,0,.27,1.17,'velvet','headboard_lower_connected_rail',.025);
  }else{
    for(const x of [-.995,.995]){
      box(g,.085,1.11,.105,x,.555,1.15,'walnut','bolster_headboard_upright',.025);
      cyl(g,.047,.036,x,1.0,1.083,'bronze','attached_bolster_pin',.047,[Math.PI/2,0,0]);
    }
    paddedPanel(g,1.95,.48,.13,0,.70,1.14,'leather','saddle_back_panel');
    cyl(g,.145,2.0,0,1.0,1.085,'leather','rolled_leather_headrest',.145,[0,0,Math.PI/2]);
    for(const x of [-.77,.77]){
      const pts=Array.from({length:49},(_,i)=>{const a=i*2*Math.PI/48;return [x,1+.148*Math.cos(a),1.085+.148*Math.sin(a)];});
      pipe(g,pts,.006,'leather','attached_headrest_leather_strap',true,96);
      box(g,.035,.024,.010,x,.863,1.023,'bronze','strap_buckle',.002);
    }
  }
}
function dresser(g){
  const front=x=>-.252-.048*(1-(x/.75)**2),outline=(left,right)=>{
    const p=[[left,.245],[right,.245]];for(let i=0;i<=40;i++){const x=right-(right-left)*i/40;p.push([x,front(x)]);}return p;
  };
  for(const x of [-.65,.65])for(const z of [-.17,.17]){
    cyl(g,.026,.18,x,.09,z,'walnut','dresser_tapered_leg',.04);cyl(g,.027,.035,x,.0175,z,'bronze','dresser_foot_cap',.029);
  }
  box(g,1.49,.035,.52,0,.1975,-.01,'walnut','case_bottom');
  for(const x of [-.738,.738])box(g,.024,.642,.497,x,.536,-.003,'walnut','case_rebated_side');
  box(g,1.46,.64,.022,0,.537,.24,'walnut','case_back');
  box(g,1.46,.636,.020,0,.537,-.23,'dark','drawer_shadow_reveal');
  for(let row=0;row<3;row++)for(const side of [-1,1]){
    const left=side===-1?-.722:.004,right=side===-1?-.004:.722;
    const points=[];for(let j=0;j<=36;j++){const x=left+(right-left)*j/36;points.push([x,front(x)]);}
    for(let j=36;j>=0;j--){const x=left+(right-left)*j/36;points.push([x,front(x)+.024]);}
    slab(g,points,.205,.222+row*.211,'walnut','curved_independent_drawer',.004);
    const x=side*.365;pull(g,x,.326+row*.211,front(x)-.007,.17);
  }
  slab(g,outline(-.76,.76),.039,.86,'stone','matching_bowed_stone_top',.006);
}
function sideboard(g){
  for(const x of [-.71,.71])for(const z of [-.155,.155]){
    box(g,.021,.20,.067,x,.10,z,'bronze','inset_bronze_blade_leg',.004);
    box(g,.024,.007,.075,x,.0035,z,'dark','blade_floor_pad',.002);
  }
  slab(g,capsule(1.94,.52),.034,.198,'walnut','radius_case_bottom');
  slab(g,capsule(1.94,.52),.024,.708,'walnut','radius_case_top');
  box(g,1.43,.476,.018,0,.470,.245,'walnut','case_back');
  // Separate fine ribs along the straight fronts and rounded ends. Real
  // grazing highlights/crevices continue around the entire capsule perimeter.
  const boundary=capsule(1.932,.502),pts=[];
  for(let edge=0;edge<boundary.length;edge++){
    const a=boundary[edge],b=boundary[(edge+1)%boundary.length],distance=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const count=Math.max(1,Math.ceil(distance/.018));
    for(let j=0;j<count;j++)pts.push([a[0]+(b[0]-a[0])*j/count,a[1]+(b[1]-a[1])*j/count]);
  }
  for(const [x,z] of pts)cyl(g,.0078,.475,x,.470,z,'walnut','continuous_tambour_reed');
  // Solid thin backing prevents a see-through closed cabinet between ribs.
  slab(g,capsule(1.908,.478),.476,.232,'walnut','reeded_case_backing',.002);
  for(const x of [-.009,.009])box(g,.004,.476,.022,x,.470,-.251,'dark','centre_door_shadow_joint',.001);
  for(const x of [-.045,.045])box(g,.009,.14,.023,x,.514,-.268,'bronze','attached_recessed_door_pull',.004);
  slab(g,capsule(1.972,.544),.039,.731,'stone','capsule_veined_stone_top',.006);
}
function vitrine(g){
  for(const x of [-.434,.434])for(const z of [-.203,.203])box(g,.024,1.85,.024,x,.925,z,'bronze','continuous_frame_post',.004);
  for(const y of [.17,.51,1.847])for(const z of [-.203,.203])box(g,.87,.022,.024,0,y,z,'bronze','frame_crossbar',.004);
  for(const y of [.17,.51,1.847])for(const x of [-.434,.434])box(g,.024,.022,.406,x,y,0,'bronze','frame_end_crossbar',.004);
  box(g,.844,.020,.386,0,.181,0,'walnut','lower_drawer_floor');
  for(const x of [-.413,.413])box(g,.018,.298,.386,x,.340,0,'walnut','lower_drawer_case_side');
  box(g,.835,.290,.025,0,.343,-.199,'walnut','lower_fitted_drawer');pull(g,0,.343,-.217,.16);
  box(g,.85,.315,.016,0,.346,.200,'walnut','lower_drawer_back');
  box(g,.848,1.303,.005,0,1.177,.207,'glass','transparent_glass_back',.001);
  for(const x of [-.421,.421])box(g,.005,1.303,.381,x,1.177,0,'glass','transparent_glass_side',.001);
  for(const x of [-.213,.213]){
    box(g,.416,1.295,.005,x,1.177,-.211,'glass','transparent_independent_door',.001);
    for(const side of [-1,1])box(g,.011,1.31,.017,x+side*.208,1.177,-.210,'bronze','slim_door_edge');
    for(const y of [.522,1.832])box(g,.425,.011,.017,x,y,-.210,'bronze','slim_door_rail');
    const outer=x<0?-.421:.421;
    for(const y of [.66,1.68])cyl(g,.010,.050,outer,y,-.214,'bronze','attached_door_hinge');
    box(g,.008,.151,.025,x<0?-.032:.032,1.16,-.226,'bronze','attached_door_pull',.003);
  }
  for(const y of [.526,.935,1.35,1.78]){
    box(g,.823,.008,.374,0,y,0,'glass','transparent_glass_shelf',.001);
    for(const x of [-.407,.407])for(const z of [-.15,.15])cyl(g,.004,.018,x,y-.008,z,'bronze','attached_shelf_support_pin',.004,[0,0,Math.PI/2]);
  }
  bowl(g,.097,.215,-.21,.53,.025);bowl(g,.128,.065,.18,.53,.025);
  bowl(g,.12,.28,.12,.939,.03);bowl(g,.095,.12,-.22,.939,-.015);
  books(g,-.20,1.354,.025,4);bowl(g,.092,.19,.22,1.354,.02);
}
function wardrobe(g){
  box(g,1.05,.105,.48,0,.0525,.02,'dark','wardrobe_recessed_plinth');
  box(g,1.24,2.04,.60,0,1.135,0,'lacquer','rounded_painted_wardrobe_case',.048);
  box(g,1.157,1.99,.024,0,1.136,-.303,'dark','door_shadow_reveal',.006);
  for(const x of [-.292,.292]){
    box(g,.572,1.99,.034,x,1.136,-.318,'walnut','separate_walnut_door_frame',.013);
    const shape=new Shape(),w=.47,r=w/2,bottom=.224,top=1.98;
    shape.moveTo(x-r,bottom);shape.lineTo(x+r,bottom);shape.lineTo(x+r,top-r);shape.absarc(x,top-r,r,0,Math.PI,false);shape.lineTo(x-r,bottom);
    const geo=new ExtrudeGeometry(shape,{depth:.014,bevelEnabled:true,bevelSize:.008,bevelThickness:.005,bevelSegments:3,curveSegments:40});
    add(g,uv(geo,'walnut'),'walnut','arched_inset_door_panel',[0,0,-.345]);
    for(let i=0;i<27;i++){
      const localX=-.221+i*.017,top=1.98-r+Math.sqrt(r*r-localX*localX)-.010,bottom=.239;
      cyl(g,.0065,top-bottom,x+localX,(top+bottom)/2,-.354,'walnut','arched_panel_individual_reed');
    }
    // A bronze narrow rail attached at both ends, sitting in the centre stile.
    const px=x<0?-.035:.035;pipe(g,[[px,1.01,-.339],[px,1.01,-.363],[px,1.22,-.363],[px,1.22,-.339]],.0045,'bronze','connected_inset_wardrobe_pull');
  }
}
function bookcase(g){
  const w=1.74,h=1.87,d=.39;
  box(g,w-.11,.095,d-.07,0,.0475,0,'dark','recessed_bookcase_base');
  for(const x of [-w/2+.018,w/2-.018])box(g,.036,h-.10,d,x,1.0,0,'walnut','gallery_outer_upright');
  for(const y of [.116,.685,1.235,1.862])box(g,w,.030,d,0,y,0,'walnut','continuous_gallery_shelf');
  for(const [x,y,hh] of [[-.28,.400,.54],[.38,.960,.52],[-.42,1.55,.58],[.32,1.55,.58]])box(g,.025,hh,d-.022,x,y,0,'walnut','staggered_open_bay_divider');
  for(const [x,y,width] of [[-.56325,.13,.535],[.61325,.70,.434],[-.63325,1.25,.395]]){
    // Genuine shelves resting on paired ledges, with space above/below.
    box(g,width,.018,.345,x,y+.275,0,'stone','inset_stone_display_shelf',.004);
    for(const dx of [-width/2+.006,width/2-.006])box(g,.024,.018,.22,x+dx,y+.257,.015,'bronze','stone_shelf_support_ledge',.003);
  }
  books(g,.30,.132,.015,8);books(g,-.56,.414,.02,5);books(g,-.38,.701,.02,9);books(g,.50,1.251,.02,7);
  bowl(g,.12,.20,.53,.701,.02);bowl(g,.095,.22,-.63325,1.534,.02);bowl(g,.095,.27,.02,1.251,.035);
}
function batch(g){
  g.updateMatrixWorld(true);const buckets=new Map(),components=[];
  g.traverse(m=>{if(!(m instanceof Mesh))return;const b=new Box3().setFromObject(m,true);components.push({name:m.name,min:b.min.toArray(),max:b.max.toArray()});
    const geo=m.geometry.clone().applyMatrix4(m.matrixWorld),expanded=geo.index?geo.toNonIndexed():geo;
    if(!buckets.has(m.material.name))buckets.set(m.material.name,[]);buckets.get(m.material.name).push(expanded);
  });
  const model=new Group();model.name=g.name;
  for(const [mat,geos] of buckets)add(model,mergeVertices(mergeGeometries(geos),1e-6),mat,`${mat}_surfaces`);
  return {model,components};
}
const requested=process.argv.find(a=>a.startsWith('--asset='))?.slice(8).split(','),measureOnly=process.argv.includes('--measure');
if(requested?.some(kind=>!ATELIER_COLLECTION.some(a=>a.kind===kind)))throw new Error('Unknown atelier asset');
const lock=JSON.parse(await readFile(path.join(root,'asset-lock.json'),'utf8'));
for(const asset of ATELIER_COLLECTION.filter(a=>!requested||requested.includes(a.kind))){
  materials=Object.fromEntries(Object.entries(palette).map(([name,[color,metalness,roughness]])=>[name,new MeshPhysicalMaterial({name,color,metalness,roughness,
    ...(['linen','velvet','olive','rust','charcoal','binding','heritage_linen'].includes(name)?{sheen:.7,sheenColor:new Color(color),sheenRoughness:.90}:{}),
    ...(name==='leather'?{clearcoat:.12,clearcoatRoughness:.65}:{}),
    ...(name==='walnut'?{clearcoat:.16,clearcoatRoughness:.40}:{}),
    // Use ordinary glTF blend for thin cabinet glazing. It avoids requiring an
    // opaque transmission buffer and keeps shelves/contents visible in previews.
    ...(name==='glass'?{transparent:true,opacity:.17,side:DoubleSide,depthWrite:false}:{}),
  })]));
  const g=new Group();g.name=asset.label;
  if(asset.family==='Beds')bed(g,asset.kind);
  else ({atelier_bow_dresser: dresser,atelier_radius_sideboard:sideboard,atelier_glass_vitrine:vitrine,atelier_arch_wardrobe:wardrobe,atelier_step_bookcase:bookcase}[asset.kind])(g);
  const {model,components}=batch(g),b=new Box3().setFromObject(model,true),s=b.getSize(new Vector3());
  const nativeBoundsMm={width:Math.round(s.x*1000),depth:Math.round(s.z*1000),height:Math.round(s.y*1000)};
  let triangles=0;model.traverse(m=>{if(m.isMesh)triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;});
  if(measureOnly){console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,triangles,draws:model.children.length}));continue;}
  for(const axis of ['width','depth','height'])if(nativeBoundsMm[axis]!==asset[axis])throw new Error(`${asset.kind}: ${axis} must be measured ${nativeBoundsMm[axis]} mm`);
  const doc=await new GLTFExporter().parseAsync(model,{binary:false,onlyVisible:true}),binary=Buffer.from(doc.buffers[0].uri.split(',')[1],'base64');doc.buffers[0].uri=`${asset.assetId}.bin`;
  doc.images=[];doc.textures=[];doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];const textureIds=new Map();
  const texture=uri=>{if(textureIds.has(uri))return textureIds.get(uri);const index=doc.images.length;doc.images.push({uri});doc.textures.push({source:index,sampler:0});textureIds.set(uri,index);return index;};
  for(const m of doc.materials){
    const p=m.pbrMetallicRoughness,source=palette[m.name][3];
    if(m.name==='heritage_linen'){
      const prefix='../GothicBed_01/textures/GothicBed_01_';p.baseColorTexture={index:texture(`${prefix}diff_1k.jpg`)};p.metallicRoughnessTexture={index:texture(`${prefix}arm_1k.jpg`)};m.normalTexture={index:texture(`${prefix}nor_gl_1k.jpg`),scale:.65};continue;
    }if(!source)continue;
    if(source.startsWith('table:')){
      const prefix=`../table-surfaces/${source.slice(6)}/`;
      p.baseColorTexture={index:texture(`${prefix}color.jpg`)};
      p.metallicRoughnessTexture={index:texture(`${prefix}roughness.jpg`)};
      m.normalTexture={index:texture(`${prefix}normal.jpg`),scale:.14};continue;
    }
    const ext=source==='planscape_brushed_metal'?'png':'jpg',prefix=`../materials/${source}/`;
    if(['walnut','stone'].includes(m.name))p.baseColorTexture={index:texture(`${prefix}diffuse.${ext}`)};
    p.metallicRoughnessTexture={index:texture(`${prefix}arm.${ext}`)};
    m.normalTexture={index:texture(`${prefix}normal.${ext}`),scale:m.name==='walnut'?.12:m.name==='stone'?.14:m.name==='bronze'?.12:.38};
    // Source AO belongs to the material sample; keep it subtle on authored parts.
    m.occlusionTexture={index:texture(`${prefix}arm.${ext}`),strength:.15};
  }
  const derivedFrom=asset.family==='Beds'?{source:'https://polyhaven.com/a/GothicBed_01',author:'Kirill Sannikov',component:'Five complete connected linen components with original UVs',license:'CC0-1.0'}:undefined;
  doc.asset.extras={author:'PlanScape',license:'CC0-1.0',collection:'Atelier furniture 2026-10',front:'-Z',nativeBoundsMm,staticPose:true,components,draws:model.children.length,
    ...(derivedFrom?{derivedFrom,bedding:{selection:sourceLinen.userData.selection,componentTriangleCounts:sourceLinen.userData.componentTriangleCounts}}:{})};
  const json=Buffer.from(JSON.stringify(doc)),dir=path.join(root,asset.assetId);await mkdir(dir,{recursive:true});
  await writeFile(path.join(dir,`${asset.assetId}.bin`),binary);await writeFile(path.join(dir,`${asset.assetId}_1k.gltf`),json);
  const files=[[`${asset.assetId}/${asset.assetId}.bin`,binary],[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([name,data])=>({path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));
  const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original curved furniture, surface-fitted seams and draped throws',...(derivedFrom?{'Kirill Sannikov':'Complete source linen'}:{})},...(derivedFrom?{derivedFrom}:{}),files};
  const i=lock.assets.findIndex(a=>a.id===asset.assetId);if(i<0)lock.assets.push(record);else lock.assets[i]=record;
  console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,triangles,draws:model.children.length,bytes:binary.length+json.length}));
}
if(!measureOnly)await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');
