import { beforeAll, describe, expect, it } from 'vitest';
// Exercise the version actually used by the viewer, not Drei's older transitive copy.
import RAPIER from '@react-three/rapier/node_modules/@dimforge/rapier3d-compat';
import { PLAYER_BODY_CENTRE_HEIGHT, PLAYER_CAPSULE_HALF_HEIGHT, PLAYER_CAPSULE_RADIUS } from '../controls/playerConstants';
import { buildBuildingGeometry, buildingSpawn, type BuildingGeometry } from './buildingGeometry';
import { alignedStorey, exampleBuilding, parseBuildingModel, rectangularStorey, stairLayout, stairPoint, type BuildingModel, type StraightStair } from './buildingModel';
import { createBuildingCharacterController } from './buildingMovement';
import type { Point2D } from '../domain/floorPlan';

beforeAll(async () => { await RAPIER.init(); });

function physicsScene(geometry: BuildingGeometry) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  for (const box of geometry.boxes) world.createCollider(RAPIER.ColliderDesc.cuboid(...box.dimensions.map(n => n / 2) as [number, number, number]).setTranslation(...box.position).setRotation({ x: 0, y: Math.sin(box.rotationY / 2), z: 0, w: Math.cos(box.rotationY / 2) }));
  for (const s of geometry.surfaces) world.createCollider(RAPIER.ColliderDesc.trimesh(s.vertices, s.indices));
  return world;
}

function turningBuilding(layout: 'L' | 'U', turn: 'left' | 'right', direction: StraightStair['direction']): BuildingModel {
  return parseBuildingModel({
    ...exampleBuilding(),
    storeys: [rectangularStorey('ground', 'Ground', 0, 12000, 14000, 3000), rectangularStorey('upper', 'Upper', 3000, 12000, 14000, 3000)],
    stairs: [{ id: 'turning', name: 'Turning stairs', lowerStoreyId: 'ground', upperStoreyId: 'upper', origin: [6000, 6500], direction, widthMm: 1000, runMm: 2400, secondRunMm: 3000, risers: 18, firstFlightRisers: 8, landingDepthMm: 1200, ...(layout === 'U' ? { flightGapMm: 200 } : {}), layout, turn }],
  });
}

