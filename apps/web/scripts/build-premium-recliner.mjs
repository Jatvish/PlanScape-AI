// Deterministic offline decorative asset. Existing saved kind and bounds remain.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Box3, BufferGeometry, CatmullRomCurve3, Curve, CylinderGeometry,
  ExtrudeGeometry, Float32BufferAttribute, Group, LatheGeometry, Mesh,
  MeshPhysicalMaterial, Path, Shape, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PREMIUM_RECLINERS } from '../src/interiors/premiumRecliners.ts';

const root = fileURLToPath(new URL('../public/assets/realism/', import.meta.url));
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(value => { this.result = value; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(value => { this.result = `data:application/octet-stream;base64,${Buffer.from(value).toString('base64')}`; this.onloadend?.(); }); }
};
const materials = {
  leather: new MeshPhysicalMaterial({ name: 'graphite_grained_leather', color: '#41444a', roughness: .66, clearcoat: .06, clearcoatRoughness: .62 }),
  side: new MeshPhysicalMaterial({ name: 'charcoal_leather_shell', color: '#303338', roughness: .72 }),
  welt: new MeshPhysicalMaterial({ name: 'tonal_attached_leather_welt', color: '#35383d', roughness: .76 }),
  metal: new MeshPhysicalMaterial({ name: 'blackened_steel_mechanism', color: '#171b20', metalness: .8, roughness: .42 }),
  control: new MeshPhysicalMaterial({ name: 'satin_metal_controls', color: '#7e858d', metalness: .9, roughness: .38 }),
  well: new MeshPhysicalMaterial({ name: 'anodised_cup_wells', color: '#15191d', metalness: .65, roughness: .5 }),
  rubber: new MeshPhysicalMaterial({ name: 'rubber_floor_glides', color: '#151615', roughness: .9 }),
};
function mesh(parent, name, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const item = new Mesh(geometry, materials[material]); item.name = name;
  item.position.set(...position); item.rotation.set(...rotation); parent.add(item); return item;
}
function box(parent, name, w, h, d, position, material, radius = .02, rotation = [0, 0, 0]) {
  return mesh(parent, name, mergeVertices(new RoundedBoxGeometry(w, h, d, 5, Math.min(radius, h * .45, w * .45, d * .45))), material, position, rotation);
}
function linkage(parent, name, points, radius) {
  return mesh(parent, name, new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p))), 40, radius, 8), 'metal');
}

