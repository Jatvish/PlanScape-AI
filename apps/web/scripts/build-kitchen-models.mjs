// Offline authoring of original decorative appliances only. Existing packages,
// geometry generation and floor-plan interpretation are never rewritten here.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Box3,CatmullRomCurve3,CylinderGeometry,DoubleSide,Group,LatheGeometry,Mesh,MeshPhysicalMaterial,SphereGeometry,TorusGeometry,TubeGeometry,Vector2,Vector3} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {KITCHEN_COLLECTION} from '../src/interiors/kitchenCollection.ts';

const root=fileURLToPath(new URL('../public/assets/realism/',import.meta.url));
globalThis.FileReader=class {
  readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();});}
  readAsDataURL(blob){blob.arrayBuffer().then(value=>{this.result=`data:application/octet-stream;base64,${Buffer.from(value).toString('base64')}`;this.onloadend?.();});}
};
const palette={steel:['#c2c7c8',.95,.30,'planscape_brushed_metal'],dark:['#171d1d',0,.46,null],cream:['#ded8c8',0,.26,null],sage:['#788d82',0,.28,null],glass:['#bdd2cf',0,.10,null],screen:['#111e21',.15,.20,null],mark:['#bfcecc',.12,.42,null],wood:['#c3a37a',0,.56,'fine_grained_wood'],bean:['#573b2a',0,.65,null],bottle:['#2c4637',0,.20,null]};
let materials;
function add(g,geo,mat,name,pos=[0,0,0],rot=[0,0,0]){const m=new Mesh(geo,materials[mat]);m.name=name;m.position.set(...pos);m.rotation.set(...rot);g.add(m);return m;}
function uv(geo,mat){
  const p=geo.attributes.position,n=geo.attributes.normal,t=geo.attributes.uv;
  geo.computeBoundingBox();const size=geo.boundingBox.getSize(new Vector3()).toArray();
  for(let i=0;i<p.count;i++){
    const ns=[Math.abs(n.getX(i)),Math.abs(n.getY(i)),Math.abs(n.getZ(i))],axis=ns.indexOf(Math.max(...ns)),axes=[0,1,2].filter(a=>a!==axis).sort((a,b)=>size[b]-size[a]);
    const v=[p.getX(i),p.getY(i),p.getZ(i)],scale=mat==='wood'?.7:.30;t.setXY(i,v[axes[1]]/scale,v[axes[0]]/scale);
  }return geo;
}
function box(g,w,h,d,x,y,z,mat,name,r=.009){return add(g,uv(new RoundedBoxGeometry(w,h,d,2,Math.min(r,w*.25,h*.25,d*.25)),mat),mat,name,[x,y,z]);}
function cyl(g,r,h,x,y,z,mat,name,top=r,rot=[0,0,0]){return add(g,new CylinderGeometry(top,r,h,48),mat,name,[x,y,z],rot);}
function sphere(g,w,h,d,x,y,z,mat,name){const m=add(g,new SphereGeometry(1,32,16),mat,name,[x,y,z]);m.scale.set(w/2,h/2,d/2);return m;}
function lathe(g,points,x,y,z,mat,name){return add(g,new LatheGeometry(points.map(p=>new Vector2(...p)),48),mat,name,[x,y,z]);}
function pipe(g,pts,r,mat,name,closed=false){return add(g,new TubeGeometry(new CatmullRomCurve3(pts.map(p=>new Vector3(...p)),closed),Math.max(16,pts.length*4),r,6,closed),mat,name);}
function ring(g,r,t,x,y,z,mat,name,vertical=false){return add(g,new TorusGeometry(r,t,8,48),mat,name,[x,y,z],vertical?[0,0,0]:[Math.PI/2,0,0]);}
function outline(g,w,h,x,y,z,mat='dark',name='attached_door_gasket'){
  const r=.022,pts=[];
  for(const [cx,cy,a] of [[w/2-r,h/2-r,0],[-w/2+r,h/2-r,Math.PI/2],[-w/2+r,-h/2+r,Math.PI], [w/2-r,-h/2+r,Math.PI*1.5]])for(let j=0;j<=8;j++){const q=a+j*Math.PI/16;pts.push([x+cx+r*Math.cos(q),y+cy+r*Math.sin(q),z]);}
  return pipe(g,pts,.004,mat,name,true);
}
function pull(g,x,y,z,w=.20,vertical=false){
  for(const sign of[-1,1]){const px=x+(vertical?0:sign*w/2),py=y+(vertical?sign*w/2:0);cyl(g,.009,.038,px,py,z-.018,'steel','attached_pull_standoff',.009,[Math.PI/2,0,0]);sphere(g,.018,.018,.018,px,py,z-.036,'steel','attached_pull_joint');}
  return pipe(g,vertical?[[x,y-w/2,z-.036],[x,y+w/2,z-.036]]:[[x-w/2,y,z-.036],[x+w/2,y,z-.036]],.009,'steel','connected_appliance_pull');
}
function feet(g,w,d,h=.025){for(const x of[-w/2+.05,w/2-.05])for(const z of[-d/2+.05,d/2-.05])cyl(g,.018,h,x,h/2,z,'dark','attached_rubber_foot');}
function casework(g,w,h,d,y,mat='steel',name='appliance_shell'){
  box(g,w,.028,d,0,y-h/2+.014,0,mat,`${name}_bottom`);box(g,w,.028,d,0,y+h/2-.014,0,mat,`${name}_top`);
  for(const x of[-w/2+.014,w/2-.014])box(g,.028,h-.056,d,x,y,0,mat,`${name}_side`);
  box(g,w-.056,h-.056,.025,0,y,d/2-.0125,mat,`${name}_back`);
}
function cavity(g,w,h,d,y,z=0){
  box(g,w,.008,d,0,y-h/2,z,'dark','real_cavity_floor');box(g,w,.008,d,0,y+h/2,z,'dark','real_cavity_roof');
  for(const x of[-w/2,w/2])box(g,.008,h,d,x,y,z,'dark','real_cavity_side');
  box(g,w,h,.008,0,y,z+d/2,'dark','real_cavity_back');
}
function frontFrame(g,w,h,y,z,mat='steel',edge=.04){
  for(const x of[-w/2+edge/2,w/2-edge/2])box(g,edge,h,.028,x,y,z,mat,'fitted_window_side');
  for(const yy of[y-h/2+edge/2,y+h/2-edge/2])box(g,w-2*edge,edge,.028,0,yy,z,mat,'fitted_window_crossbar');
  box(g,w-2*edge,h-2*edge,.008,0,y,z,'glass','fitted_glazed_window');
}
function vent(g,w,h,x,y,z,mat='dark',horizontal=true){
  if(horizontal)for(let i=0;i<8;i++)box(g,w,.006,.005,x,y-h/2+i*h/7,z,mat,'attached_vent_louvre',.001);
  else for(let i=0;i<14;i++)box(g,.006,h,.005,x-w/2+i*w/13,y,z,mat,'attached_vent_louvre',.001);
}
function dial(g,x,y,z,r=.022){cyl(g,r,.017,x,y,z,'steel','connected_control_dial',r,[Math.PI/2,0,0]);box(g,.003,r*.55,.002,x,y+r*.35,z-.010,'dark','dial_index',.0005);}
function display(g,w,h,x,y,z,value='180'){
  box(g,w,h,.008,x,y,z,'screen','inset_control_display',.006);
  const digits={0:[1,1,1,1,1,1,0],1:[0,1,1,0,0,0,0],2:[1,1,0,1,1,0,1],3:[1,1,1,1,0,0,1],4:[0,1,1,0,0,1,1],5:[1,0,1,1,0,1,1],6:[1,0,1,1,1,1,1],7:[1,1,1,0,0,0,0],8:[1,1,1,1,1,1,1],9:[1,1,1,1,0,1,1]};
  const s=Math.min(h*.27,w/(value.length*3.4)),t=s*.16;
  // Front is -Z, so increasing world X runs leftward on the visible screen.
  for(let i=0;i<value.length;i++){const px=x-(i-(value.length-1)/2)*s*1.65;for(let j=0;j<7;j++)if(digits[value[i]][j]){const points=[[0,s],[s*.5,s*.5],[s*.5,-s*.5],[0,-s],[-s*.5,-s*.5],[-s*.5,s*.5],[0,0]],p=points[j],horizontal=[0,3,6].includes(j);box(g,horizontal?s:t,horizontal?t:s,.001,px-p[0],y+p[1],z-.0046,'mark','seven_segment_display',.0001);}}
}
function rack(g,w,d,y,z=0,basket=false){
  for(const x of[-w/2,w/2])pipe(g,[[x,y,z-d/2],[x,y,z+d/2]],.004,'steel','supported_rack_runner');
  for(let i=0;i<=12;i++){const x=-w/2+i*w/12;pipe(g,[[x,y,z-d/2],[x,y,z+d/2]],.0025,'steel','real_wire_rack');}
  for(let i=0;i<6;i++){const zz=z-d/2+i*d/5;pipe(g,[[-w/2,y,zz],[w/2,y,zz]],.003,'steel','real_wire_rack');}
  if(basket){for(const x of[-w/2,w/2])for(let i=0;i<7;i++){const zz=z-d/2+i*d/6;pipe(g,[[x,y,zz],[x,y+.11,zz]],.0025,'steel','wire_basket_side');}for(const yy of[y+.055,y+.11])for(const x of[-w/2,w/2])pipe(g,[[x,yy,z-d/2],[x,yy,z+d/2]],.003,'steel','wire_basket_side');}
}
function bowl(g,r,h,x,y,z,mat='steel',name='hollow_working_bowl'){
  return lathe(g,[[0,0],[r*.6,0],[r*.83,h*.15],[r,h*.8],[r,h],[r-.005,h],[r-.005,h*.8],[r*.78,h*.16],[0,.012]],x,y,z,mat,name);
}
function rearCoil(g,w,y,h,z){
  for(const x of[-w/2,w/2])box(g,.016,h,.012,x,y,z,'dark','attached_condenser_support');
  const pts=[];for(let i=0;i<12;i++){const yy=y-h/2+i*h/11;pts.push([i%2?w/2:-w/2,yy,z-.006],[i%2?-w/2:w/2,yy,z-.006]);}pipe(g,pts,.004,'dark','attached_rear_condenser');
}
function sideBySide(g){
  feet(g,.92,.72);casework(g,.92,1.79,.72,.92);box(g,.83,1.71,.018,0,.92,-.36,'dark','door_seal_backing');
  box(g,.50,1.72,.052,.198,.92,-.393,'steel','separate_refrigerator_door');outline(g,.49,1.71,.198,.92,-.42);
  // Left door uses an actual open dispenser recess; never a painted black patch.
  box(g,.376,.50,.052,-.25,1.535,-.393,'steel','freezer_upper_door');box(g,.376,.70,.052,-.25,.41,-.393,'steel','freezer_lower_door');
  for(const x of[-.416,-.084])box(g,.044,.52,.052,x,.99,-.393,'steel','dispenser_door_side');
  box(g,.29,.50,.025,-.25,1.00,-.373,'dark','dispenser_recess_back');box(g,.30,.024,.095,-.25,.752,-.403,'dark','dispenser_catch_tray');
  for(let i=0;i<8;i++)box(g,.003,.006,.064,-.38+i*.037,.767,-.409,'steel','dispenser_tray_slats',.001);
  pipe(g,[[-.25,1.25,-.383],[-.25,1.185,-.40]],.013,'steel','attached_dispenser_spout');display(g,.205,.065,-.25,1.345,-.423,'04');
  pull(g,-.06,1.13,-.425,.80,true);pull(g,.023,1.13,-.425,.80,true);vent(g,.79,.055,0,.08,-.364);rearCoil(g,.69,.95,1.47,.367);
}
function freezer(g){feet(g,.65,.64);casework(g,.65,1.79,.64,.92,'dark');box(g,.60,1.72,.052,0,.92,-.351,'dark','separate_freezer_door');outline(g,.59,1.71,0,.92,-.377);pull(g,-.225,1.12,-.381,.60,true);display(g,.15,.054,0,1.54,-.38,'18');vent(g,.50,.045,0,.095,-.325);rearCoil(g,.44,.92,1.41,.327);}
function ovenInterior(g,w,h,d,y){cavity(g,w,h,d,y);for(const sx of[-1,1])for(const yy of[y-.08,y+.08])box(g,.014,.018,d*.85,sx*(w/2-.007),yy,0,'steel','attached_oven_rack_support',.002);rack(g,w-.015,d*.85,y-.065);cyl(g,.07,.008,0,y,d/2-.008,'steel','oven_fan_hub',.07,[Math.PI/2,0,0]);for(let i=0;i<6;i++){const a=i*Math.PI/3;const m=box(g,.075,.013,.009,Math.cos(a)*.040,y+Math.sin(a)*.040,d/2-.016,'steel','oven_fan_blade',.003);m.rotation.z=a;}}
function range(g){
  feet(g,.90,.70,.07);casework(g,.90,.82,.70,.48,'cream');ovenInterior(g,.77,.50,.59,.40);frontFrame(g,.81,.55,.40,-.369,'cream',.053);outline(g,.80,.54,0,.40,-.385);pull(g,0,.63,-.385,.55);
  box(g,.866,.04,.665,0,.91,0,'steel','range_cooking_deck');box(g,.875,.055,.065,0,.823,-.36,'cream','range_control_band');
  for(let i=0;i<6;i++)dial(g,(i-2.5)*.12,.824,-.398,.025);
  for(const x of[-.28,0,.28])for(const z of[-.16,.16]){cyl(g,.064,.018,x,.94,z,'dark','gas_burner_cap');ring(g,.05,.006,x,.93,z,'steel','burner_ring');
    for(const a of[0,Math.PI/2,Math.PI,Math.PI*1.5]){const m=box(g,.13,.020,.012,x+Math.cos(a)*.065,.976,z+Math.sin(a)*.065,'dark','supported_cast_grate',.004);m.rotation.y=-a;}
    for(const xx of[-.112,.112])box(g,.010,.037,.225,x+xx,.956,z,'dark','cast_grate_support');}
  box(g,.87,.08,.035,0,.973,.331,'steel','attached_range_splashback');
}
function openOven(g){
  casework(g,.60,.60,.55,.30);ovenInterior(g,.51,.42,.47,.26);box(g,.596,.085,.05,0,.558,-.275,'steel','oven_control_band');dial(g,-.19,.559,-.31);dial(g,.19,.559,-.31);display(g,.21,.046,0,.559,-.308);
  const door=new Group();door.position.set(0,.067,-.283);door.rotation.x=-Math.PI/2;g.add(door);frontFrame(door,.596,.49,.245,0,'steel',.042);outline(door,.585,.48,0,.245,-.016);pull(door,0,.443,-.018,.40);
  for(const x of[-.235,.235])pipe(g,[[x,.055,-.265],[x,.078,-.30],[x,.079,-.352]],.010,'steel','attached_open_oven_hinge');
}
function microwave(g){
  feet(g,.52,.39,.014);casework(g,.52,.30,.39,.164,'cream');cavity(g,.395,.235,.30,.153,-.01);cyl(g,.116,.008,-.045,.042,0,'glass','real_microwave_turntable');
  const face=new Group();face.position.x=-.047;g.add(face);frontFrame(face,.415,.252,.166,-.207,'cream',.035);outline(face,.408,.245,0,.166,-.224);pull(face,.151,.166,-.227,.165,true);
  box(g,.071,.27,.028,.22,.164,-.207,'cream','microwave_control_band');display(g,.052,.047,.22,.235,-.224,'12');dial(g,.22,.129,-.236,.022);vent(g,.14,.058,.135,.17,.202);
}
function dishwasher(g){
  feet(g,.60,.57,.04);casework(g,.60,.80,.57,.44);cavity(g,.52,.64,.46,.446);rack(g,.50,.385,.30,0,true);rack(g,.50,.37,.62,0,true);
  for(const yy of[.30,.62])for(const x of[-.25,.25])box(g,.018,.018,.43,x,yy-.013,0,'dark','attached_dishwasher_runner',.002);
  cyl(g,.057,.015,0,.126,0,'steel','dishwasher_sump');for(const yy of[.175,.535])box(g,.40,.018,.028,0,yy,0,'dark','dishwasher_spray_arm');
  const door=new Group();door.position.set(0,.066,-.290);door.rotation.x=-Math.PI/2;g.add(door);box(door,.595,.735,.038,0,.3675,0,'steel','lowered_dishwasher_door');box(door,.52,.62,.014,0,.35,-.028,'dark','dishwasher_door_inner_liner');box(door,.11,.11,.014,.145,.42,-.039,'steel','detergent_dispenser');display(door,.20,.04,0,.682,-.029,'65');pull(door,0,.69,.021,.36);
  for(const x of[-.24,.24])pipe(g,[[x,.055,-.261],[x,.080,-.291],[x,.095,-.345]],.008,'steel','attached_dishwasher_hinge');
}
function hob(g){box(g,.80,.04,.51,0,.020,0,'steel','hob_chassis');box(g,.79,.009,.50,0,.0445,0,'screen','fitted_glass_cooktop');for(const [x,z,r]of[[-.255,-.095,.082],[-.255,.13,.066],[0,.08,.101],[.255,-.095,.082],[.255,.13,.066]]){ring(g,r,.0008,x,.0497,z,'mark','double_induction_ring');ring(g,r*.87,.0008,x,.0497,z,'mark','double_induction_ring');}for(let i=0;i<5;i++){const x=(i-2)*.045;box(g,.017,.0008,.002,x,.050,-.205,'mark','hob_touch_minus');if(i%2)box(g,.002,.0008,.017,x,.050,-.205,'mark','hob_touch_plus');}}
function hood(g){
  // True underside opening and slatted inserts, not a solid slab with stripes.
  for(const x of[-.428,.428])box(g,.044,.075,.48,x,.040,0,'steel','hood_canopy_side');for(const z of[-.229,.229])box(g,.82,.075,.022,0,.04,z,'steel','hood_canopy_front_back');box(g,.88,.035,.455,0,.092,0,'steel','hood_canopy_crown');
  for(const xx of[-.21,.21]){for(const x of[xx-.19,xx+.19])box(g,.012,.016,.37,x,.022,0,'steel','hood_filter_frame');for(const z of[-.18,.18])box(g,.39,.016,.012,xx,.022,z,'steel','hood_filter_frame');for(let i=0;i<15;i++)box(g,.37,.005,.008,xx,.021,-.168+i*.024,'steel','supported_filter_slat',.001);}
  box(g,.32,.56,.25,0,.383,.045,'steel','chimney_sleeve');vent(g,.24,.056,0,.573,-.083,'dark');for(const x of[-.365,.365])cyl(g,.022,.006,x,.013,-.155,'glass','hood_lamp_lens');for(let i=0;i<4;i++)cyl(g,.006,.005,(i-1.5)*.027,.042,-.245,'dark','hood_control_button',.006,[Math.PI/2,0,0]);
}
function wineCooler(g){
  feet(g,.595,.56);casework(g,.595,.81,.56,.43,'dark');cavity(g,.51,.65,.46,.45);frontFrame(g,.563,.69,.48,-.30,'steel',.030);outline(g,.554,.68,0,.48,-.319);pull(g,.219,.52,-.318,.49,true);box(g,.565,.096,.03,0,.079,-.287,'steel','wine_cooler_vent_band');vent(g,.45,.062,0,.079,-.305);display(g,.13,.032,0,.766,-.317,'12');
  for(let row=0;row<5;row++){const y=.17+row*.119;for(const x of[-.25,.25])box(g,.020,.019,.455,x,y,0,'steel','wine_shelf_support');for(const z of[-.208,.208])box(g,.52,.019,.020,0,y,z,'steel','wine_shelf_support');for(let i=0;i<7;i++)box(g,.032,.018,.436,(i-3)*.073,y,0,'wood','supported_wine_rack_slat',.003);
    for(const x of[-.146,0,.146]){const m=lathe(g,[[0,0],[.028,0],[.033,.02],[.033,.17],[.027,.195],[.012,.22],[.012,.276],[.008,.276],[.008,.22],[.027,.175],[0,.008]],x,y+.042,.155,'bottle','horizontal_wine_bottle');m.rotation.x=-Math.PI/2;cyl(g,.012,.026,x,y+.042,-.121,'wood','attached_bottle_cork',.012,[Math.PI/2,0,0]);cyl(g,.0332,.055,x,y+.042,.065,'mark','fitted_wine_bottle_label',.0332,[Math.PI/2,0,0]);}}
}
function espresso(g){
  feet(g,.37,.34,.016);box(g,.37,.045,.34,0,.0385,0,'steel','espresso_base');box(g,.35,.20,.13,0,.165,.090,'steel','espresso_rear_tower');box(g,.35,.16,.27,0,.315,.025,'steel','espresso_upper_body',.032);box(g,.31,.095,.022,0,.316,-.121,'steel','espresso_control_face');display(g,.093,.036,-.062,.335,-.136,'92');dial(g,.091,.325,-.142,.028);
  cyl(g,.055,.045,-.06,.214,-.043,'steel','attached_espresso_grouphead');cyl(g,.049,.018,-.06,.183,-.043,'steel','portafilter_basket');pipe(g,[[-.06,.180,-.065],[-.06,.180,-.15],[-.06,.180,-.218]],.012,'dark','attached_portafilter_handle');
  pipe(g,[[.11,.255,-.037],[.145,.239,-.060],[.146,.105,-.071],[.116,.074,-.072]],.006,'steel','attached_steam_wand');ring(g,.006,.0015,.116,.074,-.072,'steel','hollow_steam_wand_tip');
  for(const x of[-.162,.162])box(g,.020,.014,.176,x,.069,-.065,'steel','drip_tray_frame');for(let i=0;i<15;i++)box(g,.303,.005,.005,0,.071,-.146+i*.012,'steel','open_drip_tray_slat',.001);box(g,.31,.008,.17,0,.060,-.065,'dark','drip_tray_catch_floor');
  cyl(g,.051,.10,-.099,.424,.065,'dark','grinder_neck');lathe(g,[[.046,0],[.075,.055],[.074,.095],[.068,.095],[.068,.055],[.041,.004]],-.099,.452,.065,'glass','clear_bean_hopper');cyl(g,.076,.013,-.099,.554,.065,'dark','fitted_hopper_lid');
  for(let i=0;i<16;i++){const a=i*2.399,r=.045*Math.sqrt((i+.5)/16);sphere(g,.014,.010,.010,-.099+Math.cos(a)*r,.482+(i%3)*.006,.065+Math.sin(a)*r,'bean','individual_coffee_bean');}
}
function kettle(g){
  cyl(g,.093,.024,0,.012,0,'dark','electric_kettle_base');lathe(g,[[0,0],[.064,0],[.089,.04],[.094,.11],[.079,.17],[.062,.19],[.062,.198],[.054,.198],[.054,.19],[.071,.16],[.086,.10],[.081,.045],[0,.01]],0,.024,0,'sage','spun_kettle_shell');
  cyl(g,.063,.012,0,.228,0,'steel','fitted_kettle_lid');cyl(g,.020,.020,0,.244,0,'dark','attached_kettle_lid_knob');
  const handle=pipe(g,[[.078,.202,0],[.144,.205,0],[.163,.161,0],[.151,.080,0],[.089,.070,0]],.012,'dark','attached_kettle_loop_handle');handle.name='attached_kettle_loop_handle';
  const pts=[[-.079,.084,0],[-.13,.105,0],[-.174,.184,0],[-.206,.222,0],[-.24,.222,0]],outer=pipe(g,pts,.009,'steel','hollow_gooseneck_spout');
  // Tube end intentionally remains open; the nested wall rim gives thickness.
  outer.material=materials.steel;pipe(g,pts,.006,'dark','gooseneck_inner_wall');ring(g,.0075,.0015,-.24,.222,0,'steel','open_gooseneck_tip',true).rotation.y=Math.PI/2;
  box(g,.035,.009,.014,.092,.031,.018,'sage','kettle_power_switch',.003);
}
function toaster(g){
  feet(g,.35,.265,.013);box(g,.35,.025,.265,0,.0255,0,'cream','rounded_toaster_base',.009);
  for(const z of[-.1205,.1205])box(g,.35,.168,.024,0,.10,z,'cream','rounded_toaster_body_side',.009);
  for(const x of[-.163,.163])box(g,.024,.168,.217,x,.10,0,'cream','rounded_toaster_body_end',.009);
  // Four cut-through chambers: the top is built around the slots, never covered.
  for(const x of[-.148,-.074,0,.074,.148])box(g,x===0?.010:.017,.035,.244,x,.201,0,'steel','toaster_slot_separator',.008);
  for(const z of[-.116,.116])box(g,.321,.035,.033,0,.201,z,'steel','toaster_top_end_band',.008);
  for(const x of[-.111,-.037,.037,.111]){box(g,.060,.063,.009,x,.168,-.093,'dark','real_toaster_chamber_wall');box(g,.060,.063,.009,x,.168,.093,'dark','real_toaster_chamber_wall');box(g,.060,.007,.19,x,.139,0,'dark','real_toaster_chamber_floor');for(const sx of[-1,1])for(let j=0;j<4;j++)pipe(g,[[x+sx*.026,.14,-.075+j*.05],[x+sx*.026,.202,-.075+j*.05]],.0012,'steel','bread_slot_wire_guide');}
  for(const x of[-.095,.095]){box(g,.006,.080,.010,x,.13,-.138,'steel','toaster_lever_rail');pipe(g,[[x,.16,-.139],[x,.16,-.16]],.005,'steel','connected_toaster_lever');box(g,.038,.016,.022,x,.16,-.167,'dark','toaster_lever_grip',.006);dial(g,x,.060,-.145,.018);}
  box(g,.235,.015,.012,0,.027,-.136,'steel','fitted_crumb_tray_front');pull(g,0,.027,-.143,.075);
}
function blender(g){
  feet(g,.19,.19,.011);lathe(g,[[0,0],[.098,0],[.095,.025],[.078,.125],[.066,.148],[0,.148]],0,.011,0,'steel','shaped_blender_motor');dial(g,0,.09,-.085,.026);cyl(g,.060,.024,0,.169,0,'dark','blender_jar_coupling');
  lathe(g,[[0,0],[.055,0],[.068,.032],[.087,.218],[.091,.245],[.083,.245],[.079,.217],[.061,.033],[0,.011]],0,.182,0,'glass','hollow_blender_jug');
  pipe(g,[[.078,.398,0],[.137,.386,0],[.149,.270,0],[.092,.245,0]],.010,'glass','attached_blender_handle');cyl(g,.087,.013,0,.433,0,'dark','blender_jug_lid');cyl(g,.028,.012,0,.445,0,'glass','clear_blender_lid_cap');
  cyl(g,.008,.030,0,.207,0,'steel','blender_blade_spindle');for(let i=0;i<4;i++){const a=i*Math.PI/2,m=box(g,.092,.004,.016,0,.213,0,'steel','blender_working_blade',.002);m.rotation.y=a;m.rotation.z=.09;}
  pipe(g,[[-.040,.421,-.067],[-.044,.427,-.092],[-.016,.428,-.105],[.018,.426,-.084]],.004,'glass','blender_pour_lip');
}
function processor(g){
  feet(g,.24,.24,.014);box(g,.24,.12,.24,0,.074,0,'cream','rounded_processor_motor',.035);dial(g,0,.075,-.125,.025);cyl(g,.088,.022,0,.143,0,'dark','processor_bowl_coupling');bowl(g,.115,.172,0,.154,0,'glass','hollow_processor_bowl');
  pipe(g,[[.105,.302,0],[.162,.290,0],[.16,.205,0],[.108,.195,0]],.010,'glass','attached_processor_handle');cyl(g,.117,.014,0,.333,0,'dark','processor_fitted_lid');
  lathe(g,[[.039,0],[.039,.12],[.034,.12],[.034,0]],0,.34,.018,'glass','hollow_processor_feed_chute');cyl(g,.033,.105,0,.428,.018,'dark','processor_feed_pusher');cyl(g,.043,.009,0,.485,.018,'dark','pusher_cap');
  cyl(g,.010,.138,0,.229,0,'steel','processor_blade_spindle');const blade=box(g,.164,.006,.026,0,.18,0,'steel','processor_s_blade',.010);blade.rotation.y=.37;
}
function mixer(g){
  feet(g,.25,.36,.012);box(g,.25,.043,.36,0,.0335,0,'sage','mixer_shaped_base',.02);box(g,.128,.266,.123,0,.182,.11,'sage','mixer_curved_column',.040);box(g,.155,.121,.322,0,.347,-.010,'sage','mixer_sculpted_head',.049);
  cyl(g,.032,.140,0,.299,.112,'steel','attached_mixer_head_hinge',.032,[0,0,Math.PI/2]);cyl(g,.056,.012,0,.350,-.178,'steel','mixer_attachment_cap',.056,[Math.PI/2,0,0]);
  bowl(g,.114,.162,0,.055,-.060);ring(g,.111,.004,0,.215,-.06,'steel','bowl_rolled_rim');for(const sx of[-1,1])pipe(g,[[sx*.107,.168,-.06],[sx*.145,.171,-.06],[sx*.144,.107,-.06],[sx*.101,.108,-.06]],.005,'steel','attached_mixer_bowl_handle');
  cyl(g,.006,.067,0,.253,-.067,'steel','attached_whisk_spindle');for(let i=0;i<6;i++){const a=i*Math.PI/6;pipe(g,[[0,.226,-.067],[Math.cos(a)*.042,.17,-.067+Math.sin(a)*.042],[0,.091,-.067],[-Math.cos(a)*.042,.17,-.067-Math.sin(a)*.042],[0,.226,-.067]],.0018,'steel','real_whisk_wire');}
  pipe(g,[[-.064,.27,.105],[-.093,.27,.105],[-.103,.28,.075]],.004,'steel','attached_mixer_speed_lever');
}
function rice(g){
  feet(g,.29,.32,.012);const body=lathe(g,[[0,0],[.125,0],[.143,.032],[.149,.135],[.132,.207],[.126,.214],[0,.214]],0,.012,0,'cream','oval_rice_cooker_body');body.scale.z=1.12;
  const seal=cyl(g,.132,.009,0,.230,0,'dark','rice_cooker_lid_seal');seal.scale.z=1.12;const lid=sphere(g,.270,.062,.30,0,.256,0,'cream','fitted_rice_cooker_lid');lid.name='fitted_rice_cooker_lid';
  pipe(g,[[-.094,.263,0],[-.087,.326,0],[.087,.326,0],[.094,.263,0]],.009,'dark','attached_rice_cooker_carry_handle');box(g,.081,.040,.026,0,.241,.135,'dark','rice_cooker_rear_hinge');cyl(g,.015,.009,-.037,.286,.057,'steel','rice_cooker_steam_outlet');box(g,.124,.063,.024,0,.140,-.160,'dark','attached_rice_control_mount',.015);display(g,.116,.053,0,.140,-.174,'45');for(const x of[-.057,0,.057])box(g,.029,.012,.025,x,.084,-.155,'dark','rice_cooker_control_button',.004);
}
function fryer(g){
  feet(g,.39,.34,.014);box(g,.39,.35,.34,0,.189,0,'dark','rounded_dual_fryer_shell',.05);box(g,.352,.070,.014,0,.314,-.176,'screen','air_fryer_touch_band',.018);display(g,.095,.044,-.081,.315,-.186,'180');display(g,.095,.044,.081,.315,-.186,'20');
  for(const x of[-.092,.092]){box(g,.178,.222,.019,x,.155,-.177,'dark','separate_fryer_drawer_front',.020);outline(g,.168,.212,x,.155,-.188,'steel','attached_fryer_drawer_seal');pull(g,x,.208,-.191,.125);}
  vent(g,.30,.145,0,.21,.175);
}
function pressure(g){
  cyl(g,.141,.025,0,.0125,0,'dark','pressure_cooker_base');lathe(g,[[0,0],[.13,0],[.147,.04],[.145,.198],[.132,.219],[0,.219]],0,.025,0,'steel','spun_pressure_cooker_body');ring(g,.14,.008,0,.245,0,'dark','pressure_cooker_lock_rim');sphere(g,.284,.064,.284,0,.270,0,'dark','fitted_pressure_cooker_lid');
  for(const sx of[-1,1])pipe(g,[[sx*.14,.181,-.055],[sx*.193,.181,-.05],[sx*.193,.181,.05],[sx*.14,.181,.055]],.012,'dark','attached_pressure_cooker_side_grip');pipe(g,[[-.085,.295,0],[-.071,.335,0],[.071,.335,0],[.085,.295,0]],.012,'dark','attached_locking_lid_handle');cyl(g,.012,.025,.055,.310,.06,'steel','pressure_release_valve');cyl(g,.008,.014,-.038,.31,.048,'dark','lid_steam_vent');display(g,.10,.067,0,.130,-.145,'30');for(const x of[-.036,0,.036])box(g,.020,.008,.007,x,.072,-.133,'dark','pressure_control_button',.002);
}
function juicer(g){
  cyl(g,.077,.016,0,.008,0,'dark','juicer_motor_foot');lathe(g,[[0,0],[.076,0],[.083,.04],[.07,.165],[.062,.18],[0,.18]],0,.016,0,'sage','shaped_juicer_motor');dial(g,0,.10,-.077,.020);bowl(g,.075,.125,0,.195,0,'glass','hollow_juicer_chamber');
  cyl(g,.037,.110,0,.248,0,'steel','juicer_strainer');for(let i=0;i<5;i++)ring(g,.030-i*.003,.006,0,.23+i*.015,0,'dark','juicer_auger_flight');cyl(g,.076,.013,0,.326,0,'dark','fitted_juicer_lid');lathe(g,[[.035,0],[.035,.124],[.029,.124],[.029,0]],0,.332,0,'glass','hollow_juicer_feed_chute');cyl(g,.028,.089,0,.423,0,'dark','juicer_pusher');cyl(g,.040,.011,0,.471,0,'dark','juicer_pusher_cap');
  for(const [sx,zz]of[[-1,-.022],[1,.025]]){const outlet=lathe(g,[[.017,0],[.017,.10],[.011,.10],[.011,0]],sx*.047,.231,zz,'glass','hollow_juicer_outlet');outlet.rotation.z=-sx*Math.PI/2;}
  bowl(g,.067,.168,-.21,0,-.022,'glass','hollow_juice_carafe');pipe(g,[[-.264,.142,-.022],[-.299,.13,-.022],[-.297,.052,-.022],[-.263,.046,-.022]],.006,'glass','attached_juice_carafe_handle');bowl(g,.069,.16,.212,0,.025,'dark','hollow_pulp_bin');
}
function iceMaker(g){
  feet(g,.28,.35,.014);casework(g,.28,.30,.35,.164);cavity(g,.215,.20,.272,.151);bowl(g,.078,.14,0,.04,0,'cream','real_ice_basket');for(let i=0;i<5;i++)box(g,.030,.027,.024,(i%3-1)*.040,.132+(i%2)*.017,(Math.floor(i/3)-.5)*.045,'glass','individual_ice_cube',.006);
  // The top window replaces the shell top in its central bay.
  g.remove(g.children.find(m=>m.name==='appliance_shell_top'));for(const x of[-.115,.115])box(g,.050,.025,.34,x,.308,0,'steel','ice_maker_lid_side');for(const z of[-.143,.143])box(g,.18,.025,.054,0,.308,z,'steel','ice_maker_lid_end');box(g,.18,.008,.232,0,.317,0,'glass','clear_ice_maker_lid_window');box(g,.272,.280,.024,0,.156,-.172,'steel','ice_maker_front');display(g,.091,.035,0,.234,-.187,'09');vent(g,.19,.063,0,.09,-.187);vent(g,.15,.07,0,.18,.181);
}
function purifier(g){
  feet(g,.27,.28,.014);box(g,.27,.038,.28,0,.033,0,'cream','purifier_base');box(g,.24,.20,.26,0,.438,0,'cream','purifier_upper_tower',.038);box(g,.24,.30,.12,0,.202,.07,'cream','purifier_rear_column',.035);for(const x of[-.113,.113])box(g,.018,.294,.17,x,.199,-.021,'cream','purifier_recess_side');
  box(g,.19,.010,.12,0,.061,-.067,'dark','purifier_drip_tray_floor');for(let i=0;i<8;i++)box(g,.004,.005,.118,(i-3.5)*.023,.069,-.067,'steel','purifier_drip_tray_slat',.001);
  lathe(g,[[.012,0],[.012,.036],[.007,.036],[.007,0]],0,.308,-.069,'steel','attached_hollow_dispensing_spout');display(g,.10,.041,0,.457,-.135,'24');for(const x of[-.043,.043])cyl(g,.011,.006,x,.396,-.139,'steel','purifier_control_button',.011,[Math.PI/2,0,0]);vent(g,.15,.073,0,.19,.136);
}
function bread(g){
  feet(g,.31,.33,.014);casework(g,.31,.27,.33,.149);box(g,.303,.254,.028,0,.151,-.155,'steel','fitted_bread_maker_front');bowl(g,.092,.17,0,.038,0,'dark','hollow_bread_pan');cyl(g,.006,.030,0,.065,0,'steel','bread_paddle_spindle');box(g,.066,.022,.009,.022,.072,0,'steel','bread_kneading_paddle',.003);
  g.remove(g.children.find(m=>m.name==='appliance_shell_top'));for(const x of[-.127,.127])box(g,.052,.047,.326,x,.287,0,'cream','bread_lid_side');for(const z of[-.139,.139])box(g,.202,.047,.048,0,.287,z,'cream','bread_lid_end');box(g,.202,.008,.232,0,.310,0,'glass','bread_lid_clear_window');
  box(g,.018,.03,.212,0,.279,.17,'dark','attached_bread_lid_hinge').rotation.y=Math.PI/2;display(g,.105,.043,0,.20,-.172,'03');for(const sx of[-1,1])pipe(g,[[sx*.153,.174,-.05],[sx*.193,.174,-.047],[sx*.193,.174,.047],[sx*.153,.174,.05]],.009,'dark','attached_bread_maker_handle');vent(g,.18,.07,0,.11,.171);
}

