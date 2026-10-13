// Scoped offline authoring. Reuses licensed local scans and source linen;
// never touches older model files, reconstruction or structural plan data.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { Box3, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Group,
  ExtrudeGeometry, LatheGeometry, Mesh, MeshPhysicalMaterial, Path, Shape, SphereGeometry, TorusGeometry,
  TubeGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RESIDENTIAL_COLLECTION } from '../src/interiors/residentialCollection.ts';
import { loadHeritageLinen } from './bed-linen-source.mjs';
import { upholsteredGeometry } from './residential-upholstery.mjs';

const root = fileURLToPath(new URL('../public/assets/realism/', import.meta.url));
const sourceLinen = await loadHeritageLinen(root);
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(value => { this.result=value; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(value => { this.result=`data:application/octet-stream;base64,${Buffer.from(value).toString('base64')}`; this.onloadend?.(); }); }
};
const finishes = {
  oak: ['#fff5df', 0, .65, 'floor:Wood048', .65],
  walnut: ['#b19378', 0, .58, 'floor:Wood049', .65],
  cane: ['#e1c9a4', 0, .78, 'floor:Wood048', .32],
  cloth: ['#d2c7b5', 0, .94, 'denim_fabric_05', .18],
  ivory: ['#eee7dc', 0, .96, 'denim_fabric_05', .18],
  leather: ['#925c3b', 0, .48, 'leather_white', .25],
  stone: ['#eee9df', 0, .27, 'marble_01', 1.5],
  bronze: ['#ad915e', .9, .28, null], steel: ['#b6b9bb', .94, .40, 'planscape_brushed_metal', .3],
  graphite: ['#303534', .3, .38, null], rubber: ['#252826', 0, .85, null],
  ceramic: ['#f3f1ea', 0, .16, null], lacquer: ['#e2e2dc', 0, .29, null],
  glass: ['#b5c4c7', 0, .12, null], mirror: ['#d8e1df', 1, .055, null],
  paper: ['#e0d6be', 0, .9, null], book: ['#48544d', 0, .84, null],
  screen: ['#101b1c', 0, .23, null], indicator: ['#b9d8d4', 0, .42, null],
  heritage_linen: ['#ffffff', 0, .92, null],
};
let materials;
function add(g, geo, mat, name, pos=[0,0,0], rot=[0,0,0]) {
  const m=new Mesh(geo,materials[mat]);m.name=name;m.position.set(...pos);m.rotation.set(...rot);g.add(m);return m;
}
function physicalUV(geo, repeat=.65) {
  const p=geo.attributes.position,n=geo.attributes.normal,uv=geo.attributes.uv;
  geo.computeBoundingBox();const size=geo.boundingBox.getSize(new Vector3()).toArray();
  for(let i=0;i<p.count;i++) {
    const normal=[Math.abs(n.getX(i)),Math.abs(n.getY(i)),Math.abs(n.getZ(i))];
    const axis=normal.indexOf(Math.max(...normal));
    const faceAxes=[0,1,2].filter(a=>a!==axis).sort((a,b)=>size[b]-size[a]);
    const position=[p.getX(i),p.getY(i),p.getZ(i)];
    // The timber scan grain runs along U: long rails/posts follow their
    // long axis instead of wrapping artificial horizontal bands around legs.
    uv.setXY(i,position[faceAxes[0]]/repeat,position[faceAxes[1]]/repeat);
  }
  return geo;
}
function box(g,w,h,d,x,y,z,mat,name,r=.009) {
  return add(g,physicalUV(new RoundedBoxGeometry(w,h,d,2,Math.min(r,w*.28,h*.28,d*.28)),finishes[mat][4]??.65),mat,name,[x,y,z]);
}
function cylinder(g,r,h,x,y,z,mat,name,rt=r,rot=[0,0,0]) {
  const geo=new CylinderGeometry(rt,r,h,40);
  if(['oak','walnut','cane'].includes(mat)) {
    const uv=geo.attributes.uv,repeat=finishes[mat][4];
    for(let i=0;i<uv.count;i++){const u=uv.getX(i),v=uv.getY(i);uv.setXY(i,v*h/repeat,u*2*Math.PI*r/repeat);}
  }
  return add(g,geo,mat,name,[x,y,z],rot);
}
function pipe(g,points,r,mat,name,closed=false,resolution) {
  return add(g,new TubeGeometry(new CatmullRomCurve3(points.map(p=>new Vector3(...p)),closed),resolution?.[0]??Math.max(16,points.length*6),r,resolution?.[1]??8,closed),mat,name);
}
function ring(g,r,t,x,y,z,mat,name,vertical=false) {
  return add(g,new TorusGeometry(r,t,8,64),mat,name,[x,y,z],vertical?[0,0,0]:[-Math.PI/2,0,0]);
}
function ellipsoid(g,w,h,d,x,y,z,mat,name) {
  const m=add(g,new SphereGeometry(1,40,24),mat,name,[x,y,z]);m.scale.set(w/2,h/2,d/2);return m;
}
function beam(g,a,b,thickness,mat,name) {
  const start=new Vector3(...a),end=new Vector3(...b),length=start.distanceTo(end);
  const m=box(g,thickness,length,thickness,0,0,0,mat,name,.005);
  m.position.copy(start.add(end).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new Vector3(0,1,0),new Vector3(...b).sub(new Vector3(...a)).normalize());return m;
}
function welt(g,w,d,y,mat,name) {
  const r=Math.min(.055,w*.15,d*.15),points=[];
  for(const [cx,cz,start] of [[w/2-r,d/2-r,0],[-w/2+r,d/2-r,Math.PI/2],[-w/2+r,-d/2+r,Math.PI],[w/2-r,-d/2+r,3*Math.PI/2]])
    for(let i=0;i<=8;i++){const a=start+i*Math.PI/16;points.push([cx+r*Math.cos(a),y,cz+r*Math.sin(a)]);}
  pipe(g,points,.002,mat,name,true);
}
function cushion(g,w,h,d,x,y,z,mat,name,rot=[0,0,0]) {
  const local=new Group();local.name=name;local.position.set(x,y,z);local.rotation.set(...rot);g.add(local);
  const geo=upholsteredGeometry(w,h,d,Math.min(.065,h*.42),.018,true);
  add(local,geo,mat,`${name}_cloth`);welt(local,w-.004,d-.004,0,mat,`${name}_sewn_welt`);return local;
}
function feet(g,w,d,h,mat='oak') {
  for(const x of [-w/2+.075,w/2-.075])for(const z of [-d/2+.075,d/2-.075])
    cylinder(g,.025,h,x,h/2,z,mat,'tapered_foot',.04);
}
function pull(g,x,y,z,w=.13,mat='bronze',reverse=false) {
  const s=reverse?-1:1;
  pipe(g,[[x-w/2,y,z],[x-w/2,y,z-s*.028],[x+w/2,y,z-s*.028],[x+w/2,y,z]],.006,mat,'connected_drawer_pull');
}
function drawer(g,w,h,x,y,z,mat='oak',reverse=false) {
  // Real door/front and shadow gap; the carcass is built independently.
  box(g,w,h,.022,x,y,z,mat,'rebated_drawer_front',.006);pull(g,x,y+.015,z+(reverse?.013:-.013),Math.min(w*.5,.18),'bronze',reverse);
}
function carcass(g,w,h,d,y,mat='oak',x=0,z=0) {
  box(g,w,.025,d,x,y-h/2+.0125,z,mat,'case_bottom');box(g,w,.03,d,x,y+h/2-.015,z,mat,'case_top');
  for(const sx of [-1,1])box(g,.025,h-.055,d,x+sx*(w/2-.0125),y,z,mat,'rebated_case_side');
  box(g,w-.05,h-.055,.018,x,y,z+d/2-.009,mat,'case_back');
}
function books(g,count,x,y,z,w=.065,h=.26) {
  for(let i=0;i<count;i++) {
    const px=x+(i-(count-1)/2)*w;
    box(g,w*.88,h+(i%3)*.018,.19,px,y+(h+(i%3)*.018)/2,z,'paper','book_pages',.002);
    for(const dx of [-w*.46,w*.46])box(g,.004,h+.018+(i%3)*.018,.202,px+dx,y+(h+.018+(i%3)*.018)/2,z,'book','book_cover',.001);
    box(g,w,h+.018+(i%3)*.018,.009,px,y+(h+.018+(i%3)*.018)/2,z-.1,'book','book_spine',.002);
  }
}
function linen(g,w,d,y,x=0,z=0) {
  // Transform whole complete components, never cut faces from the source duvet.
  const geo=sourceLinen.clone(),b=geo.boundingBox,size=b.getSize(new Vector3()),c=b.getCenter(new Vector3());
  const sx=w/size.x,sz=d/size.z;
  geo.translate(-c.x,0,-c.z);geo.scale(sx,1,sz);geo.translate(x,y+.015,z);
  add(g,geo,'heritage_linen','complete_source_linen');
  // The mattress supports the duvet, below its high folded surface.
  cushion(g,w-.08,.395,d-.15,x,y+.1975,z,'ivory','fitted_mattress');
}
function weave(g,w,h,x,y,z,mat='cane',spacing=.023) {
  // Alternating strand depth creates actual open interlacing; no opaque decal.
  for(let ix=0;ix<=Math.floor(w/spacing);ix++) {
    const px=x-w/2+ix*spacing,points=[];
    for(let iy=0;iy<=Math.floor(h/spacing);iy++)points.push([px,y-h/2+iy*spacing,z+((iy+ix)%2?.002:-.002)]);
    pipe(g,points,.0032,mat,'woven_vertical_strand',false,[points.length*2,4]);
  }
  for(let iy=0;iy<=Math.floor(h/spacing);iy++) {
    const py=y-h/2+iy*spacing,points=[];
    for(let ix=0;ix<=Math.floor(w/spacing);ix++)points.push([x-w/2+ix*spacing,py,z+((iy+ix)%2?-.002:.002)]);
    pipe(g,points,.0032,mat,'woven_horizontal_strand',false,[points.length*2,4]);
  }
}
function bed(g,kind) {
  if(kind==='residential_trundle_daybed') {
    feet(g,2.16,1.14,.13);box(g,2.15,.20,1.10,0,.29,0,'oak','daybed_frame');
    const bedding=new Group();g.add(bedding);bedding.rotation.y=Math.PI/2;
    linen(bedding,.91,1.96,.39); // Twin mattress runs horizontally across X.
    for(const x of [-1.045,1.045]) {
      box(g,.06,.82,1.09,x,.54,0,'oak','daybed_end_frame');
      box(g,.08,.07,1.15,x,.96,0,'oak','daybed_arm_cap',.02);
    }
    box(g,2.03,.07,.055,0,.96,.51,'oak','daybed_back_rail',.016);
    for(let i=0;i<17;i++)cylinder(g,.012,.51,-.91+i*.114,.68,.51,'oak','open_back_spindle');
    box(g,1.99,.16,.06,0,.19,-.545,'oak','closed_trundle_front');
    for(const x of [-.60,.60])box(g,.15,.026,.018,x,.19,-.58,'graphite','trundle_recessed_pull',.008);
    for(const x of [-.85,.85])cylinder(g,.024,.035,x,.055,-.42,'rubber','trundle_caster',.024,[Math.PI/2,0,0]);
    return;
  }
  if(kind==='residential_loft_study_bed'||kind==='residential_family_bunk') {
    const loft=kind==='residential_loft_study_bed',w=loft?1.15:1.62,d=2.14,top=loft?1.49:1.29;
    for(const x of [-w/2+.035,w/2-.035])for(const z of [-1.035,1.035])box(g,.07,top+.56,.07,x,(top+.56)/2,z,'oak','bunk_end_post');
    for(const x of [-.515,.515])box(g,.055,.16,d,x,top-.08,0,'oak','upper_berth_side_rail');
    box(g,1.07,.055,d,0,top-.025,0,'oak','upper_mattress_deck');linen(g,1.01,1.99,top);
    // Upper guards are connected to posts, including head/foot end rails.
    for(const y of [top+.32,top+.53]) {
      box(g,1.1,.055,.055,0,y,1.035,'oak','upper_end_guard');
      box(g,1.1,.055,.055,0,y,-1.035,'oak','upper_end_guard');
      box(g,.045,.055,2.07,-.545,y,0,'oak','upper_side_guard');
      box(g,.045,.055,1.51,.545,y,.28,'oak','upper_side_guard_ladder_gap');
    }
    for(const z of [-.32,.25,.86])box(g,.04,.55,.04,.545,top+.275,z,'oak','guard_upright');
    for(const z of [-.89,-.50])beam(g,[w/2+.10,0,z],[.57,top+.43,z],.055,'oak','full_ladder_stile');
    for(let i=0;i<5;i++)box(g,.05,.04,.43,w/2+.1-(w/2-.47)*((i+.6)/5),(.6+i)*(top+.34)/5,-.695,'oak','ladder_tread',.005);
    if(loft) {
      box(g,1.01,.04,1.12,0,.755,.48,'oak','study_desktop');
      cylinder(g,.025,.004,.34,.778,.93,'graphite','desk_cable_grommet');
      carcass(g,.39,.70,.43,.36,'oak',-.31,-.70);
      for(const y of [.28,.54])box(g,.34,.022,.39,-.31,y,-.70,'oak','lower_book_shelf');
      books(g,4,-.31,.295,-.76,.062,.16);
    } else {
      box(g,w-.03,.20,d,0,.27,0,'oak','double_lower_berth');linen(g,1.50,1.99,.37);
      for(const z of [-1.035,1.035])box(g,w,.06,.07,0,.79,z,'oak','lower_end_rail');
    }
    return;
  }
  if(kind==='residential_drawer_bed') {
    box(g,1.73,.16,1.95,0,.08,0,'graphite','recessed_bed_plinth');
    box(g,1.93,.29,2.13,0,.305,0,'walnut','drawer_bed_case');
    for(const side of [-1,1])for(const z of [-.52,.52]) {
      const front=box(g,.025,.225,.99,side*.972,.30,z,'walnut','independent_storage_drawer');
      // Shallow recess on the top edge of each side drawer, not a floating line.
      box(g,.013,.024,.34,side*.988,.382,z,'graphite','routed_side_pull',.004);front.userData.drawer=true;
    }
    box(g,1.98,.82,.11,0,.84,1.105,'walnut','headboard_frame');
    for(let i=0;i<8;i++)cushion(g,.232,.105,.69,-.812+i*.232,.85,1.032,'cloth','headboard_padded_channel',[Math.PI/2,0,0]);
    linen(g,1.84,2.02,.45);return;
  }
  if(kind==='residential_woven_bed') {
    feet(g,1.90,2.16,.24);box(g,1.91,.14,2.15,0,.32,0,'oak','oak_bed_rails');
    box(g,1.92,.07,.08,0,1.25,1.078,'oak','cane_headboard_top',.025);
    box(g,1.92,.075,.08,0,.63,1.078,'oak','cane_headboard_bottom');
    for(const x of [-.915,.915])box(g,.09,1.30,.10,x,.65,1.078,'oak','cane_headboard_post',.024);
    weave(g,1.74,.53,0,.94,1.078);linen(g,1.79,2.02,.39);return;
  }
  if(kind==='residential_wall_bed') {
    carcass(g,1.76,2.28,.40,1.14,'oak',0,.98);
    for(const x of [-1.115,1.115]) {
      carcass(g,.43,2.28,.40,1.14,'oak',x,.98);
      for(const y of [.43,.84,1.25,1.66,2.05])box(g,.38,.025,.36,x,y,.98,'oak','book_tower_shelf');
      books(g,4,x,.85,.93,.066,.25);books(g,3,x,1.67,.93,.067,.23);
    }
    box(g,1.70,.085,2.03,0,.32,-.32,'oak','deployed_bed_panel');
    for(const x of [-.77,.77]) {
      box(g,.04,.285,.04,x,.1425,-1.22,'steel','folded_down_support_leg');
      cylinder(g,.085,.025,x,.36,.65,'steel','pivot_plate',.085,[0,0,Math.PI/2]);
      cylinder(g,.019,.035,x,.36,.65,'bronze','pivot_bolt',.019,[0,0,Math.PI/2]);
      beam(g,[x,.39,.58],[x,1.10,.88],.025,'steel','wall_bed_linkage');
    }
    linen(g,1.60,1.94,.36,0,-.32);return;
  }
  throw new Error(`Unknown bed ${kind}`);
}