// Mesh and seam use the SAME rounded, inflated surface. A bounding-rectangle
// seam floats away from bevelled corners; this one is slightly embedded.
function cushionSurface(p, sizes, radius, loft, channels) {
  const inner = sizes.map(size => size / 2 - radius);
  const core = p.map((v, k) => Math.max(-inner[k], Math.min(inner[k], v)));
  const normal = new Vector3(...p.map((v, k) => v - core[k])).normalize();
  const rounded = core.map((v, k) => v + normal.getComponent(k) * radius);
  const [x, y, z] = rounded, [w, h, d] = sizes;
  const fx = Math.max(0, 1 - (2 * x / w) ** 2), fy = Math.max(0, 1 - (2 * y / h) ** 2);
  const front = Math.max(0, -z / (d / 2));
  const grooves = channels ? .003 * Math.exp(-((y / (h * .40)) ** 8)) *
    (Math.exp(-(((x - .085) / .008) ** 2)) + Math.exp(-(((x + .085) / .008) ** 2))) : 0;
  rounded[2] -= front * fx * fy * (loft - grooves);
  return { point: new Vector3(...rounded), normal };
}
function surfaceCoordinates(size, radius) {
  const half = size / 2, inner = half - radius, coordinates = [];
  // Extra samples at shoulders keep curves smooth without a dense flat centre.
  for (let i = 0; i <= 4; i++) coordinates.push(-half + radius * i / 4);
  for (let i = 1; i <= 6; i++) coordinates.push(-inner + 2 * inner * i / 6);
  for (let i = 1; i <= 4; i++) coordinates.push(inner + radius * i / 4);
  return coordinates;
}
const cushionCache = new Map();
function cushionGeometry(sizes, radius, loft, channels) {
  const key = JSON.stringify([sizes, radius, loft, channels]);
  if (cushionCache.has(key)) return cushionCache.get(key);
  const positions = [], normals = [], uvs = [], indices = [];
  const coordinates = sizes.map(size => surfaceCoordinates(size, radius));
  for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    const ca = coordinates[a], cb = coordinates[b], first = positions.length / 3;
    for (let j = 0; j < cb.length; j++) for (let i = 0; i < ca.length; i++) {
      const p = [0, 0, 0]; p[axis] = sign * sizes[axis] / 2; p[a] = ca[i]; p[b] = cb[j];
      const surface = cushionSurface(p, sizes, radius, loft, channels);
      positions.push(...surface.point.toArray()); normals.push(...surface.normal.toArray());
      uvs.push(p[a] / .16, p[b] / .16);
      if (i + 1 < ca.length && j + 1 < cb.length) {
        const q = first + j * ca.length + i, next = q + ca.length;
        if (sign > 0) indices.push(q, q + 1, next, q + 1, next + 1, next);
        else indices.push(q, next, q + 1, q + 1, next, next + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2)); geometry.setIndex(indices);
  cushionCache.set(key, geometry); return geometry;
}
function roundedPerimeter(w, h, r, t) {
  const x = w / 2 - r, y = h / 2 - r, arc = r * Math.PI / 2;
  const segments = [
    { length: arc, arc: [x, y, 0] }, { length: 2 * x, line: [[x, h / 2], [-x, h / 2]] },
    { length: arc, arc: [-x, y, Math.PI / 2] }, { length: 2 * y, line: [[-w / 2, y], [-w / 2, -y]] },
    { length: arc, arc: [-x, -y, Math.PI] }, { length: 2 * x, line: [[-x, -h / 2], [x, -h / 2]] },
    { length: arc, arc: [x, -y, 3 * Math.PI / 2] }, { length: 2 * y, line: [[w / 2, -y], [w / 2, y]] },
  ];
  let distance = (t % 1) * segments.reduce((sum, segment) => sum + segment.length, 0);
  for (const segment of segments) {
    if (distance <= segment.length) {
      const f = distance / segment.length;
      if (segment.arc) { const [cx, cy, start] = segment.arc, angle = start + f * Math.PI / 2; return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)]; }
      const [p, q] = segment.line; return p.map((v, k) => v + (q[k] - v) * f);
    }
    distance -= segment.length;
  }
  return [w / 2, y];
}
class SurfaceWelt extends Curve {
  constructor(sizes, radius, loft, channels) { super(); this.sizes = sizes; this.radius = radius; this.loft = loft; this.channels = channels; }
  sample(t) {
    const [w, h, d] = this.sizes;
    const [x, y] = roundedPerimeter(w - .009, h - .009, Math.min(this.radius, w * .22, h * .22), t);
    return cushionSurface([x, y, -d / 2], this.sizes, this.radius, this.loft, this.channels);
  }
  getPoint(t, target = new Vector3()) { const surface = this.sample(t); return target.copy(surface.point).addScaledVector(surface.normal, -.0004); }
}
function upholstery(parent, name, w, h, d, position, rotation = [0, 0, 0], { radius = .05, loft = .018, channels = false, material = 'leather', piping = true } = {}) {
  const group = new Group(); group.name = name; group.position.set(...position); group.rotation.set(...rotation); parent.add(group);
  const sizes = [w, h, d], r = Math.min(radius, w * .4, h * .4, d * .45);
  mesh(group, `${name}_leather`, cushionGeometry(sizes, r, loft, channels), material);
  if (piping) {
    const curve = new SurfaceWelt(sizes, r, loft, channels);
    const welt = mesh(group, `${name}_attached_welt`, new TubeGeometry(curve, 96, .00145, 5, true), 'welt');
    // Export contact samples for geometric regression tests, not runtime state.
    welt.userData = { surfaceOwner: `${name}_leather`, attachmentSamples: Array.from({ length: 32 }, (_, i) => ({ point: curve.getPoint(i / 32).toArray(), normal: curve.sample(i / 32).normal.toArray() })) };
  }
  return group;
}
function roundedShape(w, d, r) {
  const shape = new Shape(), x = w / 2, z = d / 2;
  shape.moveTo(x, -z + r); shape.lineTo(x, z - r); shape.quadraticCurveTo(x, z, x - r, z);
  shape.lineTo(-x + r, z); shape.quadraticCurveTo(-x, z, -x, z - r);
  shape.lineTo(-x, -z + r); shape.quadraticCurveTo(-x, -z, -x + r, -z);
  shape.lineTo(x - r, -z); shape.quadraticCurveTo(x, -z, x, -z + r); shape.closePath(); return shape;
}

