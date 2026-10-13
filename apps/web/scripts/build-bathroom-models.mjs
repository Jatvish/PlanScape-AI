// Scoped offline authoring of decorative bathroom assets. Existing model
// packages and structural/reconstruction systems are read-only here.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Box3,BufferGeometry,CatmullRomCurve3,CylinderGeometry,DoubleSide,ExtrudeGeometry,Float32BufferAttribute,Group,LatheGeometry,Mesh,MeshPhysicalMaterial,Shape,SphereGeometry,TorusGeometry,TubeGeometry,Vector2,Vector3} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {BATHROOM_COLLECTION} from '../src/interiors/bathroomCollection.ts';

const root=fileURLToPath(new URL('../public/assets/realism/',import.meta.url));
globalThis.FileReader=class {
  readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();});}
  readAsDataURL(blob){blob.arrayBuffer().then(value=>{this.result=`data:application/octet-stream;base64,${Buffer.from(value).toString('base64')}`;this.onloadend?.();});}
};
const palette={walnut:['#d8c4a9',0,.49,'fine_grained_wood'],cane:['#b59970',0,.68,'fine_grained_wood'],stone:['#e7dfd0',0,.30,'table:Marble021'],ceramic:['#ece8df',0,.19,null],bronze:['#a99270',.90,.29,'planscape_brushed_metal'],steel:['#bfc6c5',.95,.30,'planscape_brushed_metal'],dark:['#242b29',0,.55,null],glass:['#bdd2cf',0,.10,null],mirror:['#cbd0c8',1,.065,null],linen:['#d0c5ad',0,.93,'denim_fabric_05'],paper:['#e0d7c7',0,.87,null],sage:['#80948b',0,.34,null]};
let materials;
function add(g,geo,mat,name,pos=[0,0,0],rot=[0,0,0]){const m=new Mesh(geo,materials[mat]);m.name=name;m.position.set(...pos);m.rotation.set(...rot);g.add(m);return m;}
function uv(geo,mat){
  const p=geo.attributes.position,n=geo.attributes.normal,t=geo.attributes.uv;geo.computeBoundingBox();const size=geo.boundingBox.getSize(new Vector3()).toArray();
  for(let i=0;i<p.count;i++){if(mat==='stone'){t.setXY(i,.5+p.getX(i)/1.8,.5+p.getZ(i)/1.8);continue;}
    const ns=[Math.abs(n.getX(i)),Math.abs(n.getY(i)),Math.abs(n.getZ(i))],axis=ns.indexOf(Math.max(...ns)),axes=[0,1,2].filter(a=>a!==axis).sort((a,b)=>size[b]-size[a]);const q=[p.getX(i),p.getY(i),p.getZ(i)],repeat=['linen'].includes(mat)?.18:.7;t.setXY(i,q[axes[1]]/repeat,q[axes[0]]/repeat);}
  return geo;
}
function box(g,w,h,d,x,y,z,mat,name,r=.008){return add(g,uv(new RoundedBoxGeometry(w,h,d,2,Math.min(r,w*.25,h*.25,d*.25)),mat),mat,name,[x,y,z]);}
function cyl(g,r,h,x,y,z,mat,name,top=r,rot=[0,0,0]){return add(g,new CylinderGeometry(top,r,h,48),mat,name,[x,y,z],rot);}
function sphere(g,w,h,d,x,y,z,mat,name){const m=add(g,new SphereGeometry(1,40,24),mat,name,[x,y,z]);m.scale.set(w/2,h/2,d/2);return m;}
function lathe(g,points,x,y,z,mat,name,sx=1,sz=1){const m=add(g,uv(new LatheGeometry(points.map(p=>new Vector2(...p)),64),mat),mat,name,[x,y,z]);m.scale.set(sx,1,sz);return m;}
function pipe(g,pts,r,mat,name,closed=false,resolution){return add(g,new TubeGeometry(new CatmullRomCurve3(pts.map(p=>new Vector3(...p)),closed),resolution??Math.max(20,pts.length*4),r,6,closed),mat,name);}
function beam(g,a,b,r,mat,name){const start=new Vector3(...a),end=new Vector3(...b),v=end.clone().sub(start),m=cyl(g,r,v.length(),0,0,0,mat,name);m.position.copy(start.add(end).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new Vector3(0,1,0),v.normalize());return m;}
function ring(g,r,t,x,y,z,mat,name,vertical=false){return add(g,new TorusGeometry(r,t,8,64),mat,name,[x,y,z],vertical?[0,0,0]:[Math.PI/2,0,0]);}
function ellipse(rx,rz,cx=0,cz=0){return Array.from({length:96},(_,i)=>{const a=i/96*Math.PI*2;return[cx+rx*Math.cos(a),cz+rz*Math.sin(a)];});}
function shape(points){const s=new Shape();points.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();return s;}
function slab(g,points,h,y,mat,name,holes=[]){
  const s=shape(points);for(const hole of holes)s.holes.push(shape(hole));
  const geo=new ExtrudeGeometry(s,{depth:h-.004,bevelEnabled:true,bevelSize:.002,bevelThickness:.002,bevelSegments:3,steps:1,curveSegments:48});geo.rotateX(-Math.PI/2);geo.translate(0,.002,0);return add(g,uv(geo,mat),mat,name,[0,y,0]);
}
function bowl(g,rx,rz,h,x,y,z,mat='ceramic',name='hollow_basin'){
  return lathe(g,[[0,0],[rx*.45,0],[rx*.65,h*.12],[rx*.90,h*.56],[rx,h*.94],[rx,h],[rx-.007,h],[rx-.014,h*.94],[rx*.86,h*.56],[rx*.60,h*.15],[0,.012]],x,y,z,mat,name,1,rz/rx);
}
function drain(g,x,y,z){cyl(g,.021,.003,x,y,z,'bronze','fitted_basin_drain');for(let i=0;i<6;i++){const a=i*Math.PI/3;box(g,.002,.0008,.007,x+Math.cos(a)*.008,y+.002,z+Math.sin(a)*.008,'dark','drain_slot',.0002);}}
function flange(g,x,y,z,mat='bronze',r=.026){return cyl(g,r,.012,x,y,z,mat,'attached_wall_flange',r,[Math.PI/2,0,0]);}
function pull(g,x,y,z,w=.15){for(const sx of[-1,1])beam(g,[x+sx*w/2,y,z],[x+sx*w/2,y,z-.027],.005,'bronze','attached_pull_standoff');return pipe(g,[[x-w/2,y,z-.027],[x+w/2,y,z-.027]],.005,'bronze','connected_bathroom_pull');}
function tap(g,x,y,z,height=.235){
  cyl(g,.029,.014,x,y+.007,z,'bronze','attached_mixer_base');cyl(g,.018,height*.72,x,y+height*.36,z,'bronze','mixer_column');
  pipe(g,[[x,y+height*.64,z],[x,y+height,z],[x,y+height,z-.08],[x,y+height*.88,z-.13]],.012,'bronze','hollow_mixer_spout');
  ring(g,.0095,.0025,x,y+height*.88,z-.13,'bronze','open_mixer_spout_tip');pipe(g,[[x,y+height*.55,z],[x+.048,y+height*.59,z]],.004,'bronze','connected_mixer_lever');
}
function casework(g,w,h,d,y,mat='walnut'){
  box(g,w,.022,d,0,y-h/2+.011,0,mat,'rebated_case_bottom');box(g,w,.025,d,0,y+h/2-.0125,0,mat,'rebated_case_top');for(const x of[-w/2+.012,w/2-.012])box(g,.024,h-.047,d,x,y,0,mat,'rebated_case_side');box(g,w-.048,h-.047,.016,0,y,d/2-.008,mat,'fitted_case_back');
}
function feet(g,w,d,h=.11){for(const x of[-w/2+.060,w/2-.060])for(const z of[-d/2+.06,d/2-.06]){cyl(g,.023,h,x,h/2,z,'walnut','bathroom_cabinet_foot',.035);cyl(g,.024,.026,x,.013,z,'bronze','attached_foot_cap',.027);}}
function fold(g,w,d,h,x,y,z){box(g,w,h,d,x,y+h/2,z,'linen','folded_cotton_towel',.018);pipe(g,[[x-w*.44,y+h*.56,z-d*.44],[x-w*.44,y+h*.68,z+d*.40],[x+w*.44,y+h*.68,z+d*.40]],.0012,'linen','attached_towel_bound_edge');}
function drape(g,x,y,z,w,length){
  const positions=[],tex=[],indices=[],cols=28,rows=48;const curve=new CatmullRomCurve3([[0,-length,-.025],[0,-.018,-.014],[0,.011,0],[0,-.018,.015],[0,-length*.89,.035]].map(p=>new Vector3(...p)));
  for(let v=0;v<=rows;v++){const point=curve.getPoint(v/rows);for(let u=0;u<=cols;u++){const xx=(u/cols-.5)*w,away=Math.min(1,Math.abs(v/rows-.5)*8);positions.push(x+xx,y+point.y,z+point.z+Math.sin(xx*55)*.0025*away);tex.push(xx/.18,point.y/.18);}}
  for(let v=0;v<rows;v++)for(let u=0;u<cols;u++){const a=v*(cols+1)+u,b=a+cols+1;indices.push(a,b,a+1,a+1,b,b+1);}const geo=new BufferGeometry();geo.setAttribute('position',new Float32BufferAttribute(positions,3));geo.setAttribute('uv',new Float32BufferAttribute(tex,2));geo.setIndex(indices);geo.computeVertexNormals();add(g,geo,'linen','continuous_rail_draped_towel');
}