describe('actual capsule on generated stairs and floor holes', () => {
  for (const [direction, origin] of [[0, [2500, 2000]], [90, [1500, 4500]], [180, [2500, 7000]], [270, [6500, 4500]]] as const) {
    it(`climbs and descends ${direction}° stairs using real step colliders`, () => {
      const base = exampleBuilding();
      const stair: StraightStair = { ...base.stairs[0], direction, origin };
      const b = parseBuildingModel({ ...base, stairs: [stair] }), geometry = buildBuildingGeometry(b);
      const world = physicsScene(geometry);
      try {
        const start = stairPoint(stair, 0, -700);
        const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start[0] / 1000, PLAYER_BODY_CENTRE_HEIGHT, start[1] / 1000));
        const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(PLAYER_CAPSULE_HALF_HEIGHT, PLAYER_CAPSULE_RADIUS), body);
        const controller = createBuildingCharacterController(world);
        const a = stairPoint(stair, 0, 0), next = stairPoint(stair, 0, 1);
        world.step();
        const walk = (sign: number, frames: number) => {
          for (let frame = 0; frame < frames; frame++) {
            controller.computeColliderMovement(capsule, { x: (next[0] - a[0]) * 0.04 * sign, y: -0.03, z: (next[1] - a[1]) * 0.04 * sign });
            const delta = controller.computedMovement(), p = body.translation();
            body.setNextKinematicTranslation({ x: p.x + delta.x, y: p.y + delta.y, z: p.z + delta.z }); world.step();
          }
        };
        walk(1, 450);
        expect(body.translation().y, JSON.stringify(body.translation())).toBeCloseTo(3 + PLAYER_BODY_CENTRE_HEIGHT, 1);
        walk(-1, 450);
        expect(body.translation().y).toBeCloseTo(PLAYER_BODY_CENTRE_HEIGHT, 1);
        // The wall at the far end must stop the same controller/capsule.
        walk(-1, 250);
        expect(body.translation().x).toBeGreaterThan(0.3); expect(body.translation().z).toBeGreaterThan(0.3);
        expect(body.translation().x).toBeLessThan(7.7); expect(body.translation().z).toBeLessThan(8.7);
      } finally { world.free(); }
    });
  }

  for (const layout of ['L', 'U'] as const) for (const turn of ['left', 'right'] as const) for (const direction of [0, 90, 180, 270] as const) {
    it(`walks up, turns on the landing and descends ${turn} ${layout} stairs at ${direction}°`, () => {
      const building = turningBuilding(layout, turn, direction), stair = building.stairs[0], shape = stairLayout(stair);
      const [first, second] = shape.flights;
      const start = stairPoint(first, 0, -700), upper = stairPoint(second, 0, second.runMm + 700);
      // Follow the walkable centre line. U stairs cross the intermediate landing before reversing.
      const turnA = stairPoint(first, 0, first.runMm + (layout === 'L' ? stair.landingDepthMm! - stair.widthMm / 2 : stair.landingDepthMm! / 2));
      const turnB = layout === 'L' ? turnA : stairPoint(second, 0, -stair.landingDepthMm! / 2);
      const world = physicsScene(buildBuildingGeometry(building));
      try {
        const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start[0] / 1000, PLAYER_BODY_CENTRE_HEIGHT, start[1] / 1000));
        const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(PLAYER_CAPSULE_HALF_HEIGHT, PLAYER_CAPSULE_RADIUS), body), controller = createBuildingCharacterController(world);
        world.step();
        const walkTo = (target: Point2D) => {
          for (let frame = 0; frame < 500; frame++) {
            const p = body.translation(), dx = target[0] / 1000 - p.x, dz = target[1] / 1000 - p.z, distance = Math.hypot(dx, dz);
            if (distance < 0.015) return;
            const travel = Math.min(0.04, distance);
            controller.computeColliderMovement(capsule, { x: dx / distance * travel, y: -0.03, z: dz / distance * travel });
            const delta = controller.computedMovement();
            body.setNextKinematicTranslation({ x: p.x + delta.x, y: p.y + delta.y, z: p.z + delta.z }); world.step();
          }
          throw new Error(`Stalled before ${JSON.stringify(target)} at ${JSON.stringify(body.translation())}`);
        };
        walkTo(turnA);
        expect(body.translation().y).toBeCloseTo(shape.landing!.riserIndex * (3 / stair.risers) + PLAYER_BODY_CENTRE_HEIGHT, 1);
        walkTo(turnB); walkTo(upper);
        expect(body.translation().y).toBeCloseTo(3 + PLAYER_BODY_CENTRE_HEIGHT, 1);
        walkTo(turnB); walkTo(turnA); walkTo(start);
        expect(body.translation().y).toBeCloseTo(PLAYER_BODY_CENTRE_HEIGHT, 1);
      } finally { world.free(); }
    });
  }

  it('places transformed room surfaces, wall colliders and spawn in the same building coordinates', () => {
    const local = rectangularStorey('upper', 'Rotated source floor', 3000, 4000, 6000, 3000);
    const building = parseBuildingModel({ ...exampleBuilding(), storeys: [{ ...local, alignment: { offsetMm: [9000, 2000], rotationDegrees: 90 } }], stairs: [] });
    const sourceBefore = JSON.stringify(building.storeys[0].plan), plan = alignedStorey(building.storeys[0]).plan;
    expect(plan.rooms[0].polygon).toEqual([[9000, 2000], [9000, 6000], [3000, 6000], [3000, 2000]]);
    const geometry = buildBuildingGeometry(building), spawn = buildingSpawn(building, 'upper', [6000, 4000]);
    expect(spawn.worldFloorPosition).toEqual([6, 3, 4]);
    expect(() => buildingSpawn(building, 'upper', [2000, 3000])).toThrow(/inside a room/);
    expect(() => buildingSpawn(building, 'upper', [3100, 4000])).toThrow(/clearance/);
    const world = physicsScene(geometry);
    try {
      world.step();
      const floor = world.castRay(new RAPIER.Ray({ x: 6, y: 3.5, z: 4 }, { x: 0, y: -1, z: 0 }), 1, true);
      expect(floor?.timeOfImpact).toBeCloseTo(0.5);
      const wall = world.castRay(new RAPIER.Ray({ x: 6, y: 4.2, z: 4 }, { x: -1, y: 0, z: 0 }), 10, true);
      expect(wall?.timeOfImpact).toBeCloseTo(2.925);
    } finally { world.free(); }
    expect(JSON.stringify(building.storeys[0].plan)).toBe(sourceBefore);
  });
});