function storage(g,kind) {
  if(kind==='residential_entry_locker') {
    carcass(g,1.62,2.20,.49,1.10);
    box(g,.025,2.12,.46,.43,1.1,0,'oak','locker_partition');
    box(g,1.16,.05,.50,-.22,.45,0,'oak','bench_deck');cushion(g,1.10,.085,.43,-.22,.517,-.015,'cloth','entry_bench_pad');
    for(const y of [.17,.35])for(let i=0;i<8;i++)box(g,1.10,.016,.032,-.22,y,-.19+i*.05,'oak','slatted_shoe_shelf');
    for(const x of [-.57,-.22,.13])pipe(g,[[x,1.56,.218],[x,1.53,.15],[x,1.47,.10],[x,1.49,.067]],.008,'bronze','connected_coat_hook');
    box(g,1.17,.025,.46,-.22,1.87,0,'oak','overhead_cupboard_floor');
    for(const x of [-.51,.065])drawer(g,.567,.245,x,2.018,-.253);
    drawer(g,.32,2.085,.615,1.095,-.253);return;
  }
  if(kind==='residential_dressing_island') {
    box(g,1.25,.12,.67,0,.06,0,'oak','recessed_island_plinth');carcass(g,1.39,.72,.78,.48);
    box(g,1.45,.043,.84,0,.87,0,'stone','rounded_stone_counter',.016);
    for(const side of [-1,1])for(const x of [-.34,.34])for(const y of [.25,.485,.72])drawer(g,.656,.219,x,y,side*.399,'oak',side>0);
    return;
  }
  if(kind==='residential_linen_tower') {
    feet(g,.76,.44,.14);carcass(g,.76,1.95,.44,1.115);
    for(const y of [.74,1.18,1.62])box(g,.71,.023,.40,0,y,0,'oak','linen_shelf');
    for(const x of [-.176,.176])drawer(g,.342,.55,x,.435,-.23);
    for(const y of [.755,1.195,1.635])for(let i=0;i<3;i++)cushion(g,.47,.055,.28,0,y+.035+i*.057,-.018,'ivory','folded_linen_towel');
    return;
  }
  if(kind==='residential_tambour_console') {
    feet(g,1.78,.46,.15,'bronze');
    for(const y of [.19,.63])box(g,1.86,.042,.52,0,y,0,'walnut','capsule_console_slab',.12);
    // Rounded left/right ends, spaced slats follow their actual half-circle.
    for(const side of [-1,1]) {
      for(let i=0;i<34;i++) {
        const a=-Math.PI/2+i*Math.PI/33;
        cylinder(g,.009,.41,side*(.67+.235*Math.cos(a)),.411,.235*Math.sin(a),'oak','curved_tambour_rib');
      }
      for(let i=0;i<15;i++)cylinder(g,.009,.41,side*(.24+i*.029),.411,-.238,'oak','straight_tambour_rib');
      box(g,.019,.43,.47,side*.223,.411,0,'walnut','centre_open_bay_side');
    }
    box(g,.43,.43,.022,0,.411,.22,'walnut','open_bay_back');box(g,.43,.018,.46,0,.405,0,'walnut','media_shelf');
    ring(g,.03,.006,0,.46,.211,'graphite','cable_outlet',true);return;
  }
  if(kind==='residential_tilt_shoe_cabinet') {
    feet(g,.90,.28,.14);carcass(g,.90,1.14,.28,.71);
    for(const y of [.335,.71,1.085])drawer(g,.842,.347,0,y,-.152);return;
  }
  if(kind==='residential_record_console') {
    feet(g,1.50,.45,.20,'walnut');carcass(g,1.50,.51,.45,.475,'walnut');
    for(const x of [-.30,.15,.43])box(g,.022,.455,.41,x,.477,0,'walnut','record_divider');
    drawer(g,.39,.451,-.522,.477,-.237,'walnut');
    for(let i=0;i<14;i++)box(g,.018,.31,.305,-.245+i*.025,.417,-.035,i%3?'book':'paper','individual_record_sleeve',.001);
    box(g,.55,.065,.37,.16,.773,-.01,'walnut','turntable_plinth',.018);
    cylinder(g,.135,.018,.07,.816,-.012,'graphite','turntable_platter');cylinder(g,.004,.015,.07,.832,-.012,'steel','record_spindle');
    pipe(g,[[.35,.829,.125],[.35,.857,.05],[.26,.856,-.074],[.20,.845,-.105]],.004,'steel','turntable_tonearm');
    box(g,.029,.018,.027,.20,.835,-.105,'graphite','cartridge');cylinder(g,.009,.009,.32,.815,-.145,'bronze','speed_control');return;
  }
  if(kind==='residential_dressing_rack') {
    for(const x of [-.875,.875])for(const z of [-.24,.24])cylinder(g,.018,2.17,x,1.085,z,'bronze','dressing_frame_upright');
    for(const y of [.13,.84,2.16])box(g,1.82,.033,.56,0,y,0,'oak','dressing_shelf');
    carcass(g,.66,.68,.52,.48,'oak',-.56,0);for(const y of [.265,.48,.695])drawer(g,.604,.191,-.56,y,-.271);
    pipe(g,[[-.16,1.93,.06],[.88,1.93,.06]],.013,'bronze','clothes_rail');
    for(let i=0;i<5;i++) {
      const x=.01+i*.16;
      pipe(g,[[x,1.94,.06],[x-.013,1.985,.06],[x+.015,2.006,.06],[x+.041,1.98,.06],[x+.014,1.89,.06]],.0035,'bronze','hanger_hook');
      pipe(g,[[x+.014,1.89,.06],[x-.12,1.79,.06],[x+.145,1.79,.06],[x+.014,1.89,.06]],.007,'oak','shaped_wood_hanger',true);
    }
    for(let i=0;i<3;i++)cushion(g,.46,.06,.38,-.55,.90+i*.065,0,'ivory','folded_dressing_garment');return;
  }
  if(kind==='residential_file_pedestal') {
    for(const x of [-.18,.18])for(const z of [-.22,.22]) {
      cylinder(g,.014,.035,x,.095,z,'steel','caster_stem');
      for(const side of [-1,1])cylinder(g,.036,.015,x+side*.012,.047,z,'rubber','twin_caster_wheel',.036,[0,0,Math.PI/2]);
    }
    carcass(g,.46,.53,.54,.375);for(const [h,y] of [[.24,.252],[.105,.435],[.105,.55]])drawer(g,.405,h,0,y,-.283);
    cylinder(g,.007,.004,.14,.565,-.299,'steel','drawer_key_barrel',.007,[Math.PI/2,0,0]);return;
  }
  throw new Error(`Unknown storage ${kind}`);
}

