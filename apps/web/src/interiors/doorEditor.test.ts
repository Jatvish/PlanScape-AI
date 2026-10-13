import { describe, expect, it } from 'vitest';
import { createCatalogPlanProject, parsePlanScapeProject } from '../app/projectFile';
import { goldenApartment } from '../fixtures/goldenApartment';
import { createArchitecturalAssemblyLayout } from '../geometry/architecturalAssemblies';
import { segmentFloorPlanWalls, type StructuralOpeningTransform } from '../geometry/wallSegmentation';
import { parseScenePresentationSettings } from '../scene/scenePresentation';
import { assignDoorDesign, DOOR_DESIGNS, EMPTY_DOOR_DESIGN_STATE, supportsDoorFinish, validateDoorDesignState } from './doorDesignTypes';
import { createDoorLeafDetails, createDoorDetailMesh } from './doorLeafGeometry';

describe('door editor finish and persistence', () => {
  it('removes a selected finish completely when reset to default', () => {
    const original = assignDoorDesign(EMPTY_DOOR_DESIGN_STATE, 'b', 'walnut-panel');
    const withOther = assignDoorDesign(original, 'a', 'ivory-lacquer');
    expect(assignDoorDesign(withOther, 'b', null)).toEqual({ assignments: [{ doorId: 'a', designId: 'ivory-lacquer' }] });
    expect(original.assignments).toEqual([{ doorId: 'b', designId: 'walnut-panel' }]);
    expect(assignDoorDesign(original, 'b', null)).toEqual(EMPTY_DOOR_DESIGN_STATE);
    expect(() => assignDoorDesign(original, 'b', '' as never)).toThrow(/Unknown/);
  });
  it('accepts main/interior leaves but preserves sliding glass and empty pass-throughs', () => {
    const base = { wallId: 'w', offset: 0, width: 900, height: 2100, sillHeight: 0 };
    const doors = ['MDG', 'D1', 'SLD1', 'OPEN'].map(code => ({ ...base, id: code, code }));
    expect(doors.map(supportsDoorFinish)).toEqual([true, true, false, false]);
    expect(validateDoorDesignState({ assignments: doors.map(door => ({ doorId: door.id, designId: 'ivory-lacquer' })) }, doors).assignments.map(a => a.doorId)).toEqual(['D1', 'MDG']);
  });
  it('filters malformed, stale and invalid IDs; last valid assignment wins', () => {
    const doors = goldenApartment.doors;
    const id = doors.find(supportsDoorFinish)!.id;
    expect(validateDoorDesignState({ assignments: [null, {}, { doorId: id, designId: '' }, { doorId: 'stale', designId: 'oak-slat' },
      { doorId: id, designId: 'oak-slat' }, { doorId: id, designId: 'charcoal-modern' }] }, doors))
      .toEqual({ assignments: [{ doorId: id, designId: 'charcoal-modern' }] });
  });
  it('defaults old files to open doors and validates a persisted closed state', () => {
    expect(parseScenePresentationSettings(undefined).doorsOpen !== false).toBe(true);
    expect(parseScenePresentationSettings({ doorsOpen: false })).toEqual({ wallAndCeilingHeightMm: null, doorsOpen: false });
    expect(() => parseScenePresentationSettings({ doorsOpen: 'false' })).toThrow(/boolean/);
    expect(() => parseScenePresentationSettings({ doorsOpen: 0 })).toThrow(/boolean/);
  });
  it('round-trips door designs and closed state without changing the Golden plan', () => {
    const source = JSON.stringify(goldenApartment), id = goldenApartment.doors.find(supportsDoorFinish)!.id;
    const designs = assignDoorDesign(EMPTY_DOOR_DESIGN_STATE, id, 'ivory-lacquer');
    const project = createCatalogPlanProject('golden', [], undefined, undefined, { wallAndCeilingHeightMm: 3657.6, doorsOpen: false }, undefined, undefined, designs);
    const reopened = parsePlanScapeProject(JSON.parse(JSON.stringify(project)));
    expect(reopened.scenePresentation.doorsOpen).toBe(false);
    expect(validateDoorDesignState(reopened.doorDesigns, goldenApartment.doors)).toEqual(designs);
    expect(JSON.stringify(goldenApartment)).toBe(source);
  });
});