function batch(g){
  g.updateMatrixWorld(true);const buckets=new Map(),components=[];
  g.traverse(m=>{if(!(m instanceof Mesh))return;const b=new Box3().setFromObject(m,true);components.push({name:m.name,min:b.min.toArray(),max:b.max.toArray()});const geo=m.geometry.clone().applyMatrix4(m.matrixWorld),expanded=geo.index?geo.toNonIndexed():geo;if(!buckets.has(m.material.name))buckets.set(m.material.name,[]);buckets.get(m.material.name).push(expanded);});
  const model=new Group();model.name=g.name;for(const [mat,geos]of buckets)add(model,mergeVertices(mergeGeometries(geos),1e-6),mat,`${mat}_surfaces`);return{model,components};
}
const builders={kitchen_side_by_side:sideBySide,kitchen_upright_freezer:freezer,kitchen_gas_range:range,kitchen_open_oven:openOven,kitchen_counter_microwave:microwave,kitchen_open_dishwasher:dishwasher,kitchen_induction_hob:hob,kitchen_chimney_hood:hood,kitchen_wine_cooler:wineCooler,kitchen_bean_espresso:espresso,kitchen_kettle:kettle,kitchen_toaster:toaster,kitchen_blender:blender,kitchen_food_processor:processor,kitchen_stand_mixer:mixer,kitchen_rice_cooker:rice,kitchen_dual_air_fryer:fryer,kitchen_pressure_cooker:pressure,kitchen_slow_juicer:juicer,kitchen_ice_maker:iceMaker,kitchen_water_purifier:purifier,kitchen_bread_maker:bread};
const requested=process.argv.find(a=>a.startsWith('--asset='))?.slice(8).split(','),measureOnly=process.argv.includes('--measure');
if(requested?.some(kind=>!KITCHEN_COLLECTION.some(a=>a.kind===kind)))throw new Error('Unknown kitchen appliance');
const lock=JSON.parse(await readFile(path.join(root,'asset-lock.json'),'utf8'));
for(const asset of KITCHEN_COLLECTION.filter(a=>!requested||requested.includes(a.kind))){
  materials=Object.fromEntries(Object.entries(palette).map(([name,[color,metalness,roughness]])=>[name,new MeshPhysicalMaterial({name,color,metalness,roughness,...(['cream','sage'].includes(name)?{clearcoat:.26,clearcoatRoughness:.24}:{}),...(name==='glass'?{transparent:true,opacity:.28,side:DoubleSide,depthWrite:false}:{})})]));
  const g=new Group();g.name=asset.label;builders[asset.kind](g);g.updateMatrixWorld(true);g.position.y-=new Box3().setFromObject(g,true).min.y;
  const{model,components}=batch(g),b=new Box3().setFromObject(model,true),s=b.getSize(new Vector3());
  const nativeBoundsMm={width:Math.round(s.x*1000),depth:Math.round(s.z*1000),height:Math.round(s.y*1000)};let triangles=0;model.traverse(m=>{if(m.isMesh)triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;});
  if(measureOnly){console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,triangles,draws:model.children.length,minY:b.min.y}));continue;}
  for(const axis of['width','depth','height'])if(nativeBoundsMm[axis]!==asset[axis])throw new Error(`${asset.kind}: ${axis} must be measured ${nativeBoundsMm[axis]} mm`);
  if(b.min.y<-.00001||triangles>80_000||model.children.length>8)throw new Error(`${asset.kind}: invalid support/render budget`);
  const doc=await new GLTFExporter().parseAsync(model,{binary:false,onlyVisible:true}),binary=Buffer.from(doc.buffers[0].uri.split(',')[1],'base64');doc.buffers[0].uri=`${asset.assetId}.bin`;
  doc.images=[];doc.textures=[];doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];const ids=new Map();
  const texture=uri=>{if(ids.has(uri))return ids.get(uri);const i=doc.images.length;doc.images.push({uri});doc.textures.push({source:i,sampler:0});ids.set(uri,i);return i;};
  for(const m of doc.materials){const source=palette[m.name][3];if(!source)continue;const ext=source==='planscape_brushed_metal'?'png':'jpg',prefix=`../materials/${source}/`,p=m.pbrMetallicRoughness;if(m.name==='wood')p.baseColorTexture={index:texture(`${prefix}diffuse.${ext}`)};p.metallicRoughnessTexture={index:texture(`${prefix}arm.${ext}`)};m.normalTexture={index:texture(`${prefix}normal.${ext}`),scale:.12};m.occlusionTexture={index:texture(`${prefix}arm.${ext}`),strength:.12};}
  doc.asset.extras={author:'PlanScape',license:'CC0-1.0',collection:'Kitchen appliances 2026-10',front:'-Z',nativeBoundsMm,staticPose:true,components,draws:model.children.length};
  const json=Buffer.from(JSON.stringify(doc)),dir=path.join(root,asset.assetId);await mkdir(dir,{recursive:true});await writeFile(path.join(dir,`${asset.assetId}.bin`),binary);await writeFile(path.join(dir,`${asset.assetId}_1k.gltf`),json);
  const files=[[`${asset.assetId}/${asset.assetId}.bin`,binary],[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([name,data])=>({path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original decorative kitchen appliance, hardware, cavity and surface authoring'},files};const i=lock.assets.findIndex(a=>a.id===asset.assetId);if(i<0)lock.assets.push(record);else lock.assets[i]=record;
  console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,triangles,draws:model.children.length,bytes:binary.length+json.length}));
}
if(!measureOnly)await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');
