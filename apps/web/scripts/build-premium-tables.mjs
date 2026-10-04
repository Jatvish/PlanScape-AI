// Offline mesh authoring: exports to the established detailed-interior adapter.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Box3, BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Group, Mesh, MeshPhysicalMaterial, Shape, TubeGeometry,
  Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { PREMIUM_TABLES } from '../src/interiors/premiumTables.ts';

const root = fileURLToPath(new URL('../public/assets/realism/', import.meta.url));
const flooring = fileURLToPath(new URL('../public/assets/flooring/', import.meta.url));
const lock = JSON.parse(await readFile(path.join(root, 'asset-lock.json'), 'utf8'));
const sourceLock = JSON.parse(await readFile(path.join(flooring, 'asset-lock.json'), 'utf8'));
// Optional explicit Sharp module path supports a bundled authoring runtime.
// Runtime furniture loading has no image-processing dependency.
const sharpPath = process.argv.find(arg => arg.startsWith('--sharp-module='))?.split('=').slice(1).join('=');
const { default: sharp } = await import(sharpPath ? pathToFileURL(sharpPath).href : 'sharp');
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(value => { this.result = value; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(value => { this.result = `data:application/octet-stream;base64,${Buffer.from(value).toString('base64')}`; this.onloadend?.(); }); }
};

// Reuse licensed local continuous stone maps; tiled stone maps would create
// artificial grout joints across a manufactured tabletop.
for (const id of ['Marble012', 'Marble021']) {
  const directory = path.join(root, 'table-surfaces', id);
  await mkdir(directory, { recursive: true });
  const files = [];
  for (const channel of ['color', 'normal', 'roughness']) {
    const source = path.join(flooring, id, `${channel}.jpg`);
    const relative = `table-surfaces/${id}/${channel}.jpg`;
    const resolution = channel === 'color' ? 1024 : 512;
    const bytes = await sharp(source).resize(resolution,resolution).jpeg({quality:85}).toBuffer();
    await writeFile(path.join(root, relative), bytes);
    files.push({ path: relative, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), source: sourceLock.assets.find(asset => asset.id === id).source });
  }
  const record = { id: `table_surface_${id}`, license: 'CC0-1.0', source: sourceLock.assets.find(asset => asset.id === id).source, authors: { ambientCG: 'Continuous PBR stone surface' }, files };
  const index = lock.assets.findIndex(asset => asset.id === record.id);
  if (index < 0) lock.assets.push(record); else lock.assets[index] = record;
}