const asset = PREMIUM_RECLINERS[0], g = new Group(); g.name = asset.label;
box(g, 'recessed_cinema_plinth', .84, .15, .78, [0, .095, .03], 'metal', .035);
box(g, 'upholstered_lower_body', .90, .21, .80, [0, .235, .03], 'side', .055);
box(g, 'soft_front_kick_panel', .68, .15, .13, [0, .28, -.36], 'side', .032);
for (const x of [-.36, .36]) for (const z of [-.27, .33]) box(g, 'protective_floor_glide', .07, .02, .09, [x, .01, z], 'rubber', .006);
upholstery(g, 'deep_cinema_seat', .66, .72, .15, [0, .429, -.06], [Math.PI / 2, 0, 0], { loft: .026 });
const back = upholstery(g, 'reclining_back_shell', .72, .71, .135, [0, .728, .32], [.265, 0, 0], { radius: .052, loft: .006, material: 'side', piping: false });
upholstery(back, 'channelled_back_cushion', .435, .39, .105, [0, .027, -.077], [0, 0, 0], { radius: .044, loft: .025, channels: true });
for (const [side, x] of [['left', -.284], ['right', .284]]) upholstery(back, `${side}_shoulder_bolster`, .145, .515, .13, [x, .055, -.072], [0, Math.sign(x) * .09, Math.sign(x) * .04], { radius: .048, loft: .015 });
upholstery(back, 'sculpted_headrest', .59, .175, .155, [0, .288, -.101], [0, 0, 0], { radius: .06, loft: .023 });
upholstery(back, 'lumbar_support', .56, .155, .13, [0, -.208, -.113], [0, 0, 0], { radius: .045, loft: .027 });
const deck = roundedShape(.188, .78, .042), hole = new Path();
hole.absarc(0, .27, .069, 0, Math.PI * 2, true); deck.holes.push(hole);
const armDeck = new ExtrudeGeometry(deck, { depth: .104, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 3, curveSegments: 16 });
const deckUv = armDeck.attributes.uv; for (let i = 0; i < deckUv.count; i++) deckUv.setXY(i, deckUv.getX(i) / .16, deckUv.getY(i) / .16);
const sharedDeck = mergeVertices(armDeck);
const cupProfile = [[0, .535], [.045, .535], [.051, .545], [.058, .613], [.061, .628], [.070, .628], [.074, .621], [.070, .607], [.065, .540], [.059, .530], [0, .530]];
const cupWell = new LatheGeometry(cupProfile.map(p => new Vector2(...p)), 64);
const cupRim = new TorusGeometry(.065, .0032, 8, 64), cupBottom = new CylinderGeometry(.044, .044, .002, 48);
for (const [side, x] of [['left', -.401], ['right', .401]]) {
  upholstery(g, `${side}_arm_body`, .192, .285, .78, [x, .381, .024], [0, 0, 0], { radius: .06, loft: .004, material: 'side', piping: false });
  mesh(g, `${side}_arm_deck_with_cup_opening`, sharedDeck, 'side', [x, .516, .024], [-Math.PI / 2, 0, 0]);
  upholstery(g, `${side}_soft_arm_pad`, .188, .415, .092, [x, .635, .13], [Math.PI / 2, 0, 0], { radius: .038, loft: .015 });
  const cupZ = .024 - .27;
  mesh(g, `${side}_recessed_cup_well`, cupWell, 'well', [x, 0, cupZ]);
  mesh(g, `${side}_cup_rim`, cupRim, 'control', [x, .629, cupZ], [Math.PI / 2, 0, 0]);
  mesh(g, `${side}_cup_bottom_insert`, cupBottom, 'rubber', [x, .537, cupZ]);
}
upholstery(g, 'extended_calf_support', .66, .405, .115, [0, .386, -.638], [Math.PI / 2 + .085, 0, 0], { radius: .047, loft: .022 });
upholstery(g, 'rounded_footrest_return', .64, .115, .098, [0, .34, -.821], [.18, 0, 0], { radius: .035, loft: .009, material: 'side' });
for (const [side, x] of [['left', -.25], ['right', .25]]) {
  linkage(g, `${side}_primary_linkage`, [[x, .19, -.27], [x, .28, -.49], [x, .322, -.71]], .011);
  linkage(g, `${side}_secondary_linkage`, [[x, .235, -.28], [x, .21, -.46], [x, .327, -.69]], .008);
  for (const [i, [y, z]] of [[.19, -.27], [.28, -.49], [.322, -.71]].entries()) mesh(g, `${side}_hinge_pin_${i}`, new CylinderGeometry(.014, .014, .023, 20), 'control', [x, y, z], [0, 0, Math.PI / 2]);
}
box(g, 'calf_support_crossbar', .52, .026, .026, [0, .322, -.70], 'metal', .006);
box(g, 'flush_side_control_panel', .008, .07, .112, [.498, .442, -.10], 'metal', .018);
for (const [i, z] of [-.13, -.073].entries()) mesh(g, `recline_control_button_${i}`, new CylinderGeometry(.012, .012, .005, 24), 'control', [.504, .449, z], [0, 0, Math.PI / 2]);
box(g, 'side_usb_socket', .006, .009, .020, [.505, .423, -.100], 'rubber', .002);