function wcBowl(g,y=.175,h=.245){
  return lathe(g,[[0,0],[.105,0],[.17,.045],[.211,h*.60],[.222,h*.94],[.22,h],[.205,h],[.19,h*.92],[.17,h*.63],[.09,h*.19],[0,.025]],0,y,-.015,'ceramic','hollow_wc_bowl',1,1.34);
}
function seat(g,y,z=0){const s=slab(g,ellipse(.224,.292,0,z),.020,y,'ceramic','open_wc_seat_ring',[ellipse(.166,.226,0,z-.014)]);return s;}
function floorWC(g){
  lathe(g,[[0,0],[.145,0],[.147,.030],[.112,.125],[.098,.235],[0,.235]],0,0,.048,'ceramic','curved_wc_pedestal',1,1.33);wcBowl(g);seat(g,.419,-.015);
  box(g,.367,.372,.16,0,.522,.235,'ceramic','separate_wc_cistern',.047);box(g,.375,.021,.172,0,.716,.235,'ceramic','fitted_cistern_lid',.018);cyl(g,.025,.006,0,.729,.235,'steel','cistern_flush_button');
  const lid=new Group();lid.position.set(0,.442,.218);lid.rotation.x=Math.PI*.39;g.add(lid);slab(lid,ellipse(.218,.283,0,-.27),.018,0,'ceramic','upright_wc_lid');
  for(const x of[-.10,.10])cyl(g,.015,.060,x,.436,.217,'steel','attached_wc_seat_hinge',.015,[0,0,Math.PI/2]);
}
function wallWC(g){
  wcBowl(g,.01,.245);seat(g,.256,-.015);slab(g,ellipse(.221,.288,0,-.015),.017,.278,'ceramic','fitted_closed_wc_lid');
  box(g,.52,.955,.045,0,.4775,.300,'stone','wc_mount_and_flush_backpanel',.012);for(const x of[-.14,.14])beam(g,[x,.145,.29],[x,.145,.15],.022,'steel','attached_wc_mount_bracket');box(g,.25,.155,.012,0,.795,.271,'bronze','wc_flush_plate',.009);for(const x of[-.064,.056])box(g,.076,.064,.006,x,.795,.261,'steel','twin_flush_button',.006);
}
function bidet(g){lathe(g,[[0,0],[.14,0],[.145,.024],[.114,.145],[.104,.24],[0,.24]],0,0,.028,'ceramic','curved_bidet_pedestal',1,1.25);bowl(g,.218,.288,.185,0,.234,-.025,'ceramic','hollow_bidet_bowl');drain(g,0,.249,-.025);box(g,.283,.038,.115,0,.400,.210,'ceramic','attached_bidet_tap_deck',.015);tap(g,0,.419,.218,.15);cyl(g,.009,.002,0,.368,.23,'dark','bidet_overflow',.009,[Math.PI/2,0,0]);}
function singleVanity(g){
  feet(g,.88,.48);casework(g,.88,.712,.48,.466);g.remove(g.children.find(m=>m.name==='rebated_case_top'));
  for(const x of[-.418,.418])box(g,.044,.025,.48,x,.8095,0,'walnut','vanity_counter_support');for(const z of[-.226,.226])box(g,.792,.025,.028,0,.8095,z,'walnut','vanity_counter_support');
  box(g,.814,.668,.014,0,.464,-.233,'dark','vanity_drawer_shadow_back');for(const y of[.293,.642]){box(g,.824,.328,.028,0,y,-.246,'walnut','separate_reeded_vanity_drawer');for(let i=0;i<36;i++)box(g,.012,.309,.014,(i-17.5)*.0227,y,-.261,'walnut','attached_vanity_drawer_reed',.005);pull(g,0,y+.035,-.270,.22);}
  slab(g,[[-.457,-.257],[.457,-.257],[.457,.257],[-.457,.257]],.032,.822,'stone','aperture_cut_stone_counter',[ellipse(.224,.160,0,-.036)]);bowl(g,.232,.168,.166,0,.689,-.036,'ceramic','fitted_inset_vanity_basin');drain(g,0,.704,-.036);tap(g,.0,.854,.179,.224);
}
function doubleVanity(g){
  casework(g,1.6,.38,.49,.19);box(g,1.55,.336,.012,0,.190,-.242,'dark','double_vanity_drawer_shadow');for(const x of[-.394,.394])for(const y of[.095,.28]){box(g,.765,.171,.027,x,y,-.259,'walnut','separate_floating_vanity_drawer');pull(g,x,y,-.273,.19);}
  slab(g,[[-.814,-.261],[.814,-.261],[.814,.261],[-.814,.261]],.032,.380,'stone','continuous_double_vanity_counter');for(const x of[-.394,.394]){bowl(g,.218,.161,.130,x,.412,-.035,'ceramic','hollow_vessel_basin');drain(g,x,.425,-.035);tap(g,x,.412,.193,.248);}for(const x of[-.53,.53])box(g,.07,.27,.045,x,.230,.265,'steel','attached_floating_vanity_bracket');
}
function pedestal(g){
  lathe(g,[[0,0],[.145,0],[.151,.036],[.115,.66],[.139,.713],[0,.713]],0,0,0,'stone','fluted_washstand_pedestal');for(let i=0;i<40;i++){const a=i/40*Math.PI*2;beam(g,[Math.cos(a)*.140,.045,Math.sin(a)*.140],[Math.cos(a)*.120,.682,Math.sin(a)*.120],.009,'stone','surface_fitted_pedestal_flute');}
  bowl(g,.298,.247,.155,0,.704,0,'stone','hollow_pedestal_basin');drain(g,0,.719,0);box(g,.192,.030,.078,0,.835,.202,'stone','washstand_tap_deck');tap(g,0,.85,.211,.24);
}
function tubShell(g,mat,name,rx=.39,rz=.83,y=.11,h=.51){
  return lathe(g,[[0,0],[rx*.60,0],[rx*.80,h*.18],[rx*.97,h*.68],[rx,h*.92],[rx,h],[rx-.016,h],[rx-.03,h*.92],[rx*.90,h*.68],[rx*.74,h*.21],[0,.044]],0,y,0,mat,name,1,rz/rx);
}
function clawfoot(g){
  tubShell(g,'ceramic','hollow_roll_top_bath');for(const x of[-.245,.245])for(const z of[-.515,.515]){pipe(g,[[x,.233,z],[x*.96,.14,z],[x*1.20,.051,z*1.06]],.035,'bronze','attached_clawfoot_leg');sphere(g,.094,.069,.112,x*1.20,.035,z*1.06,'bronze','sculpted_bath_foot');}
  drain(g,0,.157,-.41);cyl(g,.024,.004,0,.509,.702,'bronze','bath_overflow',.024,[Math.PI/2,0,0]);
}
function flutedTub(g){
  const rx=.405,rz=.86;lathe(g,[[0,0],[.31,0],[.31,.053],[0,.053]],0,0,0,'dark','recessed_bath_support',1,2.0);tubShell(g,'stone','hollow_fluted_stone_bath',rx,rz,.049,.523);
  for(let i=0;i<72;i++){const a=i/72*Math.PI*2,points=[];for(let j=0;j<=20;j++){const y=.049+.09+j*.018,phase=(y-.049)/.523,r=rx*(phase<.68?.80+(phase-.18)/(.68-.18)*.17:.97+(phase-.68)/(.92-.68)*.03);points.push([r*Math.cos(a),y,r*(rz/rx)*Math.sin(a)]);}pipe(g,points,.005,'stone','surface_fitted_bath_flute');}drain(g,0,.096,-.42);
}
function enclosure(g){
  box(g,1.05,.038,1.05,0,.019,0,'stone','shower_tray_floor');for(const x of[-.508,.508])box(g,.034,.093,1.05,x,.055,0,'stone','raised_shower_tray_side');for(const z of[-.508,.508])box(g,.982,.093,.034,0,.055,z,'stone','raised_shower_tray_end');
  for(const x of[-.500,.500]){beam(g,[x,.101,-.50],[x,2.01,-.50],.013,'bronze','attached_enclosure_upright');beam(g,[x,.101,.50],[x,2.01,.50],.013,'bronze','attached_enclosure_upright');}
  for(const y of[.11,2.0])for(const z of[-.50,.50])beam(g,[-.5,y,z],[.5,y,z],.013,'bronze','attached_enclosure_crossbar');for(const y of[.11,2.0])for(const x of[-.5,.5])beam(g,[x,y,-.5],[x,y,.5],.013,'bronze','attached_enclosure_crossbar');
  box(g,.975,1.865,.008,0,1.055,.50,'glass','back_enclosure_glass');box(g,.008,1.865,.975,-.50,1.055,0,'glass','side_enclosure_glass');box(g,.008,1.865,.975,.50,1.055,0,'glass','side_enclosure_glass');box(g,.97,1.855,.008,0,1.055,-.50,'glass','static_shower_glass_door');pull(g,.325,1.15,-.506,.21);
  for(const y of[.40,1.72])box(g,.063,.044,.039,-.473,y,-.50,'bronze','attached_enclosure_hinge');box(g,.68,.008,.05,0,.042,.40,'dark','linear_shower_drain_recess');for(let i=0;i<20;i++)box(g,.018,.006,.046,(i-9.5)*.034,.049,.4,'steel','linear_shower_drain_slat',.001);
}
function handset(g,x,y,z,mat='bronze'){
  cyl(g,.014,.135,x,y,z,mat,'joined_hand_shower_grip');sphere(g,.036,.073,.05,x,y+.092,z-.006,mat,'shaped_hand_shower_head');for(let i=0;i<9;i++)cyl(g,.0015,.002,x+((i%3)-1)*.007,y+.079+Math.floor(i/3)*.012,z-.030,'dark','handset_spray_nozzle',.0015,[Math.PI/2,0,0]);
}
function showerColumn(g){
  const z=.017;for(const y of[.22,1.45]){flange(g,0,y,.075);beam(g,[0,y,.075],[0,y,z],.011,'bronze','attached_shower_wall_standoff');}
  beam(g,[0,.22,z],[0,1.53,z],.012,'bronze','continuous_shower_column');cyl(g,.024,.24,0,.22,z,'bronze','shower_mixer_body',.024,[0,0,Math.PI/2]);for(const x of[-.13,.13])cyl(g,.030,.034,x,.22,z,'bronze','connected_shower_mixer_control',.030,[0,0,Math.PI/2]);
  pipe(g,[[0,1.47,z],[0,1.64,z],[0,1.64,-.15],[0,1.59,-.27]],.012,'bronze','joined_rainfall_arm');cyl(g,.138,.022,0,1.564,-.27,'bronze','rainfall_plate');for(let ix=-4;ix<=4;ix++)for(let iz=-4;iz<=4;iz++)if(ix*ix+iz*iz<=18)cyl(g,.002,.003,ix*.025,1.551,-.27+iz*.025,'dark','rainfall_nozzle');
  box(g,.09,.020,.021,.030,.97,z,'bronze','attached_handset_dock');handset(g,.069,1.015,z-.019);pipe(g,[[.069,.947,z-.019],[.097,.52,-.048],[.068,.019,-.016],[-.11,.055,-.014],[-.087,.195,z]],.007,'steel','connected_shower_hose');
}
function tubFiller(g){
  cyl(g,.072,.018,0,.009,.07,'bronze','bath_filler_floor_flange');beam(g,[0,.018,.07],[0,.85,.07],.025,'bronze','bath_filler_column');pipe(g,[[0,.80,.07],[0,.98,.07],[0,.993,-.05],[0,.982,-.19],[0,.946,-.231]],.017,'bronze','hollow_bath_filler_spout');ring(g,.013,.004,0,.946,-.231,'bronze','open_bath_spout_tip');cyl(g,.023,.13,0,.729,.07,'bronze','bath_filler_mixer',.023,[0,0,Math.PI/2]);beam(g,[.063,.728,.07],[.09,.78,.07],.007,'bronze','joined_filler_lever');box(g,.09,.020,.022,-.045,.803,.07,'bronze','attached_filler_handset_dock');handset(g,-.09,.849,.055);pipe(g,[[-.09,.78,.055],[-.166,.48,.034],[-.135,.136,.032],[.076,.14,.044],[.078,.70,.06]],.007,'steel','connected_bath_filler_hose');
}
function roundMirror(g){
  cyl(g,.395,.018,0,.409,.024,'dark','backed_mirror_panel',.395,[Math.PI/2,0,0]);cyl(g,.390,.005,0,.409,.011,'mirror','mirror_disc',.390,[Math.PI/2,0,0]);ring(g,.398,.011,0,.409,.008,'bronze','attached_round_mirror_frame',true);for(const x of[-.17,.17])box(g,.055,.14,.048,x,.51,.050,'dark','attached_mirror_wall_bracket');
}
function toiletry(g,x,y,z){cyl(g,.026,.108,x,y+.054,z,'sage','toiletry_bottle');cyl(g,.027,.014,x,y+.116,z,'bronze','attached_toiletry_cap');cyl(g,.0263,.032,x,y+.065,z,'paper','fitted_bottle_label');}
function mirrorStorage(g){
  casework(g,.69,.79,.18,.395);for(const y of[.23,.49]){box(g,.642,.018,.156,0,y,0,'walnut','supported_medicine_shelf');for(const x of[-.285,.285])cyl(g,.004,.024,x,y-.013,.039,'bronze','attached_medicine_shelf_pin',.004,[0,0,Math.PI/2]);}for(const y of[.022,.239,.499])for(const x of[-.13,0,.13])toiletry(g,x,y,-.006);
  const door=new Group();door.position.set(-.327,0,-.107);door.rotation.y=Math.PI*.35;g.add(door);for(const x of[.014,.641])box(door,.028,.775,.026,x,.395,0,'bronze','mirror_door_frame_side');for(const y of[.021,.769])box(door,.599,.026,.026,.3275,y,0,'bronze','mirror_door_frame_crossbar');box(door,.599,.722,.005,.3275,.395,-.008,'mirror','open_cabinet_mirror');box(door,.599,.722,.012,.3275,.395,.005,'walnut','mirror_door_back');pull(door,.573,.40,-.017,.095);for(const y of[.105,.68])cyl(g,.009,.049,-.327,y,-.104,'bronze','attached_mirror_cabinet_hinge');
}
function storageTower(g){
  feet(g,.50,.38,.08);casework(g,.50,1.60,.38,.88);for(const y of[.33,.66]){box(g,.442,.30,.025,0,y,-.192,'walnut','separate_linen_tower_drawer');pull(g,0,y,-.207,.16);}for(const y of[.835,1.117,1.40]){box(g,.452,.020,.347,0,y,0,'walnut','supported_linen_tower_shelf');fold(g,.31,.22,.050,-.028,y+.010,-.015);fold(g,.27,.21,.042,-.013,y+.060,-.012);}for(const x of[-.205,.205])for(const y of[.835,1.117,1.40])cyl(g,.006,.027,x,y-.015,0,'bronze','attached_tower_shelf_pin',.006,[0,0,Math.PI/2]);
}
function warmer(g){
  for(const x of[-.26,.26])beam(g,[x,.038,0],[x,.998,0],.017,'steel','continuous_towel_warmer_upright');for(let i=0;i<12;i++){const y=.095+i*.076;pipe(g,[[-.26,y,0],[-.16,y,-.035],[.16,y,-.035],[.26,y,0]],.012,'steel','joined_towel_warmer_rung');}
  for(const x of[-.26,.26])for(const y of[.20,.88]){flange(g,x,y,.08,'steel');beam(g,[x,y,0],[x,y,.08],.012,'steel','attached_warmer_wall_standoff');}for(const x of[-.26,.26]){cyl(g,.017,.038,x,.019,0,'steel','warmer_valve_fitting');cyl(g,.023,.03,x,.028,-.022,'dark','attached_warmer_valve_control',.023,[Math.PI/2,0,0]);}drape(g,0,.640,-.037,.24,.27);
}
function towelShelf(g){
  for(const x of[-.30,.30]){flange(g,x,.38,.095);flange(g,x,.12,.095);beam(g,[x,.38,.095],[x,.38,-.20],.011,'bronze','attached_towel_shelf_support');pipe(g,[[x,.12,.095],[x,.12,-.202]],.011,'bronze','attached_towel_rail_support');}
  beam(g,[-.30,.12,-.202],[.30,.12,-.202],.010,'bronze','supported_towel_rail');for(let i=0;i<7;i++)beam(g,[-.30,.38,-.20+i*.047],[.30,.38,-.20+i*.047],.007,'bronze','supported_towel_shelf_slat');fold(g,.41,.215,.055,0,.390,-.05);fold(g,.36,.19,.042,0,.445,-.050);drape(g,0,.120,-.202,.26,.28);
}
function paperHolder(g){
  flange(g,-.085,.074,.03);pipe(g,[[-.085,.074,.03],[-.085,.074,-.05],[.116,.074,-.05]],.007,'bronze','connected_paper_holder_bracket');lathe(g,[[.020,0],[.063,0],[.063,.105],[.020,.105]],.0525,.074,-.05,'paper','hollow_core_paper_roll').rotation.z=Math.PI/2;
  lathe(g,[[.012,0],[.019,0],[.019,.104],[.012,.104]],.052,.074,-.05,'dark','hollow_paper_cardboard_core').rotation.z=Math.PI/2;box(g,.096,.129,.0008,0,.018,-.112,'paper','attached_hanging_paper_tail',.0002);
}
function brushHolder(g){bowl(g,.064,.064,.232,0,0,0,'ceramic','open_brush_holder');cyl(g,.065,.006,0,.234,0,'steel','fitted_brush_holder_cover');beam(g,[0,.045,0],[0,.423,0],.007,'steel','brush_stem');lathe(g,[[.016,0],[.022,.025],[.019,.132],[.014,.142],[0,.142]],0,.413,0,'dark','shaped_brush_handle');sphere(g,.088,.101,.088,0,.097,0,'dark','contained_brush_head');}
function counterSet(g){
  slab(g,[[-.21,-.095],[.21,-.095],[.21,.095],[-.21,.095]],.018,0,'stone','bathroom_accessory_tray');for(const z of[-.086,.086])box(g,.414,.011,.016,0,.0235,z,'stone','attached_tray_lip');for(const x of[-.202,.202])box(g,.016,.011,.16,x,.0235,0,'stone','attached_tray_lip');
  bowl(g,.041,.041,.12,-.112,.018,0,'ceramic','hollow_soap_dispenser');cyl(g,.039,.010,-.112,.143,0,'bronze','fitted_soap_pump_cap');beam(g,[-.112,.148,0],[-.112,.182,0],.006,'bronze','connected_soap_pump_stem');pipe(g,[[-.112,.180,0],[-.112,.198,0],[-.16,.199,0],[-.17,.187,0]],.006,'bronze','hollow_soap_pump_outlet');
  bowl(g,.041,.041,.106,.0,.018,0,'ceramic','hollow_toothbrush_tumbler');for(const x of[-.013,.012]){beam(g,[x,.035,0],[x,.242,0],.004,'sage','toothbrush_handle');box(g,.014,.027,.009,x,.236,-.003,'linen','attached_toothbrush_bristles',.003);}
  bowl(g,.048,.048,.064,.125,.018,0,'ceramic','hollow_accessory_jar');cyl(g,.049,.009,.125,.086,0,'bronze','fitted_accessory_jar_lid');cyl(g,.010,.010,.125,.095,0,'bronze','attached_jar_lid_knob');
}
function weaveFace(g,w,h,x,y,z,axis='x'){
  const step=.025,cols=Math.ceil(w/step),rows=Math.ceil(h/step),make=(u,v,off)=>axis==='x'?[x+u,y+v,z+off]:[x+off,y+v,z+u];
  for(let col=0;col<=cols;col++){const points=[];for(let row=0;row<=rows;row++)points.push(make(-w/2+col*w/cols,-h/2+row*h/rows,((row+col)%2?.0025:-.0025)));pipe(g,points,.0045,'cane','interlaced_vertical_hamper_weave',false,points.length*2);}
  for(let row=0;row<=rows;row++){const points=[];for(let col=0;col<=cols;col++)points.push(make(-w/2+col*w/cols,-h/2+row*h/rows,((row+col)%2?-.0025:.0025)));pipe(g,points,.0045,'cane','interlaced_horizontal_hamper_weave',false,points.length*2);}
}
function hamper(g){
  box(g,.438,.024,.358,0,.012,0,'cane','hamper_joined_base');box(g,.419,.009,.339,0,.0285,0,'linen','hamper_lined_floor');for(const z of[-.174,.174])weaveFace(g,.42,.47,0,.266,z);for(const x of[-.214,.214])weaveFace(g,.34,.47,x,.266,0,'z');
  for(const x of[-.214,.214])for(const z of[-.174,.174])beam(g,[x,.015,z],[x,.517,z],.007,'cane','attached_hamper_corner');for(const y of[.030,.513]){for(const z of[-.174,.174])beam(g,[-.214,y,z],[.214,y,z],.008,'cane','joined_hamper_horizontal_rim');for(const x of[-.214,.214])beam(g,[x,y,-.174],[x,y,.174],.008,'cane','joined_hamper_horizontal_rim');}
  for(const sx of[-1,1])pipe(g,[[sx*.214,.427,-.07],[sx*.254,.436,-.064],[sx*.254,.489,.064],[sx*.214,.482,.07]],.007,'cane','attached_hamper_loop_handle');
}
function mat(g){
  box(g,.76,.005,.49,0,.0025,0,'dark','bath_mat_underside',.002);box(g,.754,.012,.484,0,.011,0,'linen','rounded_cotton_mat_body',.005);for(let i=0;i<30;i++)box(g,.013,.007,.418,(i-14.5)*.0235,.019,0,'linen','attached_raised_mat_rib',.003);
  const w=.735,d=.466,r=.023,pts=[];for(const[cx,cz,a]of[[w/2-r,d/2-r,0],[-w/2+r,d/2-r,Math.PI/2],[-w/2+r,-d/2+r,Math.PI],[w/2-r,-d/2+r,Math.PI*1.5]])for(let i=0;i<=8;i++){const aa=a+i*Math.PI/16;pts.push([cx+r*Math.cos(aa),.018,cz+r*Math.sin(aa)]);}pipe(g,pts,.003,'linen','surface_fitted_mat_binding',true);
}
function bidetSpray(g){
  flange(g,-.069,.205,.035);cyl(g,.021,.052,-.069,.205,0,'bronze','bidet_spray_valve',.021,[Math.PI/2,0,0]);beam(g,[-.069,.204,-.023],[-.069,.246,-.023],.006,'bronze','attached_bidet_valve_lever');flange(g,.069,.336,.035);beam(g,[.069,.336,.035],[.069,.336,-.018],.010,'bronze','attached_bidet_handset_dock');handset(g,.069,.367,-.019);pipe(g,[[.069,.3,-.019],[.12,.092,-.016],[.015,.007,-.020],[-.126,.035,-.02],[-.069,.183,-.005]],.007,'steel','connected_bidet_spray_hose');
}

