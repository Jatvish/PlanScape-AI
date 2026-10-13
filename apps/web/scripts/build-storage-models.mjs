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
import {CRAFTED_STORAGE} from '../src/interiors/craftedStorage.ts';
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
function weave(g,w,h,x,y,z){
  const step=.031,columns=Math.floor(w/step),rows=Math.floor(h/step);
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
function bench(g){
  feet(g,1.41,.53,.13);casework(g,1.41,.355,.53,.3075,'walnut',0,0,true);
  // Real padded lining on the floor and front of the open storage cavity.
  box(g,1.34,.012,.45,0,.157,0,'linen','storage_cavity_lining');
  box(g,1.36,.330,.023,0,.320,-.261,'walnut','storage_bench_front');
  for(const x of [-.42,.42])pull(g,x,.34,-.277,.14);
  const lid=new Group();lid.position.set(0,.488,.266);lid.rotation.x=Math.PI*.31;g.add(lid);
  box(lid,1.44,.025,.56,0,.0125,-.267,'walnut','separate_hinged_lid');
  topPad(lid,1.41,.076,.532,0,.063,-.267);
  for(const x of [-.54,.54]){
    cyl(g,.013,.085,x,.493,.259,'bronze','attached_lid_hinge',.013,[0,0,Math.PI/2]);
    lid.updateWorldMatrix(true,false);const attachment=new Vector3(x,0,-.30).applyMatrix4(lid.matrixWorld);
    beam(g,[x,.30,.15],attachment.toArray(),.012,'bronze','connected_lid_support_link');
  }
}
function bar(g){
  feet(g,1.08,.50,.24);casework(g,1.08,1.20,.50,.84);
  box(g,1.005,.93,.010,0,.941,.232,'mirror','fitted_bar_mirror_back');
  box(g,1.02,.028,.45,0,.575,-.005,'stone','continuous_stone_bar_shelf');
  box(g,1.02,.022,.40,0,.986,.012,'walnut','supported_bottle_shelf');
  for(const x of [-.41,-.23,.0,.20,.39])bottle(g,x,.997,.08);
  for(const x of [-.32,-.10,.12,.34])stemware(g,x,.591,-.075);
  box(g,.96,.018,.08,0,1.306,.02,'bronze','hanging_glass_rack_crossbar');
  for(const x of [-.35,-.12,.12,.35]){
    for(const dx of [-.025,.025])box(g,.009,.015,.30,x+dx,1.308,-.005,'bronze','attached_hanging_glass_rail',.003);
  }
  for(const side of [-1,1]){
    const door=new Group();door.position.set(side*.525,.0,-.25);door.rotation.y=-side*Math.PI*.58;g.add(door);
    const x=-side*.258;
    box(door,.516,1.178,.025,x,.84,0,'walnut','open_fitted_drinks_door');
    for(const yy of [.38,1.31])cyl(door,.012,.080,0,yy,0,'bronze','connected_bar_door_hinge');
    box(door,.008,.22,.027,-side*.471,.84,-.024,'bronze','attached_drinks_door_pull',.003);
    for(const yy of [.52,.88]){
      box(door,.447,.024,.095,x,yy,.054,'walnut','door_storage_tray_floor');
      box(door,.447,.055,.012,x,yy+.030,.105,'bronze','door_tray_front_rail',.003);
      for(const dx of [-.21,.21])box(door,.014,.055,.105,x+dx,yy+.030,.054,'bronze','door_tray_side_rail',.003);
    }
  }
}
function secretary(g){
  feet(g,.94,.46,.21);casework(g,.94,1.40,.46,.91);
  for(const [yy,hh] of [[.345,.235],[.592,.235]])drawer(g,.878,hh,0,yy,-.233);
  box(g,.879,.016,.39,0,.749,.012,'walnut','writing_bay_floor');
  for(const yy of [1.005,1.318])box(g,.881,.023,.40,0,yy,.009,'walnut','secretary_pigeonhole_shelf');
  for(const x of [-.292,0,.292]){
    box(g,.016,.288,.372,x,1.16,.012,'walnut','pigeonhole_divider');
    drawer(g,.278,.140,x,1.407,-.233);
  }
  books(g,-.15,1.329,.012,3);bowl(g,.073,.16,.26,1.329,.016);
  const flap=new Group();flap.position.set(0,.760,-.229);g.add(flap);
  box(flap,.956,.035,.55,0,-.004,-.264,'walnut','deployed_writing_flap',.014);
  box(flap,.839,.004,.425,0,.015,-.264,'leather','inset_leather_writing_surface',.007);
  for(const x of [-.355,.355]){
    cyl(g,.011,.080,x,.748,-.228,'bronze','writing_flap_hinge',.011,[0,0,Math.PI/2]);
    beam(g,[x,1.10,-.229],[x,.75,-.698],.010,'bronze','connected_flap_support_arm');
  }
  box(g,.956,.038,.474,0,1.626,0,'walnut','rounded_secretary_crown',.018);
}
function labelFrame(g,x,y,z){
  const w=.081,h=.032;
  box(g,w-.011,h-.010,.001,x,y,z,'paper','inset_drawer_label_card',.001);
  for(const sy of [-1,1])box(g,w,.004,.004,x,y+sy*(h/2-.002),z-.001,'bronze','label_holder_horizontal_rail',.001);
  for(const sx of [-1,1])box(g,.004,h,.004,x+sx*(w/2-.002),y,z-.001,'bronze','label_holder_vertical_rail',.001);
}
function apothecary(g){
  feet(g,1.36,.43,.15);casework(g,1.36,1.03,.43,.665);
  box(g,1.302,.967,.014,0,.665,-.211,'dark','apothecary_shadow_backing');
  for(let row=0;row<4;row++)for(let col=0;col<6;col++){
    const x=(col-2.5)*.216,y=.291+row*.248;
    box(g,.207,.235,.025,x,y,-.221,'walnut','independent_apothecary_drawer',.004);
    labelFrame(g,x,y+.060,-.235);
    // Concave bronze cup pull, closed against the drawer by two end mounts.
    const cup=new Shape();cup.moveTo(-.054,0);cup.quadraticCurveTo(0,-.038,.054,0);cup.lineTo(.054,.008);cup.quadraticCurveTo(0,-.018,-.054,.008);cup.closePath();
    const geo=new ExtrudeGeometry(cup,{depth:.013,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:2,curveSegments:16});
    add(g,geo,'bronze','attached_bronze_cup_pull',[x,y-.007,-.247]);
    for(const dx of [-.051,.051])cyl(g,.005,.017,x+dx,y-.005,-.241,'bronze','cup_pull_mount_screw',.005,[Math.PI/2,0,0]);
  }
  box(g,1.39,.045,.46,0,1.2025,0,'walnut','soft_edged_apothecary_crown',.015);
}
function pantry(g){
  box(g,.97,.095,.45,0,.0475,.005,'dark','pantry_recessed_plinth');casework(g,1.10,2.04,.55,1.115,'sage');
  for(const yy of [.928,1.36,1.756])box(g,1.05,.025,.501,0,yy,.01,'walnut','supported_open_pantry_shelf');
  for(const x of [-.27,.27]){
    box(g,.522,.668,.024,x,.439,-.276,'walnut','framed_lower_pantry_door');
    box(g,.433,.579,.018,x,.439,-.294,'sage','inset_lower_door_panel',.016);
    box(g,.008,.14,.025,x<0?-.050:.050,.596,-.310,'bronze','attached_pantry_door_pull',.003);
    drawer(g,.514,.131,x,.841,-.276);
  }
  for(const [x,r,h] of [[-.34,.077,.23],[-.11,.078,.29],[.18,.090,.26],[.38,.062,.20]]){
    bowl(g,r,h,x,.940,.06,'ceramic','pantry_ceramic_canister');
    cyl(g,r*.95,.014,x,.940+h+.007,.06,'walnut','fitted_canister_lid');
    cyl(g,.016,.018,x,.940+h+.023,.06,'bronze','canister_lid_knob');
  }
  for(const x of [-.31,0,.31]){
    const profile=[[0,0],[.082,0],[.090,.015],[.090,.25],[.087,.27],[.080,.27],[.082,.025],[0,.025]];
    add(g,new LatheGeometry(profile.map(p=>new Vector2(...p)),40),'glass','hollow_pantry_glass_jar',[x,1.373,.025]);
    cyl(g,.080,.18,x,1.469,.025,'paper','jar_contents');cyl(g,.093,.021,x,1.654,.025,'walnut','attached_glass_jar_lid');
  }
  books(g,-.29,1.769,.024,4);bowl(g,.11,.205,.27,1.769,.02);
  box(g,1.13,.030,.58,0,2.15,0,'sage','pantry_rounded_crown',.013);
}
function shoe(g){
  feet(g,1.02,.44,.18);casework(g,1.02,1.32,.44,.84);
  for(const yy of [.425,.680,.935,1.190])box(g,.963,.023,.382,0,yy,.01,'walnut','internal_shoe_shelf');
  for(const x of [-.246,.246]){
    for(const dx of [-.210,.210])box(g,.057,1.263,.038,x+dx,.846,-.233,'walnut','cane_door_vertical_frame',.018);
    for(const yy of [.245,1.447])box(g,.476,.060,.038,x,yy,-.233,'walnut','cane_door_horizontal_frame',.015);
    weave(g,.369,1.142,x,.846,-.233);
    const side=x<0?-1:1;
    for(const yy of [.36,1.32])cyl(g,.009,.059,side*.489,yy,-.233,'bronze','attached_cane_door_hinge');
    cyl(g,.015,.026,x-side*.167,.858,-.266,'bronze','attached_cane_door_knob',.015,[Math.PI/2,0,0]);
  }
  box(g,1.046,.033,.468,0,1.5165,0,'walnut','rounded_shoe_armoire_crown',.013);
}
function trunk(g){
  box(g,.99,.047,.465,0,.0235,0,'dark','trunk_recessed_floor_pads',.015);
  box(g,1.055,.335,.548,0,.2145,0,'leather','rounded_leather_trunk_body',.044);
  box(g,1.054,.014,.547,0,.390,0,'dark','continuous_closed_lid_shadow_joint',.006);
  box(g,1.065,.139,.556,0,.467,0,'leather','separate_rounded_trunk_lid',.045);
  for(const x of [-.329,.329]){
    box(g,.046,.371,.009,x,.233,-.280,'leather','front_attached_leather_strap',.004);
    box(g,.046,.371,.009,x,.233,.280,'leather','back_attached_leather_strap',.004);
    box(g,.046,.010,.466,x,.541,0,'leather','lid_attached_leather_strap',.004);
    for(const yy of [.080,.175,.286,.371])for(const z of [-.288,.288])cyl(g,.0035,.003,x,yy,z,'bronze','seated_strap_rivet',.0035,[Math.PI/2,0,0]);
    box(g,.058,.072,.011,x,.363,-.289,'bronze','connected_trunk_latch_plate',.007);
    box(g,.024,.087,.013,x,.378,-.299,'bronze','connected_trunk_latch_hook',.006);
  }
  // Thin bent guards follow the rounded case corners, rather than oversized
  // free-standing metal cubes. Three legs meet at each protected corner.
  for(const side of [-1,1])for(const end of [-1,1])for(const top of [false,true]){
    const x=side*.502,z=end*.248,y=top?.512:.071,dy=top?-1:1;
    pipe(g,[[x-side*.046,y,z+end*.028],[x,y,z+end*.028],[x+side*.026,y,z],[x+side*.026,y,z-end*.046]],.008,'bronze','formed_trunk_corner_guard');
    pipe(g,[[x+side*.026,y,z],[x+side*.026,y+dy*.052,z]],.008,'bronze','corner_guard_vertical_leg',false,12);
  }
  for(const side of [-1,1]){
    const local=new Group();local.position.set(side*.528,.240,0);local.rotation.y=side*Math.PI/2;g.add(local);
    for(const x of [-.087,.087])box(local,.035,.040,.010,x,0,0,'bronze','side_handle_mount',.006);
    pipe(local,[[-.087,0,.007],[-.087,-.020,.031],[.087,-.020,.031],[.087,0,.007]],.011,'leather','connected_trunk_side_handle');
  }
  cyl(g,.015,.005,0,.384,-.283,'bronze','trunk_key_barrel',.015,[Math.PI/2,0,0]);
}
function bookTower(g){
  cyl(g,.310,.037,0,.0185,0,'dark','circular_swivel_floor_pad');
  cyl(g,.285,.034,0,.054,0,'bronze','attached_swivel_bearing_ring');
  cyl(g,.230,.060,0,.101,0,'walnut','recessed_tower_base');
  for(const yy of [.145,.541,.937,1.333,1.729])box(g,.635,.027,.635,0,yy,0,'walnut','continuous_four_sided_tower_shelf',.027);
  for(const rot of [0,Math.PI/2])box(g,.022,1.563,.580,0,.937,0,'walnut','crossed_central_tower_divider').rotation.y=rot;
  for(let level=0;level<4;level++)for(let side=0;side<4;side++){
    const local=new Group();local.rotation.y=side*Math.PI/2;g.add(local);
    const y=.159+level*.396;
    // One compact book group sits within a quadrant; rotation exposes all
    // four usable faces instead of wrapping an opaque shell around the tower.
    if((level+side)%2===0)books(local,-.146,y,-.159,3);
    else bowl(local,.062,.13,-.147,y,-.155);
    box(local,.265,.012,.016,-.147,y+.024,-.291,'bronze','attached_book_gallery_rail',.003);
    for(const x of [-.273,-.021])box(local,.009,.042,.017,x,y+.009,-.291,'bronze','gallery_rail_attached_end',.002);
  }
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
if(requested?.some(kind=>!CRAFTED_STORAGE.some(a=>a.kind===kind)))throw new Error('Unknown crafted storage asset');
const lock=JSON.parse(await readFile(path.join(root,'asset-lock.json'),'utf8'));
const builders={crafted_lift_bench:bench,crafted_drinks_cabinet:bar,crafted_secretary_bureau:secretary,crafted_apothecary_chest:apothecary,crafted_pantry:pantry,crafted_cane_shoe_cabinet:shoe,crafted_steamer_trunk:trunk,crafted_rotating_book_tower:bookTower};
for(const asset of CRAFTED_STORAGE.filter(a=>!requested||requested.includes(a.kind))){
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
  doc.asset.extras={author:'PlanScape',license:'CC0-1.0',collection:'Crafted storage 2026-10',front:'-Z',nativeBoundsMm,staticPose:true,components,draws:model.children.length};
  const json=Buffer.from(JSON.stringify(doc)),dir=path.join(root,asset.assetId);await mkdir(dir,{recursive:true});
  await writeFile(path.join(dir,`${asset.assetId}.bin`),binary);await writeFile(path.join(dir,`${asset.assetId}_1k.gltf`),json);
  const files=[[`${asset.assetId}/${asset.assetId}.bin`,binary],[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([name,data])=>({path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));
  const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original storage furniture, construction, fitted hardware and details'},files};
  const i=lock.assets.findIndex(a=>a.id===asset.assetId);if(i<0)lock.assets.push(record);else lock.assets[i]=record;
  console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,triangles,draws:model.children.length,bytes:binary.length+json.length}));
}
if(!measureOnly)await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');