function tables(g,kind) {
  if(kind==='residential_standing_desk') {
    box(g,1.60,.035,.75,0,1.04,0,'oak','bevelled_desktop',.014);
    for(const x of [-.57,.57]) {
      box(g,.10,.48,.095,x,.76,0,'steel','inner_lift_column');box(g,.125,.53,.12,x,.31,0,'graphite','outer_lift_column');
      box(g,.15,.045,.67,x,.033,0,'graphite','desk_swept_foot',.02);
      box(g,.13,.024,.58,x,1.007,0,'steel','top_mount_bracket');
    }
    box(g,1.16,.064,.06,0,.57,0,'steel','column_cross_member');
    box(g,.65,.038,.16,0,.975,.24,'graphite','cable_tray');
    for(const x of [-.58,.58])cylinder(g,.024,.004,x,1.06,.265,'graphite','desk_grommet');
    box(g,.135,.027,.055,.58,1.002,-.354,'graphite','height_controller');
    box(g,.044,.011,.002,.565,1.003,-.383,'screen','controller_screen');
    for(const x of [.615,.635])box(g,.006,.006,.003,x,1.003,-.383,'indicator','controller_button');return;
  }
  if(kind==='residential_vanity_desk') {
    for(const x of [-.58,.58])for(const z of [-.17,.17])beam(g,[x,.02,z],[x*.94,.74,z*.86],.025,'bronze','vanity_tapered_leg');
    carcass(g,1.32,.16,.48,.72,'walnut');for(const x of [-.435,0,.435])drawer(g,.407,.105,x,.705,-.253,'walnut');
    const frame=ring(g,.325,.015,0,1.20,.16,'bronze','oval_mirror_frame',true);frame.scale.y=1.17;
    const mirror=cylinder(g,.319,.008,0,1.20,.162,'mirror','oval_mirror_glass',.319,[Math.PI/2,0,0]);mirror.scale.z=1.17;
    for(const x of [-.18,.18])pipe(g,[[x,.79,.16],[x,1.02,.16]],.009,'bronze','mirror_stem');
    box(g,.22,.018,.12,-.45,.813,-.05,'leather','jewellery_tray');return;
  }
  if(kind==='residential_lift_coffee_table') {
    feet(g,1.20,.66,.10);carcass(g,1.20,.28,.66,.28);
    box(g,1.12,.02,.59,0,.185,0,'oak','lower_display_shelf');
    // Open compartment has only real walls/floor; no invisible solid filler.
    for(const x of [-.44,.44]) {
      beam(g,[x,.30,.19],[x,.645,-.17],.025,'steel','lift_link_arm');
      beam(g,[x,.31,-.03],[x,.645,-.35],.025,'steel','parallel_lift_link_arm');
      for(const [y,z] of [[.30,.19],[.645,-.17],[.31,-.03],[.645,-.35]])cylinder(g,.015,.035,x,y,z,'bronze','lift_pivot',.015,[0,0,Math.PI/2]);
    }
    // Remove the closed carcass top; the raised lid itself is the top.
    g.remove(g.children.find(child=>child.name==='case_top'));
    box(g,1.22,.04,.68,0,.675,-.24,'oak','raised_tabletop',.016);return;
  }
}
function seating(g,kind) {
  if(kind==='residential_cantilever_chair') {
    for(const x of [-.24,.24]) {
      pipe(g,[[x,.024,.29],[x,.024,-.27],[x,.10,-.29],[x,.43,-.25],[x,.455,-.18],[x,.455,.22],[x,.48,.27],[x,.82,.30]],.012,'steel','continuous_cantilever_frame');
      for(const z of [-.21,.21])box(g,.045,.015,.07,x,.014,z,'rubber','chair_floor_pad');
    }
    cushion(g,.49,.08,.46,0,.477,-.005,'leather','shaped_leather_seat');
    cushion(g,.48,.065,.40,0,.73,.28,'leather','flexed_leather_back',[1.40,0,0]);
    pipe(g,[[-.24,.81,.30],[.24,.81,.30]],.01,'steel','back_top_crossbar');return;
  }
  if(kind==='residential_dining_bench') {
    for(const x of [-.63,.63])for(const z of [-.20,.20])beam(g,[x,.015,z],[x*.89,.43,z*.7],.045,'oak','joined_bench_leg');
    box(g,1.35,.05,.045,0,.19,0,'oak','bench_lower_stretcher');box(g,1.59,.052,.50,0,.415,0,'oak','bench_seat_frame');
    for(let i=0;i<3;i++) {
      cushion(g,.503,.08,.47,-.52+i*.52,.477,-.02,'cloth','tailored_bench_seat');
      cushion(g,.492,.065,.32,-.52+i*.52,.675,.23,'cloth','bench_back_pad',[1.43,0,0]);
    }
    for(const x of [-.735,.735])beam(g,[x,.41,.20],[x,.835,.285],.04,'oak','bench_back_stile');
    box(g,1.57,.043,.048,0,.821,.28,'oak','shaped_bench_back_rail');return;
  }
  if(kind==='residential_dining_banquette') {
    box(g,1.92,.29,.64,0,.145,0,'walnut','continuous_banquette_plinth');box(g,2,.20,.72,0,.355,0,'leather','banquette_seat_base',.04);
    box(g,2,.79,.09,0,.757,.30,'walnut','banquette_back_frame');
    for(let i=0;i<12;i++)cushion(g,.161,.082,.73,-.91+i*.1655,.77,.248,'leather','padded_banquette_channel',[Math.PI/2,0,0]);
    for(const x of [-.493,.493])cushion(g,.973,.12,.60,x,.502,-.04,'leather','piped_banquette_seat');return;
  }
}
function appliance(g,kind) {
  if(kind==='residential_laundry_stack') {
    for(let machine=0;machine<2;machine++) {
      const base=.045+machine*.866;
      carcass(g,.63,.845,.62,base+.4225,'lacquer');
      const panel=new Shape();panel.moveTo(-.30,-.335);panel.lineTo(.30,-.335);panel.lineTo(.30,.335);panel.lineTo(-.30,.335);panel.closePath();
      const aperture=new Path();aperture.absarc(0,.031,.184,0,Math.PI*2,true);panel.holes.push(aperture);
      add(g,new ExtrudeGeometry(panel,{depth:.014,bevelEnabled:true,bevelSize:.003,bevelThickness:.002,bevelSegments:2,curveSegments:48}),'lacquer','front_panel_with_actual_drum_aperture',[0,base+.38,-.327]);
      box(g,.598,.093,.022,0,base+.775,-.320,'graphite','laundry_control_band');
      cylinder(g,.026,.018,-.16,base+.776,-.340,'steel','programme_dial',.025,[Math.PI/2,0,0]);
      box(g,.105,.033,.008,.11,base+.775,-.336,'screen','laundry_status_screen');
      box(g,.055,.004,.002,.10,base+.775,-.342,'indicator','laundry_readout');
      ring(g,.214,.025,0,base+.411,-.346,'steel','laundry_door_bezel',true);
      ring(g,.187,.012,0,base+.411,-.352,'rubber','moulded_door_seal',true);
      cylinder(g,.176,.018,0,base+.411,-.355,'glass','laundry_door_glass',.176,[Math.PI/2,0,0]);
      const drum=add(g,new LatheGeometry([[.01,.23],[.12,.23],[.162,.20],[.162,.012],[.171,0],[.179,0],[.177,.212],[.13,.25],[.01,.25]].map(p=>new Vector2(...p)),64),'steel','hollow_stainless_drum',[0,base+.411,-.326],[Math.PI/2,0,0]);
      drum.userData.hollow=true;
      ring(g,.14,.005,0,base+.411,-.307,'steel','drum_inner_ring',true);
      for(let i=0;i<12;i++) {
        const a=i*Math.PI/6;cylinder(g,.005,.006,.128*Math.sin(a),base+.411+.128*Math.cos(a),-.100,'graphite','drum_rear_perforation',.005,[Math.PI/2,0,0]);
      }
      pipe(g,[[.203,base+.45,-.363],[.235,base+.45,-.38],[.235,base+.36,-.38],[.203,base+.36,-.363]],.008,'graphite','connected_door_grip');
      box(g,.13,.069,.018,-.21,base+.67,-.318,'lacquer','detergent_drawer');
      for(let i=0;i<6;i++)box(g,.006,.032,.008,-.26+i*.025,base+.075,-.316,'graphite','service_vent');
    }
    box(g,.635,.022,.625,0,.901,0,'graphite','washer_dryer_stacking_joint');feet(g,.56,.54,.045,'rubber');return;
  }
  if(kind==='residential_dishwasher') {
    box(g,.60,.80,.60,0,.45,0,'steel','dishwasher_case',.014);
    box(g,.566,.077,.025,0,.79,-.307,'graphite','dishwasher_control_band');
    box(g,.58,.56,.018,0,.455,-.31,'steel','dishwasher_door');pull(g,0,.73,-.324,.44,'steel');
    box(g,.065,.018,.003,.17,.79,-.322,'screen','dishwasher_screen');
    for(const x of [-.22,-.18,-.14])cylinder(g,.004,.004,x,.79,-.322,'indicator','wash_button',.004,[Math.PI/2,0,0]);
    box(g,.57,.088,.02,0,.124,-.309,'graphite','dishwasher_toe_kick');feet(g,.54,.54,.07,'rubber');return;
  }
}
function bowl(g,w,d,h,x,y,z,mat='ceramic',name='hollow_basin') {
  const r=w/2;
  const profile=[[.015,0],[r*.50,.007],[r*.82,h*.2],[r*.98,h*.78],[r,h*.95],[r*.98,h],[r*.90,h],[r*.83,h*.73],[r*.63,h*.26],[r*.25,h*.15],[.015,h*.15]];
  const m=add(g,new LatheGeometry(profile.map(p=>new Vector2(...p)),64),mat,name,[x,y,z]);m.scale.z=d/w;return m;
}
function tap(g,x,y,z) {
  cylinder(g,.020,.018,x,y+.009,z,'bronze','tap_base');
  pipe(g,[[x,y+.01,z],[x,y+.25,z],[x,y+.29,z-.04],[x,y+.29,z-.15],[x,y+.263,z-.15]],.010,'bronze','connected_tap_spout');
  box(g,.045,.007,.013,x,y+.245,z+.011,'bronze','tap_lever');
}
function bathroom(g,kind) {
  if(kind==='residential_wall_hung_wc') {
    box(g,.62,1.20,.17,0,.60,.29,'stone','cistern_installation_panel');
    box(g,.20,.13,.016,0,1.01,.194,'steel','flush_plate');
    for(const [x,w] of [[-.044,.065],[.044,.079]])box(g,w,.085,.008,x,1.01,.182,'steel','dual_flush_button');
    bowl(g,.38,.56,.28,0,.19,-.085,'ceramic','hollow_wc_bowl');
    const seat=ring(g,.18,.022,0,.479,-.085,'ceramic','separate_wc_seat');seat.scale.z=1.47;
    ellipsoid(g,.367,.040,.548,0,.513,-.085,'lacquer','closed_wc_lid');
    box(g,.27,.20,.19,0,.31,.176,'ceramic','wc_wall_connection',.06);return;
  }
  if(kind==='residential_powder_vanity') {
    carcass(g,.86,.33,.50,.53,'walnut');for(const y of [.45,.607])drawer(g,.804,.141,0,y,-.263,'walnut');
    box(g,.89,.026,.54,0,.71,0,'stone','vanity_stone_top');bowl(g,.43,.37,.14,0,.725,-.04);
    cylinder(g,.02,.003,0,.748,-.04,'steel','basin_drain');tap(g,.25,.724,.13);
    ring(g,.34,.012,0,1.48,.20,'bronze','round_mirror_frame',true);
    cylinder(g,.331,.008,0,1.48,.202,'mirror','round_mirror_glass',.331,[Math.PI/2,0,0]);return;
  }
}
function misc(g,kind) {
  if(kind==='residential_woven_screen') {
    for(let panel=0;panel<3;panel++) {
      const local=new Group();local.position.set((panel-1)*.532,0,panel===1?.13:0);local.rotation.y=panel===0?-.32:panel===2?.32:0;g.add(local);
      for(const x of [-.267,.267])box(local,.036,1.80,.04,x,.90,0,'oak','screen_side_frame',.013);
      for(const y of [.14,1.77])box(local,.54,.036,.04,0,y,0,'oak','screen_cross_frame',.012);
      weave(local,.488,1.566,0,.955,0,'cane',.038);
      for(const x of [-.245,.245])box(local,.055,.018,.14,x,.009,0,'oak','screen_floor_foot');
      if(panel<2)for(const y of [.38,1.40])cylinder(local,.010,.060,.277,y,.02,'bronze','screen_hinge_barrel');
    }
    return;
  }
  if(kind==='residential_luggage_rack') {
    for(const x of [-.335,.335]) {
      beam(g,[x,.015,-.215],[x,.53,.20],.040,'walnut','crossed_luggage_leg');
      beam(g,[x,.015,.215],[x,.53,-.20],.040,'walnut','crossed_luggage_leg');
      cylinder(g,.014,.052,x,.272,0,'bronze','luggage_pivot_bolt',.014,[0,0,Math.PI/2]);
    }
    for(const z of [-.20,.20])box(g,.76,.045,.052,0,.54,z,'walnut','luggage_top_crossbar',.017);
    for(const z of [-.14,.14])box(g,.675,.026,.032,0,.15,z,'walnut','luggage_lower_brace');
    for(const x of [-.27,-.135,0,.135,.27]) {
      box(g,.060,.009,.434,x,.565,0,'leather','individual_leather_support_strap',.002);
      for(const z of [-.195,.195])cylinder(g,.003,.002,x,.572,z,'bronze','strap_rivet');
    }
    return;
  }
}

