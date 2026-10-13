import {
  BoxGeometry, CylinderGeometry, DataTexture, ExtrudeGeometry, Group,
  CatmullRomCurve3, InstancedMesh, LatheGeometry, Mesh, MeshPhysicalMaterial, Object3D, RepeatWrapping, RGBAFormat,
  Shape, SphereGeometry, SRGBColorSpace, Texture, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import type { CeilingFeatureId } from './ceilingTypes';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const DETAILED_FALSE_CEILINGS = ['atelier-cove', 'heritage-coffers', 'walnut-slat-island', 'oval-cove'] as const;
export const DETAILED_FANS = ['three-blade-fan', 'four-blade-fan', 'palm-leaf-fan', 'fandelier'] as const;
export const DETAILED_CHANDELIERS = ['beaumont-crystal', 'veneto-glass', 'alabaster-linear', 'camellia-petal'] as const;
export function isDetailedCeiling(id: CeilingFeatureId): boolean {
  return [...DETAILED_FALSE_CEILINGS, ...DETAILED_FANS, ...DETAILED_CHANDELIERS].some((value) => value === id);
}

interface WoodMaps { readonly color: Texture; readonly normal: Texture; readonly arm: Texture }
type Material = MeshPhysicalMaterial;

/** Decorative models in metres. The mounting plane is y=0 and all parts hang below it.
 * Room footprint and structural geometry are never changed by this factory. */
export function buildPremiumCeiling(
  id: CeilingFeatureId, width = 3.2, depth = 2.4, drop = 0.2, woodMaps?: WoodMaps,
): Group {
  if (![width, depth, drop].every(Number.isFinite) || width <= 0 || depth <= 0 || drop < 0) {
    throw new RangeError('Ceiling dimensions must be positive and the drop non-negative.');
  }
  const root = new Group(); root.name = `detailed-${id}`;
  const physicalDrop = Math.max(drop, DETAILED_CHANDELIERS.some((value) => value === id) ? 0.55 : DETAILED_FANS.some((value) => value === id) ? 0.24 : 0.09);
  root.userData = { mountingPlaneY: 0, requestedDrop: drop, physicalDrop, designId: id };
  const materials = new Map<string, Material>();
  function mat(name: string, color: string, roughness: number, metalness = 0): Material {
    const material = new MeshPhysicalMaterial({ color, roughness, metalness });
    material.name = name; materials.set(name, material); return material;
  }
  // Deterministic mineral micro-relief, shared by the plaster parts of this model.
  const reliefData = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < 128 * 128; i++) {
    const noise = ((i * 1103515245 + 12345) >>> 16) % 19;
    reliefData.set([147 + noise, 147 + noise, 147 + noise, 255], i * 4);
  }
  const relief = new DataTexture(reliefData, 128, 128, RGBAFormat);
  relief.wrapS = relief.wrapT = RepeatWrapping; relief.repeat.set(5, 5); relief.needsUpdate = true;
  relief.userData.ceilingOwned = true;
  const plaster = mat('mineral ivory plaster', '#e7e1d4', 0.86); plaster.bumpMap = relief; plaster.bumpScale = 0.0006;
  const bronze = mat('satin brushed bronze', '#8c7354', 0.32, 0.88);
  const black = mat('recessed graphite', '#161a1b', 0.63, 0.12);
  const graphite = mat('satin graphite blades', '#353e43', 0.42, 0.45);
  const walnut = mat('oiled walnut grain', '#ad9275', 0.52);
  if (woodMaps) {
    const clone = (texture: Texture) => {
      const result = texture.clone(); result.wrapS = result.wrapT = RepeatWrapping;
      result.userData = { ceilingOwned: true }; result.needsUpdate = true; return result;
    };
    walnut.map = clone(woodMaps.color); walnut.map.colorSpace = SRGBColorSpace;
    walnut.normalMap = clone(woodMaps.normal); walnut.normalScale.set(0.28, 0.28);
    walnut.roughnessMap = clone(woodMaps.arm);
  }
  const light = mat('warm opal diffuser', '#fff1d8', 0.32);
  light.emissive.set('#ffd49a'); light.emissiveIntensity = 1.7;
  const crystal = mat('faceted clear glass', '#faf5eb', 0.08);
  crystal.transmission = 0.82; crystal.thickness = 0.012; crystal.ior = 1.52;
  root.userData.ownedMaterials = [...materials.values()];
  const geometries = new Map<string, BoxGeometry | CylinderGeometry>();
  function mesh(parent: Group, geometry: Mesh['geometry'], material: Material, name: string, x = 0, y = 0, z = 0) {
    const object = new Mesh(geometry, material); object.name = name; object.position.set(x, y, z);
    object.castShadow = object.receiveShadow = material !== light && material !== crystal;
    parent.add(object); return object;
  }
  function box(parent: Group, w: number, h: number, d: number, material: Material, name: string, x = 0, y = 0, z = 0) {
    const key = `${w}:${h}:${d}`;
    if (!geometries.has(key)) geometries.set(key, new RoundedBoxGeometry(w, h, d, 2, Math.min(0.006, w * 0.15, h * 0.15, d * 0.15)));
    return mesh(parent, geometries.get(key)!, material, name, x, y, z);
  }
  function cylinder(parent: Group, radius: number, height: number, material: Material, name: string, y: number, x = 0, z = 0) {
    const key = `c:${radius}:${height}`;
    if (!geometries.has(key)) geometries.set(key, new CylinderGeometry(radius, radius, height, 48));
    return mesh(parent, geometries.get(key)!, material, name, x, y, z);
  }
  function ring(parent: Group, radius: number, tube: number, material: Material, name: string, y: number) {
    const object = mesh(parent, new TorusGeometry(radius, tube, 8, 64), material, name, 0, y);
    object.rotation.x = Math.PI / 2; return object;
  }
  function frame(w: number, d: number, breadth: number, height: number, y: number, material: Material, name: string, x = 0, z = 0) {
    box(root, w, height, breadth, material, `${name}-north`, x, y, z - d / 2 + breadth / 2);
    box(root, w, height, breadth, material, `${name}-south`, x, y, z + d / 2 - breadth / 2);
    box(root, breadth, height, Math.max(0.005, d - breadth * 2), material, `${name}-west`, x - w / 2 + breadth / 2, y, z);
    box(root, breadth, height, Math.max(0.005, d - breadth * 2), material, `${name}-east`, x + w / 2 - breadth / 2, y, z);
  }
  function downlight(x: number, z: number, y: number) {
    cylinder(root, 0.047, 0.016, bronze, 'downlight-bezel', y, x, z);
    cylinder(root, 0.036, 0.018, black, 'downlight-recess', y - 0.006, x, z);
    cylinder(root, 0.026, 0.004, light, 'downlight-lens', y - 0.017, x, z);
  }
  if (DETAILED_CHANDELIERS.some((value) => value === id)) {
    const bottom = -physicalDrop;
    const body = new Group(); body.name = 'chandelier-body'; body.position.y = bottom; root.add(body);
    cylinder(root, id === 'alabaster-linear' ? 0.09 : 0.115, 0.026, bronze, 'chandelier-ceiling-canopy', -0.013);
    const glass = mat('champagne blown glass', '#dec7a8', 0.14);
    glass.transmission = 0.72; glass.thickness = 0.018; glass.ior = 1.5;
    root.userData.ownedMaterials.push(glass);
    function curvedTube(parent: Group, points: readonly [number, number, number][], radius: number, material: Material, name: string) {
      return mesh(parent, new TubeGeometry(new CatmullRomCurve3(points.map((point) => new Vector3(...point))), 32, radius, 8, false), material, name);
    }
    function suspension(x: number, z: number, attachmentY: number) {
      const length = -attachmentY - 0.026;
      cylinder(root, 0.005, length, bronze, 'suspension-cable', (attachmentY - 0.026) / 2, x, z);
      cylinder(root, 0.012, 0.028, bronze, 'cable-gripper', attachmentY + 0.008, x, z);
    }
    function bulb(parent: Group, x: number, y: number, z: number, radius = 0.023) {
      cylinder(parent, radius * 0.65, 0.029, bronze, 'lamp-socket', y - 0.024, x, z);
      const lamp = mesh(parent, new SphereGeometry(radius, 16, 12), light, 'warm-lamp', x, y, z);
      lamp.scale.y = 1.8; return lamp;
    }
    if (id === 'beaumont-crystal') {
      const levels = [{ radius: 0.43, y: 0.41, count: 48, length: 0.15 }, { radius: 0.30, y: 0.27, count: 36, length: 0.145 }, { radius: 0.16, y: 0.135, count: 24, length: 0.125 }];
      for (const { radius, y, count, length } of levels) {
        ring(body, radius, 0.013, bronze, 'tier-crown', y);
        ring(body, radius - 0.015, 0.006, bronze, 'tier-inner-bead', y - 0.02);
        // Product-like cut prisms and separate pointed finials, not generic spheres.
        const prism = new CylinderGeometry(0.015, 0.018, length - 0.025, 6);
        const finial = new CylinderGeometry(0.018, 0, 0.026, 6);
        for (let i = 0; i < count; i++) {
          const angle = i * Math.PI * 2 / count;
          const x = Math.cos(angle) * radius; const z = Math.sin(angle) * radius;
          mesh(body, prism, crystal, 'cut-crystal-prism', x, y - length / 2, z);
          mesh(body, finial, crystal, 'pointed-crystal-finial', x, y - length + 0.005, z);
          cylinder(body, 0.003, 0.017, bronze, 'crystal-hanger', y - 0.008, x, z);
        }
        for (let i = 0; i < 6; i++) {
          const angle = i * Math.PI / 3;
          bulb(body, Math.cos(angle) * radius * 0.7, y - 0.052, Math.sin(angle) * radius * 0.7, 0.018);
        }
      }
      cylinder(body, 0.017, 0.34, bronze, 'tier-spine', 0.235);
      for (const y of [0.41, 0.27, 0.135]) for (let i = 0; i < 3; i++) {
        const radius = levels.find((level) => level.y === y)!.radius;
        const spoke = box(body, radius, 0.007, 0.01, bronze, 'tier-spoke', radius / 2, y);
        spoke.position.set(Math.cos(i * Math.PI * 2 / 3) * radius / 2, y, Math.sin(i * Math.PI * 2 / 3) * radius / 2);
        spoke.rotation.y = -i * Math.PI * 2 / 3;
      }
      for (let i = 0; i < 3; i++) {
        const angle = i * Math.PI * 2 / 3;
        // Tilted cables meet the canopy edge and the outer crown exactly.
        curvedTube(root, [[Math.cos(angle) * 0.06, -0.025, Math.sin(angle) * 0.06], [Math.cos(angle) * 0.43, bottom + 0.41, Math.sin(angle) * 0.43]], 0.003, bronze, 'tier-suspension');
      }
    } else if (id === 'veneto-glass') {
      suspension(0, 0, bottom + 0.38);
      const stemProfile = [[0, 0.17], [0.07, 0.17], [0.11, 0.22], [0.045, 0.27], [0.035, 0.39], [0, 0.39]];
      mesh(body, new LatheGeometry(stemProfile.map(([x, y]) => new Vector2(x, y)), 48), glass, 'blown-glass-central-stem');
      ring(body, 0.068, 0.008, bronze, 'central-stem-collar', 0.19);
      const shade = new LatheGeometry([[0.038, 0], [0.048, 0.022], [0.072, 0.12], [0.083, 0.15], [0.078, 0.15], [0.066, 0.119], [0.042, 0.022], [0.033, 0]].map(([x, y]) => new Vector2(x, y)), 72);
      const positions = shade.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i); const z = positions.getZ(i); const flute = 1 + 0.045 * Math.cos(Math.atan2(z, x) * 12);
        positions.setXYZ(i, x * flute, positions.getY(i), z * flute);
      }
      shade.computeVertexNormals();
      const dropProfile = [[0, -0.055], [0.012, -0.038], [0.023, 0.005], [0.010, 0.032], [0, 0.034]];
      const pendant = new LatheGeometry(dropProfile.map(([x, y]) => new Vector2(x, y)), 10);
      for (let i = 0; i < 8; i++) {
        const arm = new Group(); arm.name = `veneto-arm-${i + 1}`; arm.rotation.y = i * Math.PI / 4; body.add(arm);
        curvedTube(arm, [[0.055, 0.20, 0], [0.17, 0.10, 0], [0.30, 0.11, 0], [0.40, 0.19, 0], [0.40, 0.25, 0]], 0.016, glass, 'curved-blown-glass-arm');
        cylinder(arm, 0.046, 0.018, bronze, 'shade-holder', 0.247, 0.4);
        mesh(arm, shade, glass, 'fluted-bell-shade', 0.4, 0.253);
        bulb(arm, 0.4, 0.285, 0);
        cylinder(arm, 0.0025, 0.05, bronze, 'pendant-pin', 0.09, 0.27);
        mesh(arm, pendant, crystal, 'faceted-teardrop', 0.27, 0.035);
      }
    } else if (id === 'alabaster-linear') {
      const stone = mat('carved cloudy alabaster', '#ede2ca', 0.42);
      stone.transmission = 0.14; stone.thickness = 0.035; stone.ior = 1.48;
      const data = new Uint8Array(128 * 128 * 4);
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        const vein = Math.pow((Math.sin(x * 0.12 + Math.sin(y * 0.055) * 3) + 1) / 2, 9);
        const cloud = Math.sin(x * 0.04 + y * 0.07) * 4;
        data.set([238 - vein * 25 + cloud, 231 - vein * 28 + cloud, 215 - vein * 30 + cloud, 255], (y * 128 + x) * 4);
      }
      const map = new DataTexture(data, 128, 128, RGBAFormat); map.colorSpace = SRGBColorSpace; map.needsUpdate = true; map.userData.ceilingOwned = true;
      stone.map = map; root.userData.ownedMaterials.push(stone);
      box(body, 1.48, 0.032, 0.048, bronze, 'dining-suspension-rail', 0, 0.35);
      box(root, 0.82, 0.025, 0.12, bronze, 'linear-ceiling-plate', 0, -0.016);
      for (const x of [-0.34, 0.34]) suspension(x, 0, bottom + 0.35);
      const shade = new LatheGeometry([[0.032, 0.02], [0.073, 0.045], [0.094, 0.11], [0.085, 0.205], [0.040, 0.23], [0.029, 0.23], [0.065, 0.195], [0.074, 0.11], [0.056, 0.052], [0.024, 0.04]].map(([x, y]) => new Vector2(x, y)), 48);
      for (let i = 0; i < 6; i++) {
        const x = (i - 2.5) * 0.26;
        cylinder(body, 0.005, 0.12, bronze, 'lantern-stem', 0.29, x);
        cylinder(body, 0.045, 0.012, bronze, 'lantern-collar', 0.23, x);
        mesh(body, shade, stone, 'carved-alabaster-lantern', x, 0);
        bulb(body, x, 0.09, 0, 0.032);
        cylinder(body, 0.038, 0.009, bronze, 'lantern-bottom-finial', 0.014, x);
      }
    } else {
      suspension(0, 0, bottom + 0.31);
      cylinder(body, 0.073, 0.09, bronze, 'flower-cast-centre', 0.265);
      const petalShape = new Shape().moveTo(0.03, -0.028)
        .bezierCurveTo(0.20, -0.13, 0.40, -0.14, 0.48, 0)
        .bezierCurveTo(0.40, 0.14, 0.20, 0.13, 0.03, 0.028).closePath();
      const petal = new ExtrudeGeometry(petalShape, { depth: 0.008, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.005, bevelSegments: 3, curveSegments: 24 });
      // The petal is bent as a complete solid, keeping both surfaces and edge walls.
      const positions = petal.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i); const y = positions.getY(i); const z = positions.getZ(i);
        positions.setXYZ(i, x, 0.14 - x * 0.24 + x * x * 0.58 + y * y * 1.4 + z, y);
      }
      petal.computeVertexNormals();
      for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 10; i++) {
        const cluster = new Group(); cluster.name = `sculpted-petal-${layer}-${i}`;
        cluster.rotation.y = i * Math.PI / 5 + layer * Math.PI / 10;
        cluster.position.y = layer * 0.06; cluster.scale.setScalar(layer ? 0.73 : 1); body.add(cluster);
        mesh(cluster, petal, glass, 'curved-glass-petal');
        curvedTube(cluster, [[0.04, 0.14, 0], [0.18, 0.11, 0], [0.31, 0.15, 0]], 0.003, bronze, 'petal-support-rib');
      }
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        bulb(body, Math.cos(angle) * 0.20, 0.16, Math.sin(angle) * 0.20, 0.026);
      }
      const centre = mesh(body, new SphereGeometry(0.068, 32, 16), light, 'opal-flower-centre', 0, 0.08);
      centre.scale.y = 0.8;
    }
    return root;
  }
  if (DETAILED_FANS.some((value) => value === id)) {
    const count = id === 'three-blade-fan' ? 3 : id === 'four-blade-fan' ? 4 : 5;
    const compact = id === 'fandelier';
    const motorY = -physicalDrop + (compact ? 0.09 : 0.055);
    const rotor = new Group(); rotor.name = 'rotor'; rotor.position.y = motorY + 0.072; root.add(rotor);
    cylinder(root, 0.11, 0.025, bronze, 'ceiling-mount', -0.0125);
    const canopyProfile = [[0, 0], [0.10, 0], [0.10, -0.012], [0.092, -0.036], [0.055, -0.062], [0.035, -0.065]];
    mesh(root, new LatheGeometry(canopyProfile.map(([x, y]) => new Vector2(x, y)), 48), bronze, 'bell-canopy');
    // Embed both ends slightly in their fittings, even at the minimum physical drop.
    const rodTop = -0.061; const rodBottom = motorY + 0.067;
    cylinder(root, 0.014, rodTop - rodBottom, bronze, 'downrod', (rodTop + rodBottom) / 2);
    const profile = [[0, -0.049], [0.08, -0.049], [0.12, -0.034], [0.148, 0], [0.146, 0.035], [0.12, 0.063], [0.06, 0.074], [0, 0.074]];
    mesh(root, new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 64), id === 'four-blade-fan' ? graphite : bronze, 'sculpted-motor', 0, motorY);
    const vents = new InstancedMesh(new RoundedBoxGeometry(0.022, 0.018, 0.004, 2, 0.0006), black, 24);
    vents.name = 'motor-vents'; vents.castShadow = vents.receiveShadow = true;
    const instance = new Object3D();
    for (let i = 0; i < vents.count; i++) {
      const angle = i * Math.PI * 2 / 24;
      instance.position.set(Math.sin(angle) * 0.143, motorY + 0.015, Math.cos(angle) * 0.143);
      instance.rotation.y = angle; instance.updateMatrix(); vents.setMatrixAt(i, instance.matrix);
    }
    vents.computeBoundingBox(); vents.computeBoundingSphere(); root.add(vents);
    for (const y of [-0.021, 0.042]) ring(root, 0.14, 0.003, bronze, 'motor-machined-seam', motorY + y);
    const length = compact ? 0.23 : id === 'three-blade-fan' ? 0.57 : 0.52;
    const breadth = compact ? 0.092 : id === 'three-blade-fan' ? 0.16 : id === 'palm-leaf-fan' ? 0.20 : 0.14;
    const bladeShape = id === 'palm-leaf-fan' ? new Shape().moveTo(0.095, -0.024)
      .lineTo(0.24, -breadth * 0.46).lineTo(length + 0.07, -breadth / 2)
      .quadraticCurveTo(length + 0.16, -breadth / 2, length + 0.16, 0)
      .quadraticCurveTo(length + 0.16, breadth / 2, length + 0.07, breadth / 2)
      .lineTo(0.24, breadth * 0.46).lineTo(0.095, 0.024).closePath()
      : id === 'four-blade-fan' ? new Shape().moveTo(0.095, -0.025)
        .lineTo(length + 0.12, -breadth * 0.4).quadraticCurveTo(length + 0.15, 0, length + 0.12, breadth * 0.4)
        .lineTo(0.095, 0.025).closePath()
      : new Shape().moveTo(0.095, -breadth * 0.2)
      .bezierCurveTo(length * 0.42, -breadth * 0.45, length * 0.84, -breadth * 0.65, length + 0.12, -breadth * 0.16)
      .quadraticCurveTo(length + 0.155, breadth * 0.20, length + 0.11, breadth * 0.42)
      .bezierCurveTo(length * 0.72, breadth * 0.70, length * 0.40, breadth * 0.44, 0.095, breadth * 0.18)
      .closePath();
    const bladeGeometry = new ExtrudeGeometry(bladeShape, { depth: 0.011, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 3, curveSegments: 24 });
    bladeGeometry.rotateX(-Math.PI / 2);
    for (let i = 0; i < count; i++) {
      const arm = new Group(); arm.name = `blade-assembly-${i + 1}`; arm.rotation.y = i * Math.PI * 2 / count; rotor.add(arm);
      box(arm, 0.145, 0.018, 0.045, bronze, 'blade-root-bracket', 0.125, -0.018);
      const blade = mesh(arm, bladeGeometry, id === 'four-blade-fan' || compact ? graphite : walnut, 'sculpted-airfoil', 0, -0.007);
      blade.rotation.x = 0.18;
      for (const x of [0.11, 0.15]) {
        cylinder(arm, 0.007, 0.006, bronze, 'blade-mount-screw', -0.004, x);
        box(arm, 0.008, 0.001, 0.0015, black, 'screw-slot', x, -0.0005);
      }
    }
    if (id === 'four-blade-fan' || compact) {
      cylinder(root, compact ? 0.16 : 0.105, 0.021, light, 'opal-light-lens', -physicalDrop + 0.012);
      ring(root, compact ? 0.165 : 0.11, 0.009, bronze, 'light-bezel', -physicalDrop + 0.014);
    } else cylinder(root, 0.074, 0.013, bronze, 'lower-motor-cap', -physicalDrop + 0.008);
    if (compact) {
      const drumTop = motorY + 0.11; const drumBottom = -physicalDrop + 0.022;
      for (const y of [drumTop, drumBottom]) ring(root, 0.44, 0.012, bronze, 'drum-ring', y);
      const prism = new CylinderGeometry(0.020, 0.020, drumTop - drumBottom + 0.004, 6);
      const prisms = new InstancedMesh(prism, crystal, 44); prisms.name = 'crystal-prisms';
      instance.rotation.set(0, 0, 0);
      for (let i = 0; i < prisms.count; i++) {
        const angle = i * Math.PI * 2 / 44;
        instance.position.set(Math.sin(angle) * 0.435, (drumTop + drumBottom) / 2, Math.cos(angle) * 0.435);
        instance.updateMatrix(); prisms.setMatrixAt(i, instance.matrix);
      }
      prisms.computeBoundingBox(); prisms.computeBoundingSphere(); root.add(prisms);
      for (let i = 0; i < 4; i++) {
        const support = box(root, 0.29, 0.012, 0.014, bronze, 'cage-support', 0.285, motorY + 0.11);
        support.position.set(Math.cos(i * Math.PI / 2) * 0.285, motorY + 0.11, Math.sin(i * Math.PI / 2) * 0.285);
        support.rotation.y = -i * Math.PI / 2;
      }
    }
    root.userData.bladeCount = count;
    return root;
  }
  const bottom = -physicalDrop;
  const border = Math.min(width, depth) * 0.095;
  if (id === 'atelier-cove') {
    box(root, width, 0.025, depth, plaster, 'upper-tray', 0, -0.0125);
    frame(width, depth, border, physicalDrop - 0.02, -(physicalDrop + 0.02) / 2, plaster, 'deep-perimeter');
    frame(width - border * 1.4, depth - border * 1.4, 0.025, 0.018, bottom + 0.023, plaster, 'lower-beaded-cornice');
    frame(width - border * 2.1 - 0.045, depth - border * 2.1 - 0.045, 0.014, 0.009, bottom + 0.037, light, 'concealed-cove-led');
    frame(width - border * 2.1, depth - border * 2.1, 0.018, 0.033, bottom + 0.03, plaster, 'cove-baffle');
    for (const x of [-1, 1]) for (const z of [-1, 1]) downlight(x * (width / 2 - border / 2), z * (depth / 2 - border / 2), bottom + 0.004);
  } else if (id === 'heritage-coffers') {
    box(root, width, 0.025, depth, plaster, 'coffer-backing', 0, -0.0125);
    const cw = width / 3; const cd = depth / 3;
    for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
      const x = (col - 1) * cw; const z = (row - 1) * cd;
      frame(cw, cd, Math.min(cw, cd) * 0.10, physicalDrop * 0.8, bottom + physicalDrop * 0.4, plaster, `coffer-${row}-${col}`, x, z);
      frame(cw * 0.85, cd * 0.85, 0.028, 0.03, bottom + 0.035, plaster, 'stepped-cornice', x, z);
      frame(cw * 0.79, cd * 0.79, 0.018, 0.02, bottom + 0.065, plaster, 'inset-moulding', x, z);
      downlight(x, z, -0.045);
    }
  } else if (id === 'walnut-slat-island') {
    box(root, width, 0.025, depth, plaster, 'plaster-perimeter-backing', 0, -0.0125);
    const iw = width * 0.80; const id = depth * 0.78;
    box(root, iw, 0.026, id, black, 'acoustic-backing', 0, bottom + 0.045);
    const count = Math.min(90, Math.max(8, Math.floor(iw / 0.062)));
    const pitch = iw / count;
    for (let i = 0; i < count; i++) box(root, pitch * 0.69, 0.045, id, walnut, 'solid-walnut-slat', -iw / 2 + pitch * (i + 0.5), bottom + 0.023);
    for (const x of [-iw * 0.24, iw * 0.24]) {
      box(root, 0.025, 0.007, id * 0.75, bronze, 'linear-light-channel', x, bottom - 0.004);
      box(root, 0.012, 0.006, id * 0.74, light, 'linear-diffuser', x, bottom - 0.008);
    }
    frame(iw + 0.025, id + 0.025, 0.015, 0.045, bottom + 0.023, bronze, 'island-edge');
  } else if (id === 'oval-cove') {
    // Planar annulus + continuous curved mouldings; no giant intersecting cubes.
    const outer = new Shape(); outer.absellipse(0, 0, width / 2, depth / 2, 0, Math.PI * 2, false, 0);
    const hole = new Shape(); hole.absellipse(0, 0, width * 0.39, depth * 0.36, 0, Math.PI * 2, true, 0); outer.holes.push(hole);
    const annulus = new ExtrudeGeometry(outer, { depth: 0.065, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.007, bevelSegments: 3, curveSegments: 64 });
    annulus.rotateX(Math.PI / 2);
    mesh(root, annulus, plaster, 'oval-sculpted-tray', 0, bottom + 0.074);
    box(root, width, 0.025, depth, plaster, 'oval-upper-recess', 0, -0.0125);
    for (const [scale, tube, y, material] of [[0.98, 0.012, bottom + 0.026, plaster], [0.81, 0.009, bottom + 0.035, plaster], [0.77, 0.008, bottom + 0.063, light]] as const) {
      const ellipse = ring(root, 1, tube, material, 'continuous-oval-moulding', y);
      ellipse.scale.set(width / 2 * scale, depth / 2 * scale, 1);
    }
    for (const x of [-width * 0.35, width * 0.35]) downlight(x, 0, bottom + 0.004);
  } else throw new RangeError(`Unsupported detailed ceiling: ${id}`);
  return root;
}

/** Factory-owned resources only; never disposes shared useTexture cache originals. */
export function disposePremiumCeiling(root: Group): void {
  const geometries = new Set<Mesh['geometry']>(); const materials = new Set<Material>(); const textures = new Set<Texture>();
  for (const material of root.userData.ownedMaterials as Material[]) materials.add(material);
  root.traverse((object) => {
    if (object instanceof Mesh) { geometries.add(object.geometry); materials.add(object.material as Material); }
    if (object instanceof InstancedMesh) object.dispose();
  });
  for (const material of materials) {
    for (const texture of [material.map, material.normalMap, material.roughnessMap, material.bumpMap]) {
      if (texture?.userData.ceilingOwned) textures.add(texture);
    }
    material.dispose();
  }
  geometries.forEach((geometry) => geometry.dispose()); textures.forEach((texture) => texture.dispose());
}
