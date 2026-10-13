// Scoped offline decorative asset authoring. No reconstruction or runtime mesh
// changes. Existing packages are read-only. Reuses the approved Atelier surface helpers.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Box3,CatmullRomCurve3,Color,CylinderGeometry,DoubleSide,ExtrudeGeometry,Group,LatheGeometry,Mesh,MeshBasicMaterial,MeshPhysicalMaterial,Raycaster,Shape,TubeGeometry,Vector2,Vector3} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {STORAGE_COLLECTION_II} from '../src/interiors/storageCollectionII.ts';
import {upholsteredGeometry} from './residential-upholstery.mjs';

const root=fileURLToPath(new URL('../public/assets/realism/',import.meta.url));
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
  cane:['#b59970',0,.74,'fine_grained_wood',.20],
  sage:['#7a8478',0,.43,null],
  bottle:['#314137',0,.19,null],
  mirror:['#cbd0c8',1,.08,null],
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

function casework(g,w,h,d,y,mat='walnut',x=0,z=0,openTop=false){
  box(g,w,.025,d,x,y-h/2+.0125,z,mat,'rebated_case_bottom');
  if(!openTop)box(g,w,.030,d,x,y+h/2-.015,z,mat,'rebated_case_top');
  const sideHeight=h-(openTop?.025:.055),sideY=y+(openTop?.0125:0);
  for(const sx of [-1,1])box(g,.025,sideHeight,d,x+sx*(w/2-.0125),sideY,z,mat,'rebated_case_side');
  box(g,w-.050,sideHeight,.016,x,sideY,z+d/2-.008,mat,'fitted_case_back');
}
function feet(g,w,d,h){
  for(const x of [-w/2+.085,w/2-.085])for(const z of [-d/2+.075,d/2-.075]){
    cyl(g,.022,h,x,h/2,z,'walnut','tapered_storage_foot',.036);
    cyl(g,.023,.025,x,.0125,z,'bronze','attached_foot_cap',.026);
  }
}
function drawer(g,w,h,x,y,z){
  box(g,w,h,.023,x,y,z,'walnut','separate_fitted_drawer',.005);pull(g,x,y+.005,z-.013,Math.min(.16,w*.48));
}
function topPad(g,w,h,d,x,y,z,name='tailored_leather_lid'){
  const local=new Group();local.position.set(x,y,z);g.add(local);
  const r=Math.min(.045,h*.4),geo=upholsteredGeometry(w,h,d,r,.012,true),m=add(local,geo,'leather',name);
  const probe=new Mesh(geo,new MeshBasicMaterial({side:DoubleSide})),ray=new Raycaster();
  const points=roundedPoints(w,d,r,.011).map(([px,pz])=>{
    ray.set(new Vector3(px,1,pz),new Vector3(0,-1,0));const hit=ray.intersectObject(probe)[0];
    if(!hit)throw new Error('Lid stitch outside cloth');return [px,hit.point.y+.001,pz];
  });
  probe.material.dispose();pipe(local,points,.0015,'leather','surface_fitted_leather_welt',true,104);return m;
}
function beam(g,a,b,w,mat,name){
  const start=new Vector3(...a),end=new Vector3(...b),v=end.clone().sub(start);
  const m=box(g,w,v.length(),w,0,0,0,mat,name,.003);m.position.copy(start.add(end).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new Vector3(0,1,0),v.normalize());return m;
}
function weave(g,w,h,x,y,z,step=.031){
  const columns=Math.floor(w/step),rows=Math.floor(h/step);
  for(let col=0;col<=columns;col++){
    const pts=[];for(let row=0;row<=rows;row++)pts.push([x-w/2+col*step,y-h/2+row*step,z+((row+col)%2?.002:-.002)]);
    pipe(g,pts,.0032,'cane','interlaced_vertical_cane',false,pts.length*2);
  }
  for(let row=0;row<=rows;row++){
    const pts=[];for(let col=0;col<=columns;col++)pts.push([x-w/2+col*step,y-h/2+row*step,z+((row+col)%2?-.002:.002)]);
    pipe(g,pts,.0032,'cane','interlaced_horizontal_cane',false,pts.length*2);
  }
}
function bottle(g,x,y,z,mat='bottle',height=.29){
  const r=.035,profile=[[0,0],[r*.85,0],[r,.012],[r,height*.62],[r*.94,height*.70],[r*.38,height*.78],[r*.34,height*.96],[r*.40,height*.97],[r*.40,height],[r*.26,height],[r*.26,height*.82],[r*.82,height*.70],[r*.83,.018],[0,.018]];
  add(g,new LatheGeometry(profile.map(p=>new Vector2(...p)),32),mat,'hollow_shaped_bottle',[x,y,z]);
  cyl(g,r*.41,.022,x,y+height+.011,z,'bronze','attached_bottle_foil_cap');
  cyl(g,r+.0005,.065,x,y+height*.42,z,'paper','bottle_paper_label');
}
function stemware(g,x,y,z){
  cyl(g,.034,.005,x,y+.0025,z,'glass','glass_foot');cyl(g,.0035,.096,x,y+.053,z,'glass','glass_stem');
  const profile=[[0,0],[.026,.016],[.044,.061],[.041,.10],[.038,.10],[.041,.061],[.023,.02],[0,.003]];
  add(g,new LatheGeometry(profile.map(p=>new Vector2(...p)),32),'glass','hollow_stemware_bowl',[x,y+.10,z]);
}