function material(name, color, roughness, metalness = 0, extra = {}) {
  return new MeshPhysicalMaterial({ name, color, roughness, metalness, ...extra });
}
const materials = {
  grey: material('grey_veined_marble', '#a7adb5', .32, 0, { clearcoat: .24, clearcoatRoughness: .18 }),
  cream: material('cream_veined_marble', '#f0dfbf', .3, 0, { clearcoat: .22, clearcoatRoughness: .2 }),
  walnut: material('satin_walnut', '#70533a', .43, 0, { clearcoat: .12, clearcoatRoughness: .4 }),
  bronze: material('brushed_bronze', '#8a7759', .32, .88),
  steel: material('satin_stainless_steel', '#bfc6cd', .23, .98),
  gunmetal: material('gunmetal_shadow_reveal', '#242a2e', .32, .75),
  shadow: material('drawer_shadow_gap', '#151511', .78),
  rubber: material('mounting_pad', '#343535', .8),
  glass: material('clear_polished_glass', '#f5fcff', .035, 0, { transmission: 1, thickness: .014, ior: 1.52, attenuationColor: '#d8ece8', attenuationDistance: 1.8, clearcoat: 1, clearcoatRoughness: .02 }),
};
const geometryCache = new Map();
function cached(key, create) {
  if(!geometryCache.has(key)) geometryCache.set(key,create());
  return geometryCache.get(key);
}
function mesh(g, name, geometry, mat, position = [0,0,0], rotation = [0,0,0]) {
  const node = new Mesh(geometry, materials[mat]); node.name = name;
  node.position.set(...position); node.rotation.set(...rotation); g.add(node); return node;
}
function box(g, name, w, h, d, position, mat, radius = .012) {
  return mesh(g, name, cached(`box:${w}:${h}:${d}:${radius}`,()=>new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, h * .45, w * .45, d * .45))), mat, position);
}
function cylinder(g, name, radius, height, position, mat) {
  return mesh(g, name, cached(`cylinder:${radius}:${height}`,()=>new CylinderGeometry(radius, radius, height, 48)), mat, position);
}
function tube(g, name, points, radius, mat) {
  return mesh(g, name, new TubeGeometry(new CatmullRomCurve3(points.map(point => new Vector3(...point))), 64, radius, 12, false), mat);
}
function roundedShape(w, d, r) {
  const s = new Shape();
  s.moveTo(-w/2+r,-d/2); s.lineTo(w/2-r,-d/2); s.quadraticCurveTo(w/2,-d/2,w/2,-d/2+r);
  s.lineTo(w/2,d/2-r); s.quadraticCurveTo(w/2,d/2,w/2-r,d/2); s.lineTo(-w/2+r,d/2);
  s.quadraticCurveTo(-w/2,d/2,-w/2,d/2-r); s.lineTo(-w/2,-d/2+r); s.quadraticCurveTo(-w/2,-d/2,-w/2+r,-d/2);
  return s;
}
function slab(g, name, w, d, h, y, mat, radius, oval = false) {
  const bevel = Math.min(.005, h/4), shape = oval ? new Shape() : roundedShape(w-2*bevel,d-2*bevel,radius-bevel);
  if (oval) shape.absellipse(0,0,w/2-bevel,d/2-bevel,0,Math.PI*2,false,0);
  const geometry = new ExtrudeGeometry(shape, { depth: h-2*bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, steps: 1, curveSegments: oval ? 48 : 16 });
  geometry.rotateX(-Math.PI/2); geometry.translate(0,y-h/2+bevel,0);
  const p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv;
  for(let i=0;i<p.count;i++) {
    if(Math.abs(n.getY(i))>.65) uv.setXY(i,.5+p.getX(i)/w,.5+p.getZ(i)/d);
    else uv.setXY(i,.5+p.getX(i)/w,.5+p.getZ(i)/d+(p.getY(i)-y)/d);
  }
  return mesh(g,name,geometry,mat);
}
// Continuous fluted profile with indexed triangles and a closed end at each side.
function pedestal(g, name, profile, x, z, mat, sx = 1, sz = 1, flutes = 36) {
  const key=`pedestal:${JSON.stringify(profile)}:${sx}:${sz}:${flutes}`;
  if(geometryCache.has(key)) return mesh(g,name,geometryCache.get(key),mat,[x,0,z]);
  const positions=[],uv=[],indices=[],segments=192;
  for(let row=0;row<profile.length;row++) {
    const [y,r]=profile[row];
    for(let i=0;i<=segments;i++) {
      const angle=i/segments*Math.PI*2,relief=r===0?0:.004*(.5+.5*Math.cos(angle*flutes));
      positions.push((r+relief)*Math.cos(angle)*sx,y,(r+relief)*Math.sin(angle)*sz);
      uv.push(i/segments*2,y);
      if(row<profile.length-1&&i<segments) { const a=row*(segments+1)+i,b=a+segments+1; indices.push(a,b,a+1,a+1,b,b+1); }
    }
  }
  const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  geometryCache.set(key,geometry);
  return mesh(g,name,geometry,mat,[x,0,z]);
}
function dining(g, kind) {
  if(kind==='premium_grey_marble_dining') {
    slab(g,'rectangular_marble_slab',2.2,1.05,.034,.743,'grey',.025);
    slab(g,'recessed_under_top_reveal',2.10,.96,.016,.718,'gunmetal',.025);
    for(const x of [-.90,.90]) for(const z of [-.34,.34]) {
      const leg=new Group();leg.name='dining_leg';leg.position.set(x,0,z);g.add(leg);
      cylinder(leg,'inset_gunmetal_foot',.044,.022,[0,.011,0],'gunmetal');
      pedestal(leg,'tapered_fluted_stone_leg',[[.022,0],[.022,.047],[.04,.049],[.68,.066],[.71,.068],[.71,0]],0,0,'grey',1,1,20);
      box(leg,'concealed_leg_plate',.15,.012,.15,[0,.708,0],'gunmetal',.015);
    }
    for(const z of [-.34,.34])box(g,'recessed_long_apron',1.82,.055,.025,[0,.680,z],'gunmetal');
    for(const x of [-.90,.90])box(g,'recessed_end_apron',.025,.055,.68,[x,.680,0],'gunmetal');
  } else if(kind==='premium_cream_marble_dining') {
    slab(g,'rectangular_cream_marble_slab',2.4,1.1,.04,.740,'cream',.025);
    slab(g,'walnut_under_top_edge',2.30,1.0,.016,.712,'walnut',.025);
    for(const x of [-1,1]) for(const z of [-.36,.36]) {
      const leg=new Group();leg.name='dining_leg';leg.position.set(x,0,z);g.add(leg);
      box(leg,'bronze_leg_sole',.066,.025,.066,[0,.0125,0],'bronze',.005);
      pedestal(leg,'tapered_walnut_leg',[[.025,0],[.025,.044],[.05,.045],[.66,.065],[.704,.068],[.704,0]],0,0,'walnut',1,1,0);
    }
    for(const z of [-.36,.36])box(g,'walnut_long_apron',2.02,.07,.035,[0,.666,z],'walnut');
    for(const x of [-1,1])box(g,'walnut_end_apron',.035,.07,.72,[x,.666,0],'walnut');
  } else {
    slab(g,'polished_bevel_clear_glass',2.2,1,.014,.753,'glass',.13);
    for(const x of [-.67,.67]) {
      tube(g,'swept_steel_trestle',[[x,.714,-.32],[x,.61,-.28],[x,.25,-.12],[x,.09,0],[x,.25,.12],[x,.61,.28],[x,.714,.32]],.038,'steel');
      box(g,'steel_floor_crossbar',.18,.03,.75,[x,.023,0],'steel',.014);
      for(const z of [-.32,.32]) {
        cylinder(g,'glass_mounting_disc',.058,.012,[x,.735,z],'steel');
        cylinder(g,'glass_isolation_pad',.053,.004,[x,.743,z],'rubber');
        for(const dx of [-.026,.026]) {
          cylinder(g,'mounting_screw',.005,.001,[x+dx,.742,z],'gunmetal');
          box(g,'screw_slot',.006,.001,.001,[x+dx,.7428,z],'steel',.0003);
        }
      }
      for(const z of [-.32,.32]) box(g,'floor_protection_pad',.10,.008,.08,[x,.004,z],'rubber',.006);
    }
    tube(g,'longitudinal_stabilizer',[[-.67,.20,0],[0,.20,0],[.67,.20,0]],.021,'steel');
  }
}
function bedside(g,kind) {
  if(kind==='premium_walnut_bedside') {
    slab(g,'cream_stone_top',.58,.44,.024,.568,'cream',.08);
    box(g,'rounded_walnut_carcass',.562,.453,.424,[0,.3245,0],'walnut',.057);
    // A recessed dark field makes the drawer reveals actual geometry.
    box(g,'recessed_drawer_shadow',.459,.394,.006,[0,.331,-.212],'shadow',.025);
    for(const y of [.224,.430]) {
      box(g,'rounded_drawer_front',.466,.188,.028,[0,y,-.208],'walnut',.022);
      for(let i=0;i<31;i++) {
        const x=-.216+i*.0144;
        cylinder(g,'carved_drawer_reed',.0035,.15,[x,y,-.222],'walnut');
      }
      box(g,'pull_recess',.146,.019,.003,[0,y+.058,-.226],'shadow',.006);
      box(g,'bronze_inset_pull',.133,.009,.014,[0,y+.057,-.230],'bronze',.003);
    }
    for(const x of [-.205,.205])for(const z of [-.14,.14]) {
      cylinder(g,'bronze_recessed_leg',.017,.098,[x,.049,z],'bronze');
      cylinder(g,'floor_glide',.015,.004,[x,.002,z],'rubber');
    }
    box(g,'top_shadow_reveal',.535,.006,.395,[0,.553,0],'gunmetal',.045);
  } else {
    slab(g,'round_marble_tabletop',.52,.52,.03,.535,'grey',.25,true);
    slab(g,'top_under_edge',.46,.46,.008,.516,'gunmetal',.22,true);
    cylinder(g,'recessed_pedestal_sole',.173,.02,[0,.01,0],'gunmetal');
    pedestal(g,'hourglass_fluted_stone',[[.02,0],[.02,.19],[.04,.193],[.10,.18],[.18,.142],[.26,.119],[.32,.12],[.39,.15],[.46,.183],[.508,.189],[.512,0]],0,0,'grey',1,1,32);
  }
}