function batch(g) {
  // Bake transforms and combine by surface. Each model has at most one draw
  // per material even when it includes hundreds of individual cane strands.
  g.updateMatrixWorld(true);const buckets=new Map(),components=[];
  g.traverse(node=>{
    if(!(node instanceof Mesh))return;
    const box=new Box3().setFromObject(node,true);
    components.push({name:node.name,min:box.min.toArray(),max:box.max.toArray()});
    const geo=node.geometry.clone().applyMatrix4(node.matrixWorld);
    const expanded=geo.index?geo.toNonIndexed():geo;
    if(!buckets.has(node.material.name))buckets.set(node.material.name,[]);buckets.get(node.material.name).push(expanded);
  });
  const combined=new Group();combined.name=g.name;
  for(const [mat,geometries] of buckets)add(combined,mergeVertices(mergeGeometries(geometries),1e-6),mat,`${mat}_surfaces`);
  return {combined,components};
}
const lock=JSON.parse(await readFile(path.join(root,'asset-lock.json'),'utf8'));
// Original, periodic micro-relief for appliance steel. Author it locally so a
// fresh build reproduces both pixels and locks without any download/library.
function brushedPng(channel) {
  const raw=Buffer.alloc(512*(512*3+1));
  for(let y=0;y<512;y++)for(let x=0;x<512;x++) {
    const wave=Math.sin(2*Math.PI*y/512*97)+.45*Math.sin(2*Math.PI*y/512*193)+.12*Math.sin(2*Math.PI*x/512*11);
    const offset=y*(512*3+1)+1+x*3;
    const values=channel==='normal'?[128,Math.round(128+4*wave),255]:[255,Math.round(224+7*wave),255];
    values.forEach((value,i)=>{raw[offset+i]=value;});
  }
  function chunk(tag,data) {
    const name=Buffer.from(tag),body=Buffer.concat([name,data]);let crc=0xffffffff;
    for(const byte of body){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    const length=Buffer.alloc(4),checksum=Buffer.alloc(4);length.writeUInt32BE(data.length);checksum.writeUInt32BE((crc^0xffffffff)>>>0);
    return Buffer.concat([length,body,checksum]);
  }
  const header=Buffer.alloc(13);header.writeUInt32BE(512,0);header.writeUInt32BE(512,4);header[8]=8;header[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
await mkdir(path.join(root,'materials/planscape_brushed_metal'),{recursive:true});
const surfaceFiles=[];
for(const channel of ['normal','arm']) {
  const bytes=brushedPng(channel),relative=`materials/planscape_brushed_metal/${channel}.png`;
  await writeFile(path.join(root,relative),bytes);
  surfaceFiles.push({path:relative,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),source:'planscape:authored/brushed-metal'});
}
const surfaceRecord={id:'planscape_brushed_metal',license:'CC0-1.0',source:'planscape:authored/brushed-metal',authors:{PlanScape:'Deterministic periodic brushed normal and roughness maps'},files:surfaceFiles};
const surfaceIndex=lock.assets.findIndex(a=>a.id===surfaceRecord.id);if(surfaceIndex<0)lock.assets.push(surfaceRecord);else lock.assets[surfaceIndex]=surfaceRecord;
const requested=process.argv.find(arg=>arg.startsWith('--asset='))?.slice(8).split(',');
if(requested?.some(kind=>!RESIDENTIAL_COLLECTION.some(a=>a.kind===kind)))throw new Error('Unknown residential asset');
for(const asset of RESIDENTIAL_COLLECTION.filter(a=>!requested||requested.includes(a.kind))) {
  materials=Object.fromEntries(Object.entries(finishes).map(([name,[color,metalness,roughness]])=>[name,new MeshPhysicalMaterial({name,color,metalness,roughness,
    ...(['cloth','ivory','heritage_linen'].includes(name)?{sheen:.65,sheenColor:new Color('#eee7da'),sheenRoughness:.88}:{}),
    ...(name==='glass'?{transmission:.72,thickness:.012,ior:1.46,transparent:true,opacity:.68,side:DoubleSide}:{}),
    ...(name==='indicator'?{emissive:color,emissiveIntensity:.35}:{}),
  })]));
  const g=new Group();g.name=asset.label;
  if(asset.family==='Beds')bed(g,asset.kind);
  else if(asset.family==='Storage')storage(g,asset.kind);
  else if(asset.family==='Tables')tables(g,asset.kind);
  else if(['Chairs','Sofas'].includes(asset.family))seating(g,asset.kind);
  else if(asset.family==='Appliances')appliance(g,asset.kind);
  else if(asset.family==='Bathroom fixtures')bathroom(g,asset.kind);
  else misc(g,asset.kind);
  if(!g.children.length)throw new Error(`Empty model: ${asset.kind}`);
  const {combined,components}=batch(g),bounds=new Box3().setFromObject(combined,true),size=bounds.getSize(new Vector3());
  const nativeBoundsMm={width:Math.round(size.x*1000),depth:Math.round(size.z*1000),height:Math.round(size.y*1000)};
  for(const axis of ['width','depth','height'])if(nativeBoundsMm[axis]!==asset[axis])throw new Error(`${asset.kind}: catalogue ${axis} must match measured ${nativeBoundsMm[axis]} mm`);
  const doc=await new GLTFExporter().parseAsync(combined,{binary:false,onlyVisible:true});
  const binary=Buffer.from(doc.buffers[0].uri.split(',')[1],'base64');doc.buffers[0].uri=`${asset.assetId}.bin`;
  doc.images=[];doc.textures=[];doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
  const textureIds=new Map();
  function texture(uri) {
    if(textureIds.has(uri))return textureIds.get(uri);
    const index=doc.images.length;doc.images.push({uri});doc.textures.push({source:index,sampler:0});textureIds.set(uri,index);return index;
  }
  for(const material of doc.materials) {
    const pbr=material.pbrMetallicRoughness,source=finishes[material.name][3];
    if(material.name==='heritage_linen') {
      const base='../GothicBed_01/textures/GothicBed_01_';
      pbr.baseColorTexture={index:texture(`${base}diff_1k.jpg`)};pbr.metallicRoughnessTexture={index:texture(`${base}arm_1k.jpg`)};
      material.normalTexture={index:texture(`${base}nor_gl_1k.jpg`),scale:.8};continue;
    }
    if(!source)continue;
    if(source.startsWith('floor:')) {
      // Reuse the already licensed 2K timber scans without duplicating bytes.
      const base=`../../flooring/${source.slice(6)}/`;
      pbr.baseColorTexture={index:texture(`${base}color.jpg`)};pbr.metallicRoughnessTexture={index:texture(`${base}roughness.jpg`)};
      material.normalTexture={index:texture(`${base}normal.jpg`),scale:.18};pbr.metallicFactor=0;continue;
    }
    // Scanned grain for wood/stone; neutral constant dye plus scanned relief
    // keeps linen/leather colours coherent rather than tinting source paint.
    const extension=source==='planscape_brushed_metal'?'png':'jpg';
    if(['oak','walnut','cane','stone'].includes(material.name))pbr.baseColorTexture={index:texture(`../materials/${source}/diffuse.${extension}`)};
    pbr.metallicRoughnessTexture={index:texture(`../materials/${source}/arm.${extension}`)};
    material.normalTexture={index:texture(`../materials/${source}/normal.${extension}`),scale:material.name==='stone'?.15:material.name==='steel'?.20:.45};
    material.occlusionTexture={index:texture(`../materials/${source}/arm.${extension}`),strength:.35};
    if(material.name!=='steel')pbr.metallicFactor=0;
  }
  const derivedFrom=asset.family==='Beds'?{source:'https://polyhaven.com/a/GothicBed_01',author:'Kirill Sannikov',component:'Complete connected folded linen, original UVs',license:'CC0-1.0'}:undefined;
  doc.asset.extras={author:'PlanScape',license:'CC0-1.0',collection:'Residential furniture 2026-10',front:'-Z',nativeBoundsMm,
    staticPose:true,components,draws:combined.children.length,...(derivedFrom?{derivedFrom,bedding:{selection:sourceLinen.userData.selection,componentTriangleCounts:sourceLinen.userData.componentTriangleCounts}}:{})};
  const json=Buffer.from(JSON.stringify(doc)),dir=path.join(root,asset.assetId);await mkdir(dir,{recursive:true});
  await writeFile(path.join(dir,`${asset.assetId}.bin`),binary);await writeFile(path.join(dir,`${asset.assetId}_1k.gltf`),json);
  const files=[[`${asset.assetId}/${asset.assetId}.bin`,binary],[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([name,data])=>({path:name,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));
  const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original detailed furniture authoring',...(derivedFrom?{'Kirill Sannikov':'Source folded linen'}:{})},...(derivedFrom?{derivedFrom}:{}),files};
  const index=lock.assets.findIndex(row=>row.id===asset.assetId);if(index<0)lock.assets.push(record);else lock.assets[index]=record;
  console.log(JSON.stringify({kind:asset.kind,bounds:nativeBoundsMm,bytes:binary.length,draws:combined.children.length}));
}
await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');