// Canonical furniture dimensions are unchanged; old placements retain bounds.
const original = new Box3().setFromObject(g, true), size = original.getSize(new Vector3());
g.scale.set(asset.width / 1000 / size.x, asset.height / 1000 / size.y, asset.depth / 1000 / size.z);
const doc = await new GLTFExporter().parseAsync(g, { binary: false, onlyVisible: true });
const bytes = Buffer.from(doc.buffers[0].uri.split(',')[1], 'base64');
const binaryName = `${asset.assetId}_cinema2.bin`; doc.buffers[0].uri = binaryName;
doc.images = []; doc.textures = []; doc.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
for (const channel of ['diffuse', 'arm', 'normal']) { const index = doc.images.length; doc.images.push({ uri: `../materials/leather_white/${channel}.jpg` }); doc.textures.push({ source: index, sampler: 0 }); }
for (const material of doc.materials) if (['graphite_grained_leather', 'charcoal_leather_shell'].includes(material.name)) {
  material.pbrMetallicRoughness.baseColorTexture = { index: 0 };
  material.pbrMetallicRoughness.metallicRoughnessTexture = { index: 1 };
  material.normalTexture = { index: 2, scale: .24 }; material.occlusionTexture = { index: 1, strength: .22 };
}
doc.asset.extras = { author: 'PlanScape', license: 'CC0-1.0', revision: 'cinema2', nativeBoundsMm: { width: asset.width, depth: asset.depth, height: asset.height }, front: '-Z', pose: 'fixed cinema lounge position', features: asset.detail, leatherRepeatMm: 160 };
const dir = path.join(root, asset.assetId); await mkdir(dir, { recursive: true }); await writeFile(path.join(dir, binaryName), bytes);
const json = Buffer.from(JSON.stringify(doc)); await writeFile(path.join(dir, `${asset.assetId}_1k.gltf`), json);
const lock = JSON.parse(await readFile(path.join(root, 'asset-lock.json'), 'utf8'));
const files = [[`${asset.assetId}/${binaryName}`, bytes], [`${asset.assetId}/${asset.assetId}_1k.gltf`, json]].map(([relative, data]) => ({ path: relative, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), source: `planscape:authored/${asset.kind}` }));
const record = { id: asset.assetId, license: 'CC0-1.0', source: `planscape:authored/${asset.kind}`, authors: { PlanScape: 'Original cinema recliner geometry' }, files };
const index = lock.assets.findIndex(entry => entry.id === asset.assetId); if (index < 0) lock.assets.push(record); else lock.assets[index] = record;
await writeFile(path.join(root, 'asset-lock.json'), JSON.stringify(lock, null, 2) + '\n');
console.log(`${asset.label}: ${(bytes.length / 1024).toFixed(0)} KiB`);
