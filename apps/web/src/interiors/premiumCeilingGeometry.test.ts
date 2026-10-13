import { describe, expect, it } from 'vitest';
import { Box3, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, Raycaster, Texture, Vector3 } from 'three';
import { CEILING_FEATURES, EMPTY_CEILING_STATE, setCeilingFeatureForRoom, validateCeilingState } from './ceilingTypes';
import { buildPremiumCeiling, DETAILED_CHANDELIERS, DETAILED_FALSE_CEILINGS, DETAILED_FANS, disposePremiumCeiling } from './premiumCeilingGeometry';

describe('detailed ceiling models', () => {
  it.each([...DETAILED_FALSE_CEILINGS, ...DETAILED_FANS, ...DETAILED_CHANDELIERS])('%s has finite complete geometry below the mounting plane', (id) => {
    const design = CEILING_FEATURES.find((feature) => feature.id === id)!;
    const model = buildPremiumCeiling(id, 3.2, 2.4, design.defaultDropMm / 1000);
    let triangles = 0;
    model.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const positions = object.geometry.getAttribute('position');
      expect(Array.from(positions.array).every(Number.isFinite)).toBe(true);
      expect(object.geometry.getAttribute('normal')).toBeDefined();
      triangles += (object.geometry.index?.count ?? positions.count) / 3 * (object instanceof InstancedMesh ? object.count : 1);
    });
    const bounds = new Box3().setFromObject(model);
    expect(bounds.max.y).toBeLessThanOrEqual(0.001);
    expect(bounds.min.y).toBeGreaterThan(-design.defaultDropMm / 1000 - 0.025);
    expect(bounds.min.y).toBeLessThan(-0.05);
    expect(triangles).toBeGreaterThan(2000);
    expect(triangles).toBeLessThan(120000);
    disposePremiumCeiling(model);
  });

  it.each(DETAILED_FANS)('%s has the intended radial, attached blade assemblies and mounting detail', (id) => {
    const model = buildPremiumCeiling(id, 3.2, 2.4, 0.45);
    const rotor = model.getObjectByName('rotor')!;
    const count = id === 'three-blade-fan' ? 3 : id === 'four-blade-fan' ? 4 : 5;
    expect(rotor.children).toHaveLength(count);
    rotor.children.forEach((assembly, index) => {
      expect(assembly.rotation.y).toBeCloseTo(index * Math.PI * 2 / count);
      expect(assembly.getObjectByName('blade-root-bracket')).toBeDefined();
      const blade = assembly.getObjectByName('sculpted-airfoil') as Mesh;
      const bladeBounds = new Box3().setFromObject(blade);
      const bracketBounds = new Box3().setFromObject(assembly.getObjectByName('blade-root-bracket')!);
      expect(bladeBounds.intersectsBox(bracketBounds)).toBe(true);
      expect(blade.rotation.x).toBeGreaterThan(0);
      expect(assembly.children.filter((part) => part.name === 'blade-mount-screw')).toHaveLength(2);
    });
    expect(model.getObjectByName('bell-canopy')).toBeDefined();
    const vents = model.getObjectByName('motor-vents') as InstancedMesh;
    expect(vents).toBeInstanceOf(InstancedMesh); expect(vents.count).toBe(24);
    expect(vents.castShadow).toBe(true); expect(vents.receiveShadow).toBe(true);
    disposePremiumCeiling(model);
  });

  it('keeps the canopy at ceiling height when changing fan drop, extending only the suspension', () => {
    const low = buildPremiumCeiling('three-blade-fan', 3, 3, 0.36);
    const high = buildPremiumCeiling('three-blade-fan', 3, 3, 0.70);
    expect(low.getObjectByName('bell-canopy')!.position.y).toBe(high.getObjectByName('bell-canopy')!.position.y);
    expect(high.getObjectByName('rotor')!.position.y - low.getObjectByName('rotor')!.position.y).toBeCloseTo(-0.34);
    expect(high.userData.physicalDrop).toBe(0.7);
    disposePremiumCeiling(low); disposePremiumCeiling(high);
  });

  it.each(DETAILED_FANS)('%s connects its suspension and screw heads to the manufactured assembly', (id) => {
    for (const drop of [0.24, 0.45, 0.762]) {
      const model = buildPremiumCeiling(id, 6, 6, drop);
      const bounds = (name: string) => new Box3().setFromObject(model.getObjectByName(name)!);
      expect(bounds('downrod').intersectsBox(bounds('bell-canopy'))).toBe(true);
      expect(bounds('downrod').intersectsBox(bounds('sculpted-motor'))).toBe(true);
      for (const assembly of model.getObjectByName('rotor')!.children) {
        const blade = new Box3().setFromObject(assembly.getObjectByName('sculpted-airfoil')!);
        for (const screw of assembly.children.filter((part) => part.name === 'blade-mount-screw')) {
          expect(new Box3().setFromObject(screw).intersectsBox(blade)).toBe(true);
        }
      }
      disposePremiumCeiling(model);
    }
  });

  it('retains every fandelier glass prism between both bronze drum rings', () => {
    const model = buildPremiumCeiling('fandelier', 6, 6, 0.762);
    const rings = model.children.filter((part) => part.name === 'drum-ring').map((part) => new Box3().setFromObject(part));
    const prisms = model.getObjectByName('crystal-prisms') as InstancedMesh;
    expect(prisms.count).toBe(44);
    prisms.geometry.computeBoundingBox();
    for (let i = 0; i < prisms.count; i++) {
      const matrix = new Matrix4(); prisms.getMatrixAt(i, matrix);
      const glass = prisms.geometry.boundingBox!.clone().applyMatrix4(matrix);
      for (const ring of rings) expect(glass.intersectsBox(ring)).toBe(true);
    }
    disposePremiumCeiling(model);
  });

  it.each(['atelier-cove', 'oval-cove', 'walnut-slat-island'] as const)('%s exposes its lenses below the surrounding underside rather than burying them', (id) => {
    const model = buildPremiumCeiling(id, 3.2, 2.4, 0.2);
    const lenses = model.children.filter((part) => part.name === 'downlight-lens' || part.name === 'linear-diffuser');
    expect(lenses.length).toBeGreaterThan(0);
    for (const lens of lenses) expect(new Box3().setFromObject(lens).min.y).toBeLessThan(-0.2);
    disposePremiumCeiling(model);
  });

  it('adapts all four detailed false ceilings to the room footprint with distinct construction', () => {
    const signatures = new Set<string>();
    for (const id of DETAILED_FALSE_CEILINGS) {
      const model = buildPremiumCeiling(id, 5, 4, 0.22);
      const size = new Box3().setFromObject(model).getSize(new Vector3());
      expect(size.x).toBeCloseTo(5, 1); expect(size.z).toBeCloseTo(4, 1);
      signatures.add(model.children.map((child) => child.name).join(','));
      disposePremiumCeiling(model);
    }
    expect(signatures.size).toBe(4);
  });

  it('uses fixed physical finishes, cloned wood maps and refractive fandelier glass', () => {
    const color = new Texture(); const normal = new Texture(); const arm = new Texture();
    const model = buildPremiumCeiling('three-blade-fan', 3, 3, 0.4, { color, normal, arm });
    const blade = model.getObjectByName('sculpted-airfoil') as Mesh;
    const material = blade.material as MeshPhysicalMaterial;
    expect(material.map).not.toBe(color); expect(material.map!.source).toBe(color.source);
    expect(material.normalMap).toBeDefined(); expect(material.roughnessMap).toBeDefined();
    let disposed = false; color.addEventListener('dispose', () => { disposed = true; });
    disposePremiumCeiling(model); expect(disposed).toBe(false);
    const fandelier = buildPremiumCeiling('fandelier', 3, 3, 0.45);
    const prisms = fandelier.getObjectByName('crystal-prisms') as InstancedMesh;
    expect(prisms.count).toBe(44);
    expect((prisms.material as MeshPhysicalMaterial).transmission).toBeGreaterThan(0.8);
    disposePremiumCeiling(fandelier);
  });

  it('batches repeated fandelier parts with bounded draw submissions and releases instance resources', () => {
    const model = buildPremiumCeiling('fandelier', 6, 6, 0.45);
    let meshes = 0; let triangles = 0;
    model.traverse(object => {
      if (!(object instanceof Mesh)) return;
      meshes++;
      triangles += (object.geometry.index?.count ?? object.geometry.getAttribute('position').count) / 3
        * (object instanceof InstancedMesh ? object.count : 1);
    });
    // Preserve all 28,768 rendered triangles while reducing renderer submissions.
    expect(meshes).toBeLessThanOrEqual(48); expect(triangles).toBe(28768);
    const prisms = model.getObjectByName('crystal-prisms') as InstancedMesh;
    const vents = model.getObjectByName('motor-vents') as InstancedMesh;
    let disposedInstances = 0;
    for (const part of [prisms, vents]) part.addEventListener('dispose', () => { disposedInstances++; });
    const bounds = new Box3().setFromObject(prisms);
    expect(bounds.min.x).toBeCloseTo(-0.45232, 3); expect(bounds.max.x).toBeCloseTo(0.45232, 3);
    const positions = new Set<string>();
    const matrix = new Matrix4(); const position = new Vector3();
    for (let i = 0; i < prisms.count; i++) {
      prisms.getMatrixAt(i, matrix); position.setFromMatrixPosition(matrix);
      expect(Math.hypot(position.x, position.z)).toBeCloseTo(0.435, 5);
      positions.add(position.toArray().join(','));
    }
    expect(positions.size).toBe(44);
    model.updateMatrixWorld(true);
    const hits = new Raycaster(new Vector3(0, -0.339, 2), new Vector3(0, 0, -1)).intersectObject(prisms);
    expect(hits.length).toBeGreaterThan(0); expect(hits[0].instanceId).toBeDefined();
    disposePremiumCeiling(model); expect(disposedInstances).toBe(2);
  });

  it('round-trips new ceilings and retained fan IDs through the existing state boundary', () => {
    const rooms = [{ id: 'living', name: 'Living', polygon: [[0, 0], [3200, 0], [3200, 2400], [0, 2400]] as [number, number][], floorElevation: 0 }];
    for (const id of [...DETAILED_FALSE_CEILINGS, ...DETAILED_FANS, ...DETAILED_CHANDELIERS]) {
      const state = setCeilingFeatureForRoom(EMPTY_CEILING_STATE, 'living', id, 380);
      expect(validateCeilingState(JSON.parse(JSON.stringify(state)), rooms)).toEqual(state);
    }
  });

  it('offers four independently constructed chandeliers with glass/stone detail and continuous suspension', () => {
    const signatures = new Set<string>();
    for (const id of DETAILED_CHANDELIERS) {
      const model = buildPremiumCeiling(id, 3, 3, 0.85);
      expect(model.getObjectByName('chandelier-ceiling-canopy')).toBeDefined();
      const body = model.getObjectByName('chandelier-body')!;
      expect(body.position.y).toBeCloseTo(-0.85);
      signatures.add(body.children.map((object) => object.name).join(','));
      expect(model.children.some((object) => object.name.includes('suspension'))).toBe(true);
      if (id === 'beaumont-crystal') {
        expect(body.children.filter((object) => object.name === 'cut-crystal-prism')).toHaveLength(108);
        expect(body.children.filter((object) => object.name === 'tier-crown')).toHaveLength(3);
      } else if (id === 'veneto-glass') expect(body.children.filter((object) => object.name.startsWith('veneto-arm-'))).toHaveLength(8);
      else if (id === 'alabaster-linear') {
        const shades = body.children.filter((object) => object.name === 'carved-alabaster-lantern');
        expect(shades).toHaveLength(6);
        expect(((shades[0] as Mesh).material as MeshPhysicalMaterial).map).toBeDefined();
      } else expect(body.children.filter((object) => object.name.startsWith('sculpted-petal-'))).toHaveLength(20);
      disposePremiumCeiling(model);
    }
    expect(signatures.size).toBe(4);
  });

  it.each(DETAILED_CHANDELIERS)('%s changes suspension drop without stretching manufactured parts', (id) => {
    const a = buildPremiumCeiling(id, 3, 3, 0.85); const b = buildPremiumCeiling(id, 3, 3, 1.15);
    const ab = new Box3().setFromObject(a.getObjectByName('chandelier-body')!).getSize(new Vector3());
    const bb = new Box3().setFromObject(b.getObjectByName('chandelier-body')!).getSize(new Vector3());
    expect(ab.distanceTo(bb)).toBeLessThan(0.00001);
    expect(a.getObjectByName('chandelier-ceiling-canopy')!.position.y).toBe(b.getObjectByName('chandelier-ceiling-canopy')!.position.y);
    disposePremiumCeiling(a); disposePremiumCeiling(b);
  });

  it('rejects invalid dimensions and has a safe physical minimum for zero-drop input', () => {
    expect(() => buildPremiumCeiling('atelier-cove', NaN, 3, 0.2)).toThrow(RangeError);
    expect(() => buildPremiumCeiling('atelier-cove', 3, 3, -1)).toThrow(RangeError);
    const model = buildPremiumCeiling('three-blade-fan', 3, 3, 0);
    expect(model.userData.physicalDrop).toBe(0.24); disposePremiumCeiling(model);
  });
});