function plan(points){const shape=new Shape();points.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();return shape;}
function slab(g,points,h,y,mat,name,bevel=.003){
  const geo=new ExtrudeGeometry(plan(points),{depth:h-2*bevel,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,steps:1,curveSegments:32});
  geo.rotateX(-Math.PI/2);geo.translate(0,bevel,0);return add(g,uv(geo,mat),mat,name,[0,y,0]);
}
function ellipse(rx,rz){return Array.from({length:96},(_,i)=>{const a=i/96*Math.PI*2;return[rx*Math.cos(a),rz*Math.sin(a)];});}
function arc(cx,cz,r,start,end,count=64){return Array.from({length:count+1},(_,i)=>{const a=start+(end-start)*i/count;return[cx+r*Math.cos(a),cz+r*Math.sin(a)];});}
function arcBand(cx,cz,r,t,start,end){return[...arc(cx,cz,r,start,end),...arc(cx,cz,r-t,end,start)];}
function library(g){
  feet(g,1.58,.37,.15);casework(g,1.58,.43,.37,.365);
  for(const x of [-.516,0,.516])drawer(g,.498,.329,x,.365,-.192);
  for(const x of [-.773,0,.773])box(g,.034,1.640,.37,x,1.399,0,'walnut','continuous_library_upright');
  box(g,1.51,1.618,.015,0,1.399,.1775,'walnut','fitted_library_back');
  for(const y of [.602,1.08,1.558,2.212])box(g,1.58,.024,.37,0,y,0,'walnut','joined_library_shelf');
  box(g,1.620,.033,.404,0,2.2355,0,'walnut','rounded_library_crown',.015);
  for(const [x,y]of[[-.39,.615],[-.37,1.093],[.34,1.571]])books(g,x,y,.035,5);
  for(const [x,y]of[[.31,.615],[.30,1.093],[-.36,1.571]])bowl(g,.12,.24,x,y,.015);
  pipe(g,[[-.705,2.099,-.233],[.705,2.099,-.233]],.015,'bronze','continuous_ladder_track',false,24);
  for(const x of[-.70,.70])beam(g,[x,2.099,-.180],[x,2.099,-.233],.014,'bronze','attached_track_mount');
  const offset=.465,bottomY=.026,topY=2.109,bottomZ=-.918,topZ=-.226;
  for(const dx of[-.198,.198]){
    const x=offset+dx;beam(g,[x,bottomY,bottomZ],[x,topY,topZ],.037,'walnut','leaning_ladder_side');
    box(g,.051,.019,.077,x,.0095,bottomZ,'dark','ladder_floor_pad',.005);
    pipe(g,[[x,2.074,-.238],[x,2.121,-.250],[x,2.134,-.226],[x,2.103,-.212]],.008,'bronze','fitted_ladder_track_hook');
  }
  for(const y of[.32,.65,.98,1.31,1.64]){
    const z=bottomZ+(topZ-bottomZ)*(y-bottomY)/(topY-bottomY);
    box(g,.405,.031,.088,offset,y,z,'walnut','connected_ladder_rung',.009);
  }
}
function etagere(g){
  cyl(g,.295,.084,0,.042,0,'walnut','circular_display_floor_base');
  cyl(g,.335,.035,0,.1015,0,'bronze','circular_display_base_ring');
  const ys=[.1325,.5325,.9325,1.3325,1.7325];
  for(const y of ys)cyl(g,.400,.027,0,y,0,'walnut','continuous_circular_display_shelf');
  for(const a of[Math.PI/4,Math.PI*.75,Math.PI*1.25,Math.PI*1.75]){
    const x=.334*Math.cos(a),z=.334*Math.sin(a);
    cyl(g,.014,1.627,x,.9325,z,'bronze','continuous_circular_display_upright');
    cyl(g,.025,.018,x,1.755,z,'bronze','attached_display_post_cap');
  }
  for(let i=0;i<4;i++){
    const y=ys[i]+.0135;
    if(i%2===0)books(g,-.086,y,.032,4);else bowl(g,.123,.255,0,y,.007);
    const pts=arc(0,0,.366,.18*Math.PI,.82*Math.PI,32).map(([x,z])=>[x,y+.07,z]);
    pipe(g,pts,.006,'bronze','partial_circular_gallery_rail',false,48);
    for(const p of[pts[0],pts.at(-1)])beam(g,[p[0],y,p[2]],p,.009,'bronze','attached_circular_gallery_end');
  }
}
function corner(g){
  const c=-.4,z=.4,r=.80;
  const wedge=[[c,z],...arc(c,z,r,-Math.PI/2,0)];
  slab(g,wedge,.119,0,'lacquer','quarter_round_floor_plinth');
  box(g,.024,1.605,.819,c-.005,.9215,z-.40,'lacquer','perpendicular_corner_side');
  box(g,.819,1.605,.024,c+.40,.9215,z+.005,'lacquer','perpendicular_corner_back');
  for(const y of[.119,.624,1.129])slab(g,wedge,.025,y,'walnut','fitted_quarter_round_shelf');
  slab(g,wedge,.038,1.724,'stone','continuous_quarter_round_stone_crown');
  for(const y of[.145,1.704])slab(g,arcBand(c,z,.803,.014,-Math.PI/2,0),.020,y,'bronze','curved_glazing_frame_ring');
  slab(g,arcBand(c,z,.793,.006,-Math.PI/2+.021,-.021),1.557,.153,'glass','actual_curved_cabinet_glazing',.001);
  for(const a of[-Math.PI/2+.012,-.012]){
    const x=c+.801*Math.cos(a),zz=z+.801*Math.sin(a);
    cyl(g,.009,1.572,x,.932,zz,'bronze','curved_glazing_frame_upright');
    for(const y of[.31,1.47])cyl(g,.015,.061,x,y,zz,'bronze','attached_corner_cabinet_hinge');
  }
  const a=-Math.PI*.28,xy=rad=>[c+rad*Math.cos(a),z+rad*Math.sin(a)];
  const [hx,hz]=xy(.815);cyl(g,.010,.180,hx,.977,hz,'bronze','curved_cabinet_door_pull');
  for(const y of[.907,1.047]){const [x1,z1]=xy(.790);beam(g,[x1,y,z1],[hx,y,hz],.008,'bronze','attached_corner_pull_mount');}
  bowl(g,.11,.26,-.07,.144,.036);books(g,-.09,.649,.033,4);bowl(g,.12,.28,-.025,1.154,.074);
}
function jewellery(g){
  feet(g,.60,.40,.16);casework(g,.60,1.47,.40,.895);
  for(const y of[.270,.426,.582])drawer(g,.539,.145,0,y,-.208);
  box(g,.543,.018,.340,0,.667,0,'walnut','jewellery_tray_supported_floor');
  box(g,.535,.943,.010,0,1.147,.180,'velvet','felt_lined_necklace_bay');
  for(const x of[-.166,0,.166]){
    pipe(g,[[x,1.493,.178],[x,1.493,.156],[x,1.514,.156]],.005,'bronze','attached_necklace_hook');
    const pts=Array.from({length:65},(_,i)=>{const a=i/64*Math.PI*2;return[x+.049*Math.sin(a),1.334+.167*Math.cos(a),.157];});
    pipe(g,pts,.0017,'bronze','hanging_necklace_chain',true,96);
    cyl(g,.010,.004,x,1.165,.155,'bronze','attached_necklace_pendant',.010,[Math.PI/2,0,0]);
  }
  for(let i=0;i<7;i++){
    const z=-.115+i*.043;
    cyl(g,.013,.487,0,.688,z,'velvet','padded_ring_storage_roll',.013,[0,0,Math.PI/2]);
    if(i%2===0)for(const x of[-.13,.06]){
      const pts=Array.from({length:33},(_,j)=>{const a=j/32*Math.PI*2;return[x,.688+.014*Math.cos(a),z+.014*Math.sin(a)];});
      pipe(g,pts,.0018,'bronze','seated_jewellery_ring',true,40);
    }
  }
  const door=new Group();door.position.set(-.287,0,-.206);door.rotation.y=Math.PI*.62;g.add(door);
  box(door,.556,1.412,.025,.278,.918,0,'walnut','open_mirror_door_frame',.012);
  box(door,.481,1.319,.004,.278,.918,.015,'mirror','inset_full_height_armoire_mirror',.003);
  for(const y of[.38,1.45])cyl(door,.011,.075,0,y,0,'bronze','attached_armoire_door_hinge');
  box(door,.012,.181,.026,.502,.918,-.023,'bronze','attached_armoire_door_pull',.003);
  box(g,.630,.031,.426,0,1.6455,0,'walnut','rounded_jewellery_crown',.013);
}
function laundry(g){
  box(g,1.29,.11,.444,0,.055,0,'dark','laundry_sorter_recessed_plinth');casework(g,1.42,.78,.54,.50,'sage');
  box(g,.023,.721,.499,0,.50,0,'sage','laundry_bay_divider');
  box(g,.670,.689,.022,-.353,.497,-.277,'sage','closed_laundry_front',.013);pull(g,-.353,.746,-.290,.15);
  const tilted=new Group();tilted.position.set(.353,.145,-.279);tilted.rotation.x=-Math.PI*.20;g.add(tilted);
  box(tilted,.670,.689,.022,0,.3445,0,'sage','tilted_laundry_front',.013);pull(tilted,0,.594,-.013,.15);
  for(const x of[-.24,.24]){
    cyl(tilted,.011,.062,x,.018,0,'bronze','attached_laundry_tilt_hinge',.011,[0,0,Math.PI/2]);
    beam(tilted,[x,.14,.01],[x,.14,.102],.014,'bronze','attached_hamper_front_bracket');
  }
  box(tilted,.563,.022,.360,0,.111,.20,'walnut','actual_laundry_basket_bottom');
  for(const x of[-.279,.279])box(tilted,.016,.398,.359,x,.321,.20,'linen','laundry_basket_fabric_side');
  for(const z of[.029,.371])box(tilted,.560,.398,.016,0,.321,z,'linen','laundry_basket_fabric_front_back');
  for(const z of[.029,.371])box(tilted,.574,.020,.025,0,.524,z,'walnut','attached_open_basket_rim');
  for(const x of[-.279,.279])box(tilted,.025,.020,.364,x,.524,.20,'walnut','attached_open_basket_side_rim');
  for(const y of[.142,.182,.222])box(tilted,.459,.035,.283,0,y,.20,'linen','folded_laundry_towel',.016);
  slab(g,roundedPoints(1.46,.586,.045),.031,.89,'stone','continuous_laundry_stone_counter');
}
function wine(g){
  feet(g,1.80,.48,.17);casework(g,1.80,.60,.48,.47);
  box(g,.026,.545,.429,-.021,.47,0,'walnut','wine_cupboard_divider');
  for(const y of[.29,.448,.606]){
    for(const z of[-.019,.083])box(g,.808,.015,.030,-.432,y-.047,z,'walnut','attached_wine_cradle_support');
    for(const x of[-.695,-.432,-.169]){
      const local=new Group();local.position.set(x,y,.150);local.rotation.x=-Math.PI/2;g.add(local);bottle(local,0,0,0,'bottle',.29);
      for(const z of[-.019,.083]){
        const pts=Array.from({length:33},(_,i)=>{const a=Math.PI+i/32*Math.PI;return[x+.040*Math.cos(a),y+.040*Math.sin(a),z];});
        pipe(g,pts,.006,'bronze','fitted_horizontal_bottle_cradle',false,40);
      }
    }
  }
  box(g,.826,.023,.408,.433,.455,0,'walnut','joined_glass_cupboard_shelf');
  for(const x of[.256,.589])stemware(g,x,.195,-.030);
  bottle(g,.229,.467,.068,'bottle',.22);stemware(g,.631,.467,-.04);
  box(g,.790,.522,.006,.433,.47,-.249,'glass','framed_wine_cupboard_glazing',.002);
  for(const x of[.025,.841])box(g,.030,.567,.023,x,.47,-.247,'walnut','wine_glass_door_vertical_frame');
  for(const y of[.203,.738])box(g,.846,.028,.023,.433,y,-.247,'walnut','wine_glass_door_horizontal_frame');
  for(const y of[.302,.649])cyl(g,.009,.062,.836,y,-.248,'bronze','attached_wine_cupboard_hinge');
  cyl(g,.010,.156,.072,.476,-.266,'bronze','wine_cupboard_pull');
  for(const y of[.419,.533])beam(g,[.072,y,-.254],[.072,y,-.267],.009,'bronze','attached_wine_pull_mount');
  slab(g,roundedPoints(1.856,.522,.043),.033,.77,'stone','continuous_wine_credenza_stone_top');
}
function basket(g,x,y,z){
  box(g,.620,.018,.322,x,y+.009,z,'walnut','woven_basket_floor');
  weave(g,.610,.300,x,y+.169,z-.159,.040);
  weave(g,.610,.300,x,y+.169,z+.159,.040);
  for(const side of[-1,1]){
    const face=new Group();face.position.set(x+side*.305,y+.169,z);face.rotation.y=Math.PI/2;g.add(face);
    weave(face,.318,.300,0,0,0,.040);
  }
  for(const dx of[-.305,.305])for(const dz of[-.159,.159])box(g,.014,.331,.014,x+dx,y+.1655,z+dz,'cane','attached_woven_basket_corner');
  for(const zz of[-.161,.161])box(g,.635,.020,.016,x,y+.328,z+zz,'cane','attached_basket_horizontal_rim');
  for(const xx of[-.309,.309])box(g,.020,.020,.322,x+xx,y+.328,z,'cane','attached_basket_side_rim');
  for(const yy of[.050,.088,.126])box(g,.516,.030,.261,x,y+yy,z,'linen','basket_folded_textile',.012);
  for(const dx of[-.069,.069])box(g,.037,.033,.008,x+dx,y+.203,z-.163,'cane','seated_basket_handle_patch',.004);
  pipe(g,[[x-.069,y+.203,z-.163],[x-.069,y+.183,z-.191],[x+.069,y+.183,z-.191],[x+.069,y+.203,z-.163]],.004,'bronze','attached_woven_basket_handle');
}
function cubes(g){
  box(g,1.512,.080,.330,0,.040,0,'dark','cube_divider_recessed_base');
  for(const y of[.095,.638,1.181,1.724])box(g,1.680,.030,.408,0,y,0,'walnut','continuous_cube_divider_shelf',.012);
  for(const x of[-.823,0,.823])box(g,.034,1.613,.408,x,.9155,0,'walnut','continuous_cube_divider_upright');
  basket(g,-.421,.110,0);basket(g,.421,.653,0);
  books(g,.430,.110,.041,5);books(g,-.428,1.196,.041,5);
  bowl(g,.151,.304,-.419,.653,0);bowl(g,.158,.334,.414,1.196,0);
}
function bedside(g){
  slab(g,ellipse(.239,.171),.110,0,'dark','recessed_oval_floor_base');
  slab(g,ellipse(.285,.225),.440,.110,'walnut','elliptical_fluted_cabinet_body');
  for(let i=0;i<64;i++){
    const a=i/64*Math.PI*2;cyl(g,.008,.427,.291*Math.cos(a),.3335,.231*Math.sin(a),'walnut','attached_vertical_oval_flute');
  }
  slab(g,ellipse(.287,.227),.007,.550,'dark','continuous_oval_drawer_shadow_join');
  slab(g,ellipse(.287,.227),.153,.557,'walnut','separate_curved_oval_upper_drawer');
  const front=[...Array.from({length:65},(_,i)=>{const a=Math.PI+i/64*Math.PI;return[.295*Math.cos(a),.235*Math.sin(a)];}),...Array.from({length:65},(_,i)=>{const a=2*Math.PI-i/64*Math.PI;return[.278*Math.cos(a),.218*Math.sin(a)];})];
  slab(g,front,.148,.559,'walnut','curved_oval_drawer_front');pull(g,0,.639,-.230,.116);
  slab(g,ellipse(.310,.245),.033,.710,'stone','continuous_oval_stone_top');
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
if(requested?.some(kind=>!STORAGE_COLLECTION_II.some(a=>a.kind===kind)))throw new Error('Unknown crafted storage asset');
const lock=JSON.parse(await readFile(path.join(root,'asset-lock.json'),'utf8'));
const builders={storage2_library_ladder:library,storage2_circular_etagere:etagere,storage2_corner_cabinet:corner,storage2_jewellery_armoire:jewellery,storage2_laundry_sorter:laundry,storage2_wine_credenza:wine,storage2_cube_divider:cubes,storage2_oval_bedside:bedside};
for(const asset of STORAGE_COLLECTION_II.filter(a=>!requested||requested.includes(a.kind))){
  materials=Object.fromEntries(Object.entries(palette).map(([name,[color,metalness,roughness]])=>[name,new MeshPhysicalMaterial({name,color,metalness,roughness,
    ...(['linen','binding'].includes(name)?{sheen:.7,sheenColor:new Color(color),sheenRoughness:.90}:{}),
    ...(name==='leather'?{clearcoat:.12,clearcoatRoughness:.65}:{}),
    ...(name==='walnut'?{clearcoat:.16,clearcoatRoughness:.40}:{}),
    ...(name==='glass'?{transparent:true,opacity:.17,side:DoubleSide,depthWrite:false}:{}),
  })]));
  const g=new Group();g.name=asset.label;builders[asset.kind](g);
  const {model,components}=batch(g),b=new Box3().setFromObject(model,true),s=b.getSize(new Vector3());
  const nativeBoundsMm={width:Math.round(s.x*1000),depth:Math.round(s.z*1000),height:Math.round(s.y*1000)};
  let triangles=0;model.traverse(m=>{if(m.isMesh)triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;});
  if(measureOnly){console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,triangles,draws:model.children.length}));continue;}
  for(const axis of ['width','depth','height'])if(nativeBoundsMm[axis]!==asset[axis])throw new Error(`${asset.kind}: ${axis} must be measured ${nativeBoundsMm[axis]} mm`);
  const doc=await new GLTFExporter().parseAsync(model,{binary:false,onlyVisible:true}),binary=Buffer.from(doc.buffers[0].uri.split(',')[1],'base64');doc.buffers[0].uri=`${asset.assetId}.bin`;
  doc.images=[];doc.textures=[];doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];const textureIds=new Map();
  const texture=uri=>{if(textureIds.has(uri))return textureIds.get(uri);const index=doc.images.length;doc.images.push({uri});doc.textures.push({source:index,sampler:0});textureIds.set(uri,index);return index;};
  for(const m of doc.materials){
    const p=m.pbrMetallicRoughness,source=palette[m.name][3];if(!source)continue;
    if(source.startsWith('table:')){
      const prefix=`../table-surfaces/${source.slice(6)}/`;p.baseColorTexture={index:texture(`${prefix}color.jpg`)};p.metallicRoughnessTexture={index:texture(`${prefix}roughness.jpg`)};m.normalTexture={index:texture(`${prefix}normal.jpg`),scale:.14};continue;
    }
    const ext=source==='planscape_brushed_metal'?'png':'jpg',prefix=`../materials/${source}/`;
    if(m.name==='walnut')p.baseColorTexture={index:texture(`${prefix}diffuse.${ext}`)};
    p.metallicRoughnessTexture={index:texture(`${prefix}arm.${ext}`)};m.normalTexture={index:texture(`${prefix}normal.${ext}`),scale:m.name==='walnut'?.12:m.name==='bronze'?.12:.38};m.occlusionTexture={index:texture(`${prefix}arm.${ext}`),strength:.15};
  }
  doc.asset.extras={author:'PlanScape',license:'CC0-1.0',collection:'Additional storage II 2026-10',front:'-Z',nativeBoundsMm,staticPose:true,components,draws:model.children.length};
  const json=Buffer.from(JSON.stringify(doc)),dir=path.join(root,asset.assetId);await mkdir(dir,{recursive:true});
  await writeFile(path.join(dir,`${asset.assetId}.bin`),binary);await writeFile(path.join(dir,`${asset.assetId}_1k.gltf`),json);
  const files=[[`${asset.assetId}/${asset.assetId}.bin`,binary],[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([name,data])=>({path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));
  const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original storage furniture, construction, fitted hardware and details'},files};
  const i=lock.assets.findIndex(a=>a.id===asset.assetId);if(i<0)lock.assets.push(record);else lock.assets[i]=record;
  console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,triangles,draws:model.children.length,bytes:binary.length+json.length}));
}
if(!measureOnly)await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');
