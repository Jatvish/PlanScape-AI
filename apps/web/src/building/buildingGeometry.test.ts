import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@react-three/rapier/node_modules/@dimforge/rapier3d-compat';
import { buildBuildingGeometry, buildingSpawn, stairBoxes, type BuildingSurface } from './buildingGeometry';
import { exampleBuilding, parseBuildingModel, rectangularStorey, stairLayout, stairPoint, type BuildingModel } from './buildingModel';

beforeAll(async () => { await RAPIER.init(); });

function buildingWithTurn(layout: 'L' | 'U', turn: 'left' | 'right'): BuildingModel {
  return parseBuildingModel({ ...exampleBuilding(), storeys: [rectangularStorey('ground', 'Ground', 0, 12000, 14000, 3000), rectangularStorey('upper', 'Upper', 3000, 12000, 14000, 3000)], stairs: [{ ...exampleBuilding().stairs[0], id: 'turning', origin: [6000, 6000], widthMm: 1000, runMm: 2400, secondRunMm: 3000, risers: 18, firstFlightRisers: 8, landingDepthMm: 1200, ...(layout === 'U' ? { flightGapMm: 200 } : {}), layout, turn }] });
}
function area(surface: BuildingSurface) {
  let total = 0;
  for (let i = 0; i < surface.indices.length; i += 3) {
    const [a, b, c] = [surface.indices[i], surface.indices[i + 1], surface.indices[i + 2]].map(index => [surface.vertices[index * 3], surface.vertices[index * 3 + 2]]);
    total += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
  }
  return total;
}

describe('turning stair rendering and collision descriptors', () => {
  for (const layout of ['L', 'U'] as const) for (const turn of ['left', 'right'] as const) {
    it(`uses matching ${turn} ${layout} floor/ceiling holes and real riser/landing solids`, () => {
      const building = buildingWithTurn(layout, turn), before = JSON.stringify(building), stair = building.stairs[0], shape = stairLayout(stair), geometry = buildBuildingGeometry(building);
      const expectedVoid = 5.4 + (layout === 'L' ? 1 : 2.2) * 1.2;
      for (const id of ['ground/room/ceiling', 'upper/room/floor']) expect(area(geometry.surfaces.find(s => s.id === id)!)).toBeCloseTo(168 - expectedVoid, 5);
      expect(area(geometry.surfaces.find(s => s.id === 'ground/room/floor')!)).toBeCloseTo(168, 5);
      const boxes = stairBoxes(building, stair), landing = boxes.find(b => b.id === 'turning/landing')!;
      expect(boxes.filter(b => b.kind === 'step')).toHaveLength(stair.risers + 1);
      expect(landing.position[1] + landing.dimensions[1] / 2).toBeCloseTo(8 * 3 / 18);
      expect(boxes.find(b => b.id === 'turning/step-8')!.position[1] + boxes.find(b => b.id === 'turning/step-8')!.dimensions[1] / 2).toBeCloseTo(9 * 3 / 18);
      expect(buildBuildingGeometry(building)).toEqual(geometry);
      expect(JSON.stringify(building)).toBe(before);
      for (const id of ['ground', 'upper']) {
        expect(() => buildingSpawn(building, id, shape.landing!.centre)).toThrow(/stairs/);
        for (const flight of shape.flights) expect(() => buildingSpawn(building, id, stairPoint(flight, 0, flight.runMm / 2))).toThrow(/stairs/);
      }
      const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
      try {
        for (const b of geometry.boxes) world.createCollider(RAPIER.ColliderDesc.cuboid(...b.dimensions.map(n => n / 2) as [number, number, number]).setTranslation(...b.position).setRotation({ x: 0, y: Math.sin(b.rotationY / 2), z: 0, w: Math.cos(b.rotationY / 2) }));
        for (const s of geometry.surfaces) world.createCollider(RAPIER.ColliderDesc.trimesh(s.vertices, s.indices));
        world.step();
        for (const p of [shape.landing!.centre, ...shape.flights.map(f => stairPoint(f, 0, f.runMm / 2))]) {
          const hit = world.castRay(new RAPIER.Ray({ x: p[0] / 1000, y: 3.2, z: p[1] / 1000 }, { x: 0, y: -1, z: 0 }), 4, true);
          expect(hit?.timeOfImpact).toBeGreaterThan(0.3); // Both the 3 m floor and lower ceiling are absent over the stair union.
        }
        const sign = turn === 'right' ? 1 : -1;
        const notch = stairPoint(stair, sign * (layout === 'U' ? stair.widthMm / 2 + stair.flightGapMm! / 2 : stair.widthMm / 2 + stair.secondRunMm! / 2), stair.runMm / 2);
        const retainedFloor = world.castRay(new RAPIER.Ray({ x: notch[0] / 1000, y: 3.2, z: notch[1] / 1000 }, { x: 0, y: -1, z: 0 }), 1, true);
        expect(retainedFloor?.timeOfImpact).toBeCloseTo(0.2, 5); // Keep the concave notch; a bounding-box hole would incorrectly remove this floor.
        const p = shape.landing!.centre, forward = stairPoint(stair, 0, 1), origin = stairPoint(stair, 0, 0);
        const guard = world.castRay(new RAPIER.Ray({ x: p[0] / 1000, y: 8 * 3 / 18 + 0.5, z: p[1] / 1000 }, { x: forward[0] - origin[0], y: 0, z: forward[1] - origin[1] }), 3, true);
        expect(guard?.timeOfImpact).toBeCloseTo(0.6, 5); // The far landing edge has a visible, physical protective guard.
      } finally { world.free(); }
    });
  }
});