function batch(g){
  g.updateMatrixWorld(true);const buckets=new Map(),components=[];
  g.traverse(m=>{if(!(m instanceof Mesh))return;const b=new Box3().setFromObject(m,true);components.push({name:m.name,min:b.min.toArray(),max:b.max.toArray()});const geo=m.geometry.clone().applyMatrix4(m.matrixWorld),expanded=geo.index?geo.toNonIndexed():geo;if(!buckets.has(m.material.name))buckets.set(m.material.name,[]);buckets.get(m.material.name).push(expanded);});
  const model=new Group();model.name=g.name;for(const [mat,geos]of buckets)add(model,mergeVertices(mergeGeometries(geos),1e-6),mat,`${mat}_surfaces`);return{model,components};
}
const builders={bath_floor_wc:floorWC,bath_wall_wc:wallWC,bath_bidet:bidet,bath_single_vanity:singleVanity,bath_double_vanity:doubleVanity,bath_pedestal_basin:pedestal,bath_clawfoot_tub:clawfoot,bath_fluted_tub:flutedTub,bath_shower_enclosure:enclosure,bath_shower_column:showerColumn,bath_tub_filler:tubFiller,bath_round_mirror:roundMirror,bath_mirror_storage:mirrorStorage,bath_storage_tower:storageTower,bath_towel_warmer:warmer,bath_towel_shelf:towelShelf,bath_paper_holder:paperHolder,bath_brush_holder:brushHolder,bath_countertop_set:counterSet,bath_woven_hamper:hamper,bath_cotton_mat:mat,bath_bidet_spray:bidetSpray};
const requested=process.argv.find(a=>a.startsWith('--asset='))?.slice(8).split(','),measureOnly=process.argv.includes('--measure');
if(requested?.some(kind=>!BATHROOM_COLLECTION.some(a=>a.kind===kind)))throw new Error('Unknown bathroom model');
const lock=JSON.parse(await readFile(path.join(root,'asset-lock.json'),'utf8'));
for(const asset of BATHROOM_COLLECTION.filter(a=>!requested||requested.includes(a.kind))){
  materials=Object.fromEntries(Object.entries(palette).map(([name,[color,metalness,roughness]])=>[name,new MeshPhysicalMaterial({name,color,metalness,roughness,...(['ceramic','sage'].includes(name)?{clearcoat:.18,clearcoatRoughness:.28}:{}),...(name==='linen'?{side:DoubleSide,sheen:.6,sheenRoughness:.9}:{}),...(name==='walnut'?{clearcoat:.16,clearcoatRoughness:.40}:{}),...(name==='glass'?{transparent:true,opacity:.28,side:DoubleSide,depthWrite:false}:{})})]));
  const g=new Group();g.name=asset.label;builders[asset.kind](g);g.updateMatrixWorld(true);g.position.y-=new Box3().setFromObject(g,true).min.y;
  const{model,components}=batch(g),b=new Box3().setFromObject(model,true),s=b.getSize(new Vector3());
  if(![s.x,s.y,s.z,b.min.y].every(Number.isFinite))throw new Error(`${asset.kind}: non-finite geometry`);
  const nativeBoundsMm={width:Math.round(s.x*1000),depth:Math.round(s.z*1000),height:Math.round(s.y*1000)};let triangles=0;model.traverse(m=>{if(m.isMesh)triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;});
  if(measureOnly){console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,triangles,draws:model.children.length,minY:b.min.y}));continue;}
  for(const axis of['width','depth','height'])if(nativeBoundsMm[axis]!==asset[axis])throw new Error(`${asset.kind}: ${axis} must be measured ${nativeBoundsMm[axis]} mm`);
  if(b.min.y<-.00001||triangles>80_000||model.children.length>8)throw new Error(`${asset.kind}: invalid support/render budget`);
  const doc=await new GLTFExporter().parseAsync(model,{binary:false,onlyVisible:true}),binary=Buffer.from(doc.buffers[0].uri.split(',')[1],'base64');doc.buffers[0].uri=`${asset.assetId}.bin`;
  doc.images=[];doc.textures=[];doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];const ids=new Map();
  const texture=uri=>{if(ids.has(uri))return ids.get(uri);const i=doc.images.length;doc.images.push({uri});doc.textures.push({source:i,sampler:0});ids.set(uri,i);return i;};
  for(const m of doc.materials){const source=palette[m.name][3];if(!source)continue;const p=m.pbrMetallicRoughness;if(source.startsWith('table:')){const prefix=`../table-surfaces/${source.slice(6)}/`;p.baseColorTexture={index:texture(`${prefix}color.jpg`)};p.metallicRoughnessTexture={index:texture(`${prefix}roughness.jpg`)};m.normalTexture={index:texture(`${prefix}normal.jpg`),scale:.14};continue;}const ext=source==='planscape_brushed_metal'?'png':'jpg',prefix=`../materials/${source}/`;if(m.name==='walnut')p.baseColorTexture={index:texture(`${prefix}diffuse.${ext}`)};p.metallicRoughnessTexture={index:texture(`${prefix}arm.${ext}`)};m.normalTexture={index:texture(`${prefix}normal.${ext}`),scale:.12};m.occlusionTexture={index:texture(`${prefix}arm.${ext}`),strength:.12};}
  doc.asset.extras={author:'PlanScape',license:'CC0-1.0',collection:'Bathroom collection 2026-10',front:'-Z',nativeBoundsMm,staticPose:true,components,draws:model.children.length};
  const json=Buffer.from(JSON.stringify(doc)),dir=path.join(root,asset.assetId);await mkdir(dir,{recursive:true});await writeFile(path.join(dir,`${asset.assetId}.bin`),binary);await writeFile(path.join(dir,`${asset.assetId}_1k.gltf`),json);
  const files=[[`${asset.assetId}/${asset.assetId}.bin`,binary],[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([name,data])=>({path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original decorative bathroom fixture, surface, cavity and hardware authoring'},files};const i=lock.assets.findIndex(a=>a.id===asset.assetId);if(i<0)lock.assets.push(record);else lock.assets[i]=record;
  console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,triangles,draws:model.children.length,bytes:binary.length+json.length}));
}
if(!measureOnly)await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');