describe('shared door detail and jamb geometry', () => {
  it('keeps both handle sets connected to the leaf at ordinary and small sizes', () => {
    const overlaps = (a: { position: readonly number[]; dimensions: readonly number[] }, b: { position: readonly number[]; dimensions: readonly number[] }) =>
      a.position.every((centre, axis) => Math.abs(centre - b.position[axis]) <= (a.dimensions[axis] + b.dimensions[axis]) / 2 + 1e-9);
    for (const dimensions of [[.83, 2.05, .04], [1.13, 2.35, .04], [.04, .038, .04]] as const) {
      for (const design of [null, ...DOOR_DESIGNS.map(design => design.id)]) {
        const parts = createDoorLeafDetails(dimensions, design);
        for (const side of [-1, 1]) {
          const rose = parts.find(part => part.id === `rose:${side}`)!;
          const neck = parts.find(part => part.id === `handle-neck:${side}`)!;
          const lever = parts.find(part => part.id === `lever:${side}`)!;
          expect(overlaps(rose, { position: [0, 0, 0], dimensions })).toBe(true);
          expect(overlaps(rose, neck)).toBe(true);
          expect(overlaps(neck, lever)).toBe(true);
          expect(parts.filter(part => part.id.startsWith('handle-neck:'))).toHaveLength(2);
        }
      }
    }
  });

  it('batches decorative parts into three material meshes with finite geometry and UVs', () => {
    const parts = createDoorLeafDetails([0.83, 2.05, 0.04], 'walnut-panel');
    for (const kind of ['leaf', 'hardware', 'recess'] as const) {
      const geometry = createDoorDetailMesh(parts, kind, 0.83, 2.05)!;
      expect(geometry.getAttribute('position').count).toBe(parts.filter(p => p.material === kind).length * 24);
      expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true);
      expect(Array.from(geometry.getAttribute('uv').array).every(Number.isFinite)).toBe(true);
      geometry.dispose();
    }
    expect(createDoorDetailMesh([], 'leaf', 0.83, 2.05)).toBeNull();
  });
  it('creates four distinct bilateral leaf designs with identical handle heights', () => {
    const signatures = new Set<string>();
    for (const design of DOOR_DESIGNS) {
      const parts = createDoorLeafDetails([0.83, 2.05, 0.04], design.id);
      expect(parts.every(p => p.dimensions.every(v => v > 0 && Number.isFinite(v)) && p.position.every(Number.isFinite))).toBe(true);
      const handles = parts.filter(p => p.id.startsWith('rose:'));
      expect(handles).toHaveLength(2);
      for (const handle of handles) expect(handle.position[1]).toBeCloseTo(-0.025);
      for (const part of parts.filter(p => p.id.split(':')[1] === '-1')) {
        const mirror = parts.find(p => p.id === part.id.replace(':-1', ':1'));
        expect(mirror).toBeDefined();
        expect(mirror!.dimensions).toEqual(part.dimensions);
        expect(mirror!.position.slice(0, 2)).toEqual(part.position.slice(0, 2));
        expect(mirror!.position[2]).toBeCloseTo(-part.position[2]);
      }
      signatures.add(JSON.stringify(parts.filter(p => p.material !== 'hardware')));
      expect(parts).toEqual(createDoorLeafDetails([0.83, 2.05, 0.04], design.id));
    }
    expect(signatures.size).toBe(4);
    expect(() => createDoorLeafDetails([0, 2, 0.04], null)).toThrow(/positive/);
  });
  it('keeps the hinge fixed for horizontal, vertical and diagonal openings', () => {
    for (const rotationY of [0, -Math.PI / 2, -Math.PI / 4]) {
      const opening: StructuralOpeningTransform = { kind: 'door', openingId: 'door', wallId: 'wall', dimensions: [0.9, 2.1, 0.15], position: [2, 1.05, 3], rotationY };
      const hinged = [true, false].map(doorsOpen => createArchitecturalAssemblyLayout([opening], { doorsOpen }).boxes.find(b => b.assemblyKind === 'doorLeaf')!);
      const hinge = hinged.map(leaf => [leaf.position[0] - leaf.dimensions[0] / 2 * Math.cos(leaf.rotationY), leaf.position[2] + leaf.dimensions[0] / 2 * Math.sin(leaf.rotationY)]);
      expect(hinge[0][0]).toBeCloseTo(hinge[1][0]); expect(hinge[0][1]).toBeCloseTo(hinge[1][1]);
      expect(hinged[1].position[1] - hinged[1].dimensions[1] / 2).toBeCloseTo(0);
      expect(hinged[1].rotationY).toBe(rotationY);
    }
  });
  it('places three jamb pieces inside the aperture without a floor-crossing frame', () => {
    const source = segmentFloorPlanWalls(goldenApartment), before = JSON.stringify(source);
    const layout = createArchitecturalAssemblyLayout(source.openings);
    for (const opening of source.openings.filter(o => o.kind === 'door' && o.code !== 'OPEN' && !o.code?.startsWith('SLD'))) {
      const frames = layout.boxes.filter(b => b.sourceOpeningId === opening.openingId && b.assemblyKind === 'doorFrame');
      expect(frames).toHaveLength(3);
      for (const frame of frames) {
        const dx = frame.position[0] - opening.position[0], dz = frame.position[2] - opening.position[2];
        const x = dx * Math.cos(opening.rotationY) - dz * Math.sin(opening.rotationY);
        expect(Math.abs(x) + frame.dimensions[0] / 2).toBeLessThanOrEqual(opening.dimensions[0] / 2 + 1e-8);
        expect(Math.abs(frame.position[1] - opening.position[1]) + frame.dimensions[1] / 2).toBeLessThanOrEqual(opening.dimensions[1] / 2 + 1e-8);
      }
    }
    expect(JSON.stringify(source)).toBe(before);
  });
  it('keeps leaf/frame boxes positive for unusually small accepted apertures', () => {
    const opening: StructuralOpeningTransform = { kind: 'door', openingId: 'tiny', wallId: 'wall', dimensions: [0.05, 0.04, 0.1], position: [0, 0.02, 0], rotationY: 0 };
    expect(createArchitecturalAssemblyLayout([opening]).boxes.every(b => b.dimensions.every(v => v > 0))).toBe(true);
  });
});