for(const asset of PREMIUM_TABLES) {
  const group=new Group();group.name=asset.label;
  asset.kind.includes('_dining')?dining(group,asset.kind):bedside(group,asset.kind);
  const bounds=new Box3().setFromObject(group,true),size=bounds.getSize(new Vector3());
  const nativeBoundsMm={width:Math.round(size.x*1000),depth:Math.round(size.z*1000),height:Math.round(size.y*1000)};
  for(const axis of ['width','depth','height']) if(Math.abs(nativeBoundsMm[axis]-asset[axis])>1)throw new Error(`${asset.kind}: incorrect ${axis} ${nativeBoundsMm[axis]}`);
  const doc=await new GLTFExporter().parseAsync(group,{binary:false,onlyVisible:true});
  const bytes=Buffer.from(doc.buffers[0].uri.split(',')[1],'base64');doc.buffers[0].uri=`${asset.assetId}.bin`;
  doc.images=[];doc.textures=[];doc.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
  const textures=new Map();
  function texture(uri) { if(textures.has(uri))return textures.get(uri);const index=doc.images.length;doc.images.push({uri});doc.textures.push({source:index,sampler:0});textures.set(uri,index);return index; }
  for(const m of doc.materials) {
    const source=m.name==='grey_veined_marble'?'Marble012':m.name==='cream_veined_marble'?'Marble021':null;
    if(source) {
      const base=`../table-surfaces/${source}/`;
      m.pbrMetallicRoughness.baseColorTexture={index:texture(`${base}color.jpg`)};
      m.pbrMetallicRoughness.metallicRoughnessTexture={index:texture(`${base}roughness.jpg`)};
      m.normalTexture={index:texture(`${base}normal.jpg`),scale:.08};
    } else if(m.name==='satin_walnut') {
      const base='../materials/fine_grained_wood/';
      m.pbrMetallicRoughness.baseColorTexture={index:texture(`${base}diffuse.jpg`)};
      m.pbrMetallicRoughness.metallicRoughnessTexture={index:texture(`${base}arm.jpg`)};
      m.normalTexture={index:texture(`${base}normal.jpg`),scale:.25};
    }
  }
  doc.asset.extras={author:'PlanScape',license:'CC0-1.0',collection:'Premium dining and bedside tables',nativeBoundsMm,front:'-Z',dimensions:'Authored design bounds; not manufacturer specifications',features:asset.detail};
  const dir=path.join(root,asset.assetId);await mkdir(dir,{recursive:true});
  await writeFile(path.join(dir,`${asset.assetId}.bin`),bytes);
  const json=Buffer.from(JSON.stringify(doc));await writeFile(path.join(dir,`${asset.assetId}_1k.gltf`),json);
  const files=[[`${asset.assetId}/${asset.assetId}.bin`,bytes],[`${asset.assetId}/${asset.assetId}_1k.gltf`,json]].map(([relative,data])=>({path:relative,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:`planscape:authored/${asset.kind}`}));
  const record={id:asset.assetId,license:'CC0-1.0',source:`planscape:authored/${asset.kind}`,authors:{PlanScape:'Original furniture mesh'},files};
  const index=lock.assets.findIndex(item=>item.id===asset.assetId);if(index<0)lock.assets.push(record);else lock.assets[index]=record;
  console.log(`${asset.label}: ${JSON.stringify(nativeBoundsMm)}, ${(bytes.length/1024).toFixed(0)} KiB`);
}
await writeFile(path.join(root,'asset-lock.json'),JSON.stringify(lock,null,2)+'\n');
